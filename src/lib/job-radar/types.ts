export type RadarTrack = 'ai-agent' | 'android' | 'backend-fullstack' | 'algorithm';
export type RadarRecruitType = 'intern' | 'campus_2027';
export type RadarLinkKind = 'direct_job' | 'filtered_portal';
export type RadarPersona = 'ai-agent-beginner' | 'android-exp' | 'cs-all';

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
  cities: string[];
  department: string;
  /** 列表页展示的精炼 JD 摘要（约 180 字） */
  jdSummary: string;
  /** 可展开与一键带入 /tailor 的完整 JD 原文 */
  jdFull: string;
  /** 自动提取的技术栈与方向标签 */
  techTags: string[];
  /** 是否适合零实习 AI/Agent 方向小白切入 */
  beginnerFriendly: boolean;
  beginnerReason: string;
  /** 是否属于纯科研/博士/底层算子向（方便入门用户一键隐藏） */
  isResearchHeavy: boolean;
  /** 是否强匹配有 1 年 Android 客户端实习经验的 27 届候选人 */
  androidExpMatch: boolean;
  androidReason: string;
  /** 笔试/免笔试参考 */
  noWrittenTest: boolean;
  writtenTestHint: string;
  /** 官方发布日期 YYYY-MM-DD（如源接口提供） */
  publishedAt: string;
  /** 首次被 OfferPilot 巡检入库的日期 YYYY-MM-DD */
  firstSeenDate: string;
  /** 是否为当日新发现岗位 */
  isNewToday: boolean;
  /** 公开官方来源标识，例如 字节跳动校招官网（飞书ATS） */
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
  beginnerFriendlyCount: number;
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
