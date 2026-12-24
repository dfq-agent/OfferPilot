'use client';

export interface ByokSettings {
  enabled: boolean;
  presetId: string;
  provider: 'openai' | 'anthropic';
  baseUrl: string;
  model: string;
  apiKey: string;
}

export interface AsrSettings {
  enabled: boolean;
  presetId: string;
  baseUrl: string;
  model: string;
  apiKey: string;
}

export interface AsrProviderPreset {
  id: string;
  name: string;
  baseUrl: string;
  defaultModel: string;
  note: string;
}

export const ASR_PROVIDER_PRESETS: AsrProviderPreset[] = [
  {
    id: 'siliconflow',
    name: '硅基流动 SenseVoiceSmall（国内直连 · 中英混说极准）',
    baseUrl: 'https://api.siliconflow.cn/v1',
    defaultModel: 'FunAudioLLM/SenseVoiceSmall',
    note: '阿里通义开源 SOTA 语音模型，国内直连延迟低、自动加标点，对 Agent/RAG/Kotlin 等技术词识别极准',
  },
  {
    id: 'groq',
    name: 'Groq Whisper-v3-Turbo（海外极速）',
    baseUrl: 'https://api.groq.com/openai/v1',
    defaultModel: 'whisper-large-v3-turbo',
    note: 'Whisper 大模型极速推理版，中英混说精准',
  },
  {
    id: 'openai',
    name: 'OpenAI Whisper',
    baseUrl: 'https://api.openai.com/v1',
    defaultModel: 'whisper-1',
    note: 'OpenAI 官方语音转文字接口',
  },
];

export interface CardMasteryRecord {
  cardId: string;
  level: number; // 0=未学, 1=初懂(1天后复习), 2=稳固(3天后复习), 3=精通(7天后复习)
  lastStudiedAt: string;
  nextReviewAt: string;
  feynmanNote: string;
}

export interface ExternalResourceLink {
  title: string;
  url: string;
  platform: string;
  reason: string;
}

export interface LiveInterviewPost {
  title: string;
  url: string;
  brief: string;
  source: string;
  publishedAt: string; // YYYY-MM-DD
  freshnessLevel: 'fresh_3m' | 'recent_12m' | 'older_18m';
  freshnessLabel: string;
  postTypeLabel: '一手面经复盘' | '硬核真题解析' | '近期面经整理';
  matchLabel: string;
  author?: string;
  views?: number;
  diggs?: number;
}

export interface ParsedExternalPost {
  id: string;
  sourceHint: string;
  authenticityLevel: 'high' | 'medium' | 'low';
  authenticityBadge: string;
  authenticityReason: string;
  freshnessAssessment: string;
  extractedQuestions: string[];
  actionableTakeaways: string[];
  parsedAt: string;
}

export interface TargetBattlePlan {
  companyName: string;
  canonicalCompany: string;
  role: string;
  trackLabel: string;
  tier: string;
  tierLabel: string;
  isKnownCompany: boolean;
  recommendedInterviewStyle: 'strict' | 'balanced' | 'pragmatic';
  interviewStyleLabel: string;
  codingFormat: 'leetcode' | 'acm' | 'practical';
  companyProfileSummary: string;
  interviewTraits: string[];
  typicalRounds: string;
  resumeFocus: string[];
  livePosts: LiveInterviewPost[];
  filteredOutCount?: number;
  maxAgeMonths?: number;
  userImportedPosts?: ParsedExternalPost[];
  searchedLive: boolean;
  liveSearchNote: string;
  baguTopics: Array<{ topic: string; priority: '必考' | '高频' | '加分'; why: string }>;
  matchedCardIds: string[];
  baguLinks: ExternalResourceLink[];
  algoStrategy: string;
  algoLinks: ExternalResourceLink[];
  recommendedProblemSlugs: string[];
  predictedQuestions: string[];
  generatedAt: string;
}

export interface ActiveTargetState {
  company: string;
  role: string;
  jd: string;
  intel: TargetBattlePlan | null;
  updatedAt: string;
}

