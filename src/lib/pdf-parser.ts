import { extractText, getDocumentProxy } from 'unpdf';

export interface PositionedTextItem {
  str: string;
  x: number;
  y: number;
  width: number;
  height: number;
}

/**
 * 坐标级双栏 PDF 防乱序排版还原算法：
 * 1. 先检查页面是否存在清晰的左右双栏中缝（x 区间 28%–62% 内的垂直低密度通道）；
 * 2. 若检测到双栏布局，先输出顶部跨栏页眉，再按左栏从上到下、右栏从上到下分别归组为行；
 * 3. 单栏简历则按 y 降序、x 升序自然拼行，避免双栏 PDF 抽出跨栏串行乱码。
 */
export function reconstructPageLinesFromItems(
  items: PositionedTextItem[],
  pageWidth: number
): { lines: string[]; detectedTwoColumn: boolean } {
  const clean = items
    .map((it) => ({ ...it, str: it.str.replace(/\s+/g, ' ').trim() }))
    .filter((it) => it.str.length > 0);

  if (clean.length === 0) {
    return { lines: [], detectedTwoColumn: false };
  }

  const effectiveWidth =
    pageWidth > 0
      ? pageWidth
      : Math.max(...clean.map((i) => i.x + i.width), 595);

  // 检测左右双栏：统计页面中部 [28%, 62%] 的候选分界线，优先 crossings 最少且居中（靠近中缝中心）
  const candidates: Array<{
    splitX: number;
    crossings: number;
    leftCount: number;
    rightCount: number;
  }> = [];

  for (let ratio = 0.28; ratio <= 0.62; ratio += 0.03) {
    const splitX = effectiveWidth * ratio;
    let crossings = 0;
    let leftCount = 0;
    let rightCount = 0;

    for (const item of clean) {
      const startX = item.x;
      const endX = item.x + Math.max(item.width, item.str.length * 4);
      if (startX < splitX - 4 && endX > splitX + 4) {
        crossings += 1;
      } else if (endX <= splitX + 4) {
        leftCount += 1;
      } else {
        rightCount += 1;
      }
    }

    if (
      leftCount >= 6 &&
      rightCount >= 10 &&
      crossings <= Math.max(4, Math.floor(clean.length * 0.08))
    ) {
      candidates.push({ splitX, crossings, leftCount, rightCount });
    }
  }

  let bestSplitX = -1;
  let bestLeftCount = 0;
  let bestRightCount = 0;
  if (candidates.length > 0) {
    const minC = Math.min(...candidates.map((c) => c.crossings));
    const tied = candidates.filter((c) => c.crossings === minC);
    // 同为最少穿越数时取中缝正中央的候选位置
    const chosen = tied[Math.floor(tied.length / 2)];
    bestSplitX = chosen.splitX;
    bestLeftCount = chosen.leftCount;
    bestRightCount = chosen.rightCount;
  }

  const groupIntoLines = (list: PositionedTextItem[]): string[] => {
    if (list.length === 0) return [];
    const sorted = [...list].sort((a, b) => {
      if (Math.abs(b.y - a.y) > 4.5) return b.y - a.y;
      return a.x - b.x;
    });

    const rows: Array<{ y: number; parts: PositionedTextItem[] }> = [];
    for (const item of sorted) {
      const last = rows[rows.length - 1];
      if (last && Math.abs(last.y - item.y) <= 4.5) {
        last.parts.push(item);
      } else {
        rows.push({ y: item.y, parts: [item] });
      }
    }

    return rows
      .map((row) => {
        row.parts.sort((a, b) => a.x - b.x);
        let line = '';
        for (let i = 0; i < row.parts.length; i++) {
          const cur = row.parts[i];
          if (i === 0) {
            line = cur.str;
          } else {
            const prev = row.parts[i - 1];
            const gap = cur.x - (prev.x + prev.width);
            const needSpace =
              gap > 6 ||
              (/[A-Za-z0-9]$/.test(line) && /^[A-Za-z0-9]/.test(cur.str));
            line += (needSpace ? ' ' : '') + cur.str;
          }
        }
        return line.trim();
      })
      .filter(Boolean);
  };

  if (bestSplitX > 0 && bestLeftCount >= 6 && bestRightCount >= 10) {
    // 把横跨分界线的顶部大标题/姓名栏先提取出来，其余严格按左栏→右栏输出
    const spanning: PositionedTextItem[] = [];
    const leftCol: PositionedTextItem[] = [];
    const rightCol: PositionedTextItem[] = [];

    for (const item of clean) {
      const endX = item.x + Math.max(item.width, item.str.length * 4);
      if (item.x < bestSplitX - 4 && endX > bestSplitX + 4) {
        spanning.push(item);
      } else if (endX <= bestSplitX + 4) {
        leftCol.push(item);
      } else {
        rightCol.push(item);
      }
    }

    // 若页面顶部存在高于两栏起始位置的居中页眉（如姓名/求职意向大标题），提至最前输出
    const leftTopY = leftCol.length > 0 ? Math.max(...leftCol.map((i) => i.y)) : 0;
    const rightTopY = rightCol.length > 0 ? Math.max(...rightCol.map((i) => i.y)) : 0;
    const twoColStartY = Math.min(leftTopY, rightTopY);
    const bodyLeft: PositionedTextItem[] = [];
    const bodyRight: PositionedTextItem[] = [];

    for (const item of leftCol) {
      if (twoColStartY > 0 && item.y > twoColStartY + 18) spanning.push(item);
      else bodyLeft.push(item);
    }
    for (const item of rightCol) {
      if (twoColStartY > 0 && item.y > twoColStartY + 18) spanning.push(item);
      else bodyRight.push(item);
    }

    return {
      lines: [
        ...groupIntoLines(spanning),
        ...groupIntoLines(bodyLeft),
        ...groupIntoLines(bodyRight),
      ],
      detectedTwoColumn: true,
    };
  }

  return {
    lines: groupIntoLines(clean),
    detectedTwoColumn: false,
  };
}

