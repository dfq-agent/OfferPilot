import type { AdapterSyncStat, RadarCompanyCategory, RawFetchedJob } from '../types';

export interface FeishuPortalConfig {
  slug: string;
  company: string;
  companyCategory: RadarCompanyCategory;
  host: string;
  websitePath: string;
  keywords: string[];
  limitPerKeyword: number;
  defaultRecruitHint: 'intern' | 'campus_2027' | 'unknown';
}

export const VERIFIED_FEISHU_PORTALS: FeishuPortalConfig[] = [
  {
    slug: 'bytedance',
    company: '字节跳动',
    companyCategory: '一线大厂',
    host: 'https://jobs.bytedance.com',
    websitePath: 'campus',
    keywords: ['Agent实习', 'AI应用实习', 'Agent', 'Android实习', 'Android'],
    limitPerKeyword: 18,
    defaultRecruitHint: 'campus_2027',
  },
  {
    slug: 'xiaomi',
    company: '小米',
    companyCategory: '手机与端侧',
    host: 'https://xiaomi.jobs.f.mioffice.cn',
    websitePath: 'campus',
    keywords: ['Agent', '大模型', 'Android', '客户端'],
    limitPerKeyword: 16,
    defaultRecruitHint: 'campus_2027',
  },
  {
    slug: 'xiaopeng',
    company: '小鹏汽车',
    companyCategory: '车企与智驾',
    host: 'https://xiaopeng.jobs.feishu.cn',
    websitePath: 'campus',
    keywords: ['Android', '座舱', 'Agent', '大模型'],
    limitPerKeyword: 12,
    defaultRecruitHint: 'campus_2027',
  },
  {
    slug: 'nio',
    company: '蔚来',
    companyCategory: '车企与智驾',
    host: 'https://nio.jobs.feishu.cn',
    websitePath: 'campus',
    keywords: ['Android', '车载', '座舱', 'AI', '大模型'],
    limitPerKeyword: 12,
    defaultRecruitHint: 'campus_2027',
  },
  {
    slug: 'li-auto',
    company: '理想汽车',
    companyCategory: '车企与智驾',
    host: 'https://li.jobs.feishu.cn',
    websitePath: 'index',
    keywords: ['实习 Agent', '实习 Android', '实习 大模型', '座舱 实习'],
    limitPerKeyword: 10,
    defaultRecruitHint: 'unknown',
  },
  {
    slug: 'bambulab',
    company: '拓竹科技',
    companyCategory: '智能硬件',
    host: 'https://bambulab.jobs.feishu.cn',
    websitePath: 'campus',
    keywords: ['移动端', 'Android', 'AI', '软件开发'],
    limitPerKeyword: 12,
    defaultRecruitHint: 'campus_2027',
  },
  {
    slug: 'insta360',
    company: '影石创新',
    companyCategory: '智能硬件',
    host: 'https://arashivision.jobs.feishu.cn',
    websitePath: 'campus',
    keywords: ['Android', '客户端', 'AI', '算法'],
    limitPerKeyword: 12,
    defaultRecruitHint: 'campus_2027',
  },
  {
    slug: 'desaysv',
    company: '德赛西威',
    companyCategory: '车企与智驾',
    host: 'https://yesv-desaysv.jobs.feishu.cn',
    websitePath: 'campus',
    keywords: ['Android', '座舱', 'AI', '软件'],
    limitPerKeyword: 12,
    defaultRecruitHint: 'campus_2027',
  },
  {
    slug: 'agirobot',
    company: '智元机器人',
    companyCategory: 'AI 独角兽',
    host: 'https://agirobot.jobs.feishu.cn',
    websitePath: 'campusrecruitment',
    keywords: ['AI', 'Agent', '大模型', '开发'],
    limitPerKeyword: 10,
    defaultRecruitHint: 'campus_2027',
  },
  {
    slug: '01ai',
    company: '零一万物',
    companyCategory: 'AI 独角兽',
    host: 'https://01ai.jobs.feishu.cn',
    websitePath: 'index',
    keywords: ['实习', 'Agent', 'Android'],
    limitPerKeyword: 10,
    defaultRecruitHint: 'unknown',
  },
  {
    slug: 'lilith',
    company: '莉莉丝游戏',
    companyCategory: '中厂与垂类',
    host: 'https://lilithgames.jobs.feishu.cn',
    websitePath: 'campus',
    keywords: ['客户端', 'Android', 'AI', 'Agent'],
    limitPerKeyword: 10,
    defaultRecruitHint: 'campus_2027',
  },
  {
    slug: 'qunar',
    company: '去哪儿',
    companyCategory: '中厂与垂类',
    host: 'https://hf7l9aiqzx.jobs.feishu.cn',
    websitePath: '704852',
    keywords: ['Android', '客户端', 'AI', '研发'],
    limitPerKeyword: 10,
    defaultRecruitHint: 'campus_2027',
  },
];