export interface StudioUiState {
  leftTab: 'edit' | 'audit' | 'tailor';
  activeVariantId: string | null;
  jdCompany: string;
  jdRole: string;
  jdText: string;
}

export interface SandboxUiState {
  activeSlug: string;
  language: string;
  codingMode: 'core' | 'acm';
}

export type ThemeMode = 'light' | 'dark';

export interface AlgoProgressItem {
  solved: boolean;
  note: string;
  updatedAt: string;
}

export interface LearnUiState {
  tab: 'bagu' | 'algo';
  category: string;
  activeCardId: string;
}

export interface ClientProviderPreset {
  id: string;
  name: string;
  region: 'cn' | 'global';
  protocol: 'openai' | 'anthropic';
  baseUrl: string;
  defaultModel: string;
  placeholderModel: string;
  note: string;
}

export const CLIENT_PROVIDER_PRESETS: ClientProviderPreset[] = [
  {
    id: 'deepseek',
    name: 'DeepSeek 官方（国内直连 · 最新推荐）',
    region: 'cn',
    protocol: 'openai',
    baseUrl: 'https://api.deepseek.com/v1',
    defaultModel: 'deepseek-flash',
    placeholderModel: 'deepseek-flash / deepseek-v4-pro',
    note: '国内直连 400ms 极速响应，可选 deepseek-flash 或旗舰 deepseek-v4-pro',
  },
  {
    id: 'siliconflow',
    name: '硅基流动 SiliconFlow（国内直连）',
    region: 'cn',
    protocol: 'openai',
    baseUrl: 'https://api.siliconflow.cn/v1',
    defaultModel: 'deepseek-ai/DeepSeek-V3',
    placeholderModel: 'deepseek-ai/DeepSeek-V3 / Qwen/Qwen2.5-72B-Instruct',
    note: '国内免梯子，多款开源大模型可选',
  },
  {
    id: 'dashscope',
    name: '阿里百炼 Qwen（国内直连）',
    region: 'cn',
    protocol: 'openai',
    baseUrl: 'https://dashscope.aliyuncs.com/compatible-mode/v1',
    defaultModel: 'qwen-plus',
    placeholderModel: 'qwen-plus / qwen-max',
    note: '中文简历与面试场景稳定流畅',
  },
  {
    id: 'zhipu',
    name: '智谱 GLM（国内直连）',
    region: 'cn',
    protocol: 'openai',
    baseUrl: 'https://open.bigmodel.cn/api/paas/v4',
    defaultModel: 'glm-4-plus',
    placeholderModel: 'glm-4-plus / glm-4-air',
    note: '国内免梯子直连',
  },
  {
    id: 'anthropic',
    name: 'Anthropic Claude（深度写简历/压力拷打）',
    region: 'global',
    protocol: 'anthropic',
    baseUrl: 'https://api.anthropic.com',
    defaultModel: 'claude-sonnet-4-20250514',
    placeholderModel: 'claude-sonnet-4-20250514 / claude-3-7-sonnet-latest',
    note: '直连或填写合规 HTTPS 转发端点',
  },
  {
    id: 'openai',
    name: 'OpenAI GPT',
    region: 'global',
    protocol: 'openai',
    baseUrl: 'https://api.openai.com/v1',
    defaultModel: 'gpt-4o',
    placeholderModel: 'gpt-4o / gpt-4.1 / o3-mini',
    note: 'OpenAI 官方或兼容 HTTPS 端点',
  },
  {
    id: 'openrouter',
    name: 'OpenRouter（聚合多模型）',
    region: 'global',
    protocol: 'openai',
    baseUrl: 'https://openrouter.ai/api/v1',
    defaultModel: 'anthropic/claude-3.7-sonnet',
    placeholderModel: 'anthropic/claude-3.7-sonnet / openai/gpt-4o',
    note: '一把 Key 自由切换多款顶配模型',
  },
];

