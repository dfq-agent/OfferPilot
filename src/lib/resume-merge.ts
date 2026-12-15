import type { SuggestionItem } from '@/components/DiffViewer';

/**
 * 归一化中英文引号、破折号与多余空白，避免 PDF 提取出的换行/弯引号导致精确 replace 静默失败
 */
function normalizeWithIndexMap(text: string): { norm: string; indexMap: number[] } {
  let norm = '';
  const indexMap: number[] = [];
  let prevWasSpace = false;

  for (let i = 0; i < text.length; i++) {
    let ch = text[i];
    if (ch === '“' || ch === '”' || ch === '「' || ch === '」' || ch === '『' || ch === '』' || ch === '"') {
      ch = '"';
    } else if (ch === '‘' || ch === '’' || ch === "'") {
      ch = "'";
    } else if (/\s/.test(ch)) {
      if (prevWasSpace) continue;
      prevWasSpace = true;
      norm += ' ';
      indexMap.push(i);
      continue;
    }
    prevWasSpace = false;
    norm += ch;
    indexMap.push(i);
  }
  return { norm, indexMap };
}

/**
 * 智能将所有用户点选「采纳」的改写建议合并回完整简历文本：
 * 1. 先尝试精确匹配替换；
 * 2. 若因 PDF 换行或「」/“” 引号差异未精确命中，自动回退到归一化定位替换；
 * 3. 若仍未找到（如模型做了轻微总结），返回未自动定位列表供前端明确提示，绝不静默丢弃！
 */
export function applyAcceptedSuggestions(
  rawResume: string,
  suggestions: Pick<SuggestionItem, 'id' | 'originalText' | 'improvedText' | 'accepted' | 'section'>[]
): {
  mergedText: string;
  appliedCount: number;
  unappliedSections: string[];
} {
  let mergedText = rawResume;
  let appliedCount = 0;
  const unappliedSections: string[] = [];

  for (const s of suggestions) {
    if (!s.accepted) continue;
    const orig = s.originalText.trim();
    const impr = s.improvedText.trim();
    if (!orig || !impr) continue;

    if (mergedText.includes(orig)) {
      mergedText = mergedText.replace(orig, impr);
      appliedCount++;
      continue;
    }

    // 归一化容错匹配（兼容 PDF 换行符、多余空格及中英文引号差异）
    const { norm: haystackNorm, indexMap } = normalizeWithIndexMap(mergedText);
    const { norm: needleNorm } = normalizeWithIndexMap(orig);

    const pos = needleNorm.length >= 8 ? haystackNorm.indexOf(needleNorm) : -1;
    if (pos !== -1) {
      const startOrig = indexMap[pos];
      const endPosInNorm = pos + needleNorm.length - 1;
      const endOrig =
        endPosInNorm < indexMap.length ? indexMap[endPosInNorm] + 1 : mergedText.length;
      mergedText =
        mergedText.slice(0, startOrig) + impr + mergedText.slice(endOrig);
      appliedCount++;
    } else {
      unappliedSections.push(s.section);
    }
  }

  return { mergedText, appliedCount, unappliedSections };
}

/**
 * 提取新版简历中的所有待填写占位符（如 [请填写手机号]、[待实测：P95 延迟]），供用户一键可视化填空
 */
export function extractPlaceholders(text: string): string[] {
  const matches = text.match(/\[(?:请填写|待实测|待补充|待填写|如：)[^\]]{1,40}\]/g) || [];
  return Array.from(new Set(matches));
}

/**
 * 计算采纳改写后的预估分提升
 */
export function estimateUpgradedScore(
  baseScore: number,
  suggestions: Pick<SuggestionItem, 'accepted' | 'expectedScoreGain'>[]
): number {
  let gain = 0;
  for (const s of suggestions) {
    if (!s.accepted) continue;
    const m = (s.expectedScoreGain || '').match(/(\d+)/);
    gain += m ? Number(m[1]) : 3;
  }
  return Math.min(98, baseScore + gain);
}
