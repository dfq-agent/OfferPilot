import { NextResponse } from 'next/server';
import snapshotData from '@/data/live-jobs-snapshot.json';
import { runJobRadarSync } from '@/lib/job-radar/sync-engine';
import type { RadarJobItem, RadarPersona, RadarSnapshot } from '@/lib/job-radar/types';
import { checkIpRateLimit, extractClientIp } from '@/lib/rate-limit';

export const maxDuration = 60;

const STATIC_SNAPSHOT = snapshotData as unknown as RadarSnapshot;

let liveCache: { snapshot: RadarSnapshot; expiresAt: number } | null = null;

function filterAndSortJobs(
  jobs: RadarJobItem[],
  params: {
    persona: RadarPersona;
    recruitType: string;
    linkKind: string;
    onlyNewToday: boolean;
    beginnerOnly: boolean;
    hideResearch: boolean;
    noWrittenTestOnly: boolean;
    techTag: string;
    city: string;
    company: string;
    q: string;
  }
): RadarJobItem[] {
  const qLower = params.q.trim().toLowerCase();
  const cityLower = params.city.trim().toLowerCase();
  const companyLower = params.company.trim().toLowerCase();

  const filtered = jobs.filter((job) => {
    // 1. 双核心画像过滤
    if (params.persona === 'ai-agent-beginner') {
      const isAiRelated =
        job.tracks.includes('ai-agent') ||
        job.beginnerFriendly ||
        (job.tracks.includes('backend-fullstack') && /ai|大模型|python|agent|llm/i.test(`${job.title} ${job.techTags.join(' ')}`));
      if (!isAiRelated) return false;
      if (params.hideResearch && job.isResearchHeavy) return false;
      if (params.beginnerOnly && !job.beginnerFriendly) return false;
    } else if (params.persona === 'android-exp') {
      if (!job.tracks.includes('android')) return false;
    }

    // 2. 招聘类型
    if (params.recruitType === 'intern' && job.recruitType !== 'intern') return false;
    if (params.recruitType === 'campus_2027' && job.recruitType !== 'campus_2027') return false;

    // 3. 链接精度
    if (params.linkKind === 'direct_job' && job.linkKind !== 'direct_job') return false;

    // 4. 今日新增 / 免笔试 / 栈标签 / 城市 / 公司 / 关键词
    if (params.onlyNewToday && !job.isNewToday) return false;
    if (params.noWrittenTestOnly && !job.noWrittenTest) return false;
    if (params.techTag && !job.techTags.includes(params.techTag)) return false;

    if (cityLower && !job.cities.some((c) => c.toLowerCase().includes(cityLower))) {
      return false;
    }
    if (companyLower && !job.company.toLowerCase().includes(companyLower)) {
      return false;
    }

    if (qLower) {
      const hay = `${job.company} ${job.title} ${job.department} ${job.cities.join(' ')} ${job.techTags.join(' ')} ${job.jdSummary}`.toLowerCase();
      if (!hay.includes(qLower)) return false;
    }

    return true;
  });

  // 按当前画像专属优先级排序
  return filtered.sort((a, b) => {
    if (params.persona === 'ai-agent-beginner') {
      if (a.beginnerFriendly !== b.beginnerFriendly) return a.beginnerFriendly ? -1 : 1;
      if (a.recruitType !== b.recruitType) return a.recruitType === 'intern' ? -1 : 1;
      if (a.isResearchHeavy !== b.isResearchHeavy) return a.isResearchHeavy ? 1 : -1;
    } else if (params.persona === 'android-exp') {
      const aMobile = a.companyCategory === '手机与端侧' || a.companyCategory === '车企与智驾' || a.companyCategory === '一线大厂';
      const bMobile = b.companyCategory === '手机与端侧' || b.companyCategory === '车企与智驾' || b.companyCategory === '一线大厂';
      if (a.linkKind !== b.linkKind) return a.linkKind === 'direct_job' ? -1 : 1;
      if (aMobile !== bMobile) return aMobile ? -1 : 1;
    }
    if (a.linkKind !== b.linkKind) return a.linkKind === 'direct_job' ? -1 : 1;
    if (a.isNewToday !== b.isNewToday) return a.isNewToday ? -1 : 1;
    if (a.relevanceScore !== b.relevanceScore) return b.relevanceScore - a.relevanceScore;
    return b.publishedAt.localeCompare(a.publishedAt);
  });
}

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
          // 将实时拉取的头部直投岗位与全量静态快照合并，保证不丢失非 fastMode 企业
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
            beginnerFriendlyCount: mergedJobs.filter((j) => j.beginnerFriendly).length,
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
          liveNotice = '实时拉取超时，已回退展示今日 07:30 自动同步快照';
        }
      }
    }

    const rawPersona = searchParams.get('persona') || 'ai-agent-beginner';
    const persona: RadarPersona =
      rawPersona === 'android-exp' || rawPersona === 'cs-all'
        ? rawPersona
        : 'ai-agent-beginner';

    const jobs = filterAndSortJobs(activeSnapshot.jobs, {
      persona,
      recruitType: searchParams.get('recruitType') || 'all',
      linkKind: searchParams.get('linkKind') || 'all',
      onlyNewToday: searchParams.get('onlyNewToday') === '1',
      beginnerOnly: searchParams.get('beginnerOnly') === '1',
      hideResearch: searchParams.get('hideResearch') !== '0',
      noWrittenTestOnly: searchParams.get('noWrittenTest') === '1',
      techTag: searchParams.get('techTag') || '',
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
        beginnerFriendlyCount: activeSnapshot.beginnerFriendlyCount,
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
