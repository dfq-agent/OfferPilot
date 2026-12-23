import { z } from 'zod';
import { callLlmJson, type LlmOverrideConfig } from '@/lib/llm';
import {
  buildExternalAlgoLinks,
  buildExternalBaguLinks,
  CHINA_COMPANIES,
  detectRoleTrack,
  resolveCompanyOrSmallStartup,
  type ResolvedCompanyProfile,
  type RoleTrackProfile,
} from '@/data/china-companies';
import type { LiveInterviewPost, TargetBattlePlan } from '@/lib/client-settings';

export interface RawJuejinArticleItem {
  articleId: string;
  title: string;
  brief: string;
  ctimeSec: number;
  views: number;
  diggs: number;
  author: string;
}

const AD_OR_SPAM_RE =
  /(扫码|领资料|免费领|加微信|关注公众号|100篇|精选集锦|卖课|培训班|训练营|内推码|大礼包|百度网盘|私信领|点击领取|点击关注|零基础包就业|高薪offer震惊|面试题大全)/i;

const MAJOR_RIVAL_NAMES = CHINA_COMPANIES.filter(
  (c) => c.tier === 'big_tech' || c.tier === 'device_mobile' || c.tier === 'ai_unicorn'
).map((c) => ({
  id: c.id,
  tokens: [
    c.canonicalName.split(/[（(\s/]/)[0].toLowerCase(),
    ...c.aliases.filter((a) => a.length >= 2).map((a) => a.toLowerCase()),
  ],
}));

const TRACK_SIGNAL_MAP: Record<string, RegExp> = {
  'ai-agent': /(agent|大模型|llm|rag|ai|prompt|mcp|多智能体|算法|模型|全栈|面经收集|通用)/i,
  'android-mobile': /(android|安卓|客户端|kotlin|flutter|鸿蒙|移动端|webview|handler|面经收集)/i,
  'java-backend': /(java|后端|服务端|spring|mysql|redis|微服务|后台|面经收集)/i,
  frontend: /(前端|react|vue|ts|typescript|javascript|web|全栈|面经收集)/i,
  'go-backend': /(go|golang|后端|服务端|后台|微服务|面经收集)/i,
  'cpp-system': /(c\+\+|后台|服务端|系统|嵌入式|音视频|底层|面经收集)/i,
  'python-algo': /(python|算法|大模型|推荐|nlp|cv|机器学习|ai|面经收集)/i,
  general: /(面经|面试|开发|研发|校招|实习)/i,
};

/**
 * 四重面经质量清洗纯函数（可独立单元测试）：
 * 1. 分赛道硬时效拦截（AI/算法 ≤ 12 个月；其他研发 ≤ 18 个月）+ 标题旧年份拦截（杜绝 2019–2024 旧帖冒充新帖）
 * 2. 营销引流/培训/集锦黑名单过滤
 * 3. 目标公司严格锁定（杜绝搜字节却出拼多多/无关公司）
 * 4. 真实度类型归类（一手面经复盘 / 硬核真题解析 / 近期面经整理）与综合排序
 */
export function evaluateAndFilterInterviewPosts(
  rawItems: RawJuejinArticleItem[],
  opts: {
    companyProfile: ResolvedCompanyProfile;
    track: RoleTrackProfile;
    nowMs?: number;
  }
): {
  posts: LiveInterviewPost[];
  filteredOutCount: number;
  maxAgeMonths: number;
} {
  const nowMs = opts.nowMs ?? Date.now();
  const currentYear = new Date(nowMs).getUTCFullYear();
  const isFastMovingTrack =
    opts.track.id === 'ai-agent' || opts.track.id === 'python-algo';
  const maxAgeMonths = isFastMovingTrack ? 12 : 18;
  const maxAgeMs = maxAgeMonths * 30.5 * 24 * 60 * 60 * 1000;

  const targetTokens = [
    opts.companyProfile.canonicalName.split(/[（(\s/]/)[0].toLowerCase(),
    ...opts.companyProfile.aliases.filter((a) => a.length >= 2).map((a) => a.toLowerCase()),
  ].filter((t) => t.length >= 2);

  const trackRegex = TRACK_SIGNAL_MAP[opts.track.id] || TRACK_SIGNAL_MAP.general;
  const seen = new Set<string>();
  let filteredOutCount = 0;

  const scored: Array<{ score: number; post: LiveInterviewPost }> = [];

  for (const raw of rawItems) {
    if (!raw.articleId || !raw.title || seen.has(raw.articleId)) continue;
    seen.add(raw.articleId);

    const title = raw.title.replace(/\s+/g, ' ').trim();
    const brief = raw.brief.replace(/\s+/g, ' ').trim();
    const titleLower = title.toLowerCase();
    const combinedLower = `${titleLower} ${brief.toLowerCase()}`;

    // 1. 必须有有效发布时间，且在分赛道硬时效窗口内
    if (!raw.ctimeSec || raw.ctimeSec <= 0) {
      filteredOutCount += 1;
      continue;
    }
    const pubMs = raw.ctimeSec * 1000;
    const ageMs = nowMs - pubMs;
    if (ageMs > maxAgeMs || ageMs < -7 * 24 * 60 * 60 * 1000) {
      filteredOutCount += 1;
      continue;
    }

    // 2. 拦截标题显式标注过期年份的旧帖（如 2019.5 / 2020前端 / 2022秋招），防止搬运号二次发布
    const yearMatches = title.match(/\b(201[5-9]|202[0-9])\b/g) || [];
    const hasOutdatedYearInTitle = yearMatches.some((y) => Number(y) < currentYear - 1);
    if (hasOutdatedYearInTitle) {
      filteredOutCount += 1;
      continue;
    }

    // 3. 拦截营销引流、内推广告、百篇集锦水帖
    if (AD_OR_SPAM_RE.test(title) || AD_OR_SPAM_RE.test(brief)) {
      filteredOutCount += 1;
      continue;
    }

    // 4. 必须是面经/面试/真题/校招/实习类技术文章
    const isInterviewTopic = /(面经|面试|一面|二面|三面|校招|秋招|春招|实习|真题|凉经|手撕|八股)/.test(
      combinedLower
    );
    if (!isInterviewTopic) {
      filteredOutCount += 1;
      continue;
    }

    // 5. 严格公司锁定 + 防止竞品公司串台（例如搜字节跳动，绝不允许返回「拼多多AI Agent面经」）
    const titleHitsTarget = targetTokens.some((t) => titleLower.includes(t));
    const combinedHitsTarget = targetTokens.some((t) => combinedLower.includes(t));
    if (!combinedHitsTarget) {
      filteredOutCount += 1;
      continue;
    }

    if (!titleHitsTarget) {
      // 如果标题里没有目标公司，却主打了另一家明确竞品公司，判定为串台帖直接丢弃！
      const rivalInTitle = MAJOR_RIVAL_NAMES.some(
        (r) => r.id !== opts.companyProfile.id && r.tokens.some((tok) => titleLower.includes(tok))
      );
      if (rivalInTitle) {
        filteredOutCount += 1;
        continue;
      }
    }

    // 6. 赛道相关性校验（如搜 AI Agent 拦截纯 Java/PHP 标题，除非明确是该司综合近期面经）
    const hitsTrack = trackRegex.test(combinedLower);
    const isGeneralCompanyWeekly = titleHitsTarget && /(面经收集|近期面经|最新面经|秋招|春招|暑期实习)/.test(titleLower);
    if (!hitsTrack && !isGeneralCompanyWeekly) {
      filteredOutCount += 1;
      continue;
    }

    // 计算精确发布日期与时效分级
    const publishedAt = new Date(pubMs).toISOString().slice(0, 10);
    const ageDays = Math.max(0, Math.floor(ageMs / (24 * 60 * 60 * 1000)));
    const freshnessLevel: LiveInterviewPost['freshnessLevel'] =
      ageDays <= 95 ? 'fresh_3m' : ageDays <= 365 ? 'recent_12m' : 'older_18m';
    const freshnessLabel =
      ageDays <= 31
        ? '近 1 个月最新'
        : ageDays <= 95
        ? '近 3 个月最新'
        : ageDays <= 365
        ? '近 1 年较新'
        : '近 18 个月参考';

    // 真实度与内容类型透明分级
    const isCompilation = /(收集|整理|汇总|合集|总结)/.test(titleLower);
    const isFirsthand = /(一面|二面|三面|凉经|复盘|问了我|面完|记录|实录|体验)/.test(combinedLower);
    const postTypeLabel: LiveInterviewPost['postTypeLabel'] = isCompilation
      ? '近期面经整理'
      : isFirsthand
      ? '一手面经复盘'
      : '硬核真题解析';

    const matchLabel =
      titleHitsTarget && hitsTrack
        ? '公司+岗位双命中'
        : titleHitsTarget
        ? '该公司近期面经'
        : '同赛道相关参考';

    let score = 0;
    if (ageDays <= 95) score += 45;
    else if (ageDays <= 180) score += 30;
    else score += 15;
    if (titleHitsTarget) score += 30;
    if (hitsTrack) score += 25;
    if (postTypeLabel === '一手面经复盘') score += 20;
    else if (postTypeLabel === '硬核真题解析') score += 15;
    else score += 5;
    if (raw.diggs >= 5) score += 8;

    scored.push({
      score,
      post: {
        title: title.slice(0, 80),
        url: `https://juejin.cn/post/${raw.articleId}`,
        brief: brief.slice(0, 170),
        source: '稀土掘金',
        publishedAt,
        freshnessLevel,
        freshnessLabel,
        postTypeLabel,
        matchLabel,
        author: raw.author || undefined,
        views: raw.views,
        diggs: raw.diggs,
      },
    });
  }

  scored.sort((a, b) => b.score - a.score);
  return {
    posts: scored.slice(0, 4).map((s) => s.post),
    filteredOutCount,
    maxAgeMonths,
  };
}

async function queryJuejinRaw(keyword: string, sortType: number): Promise<RawJuejinArticleItem[]> {
  try {
    const res = await fetch('https://api.juejin.cn/search_api/v1/search', {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        'user-agent': 'OfferPilot/2.2 (+https://offerpilot-ai.netlify.app)',
      },
      body: JSON.stringify({
        key_word: keyword,
        id_type: 2,
        limit: 16,
        cursor: '0',
        search_type: 0,
        sort_type: sortType,
      }),
      signal: AbortSignal.timeout(4000),
    });
    if (!res.ok) return [];
    const data = (await res.json()) as {
      data?: Array<{
        result_model?: {
          article_info?: {
            article_id?: string;
            title?: string;
            brief_content?: string;
            ctime?: string | number;
            rtime?: string | number;
            view_count?: number;
            digg_count?: number;
          };
          author_user_info?: {
            user_name?: string;
          };
        };
      }>;
    };

    const list: RawJuejinArticleItem[] = [];
    for (const item of data.data || []) {
      const info = item?.result_model?.article_info;
      if (!info?.article_id || !info.title) continue;
      list.push({
        articleId: String(info.article_id),
        title: info.title,
        brief: info.brief_content || '',
        ctimeSec: Number(info.ctime || info.rtime || 0),
        views: Number(info.view_count) || 0,
        diggs: Number(info.digg_count) || 0,
        author: item?.result_model?.author_user_info?.user_name || '',
      });
    }
    return list;
  } catch {
    return [];
  }
}

/**
 * 仅对已识别的 100+ 中国热门大中厂并发执行双路「最新优先」公开面经检索，
 * 并通过四重清洗管道严控时效与真实性（宁缺毋滥，绝不塞 2019 旧帖或串台帖！）
 */
export async function fetchLiveJuejinInterviewPosts(
  companyProfile: ResolvedCompanyProfile,
  track: RoleTrackProfile
): Promise<{
  posts: LiveInterviewPost[];
  filteredOutCount: number;
  maxAgeMonths: number;
}> {
  const currentYear = new Date().getFullYear();
  const shortCompany = companyProfile.canonicalName.split(/[（(\s/]/)[0];
  const primaryTrackWord = track.searchKeyword.split(/\s+/)[0] || '';

  const [newestByYear, newestByTrack] = await Promise.all([
    queryJuejinRaw(`${currentYear} ${shortCompany} ${primaryTrackWord} 面经`.trim(), 2),
    queryJuejinRaw(`${shortCompany} ${track.searchKeyword} 面经`.trim(), 2),
  ]);

  return evaluateAndFilterInterviewPosts([...newestByYear, ...newestByTrack], {
    companyProfile,
    track,
  });
}

const BattlePlanLlmSchema = z.object({
  companyProfileSummary: z.string(),
  resumeFocus: z.array(z.string()).min(2).max(5),
  baguTopics: z
    .array(
      z.object({
        topic: z.string(),
        priority: z.enum(['必考', '高频', '加分']).default('高频'),
        why: z.string(),
      })
    )
    .min(3)
    .max(7),
  algoStrategy: z.string(),
  predictedQuestions: z.array(z.string()).min(3).max(6),
});

export async function generateTargetBattlePlan(params: {
  company: string;
  role: string;
  jd?: string;
  override?: LlmOverrideConfig;
  allowLlm?: boolean;
}): Promise<TargetBattlePlan> {
  const cleanCompany = params.company.trim();
  const cleanRole = params.role.trim() || '软件开发工程师';
  const cleanJd = (params.jd || '').trim();

  const profile = resolveCompanyOrSmallStartup(cleanCompany, `${cleanRole}\n${cleanJd}`);
  const track = detectRoleTrack(cleanRole, cleanJd);
  const algoLinks = buildExternalAlgoLinks(profile, track);
  const baguLinks = buildExternalBaguLinks(profile, track, cleanRole);

  let livePosts: LiveInterviewPost[] = [];
  let filteredOutCount = 0;
  let maxAgeMonths = track.id === 'ai-agent' || track.id === 'python-algo' ? 12 : 18;
  let searchedLive = false;
  let liveSearchNote = '';

  if (profile.isKnownCompany) {
    searchedLive = true;
    const fetched = await fetchLiveJuejinInterviewPosts(profile, track);
    livePosts = fetched.posts;
    filteredOutCount = fetched.filteredOutCount;
    maxAgeMonths = fetched.maxAgeMonths;

    if (livePosts.length > 0) {
      liveSearchNote = `已命中 100+ 热门企业考情库（${profile.tierLabel}），严格按「近 ${maxAgeMonths} 个月内」过滤掉 ${filteredOutCount} 篇过时旧帖/引流/串台帖后，保留 ${livePosts.length} 篇近期可参考面经。`;
    } else {
      liveSearchNote = `已命中 100+ 热门企业考情库（${profile.tierLabel}）；公开社区自动拦截了 ${filteredOutCount} 篇过时旧帖或无关帖，宁缺毋滥不塞老古董！建议直接点下方牛客/小红书今年最新链接，或把你看到的最新面经贴进来 1 秒拆题。`;
    }
  } else {
    liveSearchNote = `「${profile.canonicalName}」暂未收录在 100+ 热门中大厂考情库中，这类中小团队网上面经极少，系统已跳过无效联网搜索，直接紧扣你的岗位与 JD 关键词做务实备战！`;
  }

  const fallbackPlan = (): TargetBattlePlan => ({
    companyName: cleanCompany || profile.canonicalName,
    canonicalCompany: profile.canonicalName,
    role: cleanRole,
    trackLabel: track.label,
    tier: profile.tier,
    tierLabel: profile.tierLabel,
    isKnownCompany: profile.isKnownCompany,
    recommendedInterviewStyle: profile.interviewStyle,
    interviewStyleLabel: profile.interviewStyleLabel,
    codingFormat: profile.codingFormat,
    companyProfileSummary: `${profile.canonicalName}属于「${profile.tierLabel}」，典型流程为${profile.typicalRounds}。${profile.traits[0] || ''}`,
    interviewTraits: profile.traits,
    typicalRounds: profile.typicalRounds,
    resumeFocus: profile.resumeBias,
    livePosts,
    filteredOutCount,
    maxAgeMonths,
    userImportedPosts: [],
    searchedLive,
    liveSearchNote,
    baguTopics: [
      {
        topic: `${track.label} 核心原理与项目高频追问`,
        priority: '必考',
        why: `结合 ${profile.canonicalName} 对 ${cleanRole} 的真实考察重心`,
      },
      {
        topic: '计算机网络（HTTP/HTTPS/TCP）与操作系统并发基础',
        priority: '必考',
        why: '国内计算机校招与社招一面必查基本功',
      },
      {
        topic: '数据库索引/事务、缓存一致性与异常兜底机制',
        priority: '高频',
        why: '决定能否扛住面试官第二层、第三层场景深挖',
      },
    ],
    matchedCardIds: track.coreCardIds,
    baguLinks,
    algoStrategy: `${profile.algoBar}。建议优先点击下方外部题单直达刷题，同时用本站内置沙箱重点练熟高亮推荐题。`,
    algoLinks,
    recommendedProblemSlugs: track.recommendedSlugs,
    predictedQuestions: [
      `请用 2 分钟介绍你简历里与「${cleanRole}」最匹配的项目，以及最难排查的一次 Bug。`,
      `针对你简历中的核心模块，如果请求量翻倍或遇到弱网/超时异常，怎么保证系统不出错？`,
      `${profile.isKnownCompany ? `${profile.canonicalName} 非常关注底层原理：` : ''}结合这个岗位 JD 的核心技术栈，讲讲你用过的关键机制与选型权衡。`,
    ],
    generatedAt: new Date().toISOString(),
  });

  if (params.allowLlm === false) {
    return fallbackPlan();
  }

  const liveDigest =
    livePosts.length > 0
      ? livePosts
          .map(
            (p, i) =>
              `${i + 1}. [${p.publishedAt} · ${p.postTypeLabel}] 《${p.title}》：${p.brief}`
          )
          .join('\n')
      : '（无额外近期公开面经摘要，请严格依据当下最新技术趋势、企业画像与 JD 作答，绝不编造虚假面经或过时旧技术）';

  const currentYear = new Date().getFullYear();
  const system = `你是「OfferPilot 全链路求职备战参谋」（当前时间：${currentYear} 年）。
你需要根据【目标公司画像 + 经过严格时效过滤的近期公开面经摘要（如有）+ 岗位名称 + 岗位 JD】，为候选人生成一份紧贴 ${currentYear} 当下求职行情的专属备战方案。
铁律：
1. 必须体现不同企业体量、赛道与 ${currentYear} 最新考察趋势（例如：AI Agent 岗聚焦 ReAct/Tool Calling/MCP/RAG 评测/上下文工程/流式中断兜底；Android 岗聚焦 Handler/Binder/ANR/OOM/Kotlin 协程/弱网；未知小厂聚焦务实落地，绝不胡编小厂不存在的面经！）。
2. resumeFocus 给 3–4 条针对这家公司该岗位的具体简历修改建议（不说空话）。
3. baguTopics 给 4–6 个该岗位最该优先准备的具体八股考点，标明 必考/高频/加分 与一句话原因。
4. algoStrategy 给出务实刷题策略（结合力扣 Hot 100 / CodeTop / 牛客 ACM，绝不盲目劝人刷 500 题！）。
5. predictedQuestions 给 4–5 道这家公司这个岗位今年最可能问的真实一面问题。
6. 严格只输出纯 JSON，字符串内禁止英文双引号 "，一律改用「」。`;

  const prompt = `目标公司：${profile.canonicalName}（${profile.tierLabel} · 已知热门企业=${profile.isKnownCompany ? '是' : '否，中小厂务实处理'}）
目标岗位：${cleanRole}（赛道：${track.label}）
企业真实面风特征：${profile.traits.join('；')}
算法与笔试形式：${profile.codingFormat}（${profile.algoBar}）
典型面试轮次：${profile.typicalRounds}

【经时效过滤后的近期公开面经摘要（近 ${maxAgeMonths} 个月内）】
${liveDigest}

【目标岗位 JD】
${cleanJd ? cleanJd.slice(0, 2200) : '（未粘贴具体 JD，请结合公司与岗位常规要求生成）'}

请输出 JSON：
{
  "companyProfileSummary": "2-3 句话讲透这家公司这个岗位今年的真实面试画风和过关关键",
  "resumeFocus": ["针对这家公司简历最该突出/修改的点1", "点2", "点3"],
  "baguTopics": [
    { "topic": "具体高频考点", "priority": "必考", "why": "为什么这家公司/这个JD爱考" }
  ],
  "algoStrategy": "2-3 句话讲清楚这家公司算法/笔试怎么刷最省时间（结合力扣Hot100/CodeTop/牛客ACM）",
  "predictedQuestions": ["高概率一面原题1", "原题2", "原题3", "原题4"]
}`;

  try {
    const llmRes = await callLlmJson({
      system,
      prompt,
      schema: BattlePlanLlmSchema,
      temperature: 0.25,
      maxTokens: 1800,
      signal: AbortSignal.timeout(17_000),
      override: params.override,
    });

    return {
      companyName: cleanCompany || profile.canonicalName,
      canonicalCompany: profile.canonicalName,
      role: cleanRole,
      trackLabel: track.label,
      tier: profile.tier,
      tierLabel: profile.tierLabel,
      isKnownCompany: profile.isKnownCompany,
      recommendedInterviewStyle: profile.interviewStyle,
      interviewStyleLabel: profile.interviewStyleLabel,
      codingFormat: profile.codingFormat,
      companyProfileSummary: llmRes.data.companyProfileSummary,
      interviewTraits: profile.traits,
      typicalRounds: profile.typicalRounds,
      resumeFocus: llmRes.data.resumeFocus,
      livePosts,
      filteredOutCount,
      maxAgeMonths,
      userImportedPosts: [],
      searchedLive,
      liveSearchNote,
      baguTopics: llmRes.data.baguTopics,
      matchedCardIds: track.coreCardIds,
      baguLinks,
      algoStrategy: llmRes.data.algoStrategy,
      algoLinks,
      recommendedProblemSlugs: track.recommendedSlugs,
      predictedQuestions: llmRes.data.predictedQuestions,
      generatedAt: new Date().toISOString(),
    };
  } catch {
    return fallbackPlan();
  }
}
