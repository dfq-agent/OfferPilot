import type {
  RadarJobItem,
  RadarRecruitType,
  RadarRoleFocus,
  RadarTrack,
  RawFetchedJob,
} from './types';

// 严格剔除非计算机技术岗噪音
const HARD_NON_TECH_TITLE_RE =
  /(财务|会计|审计|法务|合规|人力|HRBP|招聘实习生|行政|前台|销售|大客户|客户经理|商务拓展|市场营销|品牌|公关|媒介|主播|直播运营|达人|招商|供应链|采购|物流专员|仓储|药剂|临床|生物信息以外|医药代表|制造工艺|产线|质检|品控|证券|投行|基金经理|柜员|管培生(?!.*(研发|技术|AI|算法|软件|开发))|文案|编辑|记者|翻译|客服|风控审批|培训生(?!.*(研发|技术|AI|算法|软件|开发))|注册运营|行业运营|商业分析|用户增长(?!.*(开发|研发|工程))|关卡策划|美术|原画|动效|平面设计|视觉设计|品牌设计|游戏发行|内容审核)/i;

// 社招高年资标题过滤（防止混入 3-5 年以上社招资深岗）
const SENIOR_SOCIAL_TITLE_RE =
  /(资深|专家|首席|总监|架构师|负责人|Leader|Tech Lead|Principal|Staff|Senior|高级.*(开发|工程师|算法|研发)|P7|P8|3年|5年)/i;

const AI_AGENT_RE =
  /(agent|智能体|大模型|llm|rag|mcp|prompt|提示词|coze|dify|langchain|langgraph|workflow|工作流|aigc|ai应用|ai开发|ai全栈|ai工程|ai平台|ai助手|copilot|多智能体|对话系统|知识库|大模型应用|agentic|claude|openai|eval|大模型评测|ai产品技术|ai coding|搜索智能体)/i;

const ANDROID_RE =
  /(android|安卓|移动客户端|移动端开发|移动端|app开发|手机软件|车机|智能座舱|座舱软件|车载语音|车载应用|车载系统|kotlin|jetpack|compose|flutter|kmp|鸿蒙|harmonyos|播放器sdk|音视频sdk|移动端sdk|端侧研发|端侧开发)/i;

const NON_ANDROID_CLIENT_RE =
  /(pc客户端|桌面客户端|windows客户端|mac客户端|游戏客户端|unity|unreal|ue4|ue5|cocos|强化学习|算法研究|超星计划)/i;

const PURE_IOS_ONLY_RE =
  /(^|[^a-z])ios([^a-z]|$)|swift|objective-c|macos/i;

const BACKEND_FULLSTACK_RE =
  /(后端|服务端|全栈|前端|python|java|golang|go开发|node\.?js|typescript|react|next\.?js|测开|测试开发|软件开发|软件研发|系统开发|应用开发|平台研发|基础设施|infra|云原生|研发工程师|开发工程师|自动化脚本|数据研发|数据工程)/i;

const ALGORITHM_RE =
  /(算法|机器学习|深度学习|nlp|自然语言|cv|计算机视觉|多模态|推荐系统|搜广推|强化学习|rlhf|大模型训练|预训练|语音识别|自动驾驶算法|具身智能算法)/i;

// 100% 基于 JD 原文文本的可核验硬门槛正则
const MASTER_OR_PHD_RE = /(硕士|研究生|博士|\bphd\b|\bm\.?s\.?\b)/i;

const PAPER_OR_TRAINING_RE =
  /(顶会|论文|neurips|icml|iclr|cvpr|acl|emnlp|aaai|sigir|kdd|预训练|微调|\blora\b|rlhf|post-?training|底层算子|\bcuda\b|triton|tensorrt|推理引擎|推理加速|千卡|万卡|分布式训练|量化压缩|编译器|研究科学家|研究员|基座大模型|核心模型训练|强化学习|超星计划|北斗|top\s?seed|算法研究|大模型研究)/i;

