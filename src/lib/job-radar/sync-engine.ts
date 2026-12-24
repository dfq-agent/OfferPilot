import { fetchAllFeishuJobs } from './adapters/feishu';
import {
  fetchAllBeisenJobs,
  fetchKuaishouCampusJobs,
  fetchMeituanCampusJobs,
  fetchTencentJoinJobs,
} from './adapters/bigtech';
import {
  fetchOpenAssessmentHints,
  getCuratedFilteredPortals,
} from './adapters/curated-supplement';
import { classifyRawJob } from './classifier';
import type { AdapterSyncStat, RadarJobItem, RadarSnapshot, RawFetchedJob } from './types';

function getBeijingDateString(date = new Date()): string {
  const bj = new Date(date.getTime() + 8 * 60 * 60 * 1000);
  return bj.toISOString().slice(0, 10);
}

/**
 * 同步期自动死链守卫：
 * 拦截返回 404/500/502 或重定向到 `/404` 或页面正文含 `Internal server error` / `Bad Gateway` 的失效链接，
 * 避免用户点击「去官网直投」后看到报错页。
 */
export async function checkSingleUrlAlive(url: string): Promise<boolean> {
  try {
    const res = await fetch(url, {
      method: 'GET',
      redirect: 'follow',
      signal: AbortSignal.timeout(7000),
      headers: {
        'user-agent':
          'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36',
      },
    });
    if (res.status >= 400) return false;
    if (/\/404(\?|$|\/)/i.test(res.url)) return false;
    const head = (await res.text()).slice(0, 1600);
    if (/(500\s*-\s*Internal server error|502 Bad Gateway|404 Not Found|当前页面不存在)/i.test(head)) {
      return false;
    }
    return true;
  } catch {
    return false;
  }
}

async function pruneBrokenLinks(jobs: RadarJobItem[]): Promise<{
  healthyJobs: RadarJobItem[];
  droppedCount: number;
  brokenHosts: string[];
}> {
  // 1. 全量体检每一条 filtered_portal 定向直达链接
  const portalUrls = Array.from(
    new Set(jobs.filter((j) => j.linkKind === 'filtered_portal').map((j) => j.directApplyUrl))
  );
  const deadPortalUrls = new Set<string>();
  await Promise.all(
    portalUrls.map(async (u) => {
      const ok = await checkSingleUrlAlive(u);
      if (!ok) deadPortalUrls.add(u);
    })
  );

  // 2. 按域名对每个 ATS 单岗直投源抽检首条样本（防止某个 ATS 模板改版导致整站 500/404）
  const sampleByHost = new Map<string, string>();
  for (const j of jobs) {
    if (j.linkKind !== 'direct_job') continue;
    try {
      const host = new URL(j.directApplyUrl).host;
      if (!sampleByHost.has(host)) {
        sampleByHost.set(host, j.directApplyUrl);
      }
    } catch {
      // ignore
    }
  }

  const deadHosts = new Set<string>();
  await Promise.all(
    Array.from(sampleByHost.entries()).map(async ([host, sampleUrl]) => {
      const ok = await checkSingleUrlAlive(sampleUrl);
      if (!ok) deadHosts.add(host);
    })
  );

  const healthyJobs = jobs.filter((j) => {
    if (j.linkKind === 'filtered_portal' && deadPortalUrls.has(j.directApplyUrl)) {
      return false;
    }
    if (j.linkKind === 'direct_job') {
      try {
        const host = new URL(j.directApplyUrl).host;
        if (deadHosts.has(host)) return false;
      } catch {
        return false;
      }
    }
    return true;
  });

  return {
    healthyJobs,
    droppedCount: jobs.length - healthyJobs.length,
    brokenHosts: Array.from(deadHosts),
  };
}

/**
 * 平衡截断：确保 AI 新手友好实习、Android 27 届/实习、及其他高质量 CS 研发岗都不会被单一赛道挤占，
 * 控制总库容在 900 岗以内，兼顾覆盖广度与秒开性能。
 */
