import type { AdapterSyncStat, RadarCompanyCategory, RawFetchedJob } from '../types';

const KNOWN_CITY_NAMES = [
  '北京', '上海', '深圳', '杭州', '广州', '成都', '南京', '武汉',
  '苏州', '西安', '合肥', '重庆', '东莞', '珠海', '厦门', '长沙',
  '天津', '青岛', '郑州', '宁波', '无锡', '福州', '大连', '沈阳',
  '济南', '香港', '新加坡',
];

function extractCitiesFromTitle(title: string): string[] {
  const hits: string[] = [];
  for (const c of KNOWN_CITY_NAMES) {
    if (title.includes(c) && !hits.includes(c)) {
      hits.push(c);
    }
  }
  return hits;
}

/**
 * 1. 腾讯校招官网 (join.qq.com) — 应届毕业生 & 实习生单岗直投
 */
interface TencentPositionItem {
  id?: number;
  postId?: string;
  positionTitle?: string;
  projectName?: string;
  recruitLabelName?: string;
  workCities?: string;
  bgs?: string;
}

export function buildTencentDirectUrl(postId: string): string {
  return `https://join.qq.com/post_detail.html?postid=${encodeURIComponent(postId)}`;
}

export async function fetchTencentJoinJobs(): Promise<{
  jobs: RawFetchedJob[];
  stat: AdapterSyncStat;
}> {
  const started = Date.now();
  const jobsMap = new Map<string, RawFetchedJob>();
  const keywords = ['Agent', 'AI', '大模型', 'Android', '客户端', '移动', '全栈', '开发', '实习'];

  try {
    for (const kw of keywords) {
      const res = await fetch('https://join.qq.com/api/v1/position/searchPosition', {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          'user-agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
        },
        body: JSON.stringify({
          pageIndex: 1,
          pageSize: 60,
          keyword: kw,
          projectIdList: [],
        }),
        signal: AbortSignal.timeout(8000),
      });
      if (!res.ok) continue;

      const json = (await res.json().catch(() => null)) as {
        data?: { positionList?: TencentPositionItem[] };
      } | null;
      const list = json?.data?.positionList || [];

      for (const item of list) {
        const postId = item.postId ? String(item.postId) : '';
        const title = (item.positionTitle || '').trim();
        if (!postId || !title) continue;

        const key = `tencent:join:${postId}`;
        if (jobsMap.has(key)) continue;

        const label = `${item.projectName || ''} ${item.recruitLabelName || ''}`;
        const recruitHint: RawFetchedJob['recruitTypeHint'] = /实习/i.test(`${title} ${label}`)
          ? 'intern'
          : 'campus_2027';

        const cities = (item.workCities || '')
          .split(/\s+/)
          .map((c) => c.replace(/总部$/, '').trim())
          .filter(Boolean);

        const bgs = (item.bgs || '').trim();
        const synthesizedDesc = `腾讯校园招聘官方直投岗位（${label.trim() || '2027届校招/实习'}）。覆盖事业群：${bgs || '多事业群联合招聘'}；可选工作城市：${cities.join(' / ') || '深圳/北京/上海等'}。点击「去官网直投」可在腾讯校招详情页直接查看完整要求并投递。`;

        jobsMap.set(key, {
          id: key,
          company: '腾讯',
          companyCategory: '一线大厂',
          title: label.includes('实习') && !title.includes('实习') ? `${title}（实习）` : title,
          directApplyUrl: buildTencentDirectUrl(postId),
          linkKind: 'direct_job',
          recruitTypeHint: recruitHint,
          cities,
          department: bgs ? `BG: ${bgs}` : '腾讯校招',
          description: synthesizedDesc,
          sourceLabel: '腾讯校招官网（单岗直投）',
          writtenTestHint: '腾讯校招研发岗通常含在线算法笔试（牛客/赛码），部分日常实习可直推面试',
        });
      }
    }

    const jobs = Array.from(jobsMap.values());
    return {
      jobs,
      stat: {
        source: '腾讯(join.qq.com)',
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
        source: '腾讯(join.qq.com)',
        ok: false,
        fetchedCount: 0,
        keptCount: 0,
        durationMs: Date.now() - started,
        error: err instanceof Error ? err.message : 'Tencent fetch failed',
      },
    };
  }
}

/**
 * 2. 美团校招与实习官网 (zhaopin.meituan.com) — jobType=2 多页深抓校招/实习单岗
 */
