import { prisma } from '@/lib/prisma';
import { chunkText } from '@/lib/rag/chunker';
import { INTERVIEW_KNOWLEDGE_CORPUS, type KnowledgeDoc } from '@/lib/rag/knowledge-corpus';

export const DEFAULT_EMBEDDING_DIM = 128;

export interface IndexedChunk {
  id: string;
  docKey: string;
  source: string;
  track: string;
  chunkIndex: number;
  content: string;
  embedding: number[];
  embeddingDim: number;
  embeddingMode: string;
}

export interface RagRetrievedChunk {
  id: string;
  docKey: string;
  source: string;
  track: string;
  content: string;
  vectorScore: number;
  bm25Score: number;
  rrfScore: number;
  matchedTerms: string[];
  embeddingDim: number;
  embeddingMode: string;
}

export interface HybridSearchOptions {
  topK?: number;
  track?: string;
  rrfK?: number;
}

/**
 * 中英文混合分词（支持英文技术词如 next.js / pgvector / rsc + 中文二元词组）
 */
export function tokenizeHybrid(text: string): string[] {
  const normalized = text.toLowerCase();
  const tokens: string[] = [];

  // 1. 英文与技术标识符
  const latinMatches = normalized.match(/[a-z0-9][a-z0-9._+-]*/g) || [];
  for (const word of latinMatches) {
    tokens.push(word);
    if (word.includes('.') || word.includes('-') || word.includes('_')) {
      for (const part of word.split(/[._-]+/)) {
        if (part.length >= 2) tokens.push(part);
      }
    }
  }

  // 2. 中文连续片段拆为单字 + 2-gram（兼顾召回率与语义短语匹配）
  const cjkRuns = normalized.match(/[\u4e00-\u9fff]+/g) || [];
  for (const run of cjkRuns) {
    if (run.length === 1) {
      tokens.push(run);
    } else {
      for (let i = 0; i < run.length; i++) {
        tokens.push(run[i]);
        if (i + 1 < run.length) {
          tokens.push(run.slice(i, i + 2));
        }
        if (i + 2 < run.length) {
          tokens.push(run.slice(i, i + 3));
        }
      }
    }
  }

  return tokens;
}

/**
 * FNV-1a 确定性 32 位哈希（零外部依赖，跨 Node/Edge/浏览器 100% 一致）
 */
function fnv1aHash(str: string, seed = 2166136261): number {
  let h = seed >>> 0;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619) >>> 0;
  }
  return h;
}

/**
 * 本地 128 维 L2 归一化特征哈希稠密向量（无 Embedding API Key 时毫秒级确定性降级）
 */
export function computeLocalDenseEmbedding(text: string, dim = DEFAULT_EMBEDDING_DIM): number[] {
  const vec = new Array<number>(dim).fill(0);
  const tokens = tokenizeHybrid(text);
  if (tokens.length === 0) return vec;

  for (const tok of tokens) {
    // 词组（2+ 字符）权重高于单字，增强语义短语区分度
    const weight = tok.length >= 3 ? 2.2 : tok.length === 2 ? 1.6 : 0.7;
    const idx = fnv1aHash(tok, 2166136261) % dim;
    const sign = (fnv1aHash(tok, 16777619) & 1) === 0 ? 1 : -1;
    vec[idx] += sign * weight;
  }

  let normSq = 0;
  for (let i = 0; i < dim; i++) normSq += vec[i] * vec[i];
  const norm = Math.sqrt(normSq);
  if (norm === 0) return vec;

  return vec.map((v) => Number((v / norm).toFixed(6)));
}

/**
 * 双模式向量化：配置 EMBEDDING_API_KEY 时优先调用标准 OpenAI-compatible /embeddings，否则自动降级本地 128 维稠密向量
 */
export async function embedText(
  text: string
): Promise<{ vector: number[]; dim: number; mode: string }> {
  const apiKey = process.env.EMBEDDING_API_KEY;
  const baseUrl = (process.env.EMBEDDING_BASE_URL || 'https://api.openai.com/v1').replace(/\/$/, '');
  const model = process.env.EMBEDDING_MODEL || 'text-embedding-3-small';

  if (apiKey) {
    try {
      const ctrl = new AbortController();
      const timer = setTimeout(() => ctrl.abort(), 5000);
      const res = await fetch(`${baseUrl}/embeddings`, {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          authorization: `Bearer ${apiKey}`,
        },
        body: JSON.stringify({ model, input: text.slice(0, 4000) }),
        signal: ctrl.signal,
      });
      clearTimeout(timer);
      if (res.ok) {
        const json = (await res.json()) as { data?: Array<{ embedding?: number[] }> };
        const emb = json.data?.[0]?.embedding;
        if (Array.isArray(emb) && emb.length > 0) {
          return { vector: emb, dim: emb.length, mode: `remote-api:${model}` };
        }
      }
    } catch {
      // 网络或密钥异常时自动降级本地稠密向量，保证检索不中断
    }
  }

  const vector = computeLocalDenseEmbedding(text, DEFAULT_EMBEDDING_DIM);
  return { vector, dim: vector.length, mode: 'local-hash-128' };
}

