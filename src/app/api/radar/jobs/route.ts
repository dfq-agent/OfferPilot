import { NextResponse } from 'next/server';
import snapshotData from '@/data/live-jobs-snapshot.json';
import { filterAndSortRadarJobs } from '@/lib/job-radar/filter';
import { runJobRadarSync } from '@/lib/job-radar/sync-engine';
import type { RadarJobItem, RadarPersona, RadarSnapshot } from '@/lib/job-radar/types';
import { checkIpRateLimit, extractClientIp } from '@/lib/rate-limit';

export const maxDuration = 60;

const STATIC_SNAPSHOT = snapshotData as unknown as RadarSnapshot;

let liveCache: { snapshot: RadarSnapshot; expiresAt: number } | null = null;

export async function GET(req: Request) {
  try {
    const { searchParams } = new URL(req.url);
    const liveRequested = searchParams.get('live') === '1';

    let activeSnapshot: RadarSnapshot =
      liveCache && liveCache.expiresAt > Date.now() ? liveCache.snapshot : STATIC_SNAPSHOT;
    let refreshedLive = false;
    let liveNotice = '';

    if (liveRequested) {
      const ip = extractClientIp(req);
      const rate = checkIpRateLimit(`radar-live:${ip}`, 3, 5 * 60_000);
      if (liveCache && liveCache.expiresAt > Date.now()) {
        activeSnapshot = liveCache.snapshot;
        liveNotice = '已命中近 30 分钟实时官网缓存，数据已是最新';
      } else if (!rate.allowed) {
        liveNotice = '刷新过于频繁，已返回当前最新快照（5 分钟后可再次实时拉取）';
      } else {
        try {
          const fresh = await runJobRadarSync({
            previousSnapshot: STATIC_SNAPSHOT,
            fastMode: true,
          });
          const mergedMap = new Map<string, RadarJobItem>();
          for (const j of STATIC_SNAPSHOT.jobs) mergedMap.set(j.id, j);
          for (const j of fresh.jobs) mergedMap.set(j.id, j);
          const mergedJobs = Array.from(mergedMap.values());
          const companies = new Set(mergedJobs.map((j) => j.company));

          const mergedSnapshot: RadarSnapshot = {
            ...fresh,
            totalJobs: mergedJobs.length,
            directJobCount: mergedJobs.filter((j) => j.linkKind === 'direct_job').length,
            filteredPortalCount: mergedJobs.filter((j) => j.linkKind === 'filtered_portal').length,
            newTodayCount: mergedJobs.filter((j) => j.isNewToday).length,
            aiAgentInternCount: mergedJobs.filter(
              (j) => j.recruitType === 'intern' && j.tracks.includes('ai-agent')
            ).length,
            appWorkflowInternCount: mergedJobs.filter(
              (j) =>
                j.recruitType === 'intern' &&
                j.tracks.includes('ai-agent') &&
                (j.roleFocus === 'app_workflow' || j.roleFocus === 'eval_data')
            ).length,
            androidCount: mergedJobs.filter((j) => j.tracks.includes('android')).length,
            companyCount: companies.size,
            jobs: mergedJobs,
          };

          liveCache = {
            snapshot: mergedSnapshot,
            expiresAt: Date.now() + 30 * 60_000,
          };
          activeSnapshot = mergedSnapshot;
          refreshedLive = true;
          liveNotice = `已实时直连字节/小米/腾讯/美团/快手/车企官网完成增量巡检（共 ${mergedJobs.length} 岗）`;
        } catch {
          liveNotice = '实时拉取超时，已回退展示今日自动同步快照';
        }
      }
    }

    const rawPersona = searchParams.get('persona') || 'ai-agent-beginner';
    const persona: RadarPersona =
      rawPersona === 'android-exp' || rawPersona === 'cs-all'
        ? rawPersona
        : 'ai-agent-beginner';

    const multiRaw = searchParams.get('techTags') || '';
    const singleRaw = searchParams.get('techTag') || '';
    const techTags = Array.from(
      new Set(
        [...multiRaw.split(','), singleRaw]
          .map((s) => s.trim())
          .filter(Boolean)
      )
    );
    const tagMode = searchParams.get('tagMode') === 'all' ? 'all' : 'any';

    const jobs = filterAndSortRadarJobs(activeSnapshot.jobs, {
      persona,
      recruitType: searchParams.get('recruitType') || 'all',
      linkKind: searchParams.get('linkKind') || 'all',
      onlyNewToday: searchParams.get('onlyNewToday') === '1',
      appFocusOnly: searchParams.get('appFocusOnly') === '1',
      excludeResearch: searchParams.get('excludeResearch') !== '0',
      excludeMasterPhd: searchParams.get('excludeMasterPhd') === '1',
      excludeInternExp: searchParams.get('excludeInternExp') === '1',
      topMobileOnly: searchParams.get('topMobileOnly') === '1',
      techTags,
      tagMode,
      city: searchParams.get('city') || '',
      company: searchParams.get('company') || '',
      q: searchParams.get('q') || '',
    });

    const limit = Math.min(Math.max(Number(searchParams.get('limit') || 60), 1), 200);

    return NextResponse.json({
      meta: {
        syncDate: activeSnapshot.syncDate,
        generatedAt: activeSnapshot.generatedAt,
        totalJobs: activeSnapshot.totalJobs,
        directJobCount: activeSnapshot.directJobCount,
        filteredPortalCount: activeSnapshot.filteredPortalCount,
        newTodayCount: activeSnapshot.newTodayCount,
        aiAgentInternCount: activeSnapshot.aiAgentInternCount,
        appWorkflowInternCount: activeSnapshot.appWorkflowInternCount,
        androidCount: activeSnapshot.androidCount,
        companyCount: activeSnapshot.companyCount,
        refreshedLive,
        liveNotice,
      },
      matchedTotal: jobs.length,
      jobs: jobs.slice(0, limit),
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : '加载每日岗位失败' },
      { status: 500 }
    );
  }
}