const BYOK_KEY = 'offerpilot_byok_config_v2';
const ASR_KEY = 'offerpilot_asr_config_v1';
const LEARN_KEY = 'offerpilot_learn_progress_v2';
const ACTIVE_TARGET_KEY = 'offerpilot_active_target_v21';
const STUDIO_UI_KEY = 'offerpilot_studio_ui_v21';
const SANDBOX_UI_KEY = 'offerpilot_sandbox_ui_v21';
const LEARN_UI_KEY = 'offerpilot_learn_ui_v21';
const THEME_KEY = 'offerpilot_theme_v3';
const ALGO_PROGRESS_KEY = 'offerpilot_algo_progress_v3';
const LATEST_REVIEW_KEY = 'offerpilot_latest_review_v4';
const REVIEW_HISTORY_KEY = 'offerpilot_review_history_v4';

export const DEFAULT_BYOK: ByokSettings = {
  enabled: false,
  presetId: 'deepseek',
  provider: 'openai',
  baseUrl: 'https://api.deepseek.com/v1',
  model: 'deepseek-flash',
  apiKey: '',
};

export const DEFAULT_ASR: AsrSettings = {
  enabled: false,
  presetId: 'siliconflow',
  baseUrl: 'https://api.siliconflow.cn/v1',
  model: 'FunAudioLLM/SenseVoiceSmall',
  apiKey: '',
};

export function loadAsrSettings(): AsrSettings {
  if (typeof window === 'undefined') return DEFAULT_ASR;
  try {
    const raw = window.localStorage.getItem(ASR_KEY);
    if (!raw) return DEFAULT_ASR;
    return { ...DEFAULT_ASR, ...JSON.parse(raw) };
  } catch {
    return DEFAULT_ASR;
  }
}

export function saveAsrSettings(cfg: AsrSettings) {
  if (typeof window === 'undefined') return;
  window.localStorage.setItem(ASR_KEY, JSON.stringify(cfg));
}

export function getAsrHeaders(cfg?: AsrSettings): Record<string, string> {
  const effective = cfg || loadAsrSettings();
  if (!effective.enabled || !effective.apiKey.trim()) return {};
  return {
    'x-op-asr-base-url': effective.baseUrl.trim(),
    'x-op-asr-model': effective.model.trim(),
    'x-op-asr-api-key': effective.apiKey.trim(),
  };
}

export function loadByokSettings(): ByokSettings {
  if (typeof window === 'undefined') return DEFAULT_BYOK;
  try {
    const raw = window.localStorage.getItem(BYOK_KEY);
    if (!raw) return DEFAULT_BYOK;
    const parsed = { ...DEFAULT_BYOK, ...JSON.parse(raw) };
    if (parsed.presetId === 'deepseek' && parsed.model === 'deepseek-chat') {
      parsed.model = 'deepseek-flash';
    }
    return parsed;
  } catch {
    return DEFAULT_BYOK;
  }
}

export function saveByokSettings(cfg: ByokSettings) {
  if (typeof window === 'undefined') return;
  window.localStorage.setItem(BYOK_KEY, JSON.stringify(cfg));
}

export function getByokHeaders(cfg?: ByokSettings): Record<string, string> {
  const effective = cfg || loadByokSettings();
  if (!effective.enabled || !effective.apiKey.trim()) return {};
  return {
    'x-op-provider': effective.provider,
    'x-op-base-url': effective.baseUrl.trim(),
    'x-op-model': effective.model.trim(),
    'x-op-api-key': effective.apiKey.trim(),
  };
}

