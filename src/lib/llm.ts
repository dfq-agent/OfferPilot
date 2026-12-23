import { z } from 'zod';
import { recordTokenUsage } from './rate-limit';

export interface ChatMessage {
  role: 'user' | 'assistant';
  content: string;
}

export interface LlmResult {
  text: string;
  tokensUsed: number;
  latencyMs: number;
  provider: string;
  usedFallback: boolean;
}

export interface LlmOverrideConfig {
  provider: 'openai' | 'anthropic';
  baseUrl: string;
  apiKey: string;
  model: string;
  label?: string;
}

export interface ProviderPreset {
  id: string;
  name: string;
  region: 'cn' | 'global';
  protocol: 'openai' | 'anthropic';
  baseUrl: string;
  defaultModel: string;
  placeholderModel: string;
  note: string;
}

export const BYOK_PROVIDER_PRESETS: ProviderPreset[] = [
  {
    id: 'deepseek',
    name: 'DeepSeek 官方（国内直连 · 最新推荐）',
    region: 'cn',
    protocol: 'openai',
    baseUrl: 'https://api.deepseek.com/v1',
    defaultModel: 'deepseek-flash',
    placeholderModel: 'deepseek-flash / deepseek-v4-pro',
    note: '国内直连 400ms 极速响应，支持 deepseek-flash 与旗舰 deepseek-v4-pro',
  },
  {
    id: 'siliconflow',
    name: '硅基流动 SiliconFlow（国内直连）',
    region: 'cn',
    protocol: 'openai',
    baseUrl: 'https://api.siliconflow.cn/v1',
    defaultModel: 'deepseek-ai/DeepSeek-V3',
    placeholderModel: 'deepseek-ai/DeepSeek-V3 / Qwen/Qwen2.5-72B-Instruct',
    note: '国内免梯子，支持 DeepSeek/Qwen 等多款开源顶配模型',
  },
  {
    id: 'dashscope',
    name: '阿里百炼 Qwen（国内直连）',
    region: 'cn',
    protocol: 'openai',
    baseUrl: 'https://dashscope.aliyuncs.com/compatible-mode/v1',
    defaultModel: 'qwen-plus',
    placeholderModel: 'qwen-plus / qwen-max',
    note: '中文简历与面试场景非常稳',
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
    name: 'Anthropic Claude（顶配写简历/拷打）',
    region: 'global',
    protocol: 'anthropic',
    baseUrl: 'https://api.anthropic.com',
    defaultModel: 'claude-sonnet-4-20250514',
    placeholderModel: 'claude-sonnet-4-20250514 / claude-3-7-sonnet-latest',
    note: '需支持直连或填合规 HTTPS 转发端点',
  },
  {
    id: 'openai',
    name: 'OpenAI GPT',
    region: 'global',
    protocol: 'openai',
    baseUrl: 'https://api.openai.com/v1',
    defaultModel: 'gpt-4o',
    placeholderModel: 'gpt-4o / gpt-4.1 / o3-mini',
    note: 'OpenAI 官方或兼容代理端点',
  },
  {
    id: 'openrouter',
    name: 'OpenRouter（聚合 Claude/GPT/Gemini）',
    region: 'global',
    protocol: 'openai',
    baseUrl: 'https://openrouter.ai/api/v1',
    defaultModel: 'anthropic/claude-3.7-sonnet',
    placeholderModel: 'anthropic/claude-3.7-sonnet / openai/gpt-4o',
    note: '一把 Key 切换全球主流顶配模型',
  },
];

