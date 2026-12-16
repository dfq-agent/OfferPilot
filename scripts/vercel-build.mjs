import { execSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const root = process.cwd();
const schemaPath = path.join(root, 'prisma', 'schema.prisma');

const dbUrl =
  process.env.DATABASE_URL?.trim() ||
  process.env.POSTGRES_PRISMA_URL?.trim() ||
  process.env.POSTGRES_URL?.trim() ||
  '';

const directUrl =
  process.env.DATABASE_URL_UNPOOLED?.trim() ||
  process.env.DIRECT_URL?.trim() ||
  process.env.POSTGRES_URL_NON_POOLING?.trim() ||
  dbUrl;

const isPostgres = /^postgres(ql)?:\/\//i.test(dbUrl);

function run(cmd, extraEnv = {}) {
  console.log(`\n> ${cmd}`);
  execSync(cmd, {
    stdio: 'inherit',
    env: {
      ...process.env,
      ...extraEnv,
    },
  });
}

if (process.env.VERCEL && !isPostgres) {
  console.error(
    '\n❌ 检测到正在 Vercel 云端构建，但未配置 PostgreSQL 数据库连接串（DATABASE_URL）。\n' +
      '请在 Vercel 项目中点击 Storage → Connect Neon Postgres（或添加 Supabase PostgreSQL 的 DATABASE_URL 环境变量）后重新触发部署。\n'
  );
  process.exit(1);
}

if (isPostgres) {
  console.log('🐘 检测到云端 PostgreSQL，自动切换 Prisma schema provider 为 postgresql...');
  const rawSchema = fs.readFileSync(schemaPath, 'utf8');
  const pgSchema = rawSchema.replace(/provider\s*=\s*"sqlite"/, 'provider = "postgresql"');
  fs.writeFileSync(schemaPath, pgSchema, 'utf8');

  run('npx prisma generate', { DATABASE_URL: dbUrl });
  console.log('📦 正在自动同步表结构到云端 PostgreSQL...');
  run('npx prisma db push --skip-generate', { DATABASE_URL: directUrl });
  console.log('🌱 正在自动写入 Demo 账号与 15 道手撕代码题库...');
  run('npx tsx prisma/seed.ts', { DATABASE_URL: directUrl });
} else {
  console.log('💾 本地 SQLite 构建模式，保留 sqlite 配置...');
  run('npx prisma generate');
}

console.log('🚀 正在执行 Next.js 生产构建...');
run('npx next build', dbUrl ? { DATABASE_URL: dbUrl } : {});
