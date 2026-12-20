export interface TextChunk {
  chunkIndex: number;
  content: string;
  tokensEstimate: number;
}

export interface ChunkOptions {
  chunkSize?: number;
  overlap?: number;
}

/**
 * 轻量级中英文 Token 估算（中文约 1 字 ~ 1.5 token，英文约 4 字符 ~ 1 token）
 */
export function estimateTokens(text: string): number {
  const cjkCount = (text.match(/[\u4e00-\u9fff]/g) || []).length;
  const nonCjkLen = text.length - cjkCount;
  return Math.max(1, Math.ceil(cjkCount * 1.4 + nonCjkLen / 4));
}

/**
 * 语义边界优先的滑动窗口文本切分器（保留 overlap 防止跨句上下文丢失）
 */
export function chunkText(rawText: string, options: ChunkOptions = {}): TextChunk[] {
  const text = rawText.replace(/\r\n/g, '\n').replace(/[ \t]+/g, ' ').trim();
  if (!text) return [];

  const chunkSize = Math.max(40, options.chunkSize ?? 220);
  const overlap = Math.min(Math.max(0, options.overlap ?? 40), Math.floor(chunkSize / 2));

  if (text.length <= chunkSize) {
    return [{ chunkIndex: 0, content: text, tokensEstimate: estimateTokens(text) }];
  }

  const chunks: TextChunk[] = [];
  let start = 0;
  let chunkIndex = 0;

  while (start < text.length) {
    let end = Math.min(text.length, start + chunkSize);

    // 若未到末尾，尽量在中文/英文句号、分号或换行边界截断，避免把一句话拦腰劈开
    if (end < text.length) {
      const windowSlice = text.slice(start, end);
      const minCut = Math.floor(chunkSize * 0.55);
      let bestBreak = -1;
      for (const sep of ['\n', '。', '！', '？', '；', '. ', '; ']) {
        const idx = windowSlice.lastIndexOf(sep);
        if (idx >= minCut && idx + sep.length > bestBreak) {
          bestBreak = idx + sep.length;
        }
      }
      if (bestBreak > 0) {
        end = start + bestBreak;
      }
    }

    const piece = text.slice(start, end).trim();
    if (piece) {
      chunks.push({
        chunkIndex: chunkIndex++,
        content: piece,
        tokensEstimate: estimateTokens(piece),
      });
    }

    if (end >= text.length) break;
    const nextStart = Math.max(start + 1, end - overlap);
    start = nextStart;
  }

  return chunks;
}
