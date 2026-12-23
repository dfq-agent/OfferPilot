import type { StructuredResume } from '@/lib/resume-schema';

export interface HighlightedPhrase {
  phrase: string;
  reason: string;
  severity: 'critical' | 'warn';
}

export interface SideBySideQuestionReview {
  id: string; // Q01, Q02...
  topic: string;
  interviewerIntent: string;
  rating: 'good' | 'improve' | 'critical';
  originalAnswer: string;
  highlightedPhrases: HighlightedPhrase[];
  whatsGood: string[];
  whatsWrong: string[];
  improvedScript: string;
  whatChanged: string[];
}

export interface ResumeWritebackSuggestion {
  id: string;
  sourceQuestionId: string;
  section: string;
  expId?: string;
  bulletIndex?: number;
  changeType: 'soften_risk' | 'add_detail' | 'calibrate';
  changeLabel: string;
  reason: string;
  beforeText: string;
  afterText: string;
  applied?: boolean;
}

export interface InterviewReviewReport {
  id: string;
  sourceType: 'transcript' | 'mock_session';
  sessionId?: string;
  company: string;
  role: string;
  roundLabel: string;
  analyzedAt: string;
  overallVerdict: string;
  goodCount: number;
  improveCount: number;
  criticalCount: number;
  topStrengths: string[];
  topIssues: string[];
  nextRoundPriorities: string[];
  questionReviews: SideBySideQuestionReview[];
  writebackSuggestions: ResumeWritebackSuggestion[];
}

export interface ResumeBulletDiffItem {
  expId: string;
  expTitle: string;
  bulletIndex: number;
  before: string;
  after: string;
  changed: boolean;
}

/**
 * 计算母版简历与 JD 定制版之间的逐条差异（用于 Step 2 红绿改动对照）
 */
export function computeResumeBulletDiffs(
  master: StructuredResume,
  variant: StructuredResume
): {
  changedBullets: ResumeBulletDiffItem[];
  reorderedSkills: boolean;
  masterSkillOrder: string[];
  variantSkillOrder: string[];
} {
  const changedBullets: ResumeBulletDiffItem[] = [];
  const masterExpMap = new Map(master.experiences.map((e) => [e.id, e]));

  for (const vExp of variant.experiences) {
    const mExp = masterExpMap.get(vExp.id);
    if (!mExp) continue;
    vExp.bullets.forEach((afterText, bIdx) => {
      const beforeText = mExp.bullets[bIdx] ?? '';
      if (beforeText.trim() !== afterText.trim()) {
        changedBullets.push({
          expId: vExp.id,
          expTitle: vExp.title || mExp.title || '项目经历',
          bulletIndex: bIdx,
          before: beforeText,
          after: afterText,
          changed: true,
        });
      }
    });
  }

  const masterSkillOrder = master.skills.map((s) => s.category);
  const variantSkillOrder = variant.skills.map((s) => s.category);
  const reorderedSkills =
    masterSkillOrder.length === variantSkillOrder.length &&
    masterSkillOrder.some((c, i) => variantSkillOrder[i] !== c);

  return { changedBullets, reorderedSkills, masterSkillOrder, variantSkillOrder };
}

/**
 * 将用户勾选确认的面试反哺建议安全回写到母版简历（Step 6 零造假口径校准）
 */
