import fs from 'node:fs';
import path from 'node:path';
import { runJobRadarSync } from '../src/lib/job-radar/sync-engine';
import type { RadarSnapshot } from '../src/lib/job-radar/types';

async function main() {
  const root = process.cwd();
  const outPath = path.join(root, 'src', 'data', 'live-jobs-snapshot.json');

  let previousSnapshot: RadarSnapshot | null = null;
  if (fs.existsSync(outPath)) {
    try {
      previousSnapshot = JSON.parse(fs.readFileSync(outPath, 'utf8')) as RadarSnapshot;
    } catch {
      previousSnapshot = null;
    }
  }

  console.log('🚀 开始巡检官方 ATS 校招/实习单岗直投接口...');
  const snapshot = await runJobRadarSync({ previousSnapshot });

  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  fs.writeFileSync(outPath, `${JSON.stringify(snapshot, null, 2)}\n`, 'utf8');

  console.log('\n📊 同步完成汇总：');
  console.log(`  - 同步日期 (北京时间): ${snapshot.syncDate}`);
  console.log(`  - 总有效 CS 岗位数:    ${snapshot.totalJobs}`);
  console.log(`  - 🎯 单岗直投官网数:   ${snapshot.directJobCount}`);
  console.log(`  - 🔎 定向筛选直达数:   ${snapshot.filteredPortalCount}`);
  console.log(`  - 🆕 今日新增岗位:     ${snapshot.newTodayCount}`);
  console.log(`  - 🤖 AI / Agent 实习:  ${snapshot.aiAgentInternCount}（其中应用/工作流/评测方向 ${snapshot.appWorkflowInternCount}）`);
  console.log(`  - 📱 Android 27届/实习: ${snapshot.androidCount}`);
  console.log(`  - 🏢 覆盖企业数:       ${snapshot.companyCount}`);

  console.log('\n🔌 各适配器状态：');
  for (const s of snapshot.adapterStats) {
    console.log(
      `  ${s.ok ? '✅' : '⚠️'} ${s.source.padEnd(26)} fetched=${s.fetchedCount} (${s.durationMs}ms)${s.error ? ` err=${s.error}` : ''}`
    );
  }

  if (snapshot.directJobCount < 30) {
    console.error('\n❌ 告警：单岗直投数量过少，请检查网络或上游接口！');
    process.exit(1);
  }

  console.log(`\n✅ 已写入快照：${outPath}`);
}

main().catch((err) => {
  console.error('❌ 同步脚本异常：', err);
  process.exit(1);
});
