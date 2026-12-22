import { NextResponse } from 'next/server';
import { extractTextFromDocxBuffer } from '@/lib/docx-parser';
import { extractResumeTextFromPdf } from '@/lib/pdf-parser';
import { parseRawTextToStructuredResume } from '@/lib/resume-schema';

export async function POST(req: Request) {
  try {
    const formData = await req.formData();
    const file = formData.get('file');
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
    if (lower.endsWith('.txt') || lower.endsWith('.md')) {
      const text = (await file.text()).trim();
      const structured = parseRawTextToStructuredResume(text);
      return NextResponse.json({
        text,
        structured,
        fileName: file.name,
        detectedTwoColumn: false,
      });
    }

    if (lower.endsWith('.doc')) {
      return NextResponse.json(
        {
          error:
            '暂不支持旧版二进制 .doc 格式，请在 Word 或 WPS 中「另存为 .docx 或导出 PDF」后上传，或直接复制简历文字粘贴。',
        },
        { status: 400 }
      );
    }

    if (lower.endsWith('.docx')) {
      const buf = Buffer.from(await file.arrayBuffer());
      const cleaned = extractTextFromDocxBuffer(buf);
      if (!cleaned) {
        return NextResponse.json(
          { error: '未从该 Word 文档中提取到正文（可能是纯图片简历），请直接粘贴简历文字' },
          { status: 422 }
        );
      }
      const structured = parseRawTextToStructuredResume(cleaned);
      return NextResponse.json({
        text: cleaned,
        structured,
        fileName: file.name,
        detectedTwoColumn: false,
      });
    }

    if (lower.endsWith('.pdf')) {
      const buf = new Uint8Array(await file.arrayBuffer());
      const { text: cleaned, detectedTwoColumn, pageCount } =
        await extractResumeTextFromPdf(buf);
      if (!cleaned) {
        return NextResponse.json(
          { error: '未从该 PDF 中提取到文本（可能是纯图片扫描件），请直接粘贴简历文字' },
          { status: 422 }
        );
      }
      const structured = parseRawTextToStructuredResume(cleaned);
      return NextResponse.json({
        text: cleaned,
        structured,
        fileName: file.name,
        detectedTwoColumn,
        pageCount,
      });
    }

    return NextResponse.json(
      { error: '仅支持 .pdf / .docx / .txt / .md 格式文件' },
      { status: 400 }
    );
  } catch (err) {
    return NextResponse.json(
      { error: `简历解析失败：${err instanceof Error ? err.message : String(err)}` },
      { status: 500 }
    );
  }
}