/**
 * 余弦相似度计算（支持任意维度向量，安全处理零向量与维度不一致）
 */
export function cosineSimilarity(a: number[], b: number[]): number {
  if (a.length === 0 || b.length === 0 || a.length !== b.length) return 0;
  let dot = 0;
  let normA = 0;
  let normB = 0;
  for (let i = 0; i < a.length; i++) {
    dot += a[i] * b[i];
    normA += a[i] * a[i];
    normB += b[i] * b[i];
  }
  if (normA === 0 || normB === 0) return 0;
  return dot / (Math.sqrt(normA) * Math.sqrt(normB));
}

/**
 * 核心 Hybrid RAG 混合检索：稠密向量余弦相似度 + BM25 词法评分 + RRF 倒数排名融合
 */
export function hybridSearchChunks(
  query: string,
  chunks: IndexedChunk[],
  queryEmbedding: number[],
  options: HybridSearchOptions = {}
): RagRetrievedChunk[] {
  const cleanQuery = query.trim();
  if (!cleanQuery || chunks.length === 0) return [];

  const topK = Math.max(1, Math.min(20, options.topK ?? 3));
  const rrfK = options.rrfK ?? 60;

  const candidates =
    options.track && options.track !== 'all'
      ? chunks.filter((c) => c.track === options.track)
      : chunks;
  if (candidates.length === 0) return [];

  // 1. 预处理 BM25 统计量
  const queryTokens = Array.from(new Set(tokenizeHybrid(cleanQuery)));
  const docTokenLists = candidates.map((c) => tokenizeHybrid(`${c.source} ${c.content}`));
  const avgDocLen =
    docTokenLists.reduce((sum, list) => sum + list.length, 0) / Math.max(1, docTokenLists.length);
  const N = candidates.length;

  const docFreq = new Map<string, number>();
  for (const tokens of docTokenLists) {
    const uniq = new Set(tokens);
    for (const t of uniq) {
      docFreq.set(t, (docFreq.get(t) || 0) + 1);
    }
  }

  const k1 = 1.5;
  const b = 0.75;

  const scored = candidates.map((chunk, idx) => {
    const docTokens = docTokenLists[idx];
    const tfMap = new Map<string, number>();
    for (const t of docTokens) tfMap.set(t, (tfMap.get(t) || 0) + 1);

    let bm25 = 0;
    const matchedTerms: string[] = [];
    for (const qt of queryTokens) {
      const tf = tfMap.get(qt) || 0;
      if (tf === 0) continue;
      if (qt.length >= 2) matchedTerms.push(qt);
      const df = docFreq.get(qt) || 0;
      const idf = Math.log(1 + (N - df + 0.5) / (df + 0.5));
      const denom = tf + k1 * (1 - b + (b * docTokens.length) / Math.max(1, avgDocLen));
      bm25 += idf * ((tf * (k1 + 1)) / denom);
    }

    const vecScore =
      chunk.embedding.length === queryEmbedding.length
        ? cosineSimilarity(queryEmbedding, chunk.embedding)
        : cosineSimilarity(computeLocalDenseEmbedding(cleanQuery, chunk.embedding.length), chunk.embedding);

    return {
      chunk,
      vectorScore: Number(Math.max(0, vecScore).toFixed(4)),
      bm25Score: Number(bm25.toFixed(4)),
      matchedTerms: matchedTerms.slice(0, 6),
    };
  });

  // 2. 分别按向量分和 BM25 分独立排名
  const byVector = [...scored].sort((a, b) => b.vectorScore - a.vectorScore);
  const byBm25 = [...scored].sort((a, b) => b.bm25Score - a.bm25Score);

  const vecRankMap = new Map<string, number>();
  const bm25RankMap = new Map<string, number>();
  byVector.forEach((item, i) => vecRankMap.set(item.chunk.docKey, i + 1));
  byBm25.forEach((item, i) => bm25RankMap.set(item.chunk.docKey, i + 1));

  // 3. RRF 倒数排名融合
  const fused = scored
    .map((item) => {
      const vRank = vecRankMap.get(item.chunk.docKey) ?? N;
      const bRank = bm25RankMap.get(item.chunk.docKey) ?? N;
      // 如果两条召回都完全无信号（bm25=0 且 vectorScore<=0.02），压低融合分防无关噪声
      const hasSignal = item.bm25Score > 0 || item.vectorScore > 0.04;
      const rrf = hasSignal ? 1 / (rrfK + vRank) + 1 / (rrfK + bRank) : 0;
      return {
        id: item.chunk.id,
        docKey: item.chunk.docKey,
        source: item.chunk.source,
        track: item.chunk.track,
        content: item.chunk.content,
        vectorScore: item.vectorScore,
        bm25Score: item.bm25Score,
        rrfScore: Number(rrf.toFixed(5)),
        matchedTerms: item.matchedTerms,
        embeddingDim: item.chunk.embeddingDim,
        embeddingMode: item.chunk.embeddingMode,
      };
    })
    .filter((item) => item.rrfScore > 0)
    .sort((a, b) => b.rrfScore - a.rrfScore || b.vectorScore - a.vectorScore);

  return fused.slice(0, topK);
}