interface MeituanJobItem {
  jobUnionId?: string | number;
  name?: string;
  jobDuty?: string;
  jobRequirement?: string;
  departmentName?: string;
  jobType?: string;
  firstPostTime?: number;
  cityList?: Array<{ name?: string }>;
}

export function buildMeituanDirectUrl(jobUnionId: string): string {
  return `https://zhaopin.meituan.com/web/position/detail?jobUnionId=${encodeURIComponent(jobUnionId)}&highlightType=campus`;
}

export async function fetchMeituanCampusJobs(options?: {
  fastMode?: boolean;
}): Promise<{
  jobs: RawFetchedJob[];
  stat: AdapterSyncStat;
}> {
  const started = Date.now();
  const jobsMap = new Map<string, RawFetchedJob>();
  const queries = options?.fastMode
    ? ['Agent', 'AI实习', 'Android', '客户端']
    : ['Agent', '大模型', 'AI实习', 'AI应用', 'Python实习', 'Android', '客户端', '移动端'];
  const maxPages = options?.fastMode ? 1 : 3;

  try {
    for (const kw of queries) {
      for (let pageNo = 1; pageNo <= maxPages; pageNo++) {
        const res = await fetch('https://zhaopin.meituan.com/api/official/job/getJobList', {
          method: 'POST',
          headers: {
            'content-type': 'application/json',
            'user-agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
          },
          body: JSON.stringify({
            page: { pageNo, pageSize: 30 },
            jobType: [{ code: '2', subCode: [] }],
            keywords: kw,
            cityList: [],
          }),
          signal: AbortSignal.timeout(8000),
        });
        if (!res.ok) break;

        const json = (await res.json().catch(() => null)) as {
          data?: { list?: MeituanJobItem[] };
        } | null;
        const list = json?.data?.list || [];
        if (list.length === 0) break;

        for (const item of list) {
          const unionId = item.jobUnionId ? String(item.jobUnionId) : '';
          const title = (item.name || '').trim();
          if (!unionId || !title) continue;

          const key = `meituan:${unionId}`;
          if (jobsMap.has(key)) continue;

          const cities = (item.cityList || []).map((c) => c.name || '').filter(Boolean);
          const publishedAt =
            item.firstPostTime && item.firstPostTime > 1_000_000_000_000
              ? new Date(item.firstPostTime).toISOString().slice(0, 10)
              : undefined;

          jobsMap.set(key, {
            id: key,
            company: '美团',
            companyCategory: '一线大厂',
            title,
            directApplyUrl: buildMeituanDirectUrl(unionId),
            linkKind: 'direct_job',
            recruitTypeHint: /实习|intern/i.test(title) ? 'intern' : 'campus_2027',
            cities,
            department: item.departmentName || '',
            description: item.jobDuty || '',
            requirement: item.jobRequirement || '',
            publishedAt,
            sourceLabel: '美团校招官网（单岗直投）',
            writtenTestHint: '美团校招研发常规有周六上午牛客笔试；部分日常实习团队可简历直筛面试',
          });
        }

        if (list.length < 30) break;
      }
    }

    const jobs = Array.from(jobsMap.values());
    return {
      jobs,
      stat: {
        source: '美团(zhaopin.meituan.com)',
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
        source: '美团(zhaopin.meituan.com)',
        ok: false,
        fetchedCount: 0,
        keptCount: 0,
        durationMs: Date.now() - started,
        error: err instanceof Error ? err.message : 'Meituan fetch failed',
      },
    };
  }
}

/**
 * 3. 快手 27 届校招 & 留用实习官网 (campus.kuaishou.cn) — 全量 6 页拉满
 */
interface KuaishouJobItem {
  id?: number | string;
  name?: string;
  description?: string;
  positionDemand?: string;
  departmentName?: string;
  recruitProjectCode?: string;
  workLocationDicts?: Array<{ name?: string }>;
  updateTime?: number;
}

export function buildKuaishouDirectUrl(id: string): string {
  return `https://campus.kuaishou.cn/recruit/campus/e/#/campus/job-info/${encodeURIComponent(id)}`;
}

