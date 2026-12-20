import { PrismaClient } from '@prisma/client';
import bcrypt from 'bcryptjs';
import { CODING_PROBLEMS } from '../src/data/problems';
import { seedKnowledgeChunksToDb } from '../src/lib/rag/vector-store';

const prisma = new PrismaClient();

async function main() {
  console.log('🌱 正在初始化 OfferPilot 数据库种子数据...');

  // 1. 创建内置免注册一键体验账号（Demo）
  const demoPasswordHash = await bcrypt.hash('offerpilot-demo-2026', 10);
  await prisma.user.upsert({
    where: { email: 'demo@offerpilot.dev' },
    update: { name: '春招体验同学（Demo）' },
    create: {
      email: 'demo@offerpilot.dev',
      name: '春招体验同学（Demo）',
      passwordHash: demoPasswordHash,
      role: 'demo',
    },
  });

  // 2. 写入 15 道春招高频 JS/TS 手撕代码题与隐藏测试集
  for (const p of CODING_PROBLEMS) {
    await prisma.codeProblem.upsert({
      where: { slug: p.slug },
      update: {
        title: p.title,
        category: p.category,
        difficulty: p.difficulty,
        description: p.description,
        functionName: p.functionName,
        starterCode: p.starterCode,
        referenceSolution: p.referenceSolution,
        publicTestsJson: JSON.stringify(p.publicTests),
        hiddenTestsJson: JSON.stringify(p.hiddenTests),
        hintsJson: JSON.stringify(p.hints),
        expectedComplexity: p.expectedComplexity,
        tagsJson: JSON.stringify(p.tags),
      },
      create: {
        slug: p.slug,
        title: p.title,
        category: p.category,
        difficulty: p.difficulty,
        description: p.description,
        functionName: p.functionName,
        starterCode: p.starterCode,
        referenceSolution: p.referenceSolution,
        publicTestsJson: JSON.stringify(p.publicTests),
        hiddenTestsJson: JSON.stringify(p.hiddenTests),
        hintsJson: JSON.stringify(p.hints),
        expectedComplexity: p.expectedComplexity,
        tagsJson: JSON.stringify(p.tags),
      },
    });
  }

  // 3. 写入 Hybrid RAG 面试知识库向量切片（Chunking + 128 维 L2 归一化向量）
  const chunkCount = await seedKnowledgeChunksToDb(prisma);

  console.log(
    `✅ 初始化完成：已写入 Demo 账号、${CODING_PROBLEMS.length} 道手撕题库与 ${chunkCount} 条 RAG 向量知识切片！`
  );
}

main()
  .catch((err) => {
    console.error('❌ Seed 失败:', err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
