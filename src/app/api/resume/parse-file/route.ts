import { NextResponse } from 'next/server';
import { extractText } from 'unpdf';
import { extractTextFromDocxBuffer } from '@/lib/docx-parser';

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
      const text = await file.text();
      return NextResponse.json({ text: text.trim(), fileName: file.name });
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
      return NextResponse.json({ text: cleaned, fileName: file.name });
    }

    if (lower.endsWith('.pdf')) {
      const buf = new Uint8Array(await file.arrayBuffer());
      const { text } = await extractText(buf, { mergePages: true });
      const raw = Array.isArray(text) ? text.join('\n') : String(text || '');
      // 恢复常见中文简历分节与条目换行，避免整份 PDF 挤成一整行
      const cleaned = raw
        .replace(
          /\s+(教育背景|教育经历|核心课程|主修课程|专业技能|技术能力|核心项目经历|项目与开源经历|项目经历|实习经历|工作经历|校园经历|个人优势与工程素养|个人优势|个人总结|自我评价|获奖情况|荣誉奖项)\s+/g,
          '\n\n【$1】\n'
        )
        .replace(
          /\s+(前端与全栈：|前端与语言基础：|服务端与数据库：|服务端与数据：|AI 应用工程：|AI 应用开发实践：|后端、数据与工程基础：|工程化与测试：|技术栈：|项目背景：)/g,
          '\n- $1'
        )
        .replace(/。\s+/g, '。\n')
        .trim();
      if (!cleaned) {
        return NextResponse.json(
          { error: '未从该 PDF 中提取到文本（可能是纯图片扫描件），请直接粘贴简历文字' },
          { status: 422 }
        );
      }
      return NextResponse.json({ text: cleaned, fileName: file.name });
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