export async function fetchKuaishouCampusJobs(options?: {
  fastMode?: boolean;
}): Promise<{
  jobs: RawFetchedJob[];
  stat: AdapterSyncStat;
}> {
  const started = Date.now();
  const jobsMap = new Map<string, RawFetchedJob>();
  const maxPages = options?.fastMode ? 3 : 6;

  try {
    for (let pageNum = 1; pageNum <= maxPages; pageNum++) {
      const res = await fetch(
        'https://campus.kuaishou.cn/recruit/campus/e/api/v1/open/positions/simple',
        {
          method: 'POST',
          headers: {
            'content-type': 'application/json',
            'user-agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
          },
          body: JSON.stringify({ pageNum, pageSize: 120 }),
          signal: AbortSignal.timeout(9000),
        }
      );
      if (!res.ok) break;

      const json = (await res.json().catch(() => null)) as {
        result?: { list?: KuaishouJobItem[] };
      } | null;
      const list = json?.result?.list || [];
      if (list.length === 0) break;

      for (const item of list) {
        const id = item.id ? String(item.id) : '';
        const title = (item.name || '').trim();
        if (!id || !title) continue;

        const key = `kuaishou:${id}`;
        if (jobsMap.has(key)) continue;

        const cities = (item.workLocationDicts || []).map((c) => c.name || '').filter(Boolean);
        const publishedAt =
          item.updateTime && item.updateTime > 1_000_000_000_000
            ? new Date(item.updateTime).toISOString().slice(0, 10)
            : undefined;

        jobsMap.set(key, {
          id: key,
          company: '快手',
          companyCategory: '一线大厂',
          title,
          directApplyUrl: buildKuaishouDirectUrl(id),
          linkKind: 'direct_job',
          recruitTypeHint: /实习|留用/i.test(title) ? 'intern' : 'campus_2027',
          cities,
          department: item.departmentName || '',
          description: item.description || '',
          requirement: item.positionDemand || '',
          publishedAt,
          sourceLabel: '快手 27 届校招官网（单岗直投）',
          writtenTestHint: '快手留用实习/27届校招部分业务线免笔试直接约一面',
        });
      }

      if (list.length < 120) break;
    }

    const jobs = Array.from(jobsMap.values());
    return {
      jobs,
      stat: {
        source: '快手(campus.kuaishou.cn)',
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
        source: '快手(campus.kuaishou.cn)',
        ok: false,
        fetchedCount: 0,
        keptCount: 0,
        durationMs: Date.now() - started,
        error: err instanceof Error ? err.message : 'Kuaishou fetch failed',
      },
    };
  }
}

/**
 * 4. 北森招聘通用适配器 (*.zhiye.com)
 * 已通过真机浏览器验证：新版北森单岗直投页路由为 `/campus/detail?jobAdId=<uuid>`（item.Id），而非旧版 `/zpdetail/<int>`！
 */
interface BeisenPortalConfig {
  slug: string;
  company: string;
  companyCategory: RadarCompanyCategory;
  host: string;
  keywords: string[];
}

export const VERIFIED_BEISEN_PORTALS: BeisenPortalConfig[] = [
  {
    slug: '360',
    company: '360集团',
    companyCategory: '中厂与垂类',
    host: 'https://360campus.zhiye.com',
    keywords: ['Agent', 'AI', '大模型', 'Android', '客户端', '实习'],
  },
  {
    slug: 'kingsoft-cloud',
    company: '金山云',
    companyCategory: '中厂与垂类',
    host: 'https://jssoft.zhiye.com',
    keywords: ['Agent', 'AI', '大模型', 'Android', '实习'],
  },
  {
    slug: 'transsion',
    company: '传音控股',
    companyCategory: '手机与端侧',
    host: 'https://transsion.zhiye.com',
    keywords: ['Android', '安卓', '客户端', 'AI', 'Agent', '大模型', '实习'],
  },
  {
    slug: 'dahua',
    company: '大华股份',
    companyCategory: '智能硬件',
    host: 'https://dahua.zhiye.com',
    keywords: ['Android', '客户端', 'AI', '大模型', '实习'],
  },
  {
    slug: 'changan',
    company: '长安汽车',
    companyCategory: '车企与智驾',
    host: 'https://changan.zhiye.com',
    keywords: ['Android', '座舱', '车机', 'AI', '大模型', '实习'],
  },
  {
    slug: 'yealink',
    company: '亿联网络',
    companyCategory: '智能硬件',
    host: 'https://yealink.zhiye.com',
    keywords: ['Android', '客户端', 'AI', '大模型', '实习'],
  },
  {
    slug: 'roborock',
    company: '石头科技',
    companyCategory: '智能硬件',
    host: 'https://roborock.zhiye.com',
    keywords: ['Android', '客户端', 'AI', '大模型', '实习'],
  },
  {
    slug: 'dobot',
    company: '越疆科技',
    companyCategory: 'AI 独角兽',
    host: 'https://dobot.zhiye.com',
    keywords: ['AI', '大模型', 'Agent', 'Android', '软件', '实习'],
  },
  {
    slug: 'ktc',
    company: '康冠科技',
    companyCategory: '智能硬件',
    host: 'https://careerktc.zhiye.com',
    keywords: ['Android', '软件', 'AI', '实习'],
  },
  {
    slug: 'mediatek',
    company: '联发科',
    companyCategory: '手机与端侧',
    host: 'https://mediatek.zhiye.com',
    keywords: ['Android', 'AI', '实习', '软件'],
  },
];

