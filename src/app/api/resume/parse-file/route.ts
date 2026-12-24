import { NextResponse } from 'next/server';
import { extractTextFromDocxBuffer } from '@/lib/docx-parser';
import { extractResumeTextFromPdf } from '@/lib/pdf-parser';
import {
  buildResumeFromCalibratedBlocks,
  extractImportBlocks,
} from '@/lib/resume-import';
import {
  StructuredResumeSchema,
  type StructuredResume,
} from '@/lib/resume-schema';
import {
  callLlmJson,
  extractLlmOverrideFromRequest,
  isLiveLlmConfigured,
} from '@/lib/llm';
import { checkDailyBudget, checkIpRateLimit, extractClientIp } from '@/lib/rate-limit';

export const maxDuration = 60;

async function tryAiStructureResume(
  rawText: string,
  fallback: StructuredResume,
  req: Request
): Promise<{ structured: StructuredResume; usedAiStructuring: boolean }> {
  const override = extractLlmOverrideFromRequest(req);
  if (!isLiveLlmConfigured(override)) {
    return { structured: fallback, usedAiStructuring: false };
  }

  if (!override) {
    const ip = extractClientIp(req);
    const rate = checkIpRateLimit(`parse-resume:${ip}`, 20, 60_000);
    if (!rate.allowed) {
      return { structured: fallback, usedAiStructuring: false };
    }
    const budget = await checkDailyBudget();
    if (!budget.allowed) {
      return { structured: fallback, usedAiStructuring: false };
    }
  }

  const system = `你是「OfferPilot 简历结构化清洗引擎」。
请把用户上传的 PDF/Word 简历原文，**零编造、零丢失**地整理成干净的结构化 JSON。
铁律：
1. **绝对禁止编造任何原文没有的公司、学校、日期、技术词、数据或经历**；
2. 专门修复 PDF 抽取常见错位：
   - 孤立的邮箱、手机号、城市、GitHub、求职意向必须放回 profile，绝不能塞进 experiences；
   - 被拆断的英文技术栈行（如 ": Jetpack Compose, Retrofit, Room, Hilt"）必须拼接完整并放进 skills；
   - 被拆断的型号/指标碎片（如 "/ MS1 / MS10 / MX1"）必须拼回原本所属的那条项目/实习描述中，不要单独拆成一条残缺 bullet；
3. 实习经历标 type="internship"，项目经历标 type="project"；保留全部重要事实细节；
4. 严格输出纯 JSON，不要包含任何 Markdown 代码块或多余文字。`;

  const prompt = `【简历原文】\n${rawText.slice(0, 6500)}\n\n请严格按如下 JSON 结构返回：\n{"profile":{"name":"","targetRole":"","phone":"","email":"","city":"","github":"","website":"","photoDataUrl":""},"education":[{"id":"edu-1","school":"","major":"","degree":"","period":"","details":""}],"skills":[{"id":"skill-1","category":"核心技术栈","items":""}],"experiences":[{"id":"exp-1","type":"internship","title":"","role":"","period":"","link":"","summary":"","bullets":[""]}],"summary":[""],"other":[""]}`;

  try {
    const res = await callLlmJson({
      system,
      prompt,
      schema: StructuredResumeSchema,
      temperature: 0.1,
      maxTokens: 3200,
      signal: AbortSignal.timeout(18_000),
      override,
    });

    const aiData = res.data;
    // 防御性校验：若 AI 漏掉了关键内容则回退保底字段
    const merged: StructuredResume = {
      profile: {
        name: aiData.profile.name?.trim() || fallback.profile.name,
        targetRole: aiData.profile.targetRole?.trim() || fallback.profile.targetRole,
        phone: aiData.profile.phone?.trim() || fallback.profile.phone,
        email: aiData.profile.email?.trim() || fallback.profile.email,
        city: aiData.profile.city?.trim() || fallback.profile.city,
        github: aiData.profile.github?.trim() || fallback.profile.github,
        website: aiData.profile.website?.trim() || fallback.profile.website,
        photoDataUrl: '',
      },
      education:
        aiData.education.length > 0 ? aiData.education : fallback.education,
      skills: aiData.skills.length > 0 ? aiData.skills : fallback.skills,
      experiences:
        aiData.experiences.length > 0 ? aiData.experiences : fallback.experiences,
      summary: aiData.summary.length > 0 ? aiData.summary : fallback.summary,
      other: aiData.other.length > 0 ? aiData.other : fallback.other,
    };

    return { structured: merged, usedAiStructuring: true };
  } catch {
    return { structured: fallback, usedAiStructuring: false };
  }
}

export async function POST(req: Request) {
  try {
    const formData = await req.formData();
    const file = formData.get('file');
    const skipAi = formData.get('skipAi') === '1';

    if (!(file instanceof File)) {
      return NextResponse.json(
        { error: '请选择要上传的 PDF / Word (.docx) / TXT / MD 简历文件' },
        { status: 400 }
      );
    }
    if (file.size > 6 * 1024 * 1024) {
      return NextResponse.json({ error: '简历文件大小不能超过 6MB' }, { status: 400 });
    }

    const lower = file.name.toLowerCase();
    let extractedText = '';
    let detectedTwoColumn = false;
    let pageCount = 1;

    if (lower.endsWith('.txt') || lower.endsWith('.md')) {
      extractedText = (await file.text()).trim();
    } else if (lower.endsWith('.doc')) {
      return NextResponse.json(
        {
          error:
            '暂不支持旧版二进制 .doc 格式，请在 Word 或 WPS 中「另存为 .docx 或导出 PDF」后上传，或直接复制简历文字粘贴。',
        },
        { status: 400 }
      );
    } else if (lower.endsWith('.docx')) {
      const buf = Buffer.from(await file.arrayBuffer());
      extractedText = extractTextFromDocxBuffer(buf);
      if (!extractedText) {
        return NextResponse.json(
          { error: '未从该 Word 文档中提取到正文（可能是纯图片简历），请直接粘贴简历文字' },
          { status: 422 }
        );
      }
    } else if (lower.endsWith('.pdf')) {
      const buf = new Uint8Array(await file.arrayBuffer());
      const pdfRes = await extractResumeTextFromPdf(buf);
      extractedText = pdfRes.text;
      detectedTwoColumn = pdfRes.detectedTwoColumn;
      pageCount = pdfRes.pageCount;
      if (!extractedText) {
        return NextResponse.json(
          { error: '未从该 PDF 中提取到文本（可能是纯图片扫描件），请直接粘贴简历文字' },
          { status: 422 }
        );
      }
    } else {
      return NextResponse.json(
        { error: '仅支持 .pdf / .docx / .txt / .md 格式文件' },
        { status: 400 }
      );
    }

    const blocks = extractImportBlocks(extractedText);
    const deterministicStructured = buildResumeFromCalibratedBlocks(blocks);

    const { structured, usedAiStructuring } = skipAi
      ? { structured: deterministicStructured, usedAiStructuring: false }
      : await tryAiStructureResume(extractedText, deterministicStructured, req);

    return NextResponse.json({
      text: extractedText,
      structured,
      blocks,
      usedAiStructuring,
      fileName: file.name,
      detectedTwoColumn,
      pageCount,
    });
  } catch (err) {
    return NextResponse.json(
      { error: `简历解析失败：${err instanceof Error ? err.message : String(err)}` },
      { status: 500 }
    );
  }
}
