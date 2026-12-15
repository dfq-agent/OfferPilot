import { Server } from '@modelcontextprotocol/sdk/server/index.js';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js';
import {
  CallToolRequestSchema,
  ListToolsRequestSchema,
} from '@modelcontextprotocol/sdk/types.js';

export interface McpToolTrace {
  tool: string;
  args: Record<string, unknown>;
  status: 'ok' | 'fallback';
  durationMs: number;
  summary: string;
}

export interface RepoFileSnippet {
  path: string;
  content: string;
  size: number;
}

export interface RepoInspectionResult {
  repoFullName: string;
  defaultBranch: string;
  description: string;
  languages: string[];
  treePaths: string[];
  files: RepoFileSnippet[];
  mcpTraces: McpToolTrace[];
  source: 'github-mcp-live' | 'github-mcp-fallback';
}

export function parseGitHubRepoUrl(url: string): { owner: string; repo: string } | null {
  const cleaned = url.trim().replace(/\/+$/, '').replace(/\.git$/i, '');
  const match = cleaned.match(/github\.com\/([A-Za-z0-9_.-]+)\/([A-Za-z0-9_.-]+)/i);
  if (!match) return null;
  return { owner: match[1], repo: match[2] };
}

async function fetchJsonWithTimeout<T>(url: string, timeoutMs = 7000): Promise<T> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  const headers: Record<string, string> = {
    Accept: 'application/vnd.github+json',
    'User-Agent': 'OfferPilot-MCP-Client/1.0',
  };
  if (process.env.GITHUB_TOKEN?.trim()) {
    headers.Authorization = `Bearer ${process.env.GITHUB_TOKEN.trim()}`;
  }
  try {
    const res = await fetch(url, { headers, signal: controller.signal });
    if (!res.ok) {
      throw new Error(`GitHub HTTP ${res.status}`);
    }
    return (await res.json()) as T;
  } finally {
    clearTimeout(timer);
  }
}

async function fetchTextWithTimeout(url: string, timeoutMs = 7000): Promise<string> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      headers: { 'User-Agent': 'OfferPilot-MCP-Client/1.0' },
      signal: controller.signal,
    });
    if (!res.ok) {
      throw new Error(`HTTP ${res.status}`);
    }
    return await res.text();
  } finally {
    clearTimeout(timer);
  }
}

/**
 * 当 api.github.com 遭遇未鉴权 403 限流时，自动通过 github.com 仓库页提取真实分支与文件列表（零限流、全语言通用）
 */
async function discoverTreeViaGitHubHtml(owner: string, repo: string): Promise<{
  repoFullName: string;
  defaultBranch: string;
  description: string;
  languages: string[];
  treePaths: string[];
  channel: string;
}> {
  const html = await fetchTextWithTimeout(`https://github.com/${owner}/${repo}`, 8000);

  // 从 /owner/repo/blob/<branch>/<path> 提取真实分支和源码路径
  const escapedOwner = owner.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const escapedRepo = repo.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const blobRegex = new RegExp(
    `/${escapedOwner}/${escapedRepo}/blob/([^/"'\\s\\\\]+)/([^"'\\s<>\\\\]+)`,
    'gi'
  );

  let detectedBranch = 'main';
  const pathSet = new Set<string>();
  let m: RegExpExecArray | null;
  while ((m = blobRegex.exec(html)) !== null) {
    detectedBranch = m[1];
    const p = decodeURIComponent(m[2]);
    if (
      p &&
      !p.includes('node_modules/') &&
      !p.endsWith('.lock') &&
      !p.endsWith('package-lock.json') &&
      !p.endsWith('.png') &&
      !p.endsWith('.jpg')
    ) {
      pathSet.add(p);
    }
  }

  // 同时补探常见多语言根目录入口文件（Java/C++/Go/Python/TS/Rust）
  const commonRootCandidates = [
    'README.md',
    'package.json',
    'pom.xml',
    'build.gradle',
    'requirements.txt',
    'pyproject.toml',
    'go.mod',
    'CMakeLists.txt',
    'Cargo.toml',
    'prisma/schema.prisma',
  ];
  for (const cand of commonRootCandidates) {
    if (html.includes(`"${cand}"`) || html.includes(`/${cand}`)) {
      pathSet.add(cand);
    }
  }

  // 提取仓库 meta description
  const descMatch = html.match(/<meta\s+name="description"\s+content="([^"]*)"/i);
  const description = descMatch ? descMatch[1].replace(/\s*-\s*GitHub.*$/i, '').trim() : '公开 GitHub 仓库';

  const treePaths = Array.from(pathSet).slice(0, 80);
  const languages = inferLanguagesFromPaths(treePaths);

  return {
    repoFullName: `${owner}/${repo}`,
    defaultBranch: detectedBranch,
    description,
    languages,
    treePaths,
    channel: 'github-html+raw',
  };
}

