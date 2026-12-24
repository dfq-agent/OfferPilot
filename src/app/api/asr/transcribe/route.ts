import { NextResponse } from 'next/server';
import { validateSafeHttpsBaseUrl } from '@/lib/llm';
import { checkIpRateLimit, extractClientIp } from '@/lib/rate-limit';

export const maxDuration = 45;

function resolveServerAsrConfig() {
  const apiKey =
    process.env.ASR_API_KEY?.trim() ||
    process.env.SILICONFLOW_API_KEY?.trim() ||
    process.env.GROQ_API_KEY?.trim() ||
    '';
  if (!apiKey) return null;

  const baseUrl = (
    process.env.ASR_BASE_URL?.trim() ||
    (process.env.SILICONFLOW_API_KEY?.trim()
      ? 'https://api.siliconflow.cn/v1'
      : process.env.GROQ_API_KEY?.trim()
      ? 'https://api.groq.com/openai/v1'
      : 'https://api.siliconflow.cn/v1')
  ).replace(/\/+$/, '');

  const model =
    process.env.ASR_MODEL?.trim() ||
    (baseUrl.includes('groq.com')
      ? 'whisper-large-v3-turbo'
      : 'FunAudioLLM/SenseVoiceSmall');

  return { apiKey, baseUrl, model };
}

/**
 * 清理 SenseVoice 返回中可能携带的情绪/语种元标记，如 <|zh|><|NEUTRAL|><|Speech|>
 */
function cleanAsrTranscript(raw: string): string {
  return raw
    .replace(/<\|[^|>]+\|>/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

export async function GET() {
  const srv = resolveServerAsrConfig();
  return NextResponse.json({
    serverConfigured: Boolean(srv),
    model: srv?.model || null,
  });
}

export async function POST(req: Request) {
  const started = Date.now();
  try {
    const ip = extractClientIp(req);
    const rate = checkIpRateLimit(`asr:${ip}`, 25, 60_000);
    if (!rate.allowed) {
      return NextResponse.json(
        { error: `语音转写请求过快，请 ${rate.retryAfterSec} 秒后重试` },
        { status: 429 }
      );
    }

    // 1. 优先读取用户本地配置的 BYOK 语音识别 Key，其次读取服务端环境变量
    const headerKey = req.headers.get('x-op-asr-api-key')?.trim();
    const headerUrl = req.headers.get('x-op-asr-base-url')?.trim();
    const headerModel = req.headers.get('x-op-asr-model')?.trim();

    let apiKey = '';
    let baseUrl = '';
    let model = '';

    if (headerKey) {
      apiKey = headerKey;
      baseUrl = validateSafeHttpsBaseUrl(headerUrl || 'https://api.siliconflow.cn/v1');
      model = (headerModel || 'FunAudioLLM/SenseVoiceSmall').slice(0, 120);
    } else {
      const srv = resolveServerAsrConfig();
      if (!srv) {
        return NextResponse.json(
          {
            error:
              '尚未配置高精度语音识别 Key（可在右上角「模型设置 → 高精度语音识别」填入硅基流动 API Key，或使用浏览器实时语音 + DeepSeek 纠错）',
          },
          { status: 400 }
        );
      }
      apiKey = srv.apiKey;
      baseUrl = srv.baseUrl;
      model = srv.model;
    }

    const formData = await req.formData();
    const file = formData.get('file');
    const promptHint = String(formData.get('prompt') || '').slice(0, 220);

    if (!(file instanceof Blob) || file.size === 0) {
      return NextResponse.json({ error: '未收到有效录音数据，请检查麦克风权限' }, { status: 400 });
    }
    if (file.size > 15 * 1024 * 1024) {
      return NextResponse.json({ error: '单段录音请控制在 15MB（约 5 分钟）以内' }, { status: 400 });
    }

    const ext = file.type.includes('mp4')
      ? 'm4a'
      : file.type.includes('ogg')
      ? 'ogg'
      : file.type.includes('wav')
      ? 'wav'
      : 'webm';

    const upstreamForm = new FormData();
    upstreamForm.append('file', file, `interview-answer.${ext}`);
    upstreamForm.append('model', model);
    if (promptHint && !model.toLowerCase().includes('sensevoice')) {
      upstreamForm.append('prompt', promptHint);
    }

    const upstreamRes = await fetch(`${baseUrl}/audio/transcriptions`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
      },
      body: upstreamForm,
      signal: AbortSignal.timeout(25_000),
    });

    const rawText = await upstreamRes.text();
    if (!upstreamRes.ok) {
      return NextResponse.json(
        { error: `语音识别接口返回 HTTP ${upstreamRes.status}：${rawText.slice(0, 180)}` },
        { status: 502 }
      );
    }

    let transcript = '';
    try {
      const parsed = JSON.parse(rawText) as { text?: string };
      transcript = cleanAsrTranscript(parsed.text || '');
    } catch {
      transcript = cleanAsrTranscript(rawText);
    }

    return NextResponse.json({
      text: transcript,
      model,
      latencyMs: Date.now() - started,
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : '语音转文字失败，请重试' },
      { status: 500 }
    );
  }
}