export async function extractResumeTextFromPdf(
  buf: Uint8Array
): Promise<{ text: string; detectedTwoColumn: boolean; pageCount: number }> {
  try {
    const pdf = await getDocumentProxy(buf);
    const pageCount = pdf.numPages || 1;
    const allLines: string[] = [];
    let anyTwoCol = false;

    for (let p = 1; p <= pageCount; p++) {
      const page = await pdf.getPage(p);
      const viewport = page.getViewport({ scale: 1.0 });
      const content = await page.getTextContent();
      const positioned: PositionedTextItem[] = [];

      for (const rawItem of content.items) {
        const item = rawItem as {
          str?: string;
          transform?: number[];
          width?: number;
          height?: number;
        };
        if (typeof item.str !== 'string' || !item.str.trim()) continue;
        const tr = item.transform || [1, 0, 0, 1, 0, 0];
        positioned.push({
          str: item.str,
          x: Number(tr[4] || 0),
          y: Number(tr[5] || 0),
          width: Number(item.width || 0),
          height: Number(item.height || Math.abs(tr[3] || 10)),
        });
      }

      const { lines, detectedTwoColumn } = reconstructPageLinesFromItems(
        positioned,
        viewport.width || 595
      );
      if (detectedTwoColumn) anyTwoCol = true;
      allLines.push(...lines);
    }

    const joined = allLines
      .join('\n')
      .replace(
        /\n(教育背景|教育经历|核心课程|主修课程|专业技能|技术能力|核心项目经历|项目与开源经历|项目经历|实习经历|工作经历|校园经历|个人优势|个人总结|自我评价|获奖情况|荣誉奖项)\n/g,
        '\n\n$1\n'
      )
      .replace(/\n{3,}/g, '\n\n')
      .trim();

    if (joined.length >= 20) {
      return { text: joined, detectedTwoColumn: anyTwoCol, pageCount };
    }
  } catch {
    // 回退到 unpdf 基础文本提取
  }

  const { text } = await extractText(buf, { mergePages: true });
  const raw = Array.isArray(text) ? text.join('\n') : String(text || '');
  const cleaned = raw
    .replace(
      /\s+(教育背景|教育经历|核心课程|主修课程|专业技能|技术能力|核心项目经历|项目与开源经历|项目经历|实习经历|工作经历|校园经历|个人优势与工程素养|个人优势|个人总结|自我评价|获奖情况|荣誉奖项)\s+/g,
      '\n\n$1\n'
    )
    .replace(/。\s+/g, '。\n')
    .trim();

  return { text: cleaned, detectedTwoColumn: false, pageCount: 1 };
}