function inferLanguagesFromPaths(paths: string[]): string[] {
  const langs = new Set<string>();
  for (const p of paths) {
    if (/\.(ts|tsx)$/i.test(p)) langs.add('TypeScript');
    else if (/\.(js|jsx)$/i.test(p)) langs.add('JavaScript');
    else if (/\.java$/i.test(p) || /pom\.xml|build\.gradle/i.test(p)) langs.add('Java');
    else if (/\.(cpp|cc|cxx|hpp|h|c)$/i.test(p) || /CMakeLists\.txt/i.test(p)) langs.add('C/C++');
    else if (/\.go$/i.test(p) || /go\.mod/i.test(p)) langs.add('Go');
    else if (/\.py$/i.test(p) || /requirements\.txt|pyproject\.toml/i.test(p)) langs.add('Python');
    else if (/\.rs$/i.test(p) || /Cargo\.toml/i.test(p)) langs.add('Rust');
  }
  return Array.from(langs);
}

/**
 * 构建符合 Model Context Protocol (MCP) 规范的 GitHub 源码工具服务端 + 客户端
 * 暴露两个标准工具：list_repo_tree / read_repo_file（支持 TS/JS/Java/C++/Go/Python/Rust 全计算机赛道）
 */
async function createGitHubMcpPair() {
  const server = new Server(
    { name: 'offerpilot-github-mcp', version: '1.1.0' },
    { capabilities: { tools: {} } }
  );

  server.setRequestHandler(ListToolsRequestSchema, async () => ({
    tools: [
      {
        name: 'list_repo_tree',
        description: '列出指定公开 GitHub 仓库的默认分支、简介、语言与源码文件目录树（带 API 403 自动降级通道）',
        inputSchema: {
          type: 'object',
          properties: {
            owner: { type: 'string' },
            repo: { type: 'string' },
          },
          required: ['owner', 'repo'],
        },
      },
      {
        name: 'read_repo_file',
        description: '通过 raw.githubusercontent.com 读取指定公开仓库中某个源码文件的真实内容',
        inputSchema: {
          type: 'object',
          properties: {
            owner: { type: 'string' },
            repo: { type: 'string' },
            branch: { type: 'string' },
            path: { type: 'string' },
          },
          required: ['owner', 'repo', 'branch', 'path'],
        },
      },
    ],
  }));

  server.setRequestHandler(CallToolRequestSchema, async (req) => {
    const { name, arguments: args = {} } = req.params;
    const owner = String(args.owner || '');
    const repo = String(args.repo || '');

    if (name === 'list_repo_tree') {
      try {
        const meta = await fetchJsonWithTimeout<{
          full_name?: string;
          default_branch?: string;
          description?: string;
          language?: string;
        }>(`https://api.github.com/repos/${owner}/${repo}`);

        const branch = meta.default_branch || 'main';
        const treeData = await fetchJsonWithTimeout<{
          tree?: Array<{ path?: string; type?: string; size?: number }>;
        }>(`https://api.github.com/repos/${owner}/${repo}/git/trees/${branch}?recursive=1`);

        const paths = (treeData.tree || [])
          .filter((item) => item.type === 'blob' && item.path)
          .map((item) => item.path as string)
          .filter(
            (p) =>
              !p.includes('node_modules/') &&
              !p.includes('.git/') &&
              !p.endsWith('.lock') &&
              !p.endsWith('package-lock.json') &&
              !p.endsWith('.png') &&
              !p.endsWith('.jpg')
          )
          .slice(0, 80);

        return {
          content: [
            {
              type: 'text',
              text: JSON.stringify({
                repoFullName: meta.full_name || `${owner}/${repo}`,
                defaultBranch: branch,
                description: meta.description || '公开 GitHub 仓库',
                languages: meta.language ? [meta.language] : inferLanguagesFromPaths(paths),
                treePaths: paths,
                channel: 'github-rest-api',
              }),
            },
          ],
        };
      } catch {
        // 遇到 GitHub REST API 403 限流时自动切换至 GitHub 页面+Raw 高可用通道
        const htmlTree = await discoverTreeViaGitHubHtml(owner, repo);
        return {
          content: [{ type: 'text', text: JSON.stringify(htmlTree) }],
        };
      }
    }

    if (name === 'read_repo_file') {
      const branch = String(args.branch || 'main');
      const filePath = String(args.path || '');
      const encodedPath = filePath
        .split('/')
        .map((seg) => encodeURIComponent(seg))
        .join('/');
      const rawUrl = `https://raw.githubusercontent.com/${owner}/${repo}/${branch}/${encodedPath}`;
      const content = await fetchTextWithTimeout(rawUrl);
      const clipped = content.slice(0, 3200);
      return {
        content: [
          {
            type: 'text',
            text: JSON.stringify({
              path: filePath,
              size: content.length,
              content: clipped,
            }),
          },
        ],
      };
    }

    throw new Error(`Unknown MCP tool: ${name}`);
  });

  const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();
  await server.connect(serverTransport);

  const client = new Client(
    { name: 'offerpilot-agent-host', version: '1.1.0' },
    { capabilities: {} }
  );
  await client.connect(clientTransport);

  return { server, client };
}

/**
 * 全计算机赛道关键源码挑选策略（支持 TS/JS、Java、C/C++、Go、Python、Rust）
 */