export function selectBalancedJobs(jobs: RadarJobItem[], maxTotal = 900): RadarJobItem[] {
  if (jobs.length <= maxTotal) return jobs;

  const picked = new Map<string, RadarJobItem>();
  const addBucket = (list: RadarJobItem[], cap: number) => {
    let added = 0;
    for (const j of list) {
      if (picked.size >= maxTotal || added >= cap) break;
      if (!picked.has(j.id)) {
        picked.set(j.id, j);
        added++;
      }
    }
  };

  // 优先级 1：AI 应用 / 工作流 / 评测实习（最多预留 320）
  addBucket(
    jobs.filter(
      (j) =>
        j.recruitType === 'intern' &&
        (j.roleFocus === 'app_workflow' || j.roleFocus === 'eval_data')
    ),
    320
  );
  // 优先级 2：Android 实习与 27 届校招（最多预留 280）
  addBucket(
    jobs.filter((j) => j.tracks.includes('android')),
    280
  );
  // 优先级 3：其余 AI Agent 岗（最多预留 160）
  addBucket(
    jobs.filter((j) => j.tracks.includes('ai-agent')),
    160
  );
  // 优先级 4：其余计算机研发岗补满至 maxTotal
  addBucket(jobs, maxTotal);

  return Array.from(picked.values()).sort((a, b) => {
    if (a.isNewToday !== b.isNewToday) return a.isNewToday ? -1 : 1;
    if (a.relevanceScore !== b.relevanceScore) return b.relevanceScore - a.relevanceScore;
    return b.publishedAt.localeCompare(a.publishedAt);
  });
}