export function loadLearnProgress(): Record<string, CardMasteryRecord> {
  if (typeof window === 'undefined') return {};
  try {
    const raw = window.localStorage.getItem(LEARN_KEY);
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
}

export function saveLearnProgress(map: Record<string, CardMasteryRecord>) {
  if (typeof window === 'undefined') return;
  window.localStorage.setItem(LEARN_KEY, JSON.stringify(map));
}

export function computeNextReviewIso(nextLevel: number): string {
  const days = nextLevel <= 1 ? 1 : nextLevel === 2 ? 3 : 7;
  return new Date(Date.now() + days * 24 * 60 * 60 * 1000).toISOString();
}

export function loadActiveTarget(): ActiveTargetState | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(ACTIVE_TARGET_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

export function saveActiveTarget(target: ActiveTargetState | null) {
  if (typeof window === 'undefined') return;
  if (!target) {
    window.localStorage.removeItem(ACTIVE_TARGET_KEY);
  } else {
    window.localStorage.setItem(ACTIVE_TARGET_KEY, JSON.stringify(target));
  }
}

export function loadStudioUiState(): Partial<StudioUiState> {
  if (typeof window === 'undefined') return {};
  try {
    const raw = window.localStorage.getItem(STUDIO_UI_KEY);
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
}

export function saveStudioUiState(patch: Partial<StudioUiState>) {
  if (typeof window === 'undefined') return;
  const next = { ...loadStudioUiState(), ...patch };
  window.localStorage.setItem(STUDIO_UI_KEY, JSON.stringify(next));
}

export function loadSandboxUiState(): Partial<SandboxUiState> {
  if (typeof window === 'undefined') return {};
  try {
    const raw = window.localStorage.getItem(SANDBOX_UI_KEY);
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
}

export function saveSandboxUiState(patch: Partial<SandboxUiState>) {
  if (typeof window === 'undefined') return;
  const next = { ...loadSandboxUiState(), ...patch };
  window.localStorage.setItem(SANDBOX_UI_KEY, JSON.stringify(next));
}

export function loadLearnUiState(): Partial<LearnUiState> {
  if (typeof window === 'undefined') return {};
  try {
    const raw = window.localStorage.getItem(LEARN_UI_KEY);
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
}

export function saveLearnUiState(patch: Partial<LearnUiState>) {
  if (typeof window === 'undefined') return;
  const next = { ...loadLearnUiState(), ...patch };
  window.localStorage.setItem(LEARN_UI_KEY, JSON.stringify(next));
}

export function loadThemeMode(): ThemeMode {
  if (typeof window === 'undefined') return 'light';
  const raw = window.localStorage.getItem(THEME_KEY);
  return raw === 'dark' ? 'dark' : 'light';
}

export function saveThemeMode(mode: ThemeMode) {
  if (typeof window === 'undefined') return;
  window.localStorage.setItem(THEME_KEY, mode);
}

export function loadAlgoProgress(): Record<string, AlgoProgressItem> {
  if (typeof window === 'undefined') return {};
  try {
    const raw = window.localStorage.getItem(ALGO_PROGRESS_KEY);
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
}

export function saveAlgoProgress(map: Record<string, AlgoProgressItem>) {
  if (typeof window === 'undefined') return;
  window.localStorage.setItem(ALGO_PROGRESS_KEY, JSON.stringify(map));
}

export function loadLatestReview<T>(): T | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(LATEST_REVIEW_KEY);
    return raw ? (JSON.parse(raw) as T) : null;
  } catch {
    return null;
  }
}

export function saveLatestReview<T>(report: T | null) {
  if (typeof window === 'undefined') return;
  if (!report) {
    window.localStorage.removeItem(LATEST_REVIEW_KEY);
  } else {
    window.localStorage.setItem(LATEST_REVIEW_KEY, JSON.stringify(report));
  }
}

export function loadReviewHistory<T>(): T[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(REVIEW_HISTORY_KEY);
    return raw ? (JSON.parse(raw) as T[]) : [];
  } catch {
    return [];
  }
}

export function pushReviewHistory<T extends { id: string }>(report: T): T[] {
  if (typeof window === 'undefined') return [report];
  const prev = loadReviewHistory<T>().filter((r) => r.id !== report.id);
  const next = [report, ...prev].slice(0, 8);
  window.localStorage.setItem(REVIEW_HISTORY_KEY, JSON.stringify(next));
  return next;
}
