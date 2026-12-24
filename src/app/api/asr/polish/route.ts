import { NextResponse } from 'next/server';
import { z } from 'zod';
import { callLlmJson, extractLlmOverrideFromRequest } from '@/lib/llm';
import { checkDailyBudget, checkIpRateLimit, extractClientIp } from '@/lib/rate-limit';

export const maxDuration = 25;

const PolishReqSchema = z.object({
  rawText: z.string().min(1).max(3000),
  contextRole: z.string().max(100).optional().default('计算机软件研发'),
  lastQuestion: z.string().max(400).optional().default(''),
});

const PolishResSchema = z.object({
  polishedText: z.string(),
});

/**
 * 语音口述技术词纠偏与补标点（走现有 DeepSeek-Flash，无需额外 ASR Key）：
 * 只修正谐音误识别的技术术语（如 诶整->Agent、考特林->Kotlin、那个->RAG、法斯特API->FastAPI）并补全标点，
 * 严禁替候选人编造或扩写任何没说过的内容！
 */
export async function POST(req: Request) {
  try {
    const body = PolishReqSchema.parse(await req.json());
    const raw = body.rawText.trim();
    if (raw.length < 3) {
      return NextResponse.json({ polishedText: raw, changed: false });
    }

    const override = extractLlmOverrideFromRequest(req);
    const ip = extractClientIp(req);
    const allowLlm =
      Boolean(override) ||
      (checkIpRateLimit(`asr-polish:${ip}`, 40, 60_000).allowed &&
        (await checkDailyBudget()).allowed);

    if (!allowLlm) {
      return NextResponse.json({ polishedText: raw, changed: false });
    }

    const res = await callLlmJson({
      system: `你是计算机技术面试语音转文字的「极速纠偏器」。
规则极其严格：
1. 只做两件事：① 把语音识别产生的谐音错别字、中英技术词误识别纠正为标准写法（如 Agent、RAG、MCP、Prompt、Workflow、FastAPI、Python、LangGraph、Coze、Kotlin、Jetpack Compose、Handler、Looper、Binder、RecyclerView、ANR、OOM、Redis、MySQL、HTTP、SSE 等）；② 加上自然通顺的中文标点并去掉极明显卡顿重复词；
2. 严禁扩写、严禁编造候选人没说过的技术细节、严禁把答错的内容改成答对！必须 100% 忠实于原话意思；
3. 输出纯 JSON：{"polishedText":"..."}。`,
      prompt: `目标岗位：${body.contextRole}\n面试官上一题：${body.lastQuestion || '无'}\n原始语音转文字：${raw}`,
      schema: PolishResSchema,
      temperature: 0.1,
      maxTokens: 700,
      signal: AbortSignal.timeout(10_000),
      override,
    });

    const polished = res.data.polishedText.trim() || raw;
    return NextResponse.json({
      polishedText: polished,
      changed: polished !== raw,
    });
  } catch {
    return NextResponse.json({ polishedText: '', changed: false }, { status: 200 });
  }
}