const PRIVATE_HOST_PATTERNS = [
  /^localhost$/i,
  /^127\./,
  /^0\.0\.0\.0$/,
  /^10\./,
  /^192\.168\./,
  /^169\.254\./,
  /^172\.(1[6-9]|2\d|3[01])\./,
  /^\[?::1\]?$/,
  /^\[?fc/i,
  /^\[?fd/i,
  /^\[?fe80:/i,
  /\.local$/i,
  /\.internal$/i,
];

/**
 * 严格防 SSRF 校验：只放行公网 https:// 端点，拦截内网/环回/元数据地址
 */
export function validateSafeHttpsBaseUrl(rawUrl: string): string {
  const trimmed = rawUrl.trim().replace(/\/+$/, '');
  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    throw new Error('模型端点 URL 格式不合法，请输入完整的 https:// 地址');
  }
  if (parsed.protocol !== 'https:') {
    throw new Error('出于安全限制，自定义模型端点仅支持 https:// 协议');
  }
  const host = parsed.hostname.toLowerCase();
  if (!host || PRIVATE_HOST_PATTERNS.some((re) => re.test(host))) {
    throw new Error('禁止访问内网或本地地址，请填写公网 HTTPS 模型接口');
  }
  return parsed.toString().replace(/\/+$/, '');
}

/**
 * 从请求头提取用户浏览器本地保存的 BYOK 模型配置（绝不写入数据库或日志）
 */
export function extractLlmOverrideFromRequest(req: Request): LlmOverrideConfig | undefined {
  const apiKey = req.headers.get('x-op-api-key')?.trim();
  if (!apiKey) return undefined;

  const rawProvider = req.headers.get('x-op-provider')?.trim().toLowerCase();
  const provider: 'openai' | 'anthropic' =
    rawProvider === 'anthropic' ? 'anthropic' : 'openai';
  const rawBaseUrl =
    req.headers.get('x-op-base-url')?.trim() ||
    (provider === 'anthropic' ? 'https://api.anthropic.com' : 'https://api.deepseek.com/v1');
  const model =
    req.headers.get('x-op-model')?.trim() ||
    (provider === 'anthropic' ? 'claude-sonnet-4-20250514' : 'deepseek-flash');

  const safeBaseUrl = validateSafeHttpsBaseUrl(rawBaseUrl);
  return {
    provider,
    baseUrl: safeBaseUrl,
    apiKey,
    model: model.slice(0, 120),
    label: `byok-${provider}(${model.slice(0, 40)})`,
  };
}

function getLlmConfig(override?: LlmOverrideConfig) {
  if (override?.apiKey) {
    return {
      mode: override.provider,
      apiKey: override.apiKey,
      baseUrl: override.baseUrl.replace(/\/$/, ''),
      model: override.model,
      isByok: true,
      label: override.label || `byok-${override.provider}(${override.model})`,
    };
  }

  const anthropicKey = process.env.ANTHROPIC_API_KEY?.trim();
  const anthropicBase = (
    process.env.ANTHROPIC_BASE_URL?.trim() || 'https://api.deepseek.com/anthropic'
  ).replace(/\/$/, '');
  const openaiKey =
    process.env.DEEPSEEK_API_KEY?.trim() || process.env.OPENAI_API_KEY?.trim();
  const openaiBase = (
    process.env.OPENAI_BASE_URL?.trim() || 'https://api.deepseek.com/v1'
  ).replace(/\/$/, '');
  const model = process.env.MODEL_ID?.trim() || 'deepseek-flash';

  if (anthropicKey) {
    return {
      mode: 'anthropic' as const,
      apiKey: anthropicKey,
      baseUrl: anthropicBase,
      model,
      isByok: false,
      label: `deepseek-anthropic(${model})`,
    };
  }
  if (openaiKey) {
    return {
      mode: 'openai' as const,
      apiKey: openaiKey,
      baseUrl: openaiBase,
      model,
      isByok: false,
      label: `deepseek-openai(${model})`,
    };
  }
  return {
    mode: 'none' as const,
    apiKey: '',
    baseUrl: '',
    model,
    isByok: false,
    label: 'none',
  };
}

export function isLiveLlmConfigured(override?: LlmOverrideConfig): boolean {
  return getLlmConfig(override).mode !== 'none';
}

function buildAnthropicMessagesUrl(baseUrl: string): string {
  if (baseUrl.endsWith('/v1/messages')) return baseUrl;
  if (baseUrl.endsWith('/v1')) return `${baseUrl}/messages`;
  return `${baseUrl}/v1/messages`;
}

function buildOpenAiChatUrl(baseUrl: string): string {
  if (baseUrl.endsWith('/chat/completions')) return baseUrl;
  return `${baseUrl}/chat/completions`;
}

/**
 * 统一非流式大模型调用（原生兼容 DeepSeek / OpenAI / Anthropic / BYOK 多端点）
 */
export async function callLlmText(options: {
  system: string;
  messages: ChatMessage[];
  temperature?: number;
  maxTokens?: number;
  signal?: AbortSignal;
  override?: LlmOverrideConfig;
}): Promise<LlmResult> {
  const cfg = getLlmConfig(options.override);
  const start = Date.now();
  if (cfg.mode === 'none') {
    throw new Error('NO_API_KEY_CONFIGURED');
  }

  const temperature = options.temperature ?? 0.4;
  const maxTokens = options.maxTokens ?? 1600;

  if (cfg.mode === 'anthropic') {
    const url = buildAnthropicMessagesUrl(cfg.baseUrl);
    const res = await fetch(url, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        'x-api-key': cfg.apiKey,
        'anthropic-version': '2023-06-01',
      },
      body: JSON.stringify({
        model: cfg.model,
        max_tokens: maxTokens,
        temperature,
        system: options.system,
        messages: options.messages,
      }),
      signal: options.signal,
    });

    if (!res.ok) {
      const errBody = await res.text().catch(() => '');
      throw new Error(`LLM HTTP ${res.status}: ${errBody.slice(0, 200)}`);
    }

    const data = (await res.json()) as {
      content?: Array<{ type: string; text?: string }>;
      usage?: { input_tokens?: number; output_tokens?: number };
    };
    const text = (data.content || [])
      .filter((c) => c.type === 'text' && typeof c.text === 'string')
      .map((c) => c.text)
      .join('\n')
      .trim();

    const tokensUsed =
      (data.usage?.input_tokens ?? 0) + (data.usage?.output_tokens ?? 0) ||
      Math.ceil((options.system.length + text.length) / 2);

    if (!cfg.isByok) {
      await recordTokenUsage(tokensUsed).catch(() => {});
    }

    return {
      text,
      tokensUsed,
      latencyMs: Date.now() - start,
      provider: cfg.label,
      usedFallback: false,
    };
  }

  // OpenAI 兼容端点分支
  const res = await fetch(buildOpenAiChatUrl(cfg.baseUrl), {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      authorization: `Bearer ${cfg.apiKey}`,
    },
    body: JSON.stringify({
      model: cfg.model,
      temperature,
      max_tokens: maxTokens,
      messages: [{ role: 'system', content: options.system }, ...options.messages],
    }),
    signal: options.signal,
  });

  if (!res.ok) {
    const errBody = await res.text().catch(() => '');
    throw new Error(`LLM HTTP ${res.status}: ${errBody.slice(0, 200)}`);
  }

  const data = (await res.json()) as {
    choices?: Array<{ message?: { content?: string } }>;
    usage?: { total_tokens?: number };
  };
  const text = data.choices?.[0]?.message?.content?.trim() || '';
  const tokensUsed =
    data.usage?.total_tokens || Math.ceil((options.system.length + text.length) / 2);
  if (!cfg.isByok) {
    await recordTokenUsage(tokensUsed).catch(() => {});
  }

  return {
    text,
    tokensUsed,
    latencyMs: Date.now() - start,
    provider: cfg.label,
    usedFallback: false,
  };
}

