'use client';

export type UserMode = 'beginner' | 'advanced';

export interface ByokSettings {
  enabled: boolean;
  presetId: string;
  provider: 'openai' | 'anthropic';
  baseUrl: string;
  model: string;
  apiKey: string;
}

export interface CardMasteryRecord {
  cardId: string;
  level: number; // 0=未学, 1=初懂(1天后复习), 2=稳固(3天后复习), 3=精通(7天后复习)
  lastStudiedAt: string;
  nextReviewAt: string;
  feynmanNote: string;
}

const MODE_KEY = 'offerpilot_user_mode_v2';
const BYOK_KEY = 'offerpilot_byok_config_v2';
const LEARN_KEY = 'offerpilot_learn_progress_v2';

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
    name: 'DeepSeek 官方（国内直连）',
    region: 'cn',
    protocol: 'openai',
    baseUrl: 'https://api.deepseek.com/v1',
    defaultModel: 'deepseek-chat',
    placeholderModel: 'deepseek-chat / deepseek-reasoner',
    note: '国内直连低延迟，性价比极高',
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

export const DEFAULT_BYOK: ByokSettings = {
  enabled: false,
  presetId: 'deepseek',
  provider: 'openai',
  baseUrl: 'https://api.deepseek.com/v1',
  model: 'deepseek-chat',
  apiKey: '',
};

export function loadUserMode(): UserMode {
  if (typeof window === 'undefined') return 'beginner';
  const raw = window.localStorage.getItem(MODE_KEY);
  return raw === 'advanced' ? 'advanced' : 'beginner';
}

export function saveUserMode(mode: UserMode) {
  if (typeof window === 'undefined') return;
  window.localStorage.setItem(MODE_KEY, mode);
}

export function loadByokSettings(): ByokSettings {
  if (typeof window === 'undefined') return DEFAULT_BYOK;
  try {
    const raw = window.localStorage.getItem(BYOK_KEY);
    if (!raw) return DEFAULT_BYOK;
    return { ...DEFAULT_BYOK, ...JSON.parse(raw) };
  } catch {
    return DEFAULT_BYOK;
  }
}

export function saveByokSettings(cfg: ByokSettings) {
  if (typeof window === 'undefined') return;
  window.localStorage.setItem(BYOK_KEY, JSON.stringify(cfg));
}

/**
 * 若用户开启了自带模型 Key，则在请求头中临时透传到后端（绝不落库）
 */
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
