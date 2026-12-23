import { z } from 'zod';
import { callLlmJson, type LlmOverrideConfig } from '@/lib/llm';
import {
  buildExternalAlgoLinks,
  buildExternalBaguLinks,
  detectRoleTrack,
  resolveCompanyOrSmallStartup,
} from '@/data/china-companies';
import type { LiveInterviewPost, TargetBattlePlan } from '@/lib/client-settings';

/**
 * 仅对已识别的 100+ 中国热门大中厂调用稀土掘金公开技术搜索 API，
 * 4 秒严格超时 + 标题相关性清洗，绝不抓验证码墙、绝不对未知小厂瞎凑无关结果！
 */
export async function fetchLiveJuejinInterviewPosts(
  companyName: string,
  trackKeyword: string
): Promise<LiveInterviewPost[]> {
  try {
    const keyword = `${companyName} ${trackKeyword} 面经`.trim();
    const res = await fetch('https://api.juejin.cn/search_api/v1/search', {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        'user-agent': 'OfferPilot/2.1 (+https://offerpilot-ai.netlify.app)',
      },
      body: JSON.stringify({
        key_word: keyword,
        id_type: 2,
        limit: 10,
        cursor: '0',
        search_type: 0,
        sort_type: 0,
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
            view_count?: number;
          };
        };
      }>;
    };

    const companyShort = companyName.split(/[（(\s/]/)[0].toLowerCase();
    const results: LiveInterviewPost[] = [];
    const seen = new Set<string>();

    for (const item of data.data || []) {
      const info = item?.result_model?.article_info;
      if (!info?.article_id || !info.title) continue;
      if (seen.has(info.article_id)) continue;

      const titleLower = info.title.toLowerCase();
      const brief = (info.brief_content || '').replace(/\s+/g, ' ').trim();
      const combined = `${titleLower} ${brief.toLowerCase()}`;

      // 严格相关性过滤：必须是面试/面经/八股/校招/实习类技术文章，且与目标公司或赛道相关
      const isInterviewArticle = /(面经|面试|一面|二面|三面|校招|秋招|春招|实习|八股|手撕)/.test(combined);
      const mentionsCompany = companyShort.length >= 2 && combined.includes(companyShort);
      if (!isInterviewArticle) continue;
      if (!mentionsCompany && results.length >= 2) continue;

      seen.add(info.article_id);
      results.push({
        title: info.title.slice(0, 80),
        url: `https://juejin.cn/post/${info.article_id}`,
        brief: brief.slice(0, 180),
        source: '稀土掘金',
        views: Number(info.view_count) || 0,
      });
      if (results.length >= 4) break;
    }

    return results;
  } catch {
    return [];
  }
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

  // 仅知名大中厂联网检索稀土掘金公开面经；未知小厂诚实跳过，不瞎搜不造假
  let livePosts: LiveInterviewPost[] = [];
  let searchedLive = false;
  let liveSearchNote = '';

  if (profile.isKnownCompany) {
    searchedLive = true;
    livePosts = await fetchLiveJuejinInterviewPosts(profile.canonicalName, track.searchKeyword);
    liveSearchNote =
      livePosts.length > 0
        ? `已命中 100+ 热门企业考情库（${profile.tierLabel}），并实时从稀土掘金检索到 ${livePosts.length} 篇公开面经作为辅助参考。`
        : `已命中 100+ 热门企业考情库（${profile.tierLabel}）；实时公开面经暂未返回更多新帖，已结合企业画像与你贴的 JD 定制方案，也可直接点下方牛客外链查看最新面经。`;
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
          .map((p, i) => `${i + 1}. 《${p.title}》：${p.brief}`)
          .join('\n')
      : '（无额外实时面经摘要，请严格依据企业画像与 JD 作答，绝不编造虚假面经）';

  const system = `你是「OfferPilot 全链路求职备战参谋」。
你需要根据【目标公司画像 + 实时公开面经摘要（如有）+ 岗位名称 + 岗位 JD】，为候选人生成一份高度具体、可直接落地执行的专属备战方案。
铁律：
1. 必须体现不同企业体量与赛道的显著差异（例如：字节跳动重高频手撕+高强度追问；小米/OPPO/vivo Android 岗重 Handler/ANR/OOM/Binder/弱网优化；未知小厂重务实上手和项目演示，绝不胡编小厂不存在的面经！）。
2. resumeFocus 给 3–4 条针对这家公司该岗位的具体简历修改建议（不说空话）。
3. baguTopics 给 4–6 个该岗位最该优先背/理解的具体八股考点，标明 必考/高频/加分 与一句话原因。
4. algoStrategy 给出针对这家公司该岗位的务实刷题策略（比如：字节建议刷 CodeTop 字节前 60 + 力扣 Hot 100；华为建议先在牛客刷 30 道 ACM 输入输出；中小厂前端/AI 应用建议先刷 30 道简单中等 + 高频手写即可，绝不盲目劝人刷 500 题！）。
5. predictedQuestions 给 4–5 道这家公司这个岗位最可能问的真实一面问题（结合 JD 与公开面经）。
6. 严格只输出纯 JSON，字符串内禁止英文双引号 "，一律改用「」。`;

  const prompt = `目标公司：${profile.canonicalName}（${profile.tierLabel} · 已知热门企业=${profile.isKnownCompany ? '是' : '否，中小厂务实处理'}）
目标岗位：${cleanRole}（赛道：${track.label}）
企业真实面风特征：${profile.traits.join('；')}
算法与笔试形式：${profile.codingFormat}（${profile.algoBar}）
典型面试轮次：${profile.typicalRounds}

【实时检索到的公开面经摘要】
${liveDigest}

【目标岗位 JD】
${cleanJd ? cleanJd.slice(0, 2200) : '（未粘贴具体 JD，请结合公司与岗位常规要求生成）'}

请输出 JSON：
{
  "companyProfileSummary": "2-3 句话讲透这家公司这个岗位的真实面试画风和过关关键",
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
