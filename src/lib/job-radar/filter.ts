import type { RadarJobItem, RadarPersona } from './types';

export interface RadarFilterParams {
  persona: RadarPersona;
  recruitType: string;
  linkKind: string;
  onlyNewToday: boolean;
  /** 仅看应用/工作流/评测方向（基于标题与 JD 原文客观分类） */
  appFocusOnly: boolean;
  /** 排除 JD 原文提及论文/模型训练/科研算法的岗位 */
  excludeResearch: boolean;
  /** 排除 JD 原文提及硕博/研究生的岗位 */
  excludeMasterPhd: boolean;
  /** 排除 JD 原文提及实习/项目经验要求的岗位 */
  excludeInternExp: boolean;
  topMobileOnly?: boolean;
  techTags: string[];
  tagMode: 'any' | 'all';
  city: string;
  company: string;
  q: string;
}

export function countMatchedTags(job: RadarJobItem, selectedTags: string[]): number {
  if (selectedTags.length === 0) return 0;
  let count = 0;
  for (const tag of selectedTags) {
    if (job.techTags.includes(tag)) count++;
  }
  return count;
}

export function filterAndSortRadarJobs(
  jobs: RadarJobItem[],
  params: RadarFilterParams
): RadarJobItem[] {
  const qLower = params.q.trim().toLowerCase();
  const cityLower = params.city.trim().toLowerCase();
  const companyLower = params.company.trim().toLowerCase();
  const selectedTags = params.techTags.map((t) => t.trim()).filter(Boolean);

  const filtered = jobs.filter((job) => {
    // 1. 客观赛道视角过滤
    if (params.persona === 'ai-agent-beginner') {
      const isAiRelated =
        job.tracks.includes('ai-agent') ||
        job.roleFocus === 'app_workflow' ||
        job.roleFocus === 'eval_data' ||
        (job.tracks.includes('backend-fullstack') &&
          /ai|大模型|python|agent|llm/i.test(`${job.title} ${job.techTags.join(' ')}`));
      if (!isAiRelated) return false;
      if (params.appFocusOnly && job.roleFocus !== 'app_workflow' && job.roleFocus !== 'eval_data') {
        return false;
      }
      if (params.excludeResearch && (job.roleFocus === 'model_research' || job.mentionsPaperOrTraining)) {
        return false;
      }
      if (params.excludeMasterPhd && job.mentionsMasterOrPhd) {
        return false;
      }
      if (params.excludeInternExp && job.mentionsInternExp) {
        return false;
      }
    } else if (params.persona === 'android-exp') {
      if (!job.tracks.includes('android')) return false;
      if (
        params.topMobileOnly &&
        job.companyCategory !== '手机与端侧' &&
        job.companyCategory !== '车企与智驾' &&
        job.companyCategory !== '一线大厂'
      ) {
        return false;
      }
    }

    // 2. 招聘类型
    if (params.recruitType === 'intern' && job.recruitType !== 'intern') return false;
    if (params.recruitType === 'campus_2027' && job.recruitType !== 'campus_2027') return false;

    // 3. 链接精度
    if (params.linkKind === 'direct_job' && job.linkKind !== 'direct_job') return false;

    // 4. 多标签技术栈筛选（支持「任一命中」并集 或「同时满足」交集）
    if (selectedTags.length > 0) {
      const matched = countMatchedTags(job, selectedTags);
      if (params.tagMode === 'all') {
        if (matched < selectedTags.length) return false;
      } else {
        if (matched === 0) return false;
      }
    }

    // 5. 今日新增 / 城市 / 公司 / 关键词
    if (params.onlyNewToday && !job.isNewToday) return false;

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

  // 按多标签命中数优先 + 客观方向排序
  return filtered.sort((a, b) => {
    if (selectedTags.length > 1) {
      const aHits = countMatchedTags(a, selectedTags);
      const bHits = countMatchedTags(b, selectedTags);
      if (aHits !== bHits) return bHits - aHits;
    }

    if (params.persona === 'ai-agent-beginner') {
      const aApp = a.roleFocus === 'app_workflow' || a.roleFocus === 'eval_data';
      const bApp = b.roleFocus === 'app_workflow' || b.roleFocus === 'eval_data';
      if (aApp !== bApp) return aApp ? -1 : 1;
      if (a.recruitType !== b.recruitType) return a.recruitType === 'intern' ? -1 : 1;
      if (a.jdSignals.length !== b.jdSignals.length) return a.jdSignals.length - b.jdSignals.length;
    } else if (params.persona === 'android-exp') {
      const aMobile =
        a.companyCategory === '手机与端侧' ||
        a.companyCategory === '车企与智驾' ||
        a.companyCategory === '一线大厂';
      const bMobile =
        b.companyCategory === '手机与端侧' ||
        b.companyCategory === '车企与智驾' ||
        b.companyCategory === '一线大厂';
      if (a.linkKind !== b.linkKind) return a.linkKind === 'direct_job' ? -1 : 1;
      if (aMobile !== bMobile) return aMobile ? -1 : 1;
    }

    if (a.linkKind !== b.linkKind) return a.linkKind === 'direct_job' ? -1 : 1;
    if (a.isNewToday !== b.isNewToday) return a.isNewToday ? -1 : 1;
    if (a.relevanceScore !== b.relevanceScore) return b.relevanceScore - a.relevanceScore;
    return b.publishedAt.localeCompare(a.publishedAt);
  });
}