function pickKeySourceFiles(paths: string[]): string[] {
  const priorityRules = [
    (p: string) => /^(package\.json|pom\.xml|build\.gradle|go\.mod|requirements\.txt|pyproject\.toml|CMakeLists\.txt|Cargo\.toml)$/i.test(p),
    (p: string) => /^readme\.md$/i.test(p),
    (p: string) => /(agents|controller|service|handler|router|server|sandbox|engine|worker|schema\.prisma).*\.(ts|tsx|js|java|go|py|cpp|h|rs|prisma)$/i.test(p),
    (p: string) => /^(src|app|cmd|pkg|internal|core)\/.*\.(ts|tsx|js|java|go|py|cpp|cc|h|rs)$/i.test(p),
  ];

  const picked: string[] = [];
  for (const rule of priorityRules) {
    for (const p of paths) {
      if (picked.length >= 5) break;
      if (!picked.includes(p) && rule(p)) {
        picked.push(p);
      }
    }
  }
  return picked.length > 0 ? picked : paths.slice(0, 4);
}

/**
 * 通过标准 MCP 协议探索公开 GitHub 仓库：先列目录树，再按优先级读取最多 5 个核心源码文件
 */
export async function inspectGitHubRepoViaMcp(
  githubUrl: string
): Promise<RepoInspectionResult | null> {
  const parsed = parseGitHubRepoUrl(githubUrl);
  if (!parsed) return null;

  const mcpTraces: McpToolTrace[] = [];
  const { server, client } = await createGitHubMcpPair();

  try {
    const listed = await client.listTools();
    mcpTraces.push({
      tool: 'mcp:listTools',
      args: {},
      status: 'ok',
      durationMs: 1,
      summary: `已发现 ${listed.tools.length} 个标准 MCP 工具: ${listed.tools.map((t) => t.name).join(', ')}`,
    });

    const t0 = Date.now();
    const treeRes = await client.callTool({
      name: 'list_repo_tree',
      arguments: { owner: parsed.owner, repo: parsed.repo },
    });
    const treeText =
      (treeRes.content as Array<{ type: string; text?: string }>)?.[0]?.text || '{}';
    const treeInfo = JSON.parse(treeText) as {
      repoFullName: string;
      defaultBranch: string;
      description: string;
      languages: string[];
      treePaths: string[];
      channel?: string;
    };

    mcpTraces.push({
      tool: 'list_repo_tree',
      args: { owner: parsed.owner, repo: parsed.repo },
      status: 'ok',
      durationMs: Date.now() - t0,
      summary: `获取 ${treeInfo.repoFullName} (${treeInfo.defaultBranch}) 共 ${treeInfo.treePaths.length} 个文件（通道：${treeInfo.channel || 'api'}）`,
    });

    const keyPaths = pickKeySourceFiles(treeInfo.treePaths);
    const files: RepoFileSnippet[] = [];

    for (const filePath of keyPaths) {
      const tf0 = Date.now();
      try {
        const fileRes = await client.callTool({
          name: 'read_repo_file',
          arguments: {
            owner: parsed.owner,
            repo: parsed.repo,
            branch: treeInfo.defaultBranch,
            path: filePath,
          },
        });
        const fileText =
          (fileRes.content as Array<{ type: string; text?: string }>)?.[0]?.text || '{}';
        const snippet = JSON.parse(fileText) as RepoFileSnippet;
        files.push(snippet);
        mcpTraces.push({
          tool: 'read_repo_file',
          args: { path: filePath },
          status: 'ok',
          durationMs: Date.now() - tf0,
          summary: `已读取 ${filePath}（${snippet.size} 字节）`,
        });
      } catch (err) {
        mcpTraces.push({
          tool: 'read_repo_file',
          args: { path: filePath },
          status: 'fallback',
          durationMs: Date.now() - tf0,
          summary: `跳过 ${filePath}：${String(err).slice(0, 50)}`,
        });
      }
    }

    return {
      repoFullName: treeInfo.repoFullName,
      defaultBranch: treeInfo.defaultBranch,
      description: treeInfo.description,
      languages: treeInfo.languages,
      treePaths: treeInfo.treePaths,
      files,
      mcpTraces,
      source: files.length > 0 ? 'github-mcp-live' : 'github-mcp-fallback',
    };
  } catch (err) {
    mcpTraces.push({
      tool: 'list_repo_tree',
      args: { owner: parsed.owner, repo: parsed.repo },
      status: 'fallback',
      durationMs: 0,
      summary: `GitHub 访问受限（${String(err).slice(0, 60)}），已降级为基于简历分析`,
    });
    return {
      repoFullName: `${parsed.owner}/${parsed.repo}`,
      defaultBranch: 'main',
      description: '（当前网络暂时无法读取仓库内容，已自动降级结合简历生成考纲）',
      languages: [],
      treePaths: [],
      files: [],
      mcpTraces,
      source: 'github-mcp-fallback',
    };
  } finally {
    await client.close().catch(() => {});
    await server.close().catch(() => {});
  }
}
