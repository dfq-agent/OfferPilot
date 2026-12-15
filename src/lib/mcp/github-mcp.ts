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

async function fetchJsonWithTimeout<T>(url: string, timeoutMs = 8000): Promise<T> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      headers: {
        Accept: 'application/vnd.github+json',
        'User-Agent': 'OfferPilot-MCP-Client/1.0',
      },
      signal: controller.signal,
    });
    if (!res.ok) {
      throw new Error(`GitHub HTTP ${res.status}`);
    }
    return (await res.json()) as T;
  } finally {
    clearTimeout(timer);
  }
}

async function fetchTextWithTimeout(url: string, timeoutMs = 8000): Promise<string> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      headers: { 'User-Agent': 'OfferPilot-MCP-Client/1.0' },
      signal: controller.signal,
    });
    if (!res.ok) {
      throw new Error(`Raw HTTP ${res.status}`);
    }
    return await res.text();
  } finally {
    clearTimeout(timer);
  }
}

/**
 * 构建符合 Model Context Protocol (MCP) 规范的 GitHub 源码工具服务端 + 客户端
 * 暴露两个标准工具：list_repo_tree / read_repo_file
 */
async function createGitHubMcpPair() {
  const server = new Server(
    { name: 'offerpilot-github-mcp', version: '1.0.0' },
    { capabilities: { tools: {} } }
  );

  server.setRequestHandler(ListToolsRequestSchema, async () => ({
    tools: [
      {
        name: 'list_repo_tree',
        description: '列出指定公开 GitHub 仓库的默认分支、简介与源码文件目录树',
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
        description: '读取指定公开 GitHub 仓库中某个源码文件的内容（截断至安全长度）',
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
              description: meta.description || '无仓库简介',
              languages: meta.language ? [meta.language] : [],
              treePaths: paths,
            }),
          },
        ],
      };
    }

    if (name === 'read_repo_file') {
      const branch = String(args.branch || 'main');
      const filePath = String(args.path || '');
      const rawUrl = `https://raw.githubusercontent.com/${owner}/${repo}/${branch}/${filePath}`;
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
    { name: 'offerpilot-agent-host', version: '1.0.0' },
    { capabilities: {} }
  );
  await client.connect(clientTransport);

  return { server, client };
}

function pickKeySourceFiles(paths: string[]): string[] {
  const priorityRules = [
    (p: string) => /^package\.json$/i.test(p),
    (p: string) => /^readme\.md$/i.test(p),
    (p: string) => /(src\/app\/api|src\/lib|src\/server|app\/api).*\.(ts|tsx|js)$/i.test(p),
    (p: string) => /^(src|app)\/.*\.(ts|tsx|js|py)$/i.test(p),
  ];

  const picked: string[] = [];
  for (const rule of priorityRules) {
    for (const p of paths) {
      if (picked.length >= 4) break;
      if (!picked.includes(p) && rule(p)) {
        picked.push(p);
      }
    }
  }
  return picked.length > 0 ? picked : paths.slice(0, 3);
}

/**
 * 通过标准 MCP 协议探索公开 GitHub 仓库：先列目录树，再按优先级读取最多 4 个核心源码文件
 */
export async function inspectGitHubRepoViaMcp(
  githubUrl: string
): Promise<RepoInspectionResult | null> {
  const parsed = parseGitHubRepoUrl(githubUrl);
  if (!parsed) return null;

  const mcpTraces: McpToolTrace[] = [];
  const { server, client } = await createGitHubMcpPair();

  try {
    // 1. MCP 工具发现（验证标准协议握手）
    const listed = await client.listTools();
    mcpTraces.push({
      tool: 'mcp:listTools',
      args: {},
      status: 'ok',
      durationMs: 1,
      summary: `已发现 ${listed.tools.length} 个标准 MCP 工具: ${listed.tools.map((t) => t.name).join(', ')}`,
    });

    // 2. 调用 list_repo_tree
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
    };

    mcpTraces.push({
      tool: 'list_repo_tree',
      args: { owner: parsed.owner, repo: parsed.repo },
      status: 'ok',
      durationMs: Date.now() - t0,
      summary: `获取 ${treeInfo.repoFullName} (${treeInfo.defaultBranch}) 共 ${treeInfo.treePaths.length} 个源码文件`,
    });

    // 3. 按优先级调用 read_repo_file 读取核心文件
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
          summary: `读取 ${filePath} 跳过：${String(err).slice(0, 60)}`,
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
      source: 'github-mcp-live',
    };
  } catch (err) {
    // 网络受限或 GitHub API 限流时优雅降级，不阻塞主流程
    mcpTraces.push({
      tool: 'list_repo_tree',
      args: { owner: parsed.owner, repo: parsed.repo },
      status: 'fallback',
      durationMs: 0,
      summary: `GitHub 网络访问受限（${String(err).slice(0, 60)}），已降级为基于简历与仓库名推断`,
    });
    return {
      repoFullName: `${parsed.owner}/${parsed.repo}`,
      defaultBranch: 'main',
      description: '（当前网络无法直连 GitHub API，已自动记录 MCP 降级轨迹并结合简历信息生成考纲）',
      languages: ['TypeScript'],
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