export function applyWritebackSuggestions(
  master: StructuredResume,
  suggestions: ResumeWritebackSuggestion[],
  approvedIds: string[]
): {
  updatedResume: StructuredResume;
  appliedCount: number;
} {
  const approvedSet = new Set(approvedIds);
  const next: StructuredResume = JSON.parse(JSON.stringify(master));
  let appliedCount = 0;

  for (const sug of suggestions) {
    if (!approvedSet.has(sug.id)) continue;
    const afterClean = sug.afterText.trim();
    if (!afterClean) continue;

    // 1. 优先精确按 expId + bulletIndex 定位替换
    if (sug.expId && typeof sug.bulletIndex === 'number') {
      const targetExp = next.experiences.find((e) => e.id === sug.expId);
      if (targetExp && sug.bulletIndex >= 0 && sug.bulletIndex < targetExp.bullets.length) {
        targetExp.bullets[sug.bulletIndex] = afterClean;
        appliedCount += 1;
        continue;
      }
    }

    // 2. 次优：按 beforeText 模糊匹配定位
    let matched = false;
    if (sug.beforeText && sug.beforeText.trim().length >= 6) {
      const needle = sug.beforeText.trim().slice(0, 24);
      for (const exp of next.experiences) {
        const idx = exp.bullets.findIndex(
          (b) => b.trim() === sug.beforeText.trim() || b.includes(needle)
        );
        if (idx >= 0) {
          exp.bullets[idx] = afterClean;
          appliedCount += 1;
          matched = true;
          break;
        }
      }
    }

    // 3. 若是纯新增真实证据细节且原句为空，追加到第一段经历
    if (!matched && sug.changeType === 'add_detail' && next.experiences.length > 0) {
      if (!next.experiences[0].bullets.includes(afterClean)) {
        next.experiences[0].bullets.push(afterClean);
        appliedCount += 1;
      }
    }
  }

  return { updatedResume: next, appliedCount };
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function renderHighlightedHtml(
  original: string,
  highlights: HighlightedPhrase[]
): string {
  let html = escapeHtml(original);
  for (const h of highlights) {
    const clean = h.phrase.trim();
    if (clean.length < 2) continue;
    const escapedPhrase = escapeHtml(clean);
    if (!html.includes(escapedPhrase)) continue;
    const cls = h.severity === 'critical' ? 'hl-crit' : 'hl-warn';
    const titleAttr = escapeHtml(h.reason);
    html = html.replace(
      escapedPhrase,
      `<mark class="${cls}" title="${titleAttr}">${escapedPhrase}</mark>`
    );
  }
  return html.replace(/\n/g, '<br/>');
}

/**
 * 导出单文件「暖米白 + 墨绿」左右对照深度面试复盘 HTML 报告（离线双击即可打开）
 */
export function buildDebriefHtmlReport(report: InterviewReviewReport): string {
  const ratingBadge = (r: SideBySideQuestionReview['rating']) =>
    r === 'good'
      ? '<span class="badge good">答得不错</span>'
      : r === 'critical'
      ? '<span class="badge crit">关键失分</span>'
      : '<span class="badge warn">待加强</span>';

  const questionsHtml = report.questionReviews
    .map(
      (q) => `
      <section class="q-card">
        <div class="q-head">
          <div>
            <span class="q-id">${escapeHtml(q.id)}</span>
            <strong>${escapeHtml(q.topic)}</strong>
          </div>
          ${ratingBadge(q.rating)}
        </div>
        <div class="intent"><strong>面试官真实考察点：</strong>${escapeHtml(q.interviewerIntent)}</div>
        <div class="split">
          <div class="col-left">
            <div class="col-label">你的原话（标红/标黄为失分或啰嗦处）</div>
            <div class="orig-box">${renderHighlightedHtml(q.originalAnswer, q.highlightedPhrases)}</div>
            ${
              q.highlightedPhrases.length > 0
                ? `<ul class="hl-notes">${q.highlightedPhrases
                    .map(
                      (h) =>
                        `<li><span class="${h.severity === 'critical' ? 'dot-crit' : 'dot-warn'}">●</span> <strong>「${escapeHtml(
                          h.phrase
                        )}」</strong>：${escapeHtml(h.reason)}</li>`
                    )
                    .join('')}</ul>`
                : ''
            }
          </div>
          <div class="col-right">
            ${
              q.whatsGood.length > 0
                ? `<div class="block-good"><div class="sub-t">好在哪</div><ul>${q.whatsGood
                    .map((x) => `<li>${escapeHtml(x)}</li>`)
                    .join('')}</ul></div>`
                : ''
            }
            ${
              q.whatsWrong.length > 0
                ? `<div class="block-bad"><div class="sub-t">问题在哪</div><ul>${q.whatsWrong
                    .map((x) => `<li>${escapeHtml(x)}</li>`)
                    .join('')}</ul></div>`
                : ''
            }
            <div class="block-script">
              <div class="sub-t">改进后的高分口述稿（可直接背顺）</div>
              <p>${escapeHtml(q.improvedScript).replace(/\n/g, '<br/>')}</p>
            </div>
            ${
              q.whatChanged.length > 0
                ? `<div class="block-diff"><div class="sub-t">改了什么</div><ul>${q.whatChanged
                    .map((x) => `<li>${escapeHtml(x)}</li>`)
                    .join('')}</ul></div>`
                : ''
            }
          </div>
        </div>
      </section>`
    )
    .join('');

  return `<!doctype html>
<html lang="zh-CN">
<head>
  <meta charset="utf-8"/>
  <title>${escapeHtml(report.company)} · ${escapeHtml(report.role)} 面试复盘报告</title>
  <style>
    * { box-sizing: border-box; }
    body { margin: 0; padding: 32px 20px; background: #F7F6F1; color: #14261E; font-family: "Microsoft YaHei", "PingFang SC", -apple-system, sans-serif; line-height: 1.65; }
    .wrap { max-width: 1120px; margin: 0 auto; }
    .header { background: #0F3D2E; color: #FFFFFF; border-radius: 18px; padding: 28px 32px; margin-bottom: 24px; }
    .header h1 { margin: 0; font-size: 22px; color: #E8F7B4; }
    .meta { margin-top: 8px; font-size: 13px; color: #C9DFD5; }
    .summary { background: #FFFFFF; border: 1px solid #E5E3DA; border-radius: 16px; padding: 24px; margin-bottom: 24px; }
    .verdict { font-size: 15px; font-weight: 600; margin-bottom: 16px; }
    .counts { display: flex; gap: 10px; margin-bottom: 16px; flex-wrap: wrap; }
    .counts span { font-size: 12px; font-weight: 700; padding: 4px 12px; border-radius: 999px; }
    .c-good { background: #E6F4EE; color: #0F5132; }
    .c-warn { background: #FEF3C7; color: #92400E; }
    .c-crit { background: #FEE2E2; color: #991B1B; }
    .two-col { display: grid; grid-template-columns: 1fr 1fr; gap: 16px; }
    @media (max-width: 780px) { .two-col, .split { grid-template-columns: 1fr !important; } }
    .box { background: #F7F6F1; border-radius: 12px; padding: 14px 18px; font-size: 13.5px; }
    .box h3 { margin: 0 0 8px; font-size: 14px; }
    .box ul { margin: 0; padding-left: 18px; }
    .q-card { background: #FFFFFF; border: 1px solid #E5E3DA; border-radius: 16px; padding: 22px; margin-bottom: 20px; }
    .q-head { display: flex; justify-content: space-between; align-items: center; gap: 12px; margin-bottom: 10px; }
    .q-id { display: inline-block; background: #0F3D2E; color: #E8F7B4; font-family: monospace; font-size: 12px; padding: 2px 8px; border-radius: 6px; margin-right: 8px; }
    .badge { font-size: 12px; font-weight: 700; padding: 3px 10px; border-radius: 999px; }
    .badge.good { background: #E6F4EE; color: #0F5132; }
    .badge.warn { background: #FEF3C7; color: #92400E; }
    .badge.crit { background: #FEE2E2; color: #991B1B; }
    .intent { background: #F7F6F1; padding: 10px 14px; border-radius: 10px; font-size: 13px; color: #3D5248; margin-bottom: 16px; }
    .split { display: grid; grid-template-columns: 1fr 1.15fr; gap: 20px; }
    .col-label { font-size: 12px; font-weight: 700; color: #5A6B62; margin-bottom: 8px; }
    .orig-box { background: #FAF9F5; border: 1px solid #E5E3DA; border-radius: 12px; padding: 14px; font-size: 14px; }
    .hl-crit { background: #FECACA; color: #7F1D1D; padding: 1px 4px; border-radius: 4px; }
    .hl-warn { background: #FDE68A; color: #78350F; padding: 1px 4px; border-radius: 4px; }
    .hl-notes { margin: 10px 0 0; padding: 0; list-style: none; font-size: 12.5px; color: #4A5B52; }
    .hl-notes li { margin-bottom: 4px; }
    .dot-crit { color: #DC2626; }
    .dot-warn { color: #D97706; }
    .sub-t { font-size: 12.5px; font-weight: 700; margin-bottom: 6px; }
    .block-good { background: #EEF7F2; border-radius: 10px; padding: 12px 14px; margin-bottom: 10px; font-size: 13.5px; }
    .block-good .sub-t { color: #0F5132; }
    .block-bad { background: #FEF2F2; border-radius: 10px; padding: 12px 14px; margin-bottom: 10px; font-size: 13.5px; }
    .block-bad .sub-t { color: #991B1B; }
    .block-script { background: #F7F6F1; border-left: 4px solid #0F3D2E; border-radius: 8px; padding: 12px 14px; margin-bottom: 10px; font-size: 14px; }
    .block-script .sub-t { color: #0F3D2E; }
    .block-diff { font-size: 12.5px; color: #5A6B62; padding: 4px 6px; }
    ul { margin: 4px 0; padding-left: 18px; }
  </style>
</head>
<body>
  <div class="wrap">
    <header class="header">
      <h1>${escapeHtml(report.company)} · ${escapeHtml(report.role)}（${escapeHtml(report.roundLabel)}）面试复盘报告</h1>
      <div class="meta">生成时间：${escapeHtml(report.analyzedAt.slice(0, 16).replace('T', ' '))} · 共复盘 ${report.questionReviews.length} 题 · OfferPilot 4.0</div>
    </header>
    <section class="summary">
      <div class="verdict">${escapeHtml(report.overallVerdict)}</div>
      <div class="counts">
        <span class="c-good">答得不错 ${report.goodCount}</span>
        <span class="c-warn">待加强 ${report.improveCount}</span>
        <span class="c-crit">关键失分 ${report.criticalCount}</span>
      </div>
      <div class="two-col">
        <div class="box">
          <h3>本场亮点</h3>
          <ul>${report.topStrengths.map((s) => `<li>${escapeHtml(s)}</li>`).join('')}</ul>
        </div>
        <div class="box">
          <h3>最需要马上改的问题</h3>
          <ul>${report.topIssues.map((s) => `<li>${escapeHtml(s)}</li>`).join('')}</ul>
        </div>
      </div>
    </section>
    ${questionsHtml}
  </div>
</body>
</html>`;
}