/**
 * 强类型 Zod 结构化输出调用：自动清洗 markdown 代码块、校验 Schema，格式错误自动重试 1 次
 */
export async function callLlmJson<T>(options: {
  system: string;
  prompt: string;
  schema: z.ZodType<T, z.ZodTypeDef, unknown>;
  temperature?: number;
  maxTokens?: number;
  signal?: AbortSignal;
  override?: LlmOverrideConfig;
}): Promise<{ data: T; tokensUsed: number; latencyMs: number; provider: string }> {
  let lastError: unknown;
  let totalTokens = 0;
  const started = Date.now();
  let lastProvider = 'unknown';

  const baseMessages: ChatMessage[] = [{ role: 'user', content: options.prompt }];

  for (let attempt = 0; attempt < 2; attempt++) {
    if (options.signal?.aborted) {
      throw new Error('LLM_REQUEST_ABORTED');
    }
    const msgs: ChatMessage[] =
      attempt === 0
        ? baseMessages
        : [
            ...baseMessages,
            {
              role: 'assistant',
              content: '（上一次输出未通过严格 JSON Schema 校验）',
            },
            {
              role: 'user',
              content: `请严格只输出合法的纯 JSON 对象，不要附加任何解释或 markdown 标记。上次校验错误：${String(lastError).slice(0, 400)}`,
            },
          ];

    const res = await callLlmText({
      system: `${options.system}\n\n【严格 JSON 输出规则】
1. 必须只输出一个完整合法的 JSON 对象，不要输出任何 markdown 围栏或前后说明文字。
2. 所有字符串值内部严禁出现未转义的英文双引号 "，如需引用词语请一律使用中文书名号或「」。
3. 字符串内部不要包含真实换行符，需要换行请写 \\n。`,
      messages: msgs,
      temperature: options.temperature ?? 0.15,
      maxTokens: options.maxTokens ?? 3200,
      signal: options.signal,
      override: options.override,
    });

    totalTokens += res.tokensUsed;
    lastProvider = res.provider;

    try {
      const cleaned = extractJsonString(res.text);
      const parsed = JSON.parse(cleaned);
      const validated = options.schema.parse(parsed);
      return {
        data: validated,
        tokensUsed: totalTokens,
        latencyMs: Date.now() - started,
        provider: lastProvider,
      };
    } catch (err) {
      lastError = err;
    }
  }

  throw new Error(`Zod JSON 校验重试后仍失败: ${String(lastError)}`);
}

