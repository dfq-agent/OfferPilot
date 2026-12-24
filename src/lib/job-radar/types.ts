export type RadarTrack = 'ai-agent' | 'android' | 'backend-fullstack' | 'algorithm';
export type RadarRecruitType = 'intern' | 'campus_2027';
export type RadarLinkKind = 'direct_job' | 'filtered_portal';
export type RadarPersona = 'ai-agent-beginner' | 'android-exp' | 'cs-all';

/**
 * 100% 基于标题与 JD 原文关键词的客观岗位方向分类（绝不代表“好进/容易过”）
 */
export type RadarRoleFocus =
  | 'app_workflow'
  | 'eval_data'
  | 'model_research'
  | 'mobile_client'
  | 'general_eng';

export type RadarCompanyCategory =
  | '一线大厂'
  | 'AI 独角兽'
  | '手机与端侧'
  | '车企与智驾'
  | '智能硬件'
  | '中厂与垂类';

export interface RadarJobItem {
  /** 幂等唯一键，例如 feishu:bytedance:7669725958044518661 */
  id: string;
  company: string;
  companyCategory: RadarCompanyCategory;
  title: string;
  /** 指向单个岗位官方投递页，或预填关键词的定向职位列表页 */
  directApplyUrl: string;
  linkKind: RadarLinkKind;
  recruitType: RadarRecruitType;
  tracks: RadarTrack[];
  /** 客观岗位方向分类 */
  roleFocus: RadarRoleFocus;
  cities: string[];
  department: string;
  /** 列表页展示的精炼 JD 摘要（约 170 字） */
  jdSummary: string;
  /** 可展开与一键带入 /tailor 的完整 JD 原文 */
  jdFull: string;
  /** 自动提取的技术栈与方向标签 */
  techTags: string[];
  /** 100% 源自官方 JD 原文的硬门槛事实摘录（原文未提则为空，绝不臆测） */
  jdSignals: string[];
  /** JD 原文是否提及 硕士/研究生/博士 */
  mentionsMasterOrPhd: boolean;
  /** JD 原文是否提及 顶会/论文/预训练/LoRA/微调/RLHF/CUDA/强化学习 */
  mentionsPaperOrTraining: boolean;
  /** JD 原文是否提及 实习经验/相关工作经验要求 */
  mentionsInternExp: boolean;
  /** JD 原文是否提及 高并发/分布式系统/ACM/ICPC */
  mentionsHighBarSys: boolean;
  /** 公开 27 届校招批次参考（仅来源于开源核验台账，无记录则为空，绝不编造免笔试） */
  publicBatchNote: string;
  /** 官方发布日期 YYYY-MM-DD（如源接口提供） */
  publishedAt: string;
  /** 首次被 OfferPilot 巡检入库的日期 YYYY-MM-DD */
  firstSeenDate: string;
  /** 是否为当日新发现岗位 */
  isNewToday: boolean;
  /** 公开官方来源标识，例如 字节跳动官网（单岗直投） */
  sourceLabel: string;
  /** 排序分（内部用） */
  relevanceScore: number;
}

export interface AdapterSyncStat {
  source: string;
  ok: boolean;
  fetchedCount: number;
  keptCount: number;
  durationMs: number;
  error?: string;
}

export interface RadarSnapshot {
  version: number;
  generatedAt: string;
  syncDate: string;
  totalJobs: number;
  directJobCount: number;
  filteredPortalCount: number;
  newTodayCount: number;
  aiAgentInternCount: number;
  appWorkflowInternCount: number;
  androidCount: number;
  companyCount: number;
  adapterStats: AdapterSyncStat[];
  jobs: RadarJobItem[];
}

export interface RawFetchedJob {
  id: string;
  company: string;
  companyCategory: RadarCompanyCategory;
  title: string;
  directApplyUrl: string;
  linkKind: RadarLinkKind;
  recruitTypeHint: 'intern' | 'campus_2027' | 'unknown';
  cities: string[];
  department?: string;
  description: string;
  requirement?: string;
  publishedAt?: string;
  sourceLabel: string;
  noWrittenTestHint?: boolean;
  writtenTestHint?: string;
}