const INTERN_EXP_RE =
  /(?:有|具备|具有|拥有|需要).{0,12}(?:实习经验|实习经历|相关实习|开发经验|工作经验|项目经验)|(?:实习经验|实习经历|相关经验|项目经验)(?:者)?优先/i;

const HIGH_BAR_SYS_RE =
  /(高并发|分布式系统|分布式架构|\bacm\b|\bicpc\b|信息学竞赛|算法竞赛)/i;

const EVAL_DATA_TITLE_RE =
  /(评测|eval|数据运营|数据生产|数据工程|标注|质量评估|badcase)/i;

const APP_WORKFLOW_SIGNAL_RE =
  /(应用开发|agent|智能体|工作流|workflow|prompt|提示词|知识库|rag|mcp|coze|dify|langchain|langgraph|自动化|ai应用|ai工具|ai全栈|ai开发|对话|助手|产品实习)/i;

export function cleanText(raw: string | undefined | null): string {
  if (!raw) return '';
  return raw
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/\r\n/g, '\n')
    .replace(/[ \t]+/g, ' ')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

export function isValidDirectUrl(url: string): boolean {
  if (!url) return false;
  const trimmed = url.trim();
  if ((trimmed.match(/https?:\/\//gi) || []).length !== 1) return false;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

export function normalizeRecruitType(
  title: string,
  hint: RawFetchedJob['recruitTypeHint'],
  fullText: string
): RadarRecruitType | null {
  if (/实习|intern/i.test(title) || hint === 'intern') {
    return 'intern';
  }
  if (
    hint === 'campus_2027' ||
    /2027|27届|应届|校招|校园招聘|毕业生/i.test(`${title} ${fullText.slice(0, 300)}`)
  ) {
    return 'campus_2027';
  }
  return null;
}

export function extractTechTags(title: string, jdFull: string): string[] {
  const combined = `${title}\n${jdFull}`;
  const rules: Array<[RegExp, string]> = [
    [/agent|智能体|agentic/i, 'AI Agent'],
    [/rag|检索增强|知识库/i, 'RAG'],
    [/\bmcp\b|function calling|工具调用/i, 'MCP / Tool Use'],
    [/prompt|提示词/i, 'Prompt工程'],
    [/workflow|工作流|coze|dify|langgraph|langchain/i, 'Workflow'],
    [/评测|eval|benchmark/i, 'Agent评测'],
    [/\bpython\b/i, 'Python'],
    [/\bandroid\b|安卓|移动客户端/i, 'Android'],
    [/\bkotlin\b/i, 'Kotlin'],
    [/jetpack|compose/i, 'Jetpack / Compose'],
    [/framework|binder|handler|ams|wms|系统层/i, 'Framework'],
    [/\bndk\b|\bjni\b|c\+\+/i, 'NDK / C++'],
    [/性能|卡顿|启动优化|内存|oom|anr|稳定性/i, '性能优化'],
    [/音视频|播放器|webrtc|ffmpeg|渲染|opengl/i, '音视频/SDK'],
    [/车机|座舱|车载/i, '智能座舱'],
    [/flutter|kmp|跨端|react native|鸿蒙|harmony/i, '跨端/鸿蒙'],
    [/\bjava\b/i, 'Java'],
    [/typescript|react|next\.?js|前端/i, '前端/全栈'],
    [/\bgo\b|golang/i, 'Go'],
    [/大模型|\bllm\b/i, '大模型'],
  ];

  const found: string[] = [];
  for (const [re, label] of rules) {
    if (re.test(combined) && !found.includes(label)) {
      found.push(label);
    }
    if (found.length >= 10) break;
  }
  return found;
}

/**
 * 100% 源自官方标题与 JD 原文的客观门槛事实摘录（绝不做任何无法核验的主观猜测）
 */
export function extractJdSignals(title: string, jdFull: string): {
  jdSignals: string[];
  mentionsMasterOrPhd: boolean;
  mentionsPaperOrTraining: boolean;
  mentionsInternExp: boolean;
  mentionsHighBarSys: boolean;
} {
  const full = `${title}\n${jdFull}`;
  const mentionsMasterOrPhd = MASTER_OR_PHD_RE.test(full);
  const mentionsPaperOrTraining = PAPER_OR_TRAINING_RE.test(full);
  const mentionsInternExp = INTERN_EXP_RE.test(full);
  const mentionsHighBarSys = HIGH_BAR_SYS_RE.test(full);

  const jdSignals: string[] = [];
  if (mentionsMasterOrPhd) jdSignals.push('JD提及：硕博/研究生');
  if (mentionsPaperOrTraining) jdSignals.push('JD提及：论文/模型训练');
  if (mentionsInternExp) jdSignals.push('JD提及：实习/项目经验');
  if (mentionsHighBarSys) jdSignals.push('JD提及：高并发/分布式/竞赛');

  return {
    jdSignals,
    mentionsMasterOrPhd,
    mentionsPaperOrTraining,
    mentionsInternExp,
    mentionsHighBarSys,
  };
}

export function classifyRoleFocus(
  title: string,
  jdFull: string,
  tracks: RadarTrack[],
  mentionsPaperOrTraining: boolean
): RadarRoleFocus {
  const titleAndHead = `${title}\n${jdFull.slice(0, 800)}`;

  if (tracks.includes('android') && !/agent|大模型应用/i.test(title)) {
    return 'mobile_client';
  }
  if (
    mentionsPaperOrTraining &&
    (/算法|研究|训练|微调|预训练|强化学习|推理|算子|多模态/i.test(title) || !APP_WORKFLOW_SIGNAL_RE.test(title))
  ) {
    return 'model_research';
  }
  if (EVAL_DATA_TITLE_RE.test(title)) {
    return 'eval_data';
  }
  if (
    tracks.includes('ai-agent') ||
    APP_WORKFLOW_SIGNAL_RE.test(title) ||
    (tracks.includes('backend-fullstack') && /ai|大模型|agent|python|自动化/i.test(titleAndHead))
  ) {
    return 'app_workflow';
  }
  if (tracks.includes('algorithm')) {
    return 'model_research';
  }
  return 'general_eng';
}

export function classifyRawJob(
  raw: RawFetchedJob,
  syncDate: string,
  prevFirstSeenMap: Map<string, string>,
  assessmentMap?: Map<string, { noWrittenTest: boolean; hint: string }>
): RadarJobItem | null {
  const title = cleanText(raw.title);
  if (!title || title.length < 2) return null;
  if (!isValidDirectUrl(raw.directApplyUrl)) return null;

  // 1. 强过滤非计算机岗位与高年资社招岗
  if (HARD_NON_TECH_TITLE_RE.test(title)) return null;

  const descClean = cleanText(raw.description);
  const reqClean = cleanText(raw.requirement);
  const jdFull = [
    descClean ? `【岗位职责】\n${descClean}` : '',
    reqClean ? `【任职要求】\n${reqClean}` : '',
  ]
    .filter(Boolean)
    .join('\n\n')
    .slice(0, 3200);

  const recruitType = normalizeRecruitType(title, raw.recruitTypeHint, jdFull);
  if (!recruitType) return null;

  if (
    SENIOR_SOCIAL_TITLE_RE.test(title) &&
    !/实习|校招|应届|27届|2027/i.test(title)
  ) {
    return null;
  }

  // 2. 赛道判定
  const tracks: RadarTrack[] = [];
  const titleAndHead = `${title}\n${jdFull.slice(0, 700)}`;

  if (
    AI_AGENT_RE.test(title) ||
    (AI_AGENT_RE.test(titleAndHead) && /ai|大模型|智能|agent|llm/i.test(title) && !/android|安卓|客户端/i.test(title))
  ) {
    tracks.push('ai-agent');
  }

  const matchesAndroidTitle =
    ANDROID_RE.test(title) || (/客户端开发/i.test(title) && !NON_ANDROID_CLIENT_RE.test(title));
  const matchesAndroidBody =
    /android|安卓|kotlin|jetpack/i.test(titleAndHead) &&
    /客户端|移动|app|端侧|座舱|车机|sdk|android|安卓/i.test(title);
  const isPureIos =
    PURE_IOS_ONLY_RE.test(title) && !/android|安卓|移动|客户端|跨端|flutter/i.test(title);

  if ((matchesAndroidTitle || matchesAndroidBody) && !isPureIos && !NON_ANDROID_CLIENT_RE.test(title)) {
    tracks.push('android');
  }

  if (BACKEND_FULLSTACK_RE.test(title)) {
    tracks.push('backend-fullstack');
  }

  if (ALGORITHM_RE.test(title)) {
    tracks.push('algorithm');
  }

  if (tracks.length === 0) return null;

  // 3. 技术栈标签 + 100% 源自原文的客观门槛摘录
  const techTags = extractTechTags(title, jdFull);
  if (tracks.includes('android') && !techTags.includes('Android')) {
    techTags.unshift('Android');
  }
  if (tracks.includes('ai-agent') && !techTags.includes('AI Agent') && /agent|智能体/i.test(titleAndHead)) {
    techTags.unshift('AI Agent');
  }

  const {
    jdSignals,
    mentionsMasterOrPhd,
    mentionsPaperOrTraining,
    mentionsInternExp,
    mentionsHighBarSys,
  } = extractJdSignals(title, jdFull);

  const roleFocus = classifyRoleFocus(title, jdFull, tracks, mentionsPaperOrTraining);

  // 4. 仅在开源 27 届台账确实有公开批次记录时保留客观参考，绝不自行猜测免笔试
  const companyNorm = raw.company.replace(/(集团|科技|汽车|创新|有限.*|app)$/i, '').trim();
  const assessment =
    assessmentMap?.get(raw.company) ||
    assessmentMap?.get(companyNorm) ||
    undefined;
  const publicBatchNote = assessment?.hint ? `${assessment.hint}（具体流程以官网与 HR 通知为准）` : '';

  // 5. 首次入库日与今日新增判断
  const prevFirstSeen = prevFirstSeenMap.get(raw.id);
  const firstSeenDate = prevFirstSeen || syncDate;
  const isNewToday = !prevFirstSeen || prevFirstSeen === syncDate;

  // 6. 摘要与排序分
  const summaryBase = (descClean || reqClean || title).replace(/\n+/g, ' ');
  const jdSummary =
    summaryBase.length > 170 ? `${summaryBase.slice(0, 170)}...` : summaryBase;

  let relevanceScore = 50;
  if (raw.linkKind === 'direct_job') relevanceScore += 22;
  if (roleFocus === 'app_workflow' || roleFocus === 'eval_data') relevanceScore += 14;
  if (roleFocus === 'mobile_client') relevanceScore += 14;
  if (isNewToday) relevanceScore += 8;
  if (raw.companyCategory === '一线大厂' || raw.companyCategory === '手机与端侧') relevanceScore += 6;
  if (roleFocus === 'model_research') relevanceScore -= 10;

  const cities = Array.from(
    new Set(
      (raw.cities || [])
        .map((c) => c.replace(/市$/, '').trim())
        .filter(Boolean)
    )
  ).slice(0, 5);

  return {
    id: raw.id,
    company: raw.company,
    companyCategory: raw.companyCategory,
    title,
    directApplyUrl: raw.directApplyUrl.trim(),
    linkKind: raw.linkKind,
    recruitType,
    tracks,
    roleFocus,
    cities: cities.length > 0 ? cities : ['全国/待确认'],
    department: cleanText(raw.department || '').slice(0, 40),
    jdSummary,
    jdFull: jdFull || title,
    techTags,
    jdSignals,
    mentionsMasterOrPhd,
    mentionsPaperOrTraining,
    mentionsInternExp,
    mentionsHighBarSys,
    publicBatchNote,
    publishedAt: raw.publishedAt || syncDate,
    firstSeenDate,
    isNewToday,
    sourceLabel: raw.sourceLabel,
    relevanceScore,
  };
}