export function extractJsonString(raw: string): string {
  const fenced = raw.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const candidate = (fenced ? fenced[1] : raw).trim();
  const firstBrace = candidate.indexOf('{');
  const firstBracket = candidate.indexOf('[');
  let start = -1;
  if (firstBrace !== -1 && firstBracket !== -1) {
    start = Math.min(firstBrace, firstBracket);
  } else {
    start = Math.max(firstBrace, firstBracket);
  }
  if (start === -1) return candidate;
  const openChar = candidate[start];
  const closeChar = openChar === '{' ? '}' : ']';
  const end = candidate.lastIndexOf(closeChar);
  let sliced = end > start ? candidate.slice(start, end + 1) : candidate;
  sliced = sliced.replace(/,\s*([}\]])/g, '$1');
  return sliced;
}

/**
 * 原生 SSE 流式调用（支持前端 AbortController 实时中断与 BYOK 模型覆盖）
 */
export async function streamLlmText(options: {
  system: string;
  messages: ChatMessage[];
  temperature?: number;
  maxTokens?: number;
  signal?: AbortSignal;
  override?: LlmOverrideConfig;
  onToken: (chunk: string) => void;
}): Promise<LlmResult> {
  const cfg = getLlmConfig(options.override);
  const start = Date.now();
  if (cfg.mode === 'none') {
    throw new Error('NO_API_KEY_CONFIGURED');
  }

  if (cfg.mode === 'anthropic') {
    const url = buildAnthropicMessagesUrl(cfg.baseUrl);
    const res = await fetch(url, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        'x-api-key': cfg.apiKey,
        'anthropic-version': '2023-06-01',
      },
      body: JSON.stringify({
        model: cfg.model,
        max_tokens: options.maxTokens ?? 1200,
        temperature: options.temperature ?? 0.5,
        system: options.system,
        messages: options.messages,
        stream: true,
      }),
      signal: options.signal,
    });

    if (!res.ok || !res.body) {
      const errBody = await res.text().catch(() => '');
      throw new Error(`Stream HTTP ${res.status}: ${errBody.slice(0, 200)}`);
    }

    const reader = res.body.getReader();
    const decoder = new TextDecoder();
    let buffer = '';
    let fullText = '';
    let inputTokens = 0;
    let outputTokens = 0;

    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      const lines = buffer.split('\n');
      buffer = lines.pop() || '';

      for (const line of lines) {
        const trimmed = line.trim();
        if (!trimmed.startsWith('data:')) continue;
        const payload = trimmed.slice(5).trim();
        if (!payload || payload === '[DONE]') continue;
        try {
          const evt = JSON.parse(payload) as {
            type?: string;
            delta?: { type?: string; text?: string };
            message?: { usage?: { input_tokens?: number } };
            usage?: { output_tokens?: number };
          };
          if (evt.type === 'content_block_delta' && evt.delta?.text) {
            fullText += evt.delta.text;
            options.onToken(evt.delta.text);
          } else if (evt.type === 'message_start' && evt.message?.usage?.input_tokens) {
            inputTokens = evt.message.usage.input_tokens;
          } else if (evt.type === 'message_delta' && evt.usage?.output_tokens) {
            outputTokens = evt.usage.output_tokens;
          }
        } catch {
          // ignore heartbeat
        }
      }
    }

    const tokensUsed =
      inputTokens + outputTokens ||
      Math.ceil((options.system.length + fullText.length) / 2);
    if (!cfg.isByok) {
      await recordTokenUsage(tokensUsed).catch(() => {});
    }

    return {
      text: fullText,
      tokensUsed,
      latencyMs: Date.now() - start,
      provider: cfg.label,
      usedFallback: false,
    };
  }

  // OpenAI 兼容流式分支
  const res = await fetch(buildOpenAiChatUrl(cfg.baseUrl), {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      authorization: `Bearer ${cfg.apiKey}`,
    },
    body: JSON.stringify({
      model: cfg.model,
      temperature: options.temperature ?? 0.5,
      max_tokens: options.maxTokens ?? 1200,
      stream: true,
      messages: [{ role: 'system', content: options.system }, ...options.messages],
    }),
    signal: options.signal,
  });

  if (!res.ok || !res.body) {
    const errBody = await res.text().catch(() => '');
    throw new Error(`Stream HTTP ${res.status}: ${errBody.slice(0, 200)}`);
  }

  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';
  let fullText = '';

  while (true) {
    const { value, done } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    const lines = buffer.split('\n');
    buffer = lines.pop() || '';
    for (const line of lines) {
      const trimmed = line.trim();
      if (!trimmed.startsWith('data:')) continue;
      const payload = trimmed.slice(5).trim();
      if (!payload || payload === '[DONE]') continue;
      try {
        const evt = JSON.parse(payload) as {
          choices?: Array<{ delta?: { content?: string } }>;
        };
        const delta = evt.choices?.[0]?.delta?.content;
        if (delta) {
          fullText += delta;
          options.onToken(delta);
        }
      } catch {
        // ignore
      }
    }
  }

  const tokensUsed = Math.ceil((options.system.length + fullText.length) / 2);
  if (!cfg.isByok) {
    await recordTokenUsage(tokensUsed).catch(() => {});
  }
  return {
    text: fullText,
    tokensUsed,
    latencyMs: Date.now() - start,
    provider: cfg.label,
    usedFallback: false,
  };
}