export async function runJobRadarSync(options?: {
  previousSnapshot?: RadarSnapshot | null;
  fastMode?: boolean;
  verifyLinks?: boolean;
}): Promise<RadarSnapshot> {
  const now = new Date();
  const syncDate = getBeijingDateString(now);

  const prevFirstSeenMap = new Map<string, string>();
  if (options?.previousSnapshot?.jobs) {
    for (const j of options.previousSnapshot.jobs) {
      prevFirstSeenMap.set(j.id, j.firstSeenDate || options.previousSnapshot.syncDate || syncDate);
    }
  }

  const [feishuRes, tencentRes, meituanRes, kuaishouRes, beisenRes, assessmentRes] =
    await Promise.all([
      fetchAllFeishuJobs({ fastMode: options?.fastMode }),
      fetchTencentJoinJobs(),
      fetchMeituanCampusJobs({ fastMode: options?.fastMode }),
      fetchKuaishouCampusJobs({ fastMode: options?.fastMode }),
      options?.fastMode
        ? Promise.resolve({ jobs: [] as RawFetchedJob[], stats: [] as AdapterSyncStat[] })
        : fetchAllBeisenJobs(),
      options?.fastMode
        ? Promise.resolve({
            map: new Map<string, { noWrittenTest: boolean; hint: string }>(),
            stat: {
              source: '27届开源笔试测评台账',
              ok: true,
              fetchedCount: 0,
              keptCount: 0,
              durationMs: 0,
            } as AdapterSyncStat,
          })
        : fetchOpenAssessmentHints(),
    ]);

  const curatedRaw = getCuratedFilteredPortals();

  const allRaw: RawFetchedJob[] = [
    ...feishuRes.jobs,
    ...tencentRes.jobs,
    ...meituanRes.jobs,
    ...kuaishouRes.jobs,
    ...beisenRes.jobs,
    ...curatedRaw,
  ];

  const dedupedMap = new Map<string, RadarJobItem>();
  for (const raw of allRaw) {
    const classified = classifyRawJob(raw, syncDate, prevFirstSeenMap, assessmentRes.map);
    if (!classified) continue;

    const existing = dedupedMap.get(classified.id);
    if (!existing || classified.jdFull.length > existing.jdFull.length) {
      dedupedMap.set(classified.id, classified);
    }
  }

  // 同公司 + 同标题去重（优先保留单岗直投 & JD 更完整的一条）
  const titleDeduped = new Map<string, RadarJobItem>();
  for (const job of dedupedMap.values()) {
    const sig = `${job.company}::${job.title.toLowerCase().replace(/\s+/g, '')}::${job.recruitType}`;
    const existing = titleDeduped.get(sig);
    if (!existing) {
      titleDeduped.set(sig, job);
    } else if (
      (job.linkKind === 'direct_job' && existing.linkKind !== 'direct_job') ||
      (job.linkKind === existing.linkKind && job.jdFull.length > existing.jdFull.length)
    ) {
      const mergedCities = Array.from(new Set([...job.cities, ...existing.cities])).slice(0, 5);
      titleDeduped.set(sig, { ...job, cities: mergedCities });
    } else {
      const mergedCities = Array.from(new Set([...existing.cities, ...job.cities])).slice(0, 5);
      titleDeduped.set(sig, { ...existing, cities: mergedCities });
    }
  }

  let candidateJobs = Array.from(titleDeduped.values()).sort((a, b) => {
    if (a.isNewToday !== b.isNewToday) return a.isNewToday ? -1 : 1;
    if (a.relevanceScore !== b.relevanceScore) return b.relevanceScore - a.relevanceScore;
    return b.publishedAt.localeCompare(a.publishedAt);
  });

  // 全量同步模式默认开启死链守卫，自动过滤 404/500/502
  let healthStat: AdapterSyncStat | null = null;
  if (options?.verifyLinks ?? !options?.fastMode) {
    const started = Date.now();
    const { healthyJobs, droppedCount, brokenHosts } = await pruneBrokenLinks(candidateJobs);
    candidateJobs = healthyJobs;
    healthStat = {
      source: '自动死链健康守卫',
      ok: true,
      fetchedCount: healthyJobs.length + droppedCount,
      keptCount: healthyJobs.length,
      durationMs: Date.now() - started,
      ...(droppedCount > 0
        ? {
            error: `已自动拦截 ${droppedCount} 条失效链接${brokenHosts.length ? ` (${brokenHosts.join(',')})` : ''}`,
          }
        : {}),
    };
  }

  const sortedJobs = selectBalancedJobs(candidateJobs, 900);

  const stats: AdapterSyncStat[] = [
    ...feishuRes.stats,
    tencentRes.stat,
    meituanRes.stat,
    kuaishouRes.stat,
    ...beisenRes.stats,
    {
      source: '定向高价值校招直达库',
      ok: true,
      fetchedCount: curatedRaw.length,
      keptCount: sortedJobs.filter((j) => j.linkKind === 'filtered_portal').length,
      durationMs: 1,
    },
    ...(assessmentRes.stat.fetchedCount > 0 ? [assessmentRes.stat] : []),
    ...(healthStat ? [healthStat] : []),
  ];

  const companies = new Set(sortedJobs.map((j) => j.company));

  return {
    version: 3,
    generatedAt: now.toISOString(),
    syncDate,
    totalJobs: sortedJobs.length,
    directJobCount: sortedJobs.filter((j) => j.linkKind === 'direct_job').length,
    filteredPortalCount: sortedJobs.filter((j) => j.linkKind === 'filtered_portal').length,
    newTodayCount: sortedJobs.filter((j) => j.isNewToday).length,
    aiAgentInternCount: sortedJobs.filter(
      (j) => j.recruitType === 'intern' && j.tracks.includes('ai-agent')
    ).length,
    appWorkflowInternCount: sortedJobs.filter(
      (j) =>
        j.recruitType === 'intern' &&
        j.tracks.includes('ai-agent') &&
        (j.roleFocus === 'app_workflow' || j.roleFocus === 'eval_data')
    ).length,
    androidCount: sortedJobs.filter((j) => j.tracks.includes('android')).length,
    companyCount: companies.size,
    adapterStats: stats,
    jobs: sortedJobs,
  };
}