interface FeishuJobPost {
  id?: string | number;
  title?: string;
  description?: string;
  requirement?: string;
  publish_time?: number;
  city_info?: { name?: string } | null;
  city_list?: Array<{ name?: string }>;
  recruit_type?: { name?: string; parent?: { name?: string } } | null;
  job_category?: { name?: string } | null;
  job_subject?: { name?: { zh_cn?: string } | string } | null;
}

export function buildFeishuDirectJobUrl(
  host: string,
  websitePath: string,
  jobId: string
): string {
  const cleanHost = host.replace(/\/+$/, '');
  const cleanPath = websitePath.replace(/^\/+|\/+$/g, '');
  return `${cleanHost}/${cleanPath}/position/${jobId}/detail`;
}

function formatEpochMs(ms: number | undefined): string | undefined {
  if (!ms || !Number.isFinite(ms) || ms < 1_000_000_000_000) return undefined;
  const d = new Date(ms);
  if (Number.isNaN(d.getTime())) return undefined;
  return d.toISOString().slice(0, 10);
}

export async function fetchSingleFeishuPortal(
  cfg: FeishuPortalConfig,
  options?: { fastMode?: boolean }
): Promise<{ jobs: RawFetchedJob[]; stat: AdapterSyncStat }> {
  const started = Date.now();
  const jobsMap = new Map<string, RawFetchedJob>();

  try {
    const csrfRes = await fetch(`${cfg.host}/api/v1/csrf/token`, {
      method: 'POST',
      headers: {
        'user-agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
        'website-path': cfg.websitePath,
      },
      signal: AbortSignal.timeout(7000),
    });

    if (!csrfRes.ok) {
      return {
        jobs: [],
        stat: {
          source: `${cfg.company}(飞书ATS)`,
          ok: false,
          fetchedCount: 0,
          keptCount: 0,
          durationMs: Date.now() - started,
          error: `CSRF HTTP ${csrfRes.status}`,
        },
      };
    }

    const rawCookie = csrfRes.headers.get('set-cookie') || '';
    const cookieHeader = rawCookie
      .split(/,(?=\s*[a-zA-Z0-9_-]+=)/)
      .map((part) => part.split(';')[0].trim())
      .filter(Boolean)
      .join('; ');

    const csrfJson = (await csrfRes.json().catch(() => ({}))) as {
      data?: { token?: string };
    };
    const token = csrfJson?.data?.token || '';
    if (!token) {
      return {
        jobs: [],
        stat: {
          source: `${cfg.company}(飞书ATS)`,
          ok: false,
          fetchedCount: 0,
          keptCount: 0,
          durationMs: Date.now() - started,
          error: 'Missing CSRF token',
        },
      };
    }

    const keywords = options?.fastMode ? cfg.keywords.slice(0, 2) : cfg.keywords;
    const limit = options?.fastMode ? Math.min(cfg.limitPerKeyword, 8) : cfg.limitPerKeyword;

    for (const kw of keywords) {
      try {
        const res = await fetch(`${cfg.host}/api/v1/search/job/posts`, {
          method: 'POST',
          headers: {
            'content-type': 'application/json',
            'user-agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
            'website-path': cfg.websitePath,
            'x-csrf-token': token,
            ...(cookieHeader ? { cookie: cookieHeader } : {}),
          },
          body: JSON.stringify({
            keyword: kw,
            limit,
            offset: 0,
            portal_type: 3,
            portal_entrance: 1,
          }),
          signal: AbortSignal.timeout(8000),
        });
        if (!res.ok) continue;

        const payload = (await res.json().catch(() => null)) as {
          data?: { job_post_list?: FeishuJobPost[] };
        } | null;
        const list = payload?.data?.job_post_list || [];

        for (const item of list) {
          const jobId = item.id ? String(item.id) : '';
          const title = (item.title || '').trim();
          if (!jobId || !title) continue;

          const key = `feishu:${cfg.slug}:${jobId}`;
          if (jobsMap.has(key)) continue;

          const recruitName = `${item.recruit_type?.name || ''} ${item.recruit_type?.parent?.name || ''}`;
          let recruitHint: RawFetchedJob['recruitTypeHint'] = cfg.defaultRecruitHint;
          if (/实习|intern/i.test(recruitName) || /实习|intern/i.test(title)) {
            recruitHint = 'intern';
          } else if (/正式|应届|校招|校园/i.test(recruitName) || /27届|2027|校招/i.test(title)) {
            recruitHint = 'campus_2027';
          } else if (/全职|社招/i.test(recruitName) && cfg.websitePath === 'index') {
            // 仅保留 index 门户里明确标注实习/校招的岗位
            recruitHint = 'unknown';
          }

          const cities = [
            ...(item.city_list || []).map((c) => c.name || ''),
            item.city_info?.name || '',
          ].filter(Boolean);

          const subjectName =
            typeof item.job_subject?.name === 'string'
              ? item.job_subject.name
              : item.job_subject?.name?.zh_cn || '';

          jobsMap.set(key, {
            id: key,
            company: cfg.company,
            companyCategory: cfg.companyCategory,
            title,
            directApplyUrl: buildFeishuDirectJobUrl(cfg.host, cfg.websitePath, jobId),
            linkKind: 'direct_job',
            recruitTypeHint: recruitHint,
            cities,
            department: item.job_category?.name || subjectName || '',
            description: item.description || '',
            requirement: item.requirement || '',
            publishedAt: formatEpochMs(item.publish_time),
            sourceLabel: `${cfg.company}校招官网（单岗直投）`,
          });
        }
      } catch {
        // 单关键词超时不影响其余关键词
      }
    }

    const jobs = Array.from(jobsMap.values());
    return {
      jobs,
      stat: {
        source: `${cfg.company}(飞书ATS)`,
        ok: true,
        fetchedCount: jobs.length,
        keptCount: jobs.length,
        durationMs: Date.now() - started,
      },
    };
  } catch (err) {
    return {
      jobs: [],
      stat: {
        source: `${cfg.company}(飞书ATS)`,
        ok: false,
        fetchedCount: 0,
        keptCount: 0,
        durationMs: Date.now() - started,
        error: err instanceof Error ? err.message : 'Feishu fetch failed',
      },
    };
  }
}

export async function fetchAllFeishuJobs(options?: {
  fastMode?: boolean;
}): Promise<{ jobs: RawFetchedJob[]; stats: AdapterSyncStat[] }> {
  const portals = options?.fastMode
    ? VERIFIED_FEISHU_PORTALS.slice(0, 5)
    : VERIFIED_FEISHU_PORTALS;

  const settled = await Promise.all(
    portals.map((portal) => fetchSingleFeishuPortal(portal, options))
  );

  return {
    jobs: settled.flatMap((s) => s.jobs),
    stats: settled.map((s) => s.stat),
  };
}
