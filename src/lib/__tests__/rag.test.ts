import { describe, expect, it } from 'vitest';
import { chunkText, estimateTokens } from '@/lib/rag/chunker';
import {
  buildInMemoryKnowledgeIndex,
  computeLocalDenseEmbedding,
  cosineSimilarity,
  DEFAULT_EMBEDDING_DIM,
  hybridSearchChunks,
} from '@/lib/rag/vector-store';

describe('Hybrid RAG 文档切分、向量相似度与 RRF 混合召回测试', () => {
  it('chunkText 应按语义边界切分长文本并保留 overlap 上下文', () => {
    const longText =
      '第一句介绍 Next.js App Router 的服务端组件原理与数据获取方式。'.repeat(6) +
      '第二段说明 PostgreSQL pgvector 向量索引和 BM25 RRF 混合召回架构。'.repeat(6);
    const chunks = chunkText(longText, { chunkSize: 160, overlap: 30 });
    expect(chunks.length).toBeGreaterThan(2);
    expect(chunks[0].chunkIndex).toBe(0);
    expect(chunks[0].tokensEstimate).toBeGreaterThan(0);
    // 相邻切片之间应存在交叠片段（overlap > 0）
    const tailOfFirst = chunks[0].content.slice(-15);
    expect(chunks[1].content).toContain(tailOfFirst.slice(0, 8));
  });

  it('chunkText 处理空白文本返回空数组且 estimateTokens 恒为正整数', () => {
    expect(chunkText('   \n\t  ')).toEqual([]);
    expect(estimateTokens('Next.js 15 与 RAG 向量检索')).toBeGreaterThan(5);
  });

  it('computeLocalDenseEmbedding 应产出 L2 归一化 128 维稠密向量且余弦相似度语义合理', () => {
    const v1 = computeLocalDenseEmbedding('Next.js App Router React Server Components Prisma');
    const v2 = computeLocalDenseEmbedding('Next.js 服务端组件 RSC 与数据库查询');
    const v3 = computeLocalDenseEmbedding('Web Worker 2000ms terminate 强杀死循环');

    expect(v1.length).toBe(DEFAULT_EMBEDDING_DIM);
    const norm = Math.sqrt(v1.reduce((acc, x) => acc + x * x, 0));
    expect(norm).toBeCloseTo(1, 3);

    expect(cosineSimilarity(v1, v1)).toBeCloseTo(1, 4);
    expect(cosineSimilarity(v1, v2)).toBeGreaterThan(cosineSimilarity(v1, v3));
    expect(cosineSimilarity([], v1)).toBe(0);
  });

  it('hybridSearchChunks 应对高频前后端与 AI 面试查询精准召回对应知识切片', () => {
    const index = buildInMemoryKnowledgeIndex();
    expect(index.length).toBeGreaterThanOrEqual(12);

    const rscQuery = 'Next.js App Router 服务端组件 RSC 与 use client 边界';
    const rscHits = hybridSearchChunks(rscQuery, index, computeLocalDenseEmbedding(rscQuery), {
      topK: 3,
    });
    expect(rscHits.length).toBeGreaterThan(0);
    expect(rscHits[0].docKey).toContain('nextjs-rsc-01');
    expect(rscHits[0].rrfScore).toBeGreaterThan(0);

    const ragQuery = 'RAG 混合检索 向量数据库 pgvector BM25 RRF 融合排序';
    const ragHits = hybridSearchChunks(ragQuery, index, computeLocalDenseEmbedding(ragQuery), {
      topK: 3,
    });
    expect(ragHits.length).toBeGreaterThan(0);
    expect(ragHits[0].docKey).toContain('rag-hybrid-vector-07');

    const idorQuery = 'HTTP-Only 签名 Cookie 如何防御 IDOR 越权与 CSRF';
    const idorHits = hybridSearchChunks(idorQuery, index, computeLocalDenseEmbedding(idorQuery), {
      topK: 2,
      track: 'security',
    });
    expect(idorHits.length).toBeGreaterThan(0);
    expect(idorHits.every((h) => h.track === 'security')).toBe(true);
    expect(idorHits[0].docKey).toContain('security-idor-ratelimit-09');
  });

  it('hybridSearchChunks 空查询应安全返回空数组', () => {
    const index = buildInMemoryKnowledgeIndex();
    expect(hybridSearchChunks('   ', index, computeLocalDenseEmbedding(''))).toEqual([]);
  });
});