/**
 * 构建内存版默认索引（供冷启动兜底与离线单测使用）
 */
export function buildInMemoryKnowledgeIndex(corpus: KnowledgeDoc[] = INTERVIEW_KNOWLEDGE_CORPUS): IndexedChunk[] {
  const indexed: IndexedChunk[] = [];
  for (const doc of corpus) {
    const pieces = chunkText(doc.content, { chunkSize: 220, overlap: 40 });
    for (const p of pieces) {
      const docKey = `${doc.id}#c${p.chunkIndex}`;
      const emb = computeLocalDenseEmbedding(`${doc.source} ${p.content}`, DEFAULT_EMBEDDING_DIM);
      indexed.push({
        id: docKey,
        docKey,
        source: doc.source,
        track: doc.track,
        chunkIndex: p.chunkIndex,
        content: p.content,
        embedding: emb,
        embeddingDim: emb.length,
        embeddingMode: 'local-hash-128',
      });
    }
  }
  return indexed;
}

/**
 * 将工程面试知识库幂等写入 Prisma KnowledgeChunk 向量表（支持 SQLite & Neon PostgreSQL）
 */
export async function seedKnowledgeChunksToDb(
  dbClient: Pick<typeof prisma, 'knowledgeChunk'> = prisma,
  corpus: KnowledgeDoc[] = INTERVIEW_KNOWLEDGE_CORPUS
): Promise<number> {
  const rows = buildInMemoryKnowledgeIndex(corpus);
  for (const row of rows) {
    await dbClient.knowledgeChunk.upsert({
      where: { docKey: row.docKey },
      update: {
        source: row.source,
        track: row.track,
        chunkIndex: row.chunkIndex,
        content: row.content,
        embeddingJson: JSON.stringify(row.embedding),
        embeddingDim: row.embeddingDim,
        embeddingMode: row.embeddingMode,
        tokensEstimate: Math.ceil(row.content.length * 1.1),
      },
      create: {
        docKey: row.docKey,
        source: row.source,
        track: row.track,
        chunkIndex: row.chunkIndex,
        content: row.content,
        embeddingJson: JSON.stringify(row.embedding),
        embeddingDim: row.embeddingDim,
        embeddingMode: row.embeddingMode,
        tokensEstimate: Math.ceil(row.content.length * 1.1),
      },
    });
  }
  return rows.length;
}

let cachedMemoryIndex: IndexedChunk[] | null = null;

/**
 * 对外主入口：从 Prisma KnowledgeChunk 表读取向量索引并执行 Hybrid RAG（Vector + BM25 + RRF）召回
 */
export async function searchKnowledgeBase(
  query: string,
  options: HybridSearchOptions = {}
): Promise<{
  hits: RagRetrievedChunk[];
  totalChunksIndexed: number;
  storageSource: 'prisma-db' | 'memory-fallback';
  latencyMs: number;
}> {
  const started = Date.now();
  const { vector: queryEmbedding } = await embedText(query);

  let chunks: IndexedChunk[] = [];
  let storageSource: 'prisma-db' | 'memory-fallback' = 'prisma-db';

  try {
    let dbRows = await prisma.knowledgeChunk.findMany({
      where: options.track && options.track !== 'all' ? { track: options.track } : undefined,
      orderBy: { docKey: 'asc' },
    });

    if (dbRows.length === 0 && (!options.track || options.track === 'all')) {
      await seedKnowledgeChunksToDb(prisma);
      dbRows = await prisma.knowledgeChunk.findMany({ orderBy: { docKey: 'asc' } });
    }

    if (dbRows.length > 0) {
      chunks = dbRows.map((r) => ({
        id: r.id,
        docKey: r.docKey,
        source: r.source,
        track: r.track,
        chunkIndex: r.chunkIndex,
        content: r.content,
        embedding: JSON.parse(r.embeddingJson) as number[],
        embeddingDim: r.embeddingDim,
        embeddingMode: r.embeddingMode,
      }));
    } else {
      storageSource = 'memory-fallback';
      if (!cachedMemoryIndex) cachedMemoryIndex = buildInMemoryKnowledgeIndex();
      chunks = cachedMemoryIndex;
    }
  } catch {
    storageSource = 'memory-fallback';
    if (!cachedMemoryIndex) cachedMemoryIndex = buildInMemoryKnowledgeIndex();
    chunks = cachedMemoryIndex;
  }

  const hits = hybridSearchChunks(query, chunks, queryEmbedding, options);
  return {
    hits,
    totalChunksIndexed: chunks.length,
    storageSource,
    latencyMs: Math.max(1, Date.now() - started),
  };
}
