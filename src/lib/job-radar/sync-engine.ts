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
  // 北京时间 UTC+8，避免凌晨出现跨日偏差
  const bj = new Date(date.getTime() + 8 * 60 * 60 * 1000);
  return bj.toISOString().slice(0, 10);
}

export async function runJobRadarSync(options?: {
  previousSnapshot?: RadarSnapshot | null;
  fastMode?: boolean;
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
      fetchMeituanCampusJobs(),
      fetchKuaishouCampusJobs(),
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
      // 合并城市
      const mergedCities = Array.from(new Set([...job.cities, ...existing.cities])).slice(0, 5);
      titleDeduped.set(sig, { ...job, cities: mergedCities });
    } else {
      const mergedCities = Array.from(new Set([...existing.cities, ...job.cities])).slice(0, 5);
      titleDeduped.set(sig, { ...existing, cities: mergedCities });
    }
  }

  const sortedJobs = Array.from(titleDeduped.values())
    .sort((a, b) => {
      if (a.isNewToday !== b.isNewToday) return a.isNewToday ? -1 : 1;
      if (a.relevanceScore !== b.relevanceScore) return b.relevanceScore - a.relevanceScore;
      return b.publishedAt.localeCompare(a.publishedAt);
    })
    .slice(0, 420);

  // 统计各适配器实际保留数量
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
  ];

  const companies = new Set(sortedJobs.map((j) => j.company));

  return {
    version: 1,
    generatedAt: now.toISOString(),
    syncDate,
    totalJobs: sortedJobs.length,
    directJobCount: sortedJobs.filter((j) => j.linkKind === 'direct_job').length,
    filteredPortalCount: sortedJobs.filter((j) => j.linkKind === 'filtered_portal').length,
    newTodayCount: sortedJobs.filter((j) => j.isNewToday).length,
    aiAgentInternCount: sortedJobs.filter(
      (j) => j.recruitType === 'intern' && j.tracks.includes('ai-agent')
    ).length,
    beginnerFriendlyCount: sortedJobs.filter((j) => j.beginnerFriendly).length,
    androidCount: sortedJobs.filter((j) => j.tracks.includes('android')).length,
    companyCount: companies.size,
    adapterStats: stats,
    jobs: sortedJobs,
  };
}