interface BeisenJobItem {
  Id?: string;
  JobAdId?: number | string;
  JobAdName?: string;
  Duty?: string;
  Require?: string;
  LocNames?: string[];
  WorkPlace?: string;
  PostDate?: string;
  Kind?: string;
}

export function buildBeisenDirectUrl(host: string, jobUuid: string): string {
  return `${host.replace(/\/+$/, '')}/campus/detail?jobAdId=${encodeURIComponent(jobUuid)}`;
}

export async function fetchAllBeisenJobs(): Promise<{
  jobs: RawFetchedJob[];
  stats: AdapterSyncStat[];
}> {
  const settled = await Promise.all(
    VERIFIED_BEISEN_PORTALS.map(async (cfg) => {
      const started = Date.now();
      const jobsMap = new Map<string, RawFetchedJob>();

      try {
        for (const kw of cfg.keywords) {
          const res = await fetch(`${cfg.host}/api/Jobad/GetJobAdPageList`, {
            method: 'POST',
            headers: {
              'content-type': 'application/json',
              'user-agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
            },
            body: JSON.stringify({
              PageIndex: 0,
              PageSize: 45,
              KeyWords: kw,
              SpecialType: 0,
              PortalId: '',
              DisplayFields: ['Kind', 'WorkPlace'],
            }),
            signal: AbortSignal.timeout(7000),
          });
          if (!res.ok) continue;

          const json = (await res.json().catch(() => null)) as {
            Data?: BeisenJobItem[];
          } | null;
          const list = json?.Data || [];

          for (const item of list) {
            const jobUuid = (item.Id || '').trim();
            const title = (item.JobAdName || '').trim();
            if (!jobUuid || !title) continue;

            const key = `beisen:${cfg.slug}:${jobUuid}`;
            if (jobsMap.has(key)) continue;

            const rawCities =
              item.LocNames && item.LocNames.length > 0
                ? item.LocNames
                : (item.WorkPlace || '').split(/[,，/\s]+/).filter(Boolean);
            const cities = rawCities.length > 0 ? rawCities : extractCitiesFromTitle(title);

            const isCampusHost = /campus/i.test(cfg.host);
            const recruitHint: RawFetchedJob['recruitTypeHint'] = /实习|intern/i.test(title)
              ? 'intern'
              : /校招|应届|27届|2027/i.test(`${title} ${item.Kind || ''}`) || isCampusHost
              ? 'campus_2027'
              : 'unknown';

            const publishedAt =
              item.PostDate && !item.PostDate.startsWith('0001')
                ? item.PostDate.slice(0, 10)
                : undefined;

            jobsMap.set(key, {
              id: key,
              company: cfg.company,
              companyCategory: cfg.companyCategory,
              title,
              directApplyUrl: buildBeisenDirectUrl(cfg.host, jobUuid),
              linkKind: 'direct_job',
              recruitTypeHint: recruitHint,
              cities,
              description: item.Duty || '',
              requirement: item.Require || '',
              publishedAt,
              sourceLabel: `${cfg.company}官网（北森单岗直投）`,
            });
          }
        }

        const jobs = Array.from(jobsMap.values());
        return {
          jobs,
          stat: {
            source: `${cfg.company}(北森ATS)`,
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
            source: `${cfg.company}(北森ATS)`,
            ok: false,
            fetchedCount: 0,
            keptCount: 0,
            durationMs: Date.now() - started,
            error: err instanceof Error ? err.message : 'Beisen fetch failed',
          },
        };
      }
    })
  );

  return {
    jobs: settled.flatMap((s) => s.jobs),
    stats: settled.map((s) => s.stat),
  };
}
