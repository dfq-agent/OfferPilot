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

function getLlmConfig() {
  const anthropicKey = process.env.ANTHROPIC_API_KEY?.trim();
  const anthropicBase = (
    process.env.ANTHROPIC_BASE_URL?.trim() || 'https://api.deepseek.com/anthropic'
  ).replace(/\/$/, '');
  const openaiKey =
    process.env.DEEPSEEK_API_KEY?.trim() || process.env.OPENAI_API_KEY?.trim();
  const openaiBase = (
    process.env.OPENAI_BASE_URL?.trim() || 'https://api.deepseek.com/v1'
  ).replace(/\/$/, '');
  const model = process.env.MODEL_ID?.trim() || 'deepseek-chat';

  if (anthropicKey) {
    return { mode: 'anthropic' as const, apiKey: anthropicKey, baseUrl: anthropicBase, model };
  }
  if (openaiKey) {
    return { mode: 'openai' as const, apiKey: openaiKey, baseUrl: openaiBase, model };
  }
  return { mode: 'none' as const, apiKey: '', baseUrl: '', model };
}

export function isLiveLlmConfigured(): boolean {
  return getLlmConfig().mode !== 'none';
}

function buildAnthropicMessagesUrl(baseUrl: string): string {
  if (baseUrl.endsWith('/v1/messages')) return baseUrl;
  if (baseUrl.endsWith('/v1')) return `${baseUrl}/messages`;
  return `${baseUrl}/v1/messages`;
}

/**
 * 统一非流式大模型调用（原生兼容 DeepSeek Anthropic 端点与 OpenAI 端点）
 */
export async function callLlmText(options: {
  system: string;
  messages: ChatMessage[];
  temperature?: number;
  maxTokens?: number;
  signal?: AbortSignal;
}): Promise<LlmResult> {
  const cfg = getLlmConfig();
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

    await recordTokenUsage(tokensUsed).catch(() => {});

    return {
      text,
      tokensUsed,
      latencyMs: Date.now() - start,
      provider: `deepseek-anthropic(${cfg.model})`,
      usedFallback: false,
    };
  }

  // OpenAI 兼容端点分支
  const res = await fetch(`${cfg.baseUrl}/chat/completions`, {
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
  await recordTokenUsage(tokensUsed).catch(() => {});

  return {
    text,
    tokensUsed,
    latencyMs: Date.now() - start,
    provider: `deepseek-openai(${cfg.model})`,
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
  // 清理尾逗号，提升大模型 JSON 解析容错率
  sliced = sliced.replace(/,\s*([}\]])/g, '$1');
  return sliced;
}

/**
 * 原生 SSE 流式调用（支持前端 AbortController 实时中断上游大模型生成）
 */
export async function streamLlmText(options: {
  system: string;
  messages: ChatMessage[];
  temperature?: number;
  maxTokens?: number;
  signal?: AbortSignal;
  onToken: (chunk: string) => void;
}): Promise<LlmResult> {
  const cfg = getLlmConfig();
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
          // 忽略非 JSON 心跳行
        }
      }
    }

    const tokensUsed =
      inputTokens + outputTokens ||
      Math.ceil((options.system.length + fullText.length) / 2);
    await recordTokenUsage(tokensUsed).catch(() => {});

    return {
      text: fullText,
      tokensUsed,
      latencyMs: Date.now() - start,
      provider: `deepseek-anthropic(${cfg.model})`,
      usedFallback: false,
    };
  }

  // OpenAI 兼容流式分支
  const res = await fetch(`${cfg.baseUrl}/chat/completions`, {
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
        // 忽略不完整行
      }
    }
  }

  const tokensUsed = Math.ceil((options.system.length + fullText.length) / 2);
  await recordTokenUsage(tokensUsed).catch(() => {});
  return {
    text: fullText,
    tokensUsed,
    latencyMs: Date.now() - start,
    provider: `deepseek-openai(${cfg.model})`,
    usedFallback: false,
  };
}
