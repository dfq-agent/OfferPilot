'use client';

import React, { useEffect, useRef, useState } from 'react';
import {
  DEFAULT_SECTION_ORDER,
  isDuplicateProfileLine,
  type ResumeSectionKey,
  type ResumeTemplateId,
  type StructuredResume,
} from '@/lib/resume-schema';

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function splitBulletTitleAndBody(text: string): { title: string; body: string } | null {
  const clean = text.trim();
  const idx = clean.search(/[：:]/);
  if (idx > 0 && idx <= 28) {
    const title = clean.slice(0, idx + 1).trim();
    const body = clean.slice(idx + 1).trim();
    if (body.length > 0) {
      return { title, body };
    }
  }
  return null;
}

function resolveSectionOrder(resume: StructuredResume): ResumeSectionKey[] {
  const custom = resume.sectionOrder;
  if (!custom || custom.length === 0) return DEFAULT_SECTION_ORDER;
  const seen = new Set<ResumeSectionKey>();
  const ordered: ResumeSectionKey[] = [];
  for (const k of custom) {
    if (!seen.has(k)) {
      seen.add(k);
      ordered.push(k);
    }
  }
  for (const k of DEFAULT_SECTION_ORDER) {
    if (!seen.has(k)) ordered.push(k);
  }
  return ordered;
}

function formatBulletHtml(text: string, stackedTitle: boolean): string {
  const split = splitBulletTitleAndBody(text);
  if (!split) return escapeHtml(text);
  // 参考顶级中文 LaTeX 技术简历：当正文较长时，无衬线加粗小标题独占一行，下方微缩进清秀宋体正文，一眼扫清重点不糊眼
  if (stackedTitle && split.body.length >= 22) {
    return `<div class="b-head">${escapeHtml(split.title)}</div><div class="b-body">${escapeHtml(split.body)}</div>`;
  }
  return `<strong class="b-inline-head">${escapeHtml(split.title)}</strong>${escapeHtml(split.body)}`;
}

function getTemplateTheme(templateId: ResumeTemplateId) {
  if (templateId === 'tech-clean') {
    return {
      accent: '#1d4ed8',
      headerBg: 'transparent',
      headerBorderLeft: '',
      headerBottom: '1.4pt solid #1d4ed8',
      secBorderLeft: '',
      secBorderBottom: '1pt solid #1d4ed8',
      leftAlignHeader: false,
      serif: false,
      photoEmphasis: false,
      stackedBullets: true,
    };
  }
  if (templateId === 'photo-modern') {
    return {
      accent: '#1e40af',
      headerBg: '#f3f6fb',
      headerBorderLeft: '3.5pt solid #1e40af',
      headerBottom: '0.8pt solid #dbe4f3',
      secBorderLeft: '3pt solid #1e40af',
      secBorderBottom: '0.85pt solid #cbd5e1',
      leftAlignHeader: true,
      serif: false,
      photoEmphasis: true,
      stackedBullets: true,
    };
  }
  if (templateId === 'forest-editorial') {
    return {
      accent: '#0f3d2e',
      headerBg: '#f6f8f5',
      headerBorderLeft: '',
      headerBottom: '1.5pt solid #0f3d2e',
      secBorderLeft: '3pt solid #0f3d2e',
      secBorderBottom: '0.85pt solid #c9dcd2',
      leftAlignHeader: true,
      serif: true,
      photoEmphasis: false,
      stackedBullets: true,
    };
  }
  if (templateId === 'compact-geek') {
    return {
      accent: '#111111',
      headerBg: 'transparent',
      headerBorderLeft: '',
      headerBottom: '0.9pt solid #222222',
      secBorderLeft: '',
      secBorderBottom: '0.85pt solid #1a1a1a',
      leftAlignHeader: false,
      serif: false,
      photoEmphasis: false,
      stackedBullets: false,
    };
  }
  // latex-minimal（对标顶级 XeLaTeX 中文工程简历：黑体粗标 + 清秀宋体正文 + 利落细黑线 + 舒展留白）
  return {
    accent: '#111111',
    headerBg: 'transparent',
    headerBorderLeft: '',
    headerBottom: '',
    secBorderLeft: '',
    secBorderBottom: '0.85pt solid #222222',
    leftAlignHeader: false,
    serif: true,
    photoEmphasis: false,
    stackedBullets: true,
  };
}

export function buildA4ResumeHtml(
  resume: StructuredResume,
  templateId: ResumeTemplateId,
  density: 'normal' | 'compact',
  options: { autoPrint?: boolean; editable?: boolean } = {}
): string {
  const isCompact = density === 'compact' || templateId === 'compact-geek';
  const theme = getTemplateTheme(templateId);

  const bodyFont = theme.serif
    ? '"Songti SC", "SimSun", "Noto Serif CJK SC", "Times New Roman", serif'
    : '"PingFang SC", "Microsoft YaHei", "Noto Sans SC", -apple-system, sans-serif';
  const headFont = '"PingFang SC", "Microsoft YaHei", "SimHei", -apple-system, sans-serif';
  const marginCss = isCompact ? '10mm 13mm 9.5mm 13mm' : '13mm 16mm 12mm 16mm';
  const fontSize = isCompact ? '9.1pt' : '9.6pt';
  const lineHeight = isCompact ? '1.42' : '1.56';
  const secGap = isCompact ? '7.5pt' : '11.5pt';
  const liGap = isCompact ? '2.5pt' : '4.5pt';

  const p = resume.profile;
  const headerLeft = Boolean(p.photoDataUrl) || theme.leftAlignHeader;

  const primaryContacts = [p.phone, p.email, p.city].filter(Boolean).map(escapeHtml);
  const roleChip = p.targetRole ? `求职意向：${escapeHtml(p.targetRole)}` : '';
  const contactLine = [roleChip, ...primaryContacts].filter(Boolean).join(' &nbsp;&middot;&nbsp; ');

  const linkItems = [
    p.github ? `GitHub：<a href="${escapeHtml(p.github)}">${escapeHtml(p.github)}</a>` : '',
    p.website ? `个人主页：<a href="${escapeHtml(p.website)}">${escapeHtml(p.website)}</a>` : '',
  ]
    .filter(Boolean)
    .join(' &nbsp;&middot;&nbsp; ');

  const internships = resume.experiences.filter((e) => e.type === 'internship');
  const projects = resume.experiences.filter((e) => e.type !== 'internship');
  const validSkills = resume.skills.filter((s) => s.items.trim());
  const validSummary = resume.summary.filter((s) => s.trim());
  const validOther = resume.other.filter((o) => !isDuplicateProfileLine(o, resume));
  const sectionOrder = resolveSectionOrder(resume);

  const renderExperiencesHtml = (
    list: StructuredResume['experiences'],
    heading: string
  ) => {
    if (list.length === 0) return '';
    return `
      <section class="sec">
        <h2 class="sec-title">${heading}</h2>
        ${list
          .map(
            (exp) => `
          <div class="entry">
            <div class="entry-head">
              <div class="entry-title"><strong>${escapeHtml(exp.title || '未命名经历')}</strong></div>
              <div class="entry-meta-right">
                ${exp.role ? `<span class="entry-role">${escapeHtml(exp.role)}</span>` : ''}
                ${exp.role && exp.period ? '<span class="sep"> · </span>' : ''}
                ${exp.period ? `<span class="entry-period">${escapeHtml(exp.period)}</span>` : ''}
              </div>
            </div>
            ${exp.summary ? `<p class="entry-summary">${escapeHtml(exp.summary)}</p>` : ''}
            ${
              exp.link
                ? `<p class="entry-link"><a href="${escapeHtml(exp.link)}">${escapeHtml(exp.link)}</a></p>`
                : ''
            }
            ${
              exp.bullets.length > 0
                ? `<ul class="bullets">${exp.bullets
                    .filter((b) => b.trim())
                    .map((b) => `<li>${formatBulletHtml(b, theme.stackedBullets)}</li>`)
                    .join('')}</ul>`
                : ''
            }
          </div>`
          )
          .join('')}
      </section>`;
  };

  const sectionHtmlMap: Record<ResumeSectionKey, string> = {
    education:
      resume.education.length > 0
        ? `<section class="sec">
            <h2 class="sec-title">教育背景</h2>
            ${resume.education
              .map(
                (e) => `
              <div class="edu-row">
                <div class="edu-left"><strong>${escapeHtml(e.school)}</strong>${
                  e.major ? ` &nbsp;&nbsp; ${escapeHtml(e.major)}` : ''
                }${e.degree ? `（${escapeHtml(e.degree)}）` : ''}</div>
                ${e.period ? `<div class="edu-right">${escapeHtml(e.period)}</div>` : ''}
              </div>
              ${e.details ? `<p class="edu-detail">${escapeHtml(e.details)}</p>` : ''}`
              )
              .join('')}
          </section>`
        : '',
    experiences: `${renderExperiencesHtml(internships, '实习经历')}${renderExperiencesHtml(projects, '项目经历')}`,
    skills:
      validSkills.length > 0
        ? `<section class="sec">
            <h2 class="sec-title">专业技术</h2>
            <ul class="bullets bullets-compact">
              ${validSkills
                .map(
                  (s) =>
                    `<li><strong class="b-inline-head">${escapeHtml(s.category)}：</strong>${escapeHtml(s.items)}</li>`
                )
                .join('')}
            </ul>
          </section>`
        : '',
    summary:
      validSummary.length > 0
        ? `<section class="sec">
            <h2 class="sec-title">个人总结</h2>
            <ul class="bullets bullets-compact">
              ${validSummary.map((s) => `<li>${formatBulletHtml(s, false)}</li>`).join('')}
            </ul>
          </section>`
        : '',
  };

  const otherHtml =
    validOther.length > 0
      ? `<section class="sec">
          <h2 class="sec-title">其他</h2>
          <ul class="bullets bullets-compact">
            ${validOther.map((o) => `<li>${escapeHtml(o)}</li>`).join('')}
          </ul>
        </section>`
      : '';

  return `<!doctype html>
<html lang="zh-CN">
<head>
  <meta charset="utf-8" />
  <title>${escapeHtml(p.name || '简历')}${p.targetRole ? ` - ${escapeHtml(p.targetRole)}` : ''}</title>
  <style>
    @page { size: A4; margin: ${marginCss}; }
    * { box-sizing: border-box; }
    html, body {
      margin: 0; padding: 0;
      background: #e5e7eb;
      color: #222222;
      font-family: ${bodyFont};
      font-size: ${fontSize};
      line-height: ${lineHeight};
      -webkit-font-smoothing: antialiased;
      -webkit-print-color-adjust: exact;
      print-color-adjust: exact;
    }
    .sheet {
      width: 210mm; min-height: 297mm;
      margin: 16px auto;
      padding: ${marginCss};
      background: #ffffff;
      box-shadow: 0 8px 30px rgba(0,0,0,0.14);
    }
    a { color: #222222; text-decoration: none; }
    .header {
      display: flex;
      justify-content: ${headerLeft ? 'space-between' : 'center'};
      align-items: center;
      gap: 14pt;
      text-align: ${headerLeft ? 'left' : 'center'};
      margin-bottom: ${isCompact ? '6pt' : '10pt'};
      ${theme.headerBg !== 'transparent' ? `background: ${theme.headerBg}; padding: 10pt 13pt; border-radius: 4pt;` : ''}
      ${theme.headerBorderLeft ? `border-left: ${theme.headerBorderLeft};` : ''}
      ${theme.headerBottom ? `border-bottom: ${theme.headerBottom}; padding-bottom: 7pt;` : ''}
    }
    .header-main { flex: 1; }
    .name {
      margin: 0 0 4pt;
      font-family: ${headFont};
      font-size: ${isCompact ? '20pt' : '23pt'};
      font-weight: 700;
      letter-spacing: 3pt;
      color: ${templateId === 'forest-editorial' || templateId === 'photo-modern' ? theme.accent : '#111'};
      line-height: 1.15;
    }
    .meta { margin: 2pt 0; font-size: ${isCompact ? '8.9pt' : '9.4pt'}; color: #333; font-family: "Times New Roman", ${bodyFont}; }
    .photo {
      width: ${theme.photoEmphasis ? '25mm' : '23.5mm'};
      height: ${theme.photoEmphasis ? '33mm' : '31.5mm'};
      object-fit: cover;
      border-radius: ${theme.photoEmphasis ? '4pt' : '3pt'};
      border: ${theme.photoEmphasis ? '1.5pt solid #ffffff' : '0.5pt solid #d4d4d8'};
      box-shadow: ${theme.photoEmphasis ? '0 2pt 6pt rgba(15,23,42,0.12)' : 'none'};
      flex-shrink: 0;
    }
    .sec { margin-top: ${secGap}; }
    .sec-title {
      margin: 0 0 ${isCompact ? '4pt' : '6pt'};
      padding-bottom: 2.5pt;
      ${theme.secBorderLeft ? `border-left: ${theme.secBorderLeft}; padding-left: 6pt;` : ''}
      border-bottom: ${theme.secBorderBottom};
      font-family: ${headFont};
      font-size: ${isCompact ? '10.8pt' : '11.8pt'};
      font-weight: 700;
      color: ${theme.accent};
      letter-spacing: 0.8pt;
    }
    .edu-row, .entry-head {
      display: flex; justify-content: space-between; align-items: baseline; gap: 10pt;
    }
    .edu-left, .entry-title { font-size: ${isCompact ? '9.6pt' : '10.2pt'}; color: #111; }
    .edu-left strong, .entry-title strong { font-family: ${headFont}; font-weight: 700; }
    .entry-meta-right { white-space: nowrap; font-size: 9.2pt; color: #333; }
    .entry-role { font-style: italic; color: #333; }
    .edu-right, .entry-period {
      font-family: "Times New Roman", "Songti SC", serif;
      font-size: 9.2pt; color: #333; white-space: nowrap;
    }
    .edu-detail { margin: 2pt 0 2pt; color: #333; font-size: 9.2pt; }
    .entry { margin-top: ${isCompact ? '5.5pt' : '8pt'}; page-break-inside: avoid; }
    .entry:first-of-type { margin-top: 2pt; }
    .entry-summary { margin: 2.5pt 0 3pt; color: #2b2b2b; }
    .entry-link { margin: 1pt 0 2pt; font-size: 8.8pt; color: #444; font-family: "Times New Roman", serif; }
    .bullets { margin: 3.5pt 0 0; padding-left: 14pt; }
    .bullets li { margin: ${liGap} 0; text-align: justify; }
    .bullets-compact li { margin: ${isCompact ? '2pt' : '3pt'} 0; }
    .b-head {
      font-family: ${headFont};
      font-weight: 700;
      color: #111;
      font-size: ${isCompact ? '9.2pt' : '9.7pt'};
      margin-bottom: 1.5pt;
    }
    .b-body { color: #262626; }
    .b-inline-head { font-family: ${headFont}; font-weight: 700; color: #111; }
    @media print {
      html, body { background: #fff; }
      .sheet { width: auto; min-height: 0; margin: 0; padding: 0; box-shadow: none; }
    }
  </style>
</head>
<body>
  <main class="sheet"${options.editable ? ' contenteditable="true"' : ''}>
    <header class="header">
      <div class="header-main">
        <h1 class="name">${escapeHtml(p.name || '待填写姓名')}</h1>
        ${contactLine ? `<div class="meta">${contactLine}</div>` : ''}
        ${linkItems ? `<div class="meta">${linkItems}</div>` : ''}
      </div>
      ${p.photoDataUrl ? `<img class="photo" src="${escapeHtml(p.photoDataUrl)}" alt="证件照" />` : ''}
    </header>
    ${sectionOrder.map((k) => sectionHtmlMap[k]).join('')}
    ${otherHtml}
  </main>
  ${options.autoPrint ? '<script>window.onload=function(){setTimeout(function(){window.print()},240)};</script>' : ''}
</body>
</html>`;
}

interface A4ResumeCanvasProps {
  resume: StructuredResume;
  templateId: ResumeTemplateId;
  density: 'normal' | 'compact';
  onPageUsageChange?: (pct: number) => void;
  onRequestPhotoUpload?: () => void;
}

/**
 * 1:1 真实 A4 纸张实时预览画布（210mm × 297mm）
 * 对标顶级 XeLaTeX 中文技术简历视觉：黑体粗标 + 清秀宋体正文 + 两段式清晰条目 + 自定义版块顺序
 */
export function A4ResumeCanvas({
  resume,
  templateId,
  density,
  onPageUsageChange,
  onRequestPhotoUpload,
}: A4ResumeCanvasProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const contentRef = useRef<HTMLDivElement | null>(null);
  const [scale, setScale] = useState(0.72);
  const [usagePct, setUsagePct] = useState(75);
  const [measuredHeight, setMeasuredHeight] = useState(1123);

  const A4_WIDTH_PX = 794;
  const A4_HEIGHT_PX = 1123;

  useEffect(() => {
    const updateScale = () => {
      if (!containerRef.current) return;
      const availW = containerRef.current.clientWidth - 20;
      const nextScale = Math.min(0.88, Math.max(0.36, availW / A4_WIDTH_PX));
      setScale(nextScale);
    };
    updateScale();
    const obs = new ResizeObserver(updateScale);
    if (containerRef.current) obs.observe(containerRef.current);
    return () => obs.disconnect();
  }, []);

  useEffect(() => {
    const measure = () => {
      if (!contentRef.current) return;
      const scrollH = contentRef.current.scrollHeight;
      const pct = Math.round((scrollH / A4_HEIGHT_PX) * 100);
      setUsagePct(pct);
      setMeasuredHeight(Math.max(A4_HEIGHT_PX, scrollH));
      onPageUsageChange?.(pct);
    };
    measure();
    const obs = new ResizeObserver(measure);
    if (contentRef.current) obs.observe(contentRef.current);
    return () => obs.disconnect();
  }, [resume, templateId, density, onPageUsageChange]);

  const isCompact = density === 'compact' || templateId === 'compact-geek';
  const theme = getTemplateTheme(templateId);
  const p = resume.profile;
  const headerLeft = Boolean(p.photoDataUrl) || theme.leftAlignHeader;
  const internships = resume.experiences.filter((e) => e.type === 'internship');
  const projects = resume.experiences.filter((e) => e.type !== 'internship');
  const validSkills = resume.skills.filter((s) => s.items.trim());
  const validSummary = resume.summary.filter((s) => s.trim());
  const validOther = resume.other.filter((o) => !isDuplicateProfileLine(o, resume));
  const sectionOrder = resolveSectionOrder(resume);

  const headFont = '"PingFang SC", "Microsoft YaHei", "SimHei", -apple-system, sans-serif';
  const bodyFont = theme.serif
    ? '"Songti SC", "SimSun", "Noto Serif CJK SC", "Times New Roman", serif'
    : '"PingFang SC", "Microsoft YaHei", "Noto Sans SC", -apple-system, sans-serif';

  const sectionHeadingStyle: React.CSSProperties = {
    fontFamily: headFont,
    fontSize: isCompact ? '14.5px' : '15.8px',
    fontWeight: 700,
    color: theme.accent,
    letterSpacing: '0.8px',
    borderBottom: theme.secBorderBottom.replace('pt', 'px'),
    ...(theme.secBorderLeft
      ? {
          borderLeft: theme.secBorderLeft.replace('pt', 'px'),
          paddingLeft: '8px',
        }
      : {}),
    paddingBottom: '3.5px',
    marginBottom: isCompact ? '6px' : '8px',
  };

  const renderBulletItem = (text: string, allowStacked: boolean) => {
    const split = splitBulletTitleAndBody(text);
    if (!split) return <span style={{ color: '#262626' }}>{text}</span>;
    if (allowStacked && theme.stackedBullets && split.body.length >= 22) {
      return (
        <div>
          <div
            style={{
              fontFamily: headFont,
              fontWeight: 700,
              color: '#111111',
              fontSize: isCompact ? '12.4px' : '13px',
              marginBottom: '2px',
            }}
          >
            {split.title}
          </div>
          <div style={{ color: '#262626', textAlign: 'justify' }}>{split.body}</div>
        </div>
      );
    }
    return (
      <>
        <strong style={{ fontFamily: headFont, fontWeight: 700, color: '#111111' }}>
          {split.title}
        </strong>
        <span style={{ color: '#262626' }}>{split.body}</span>
      </>
    );
  };

  const renderSection = (key: ResumeSectionKey) => {
    if (key === 'education') {
      if (resume.education.length === 0) return null;
      return (
        <div key="education" style={{ marginTop: isCompact ? '10px' : '15px' }}>
          <div style={sectionHeadingStyle}>教育背景</div>
          {resume.education.map((e) => (
            <div key={e.id} style={{ marginBottom: '5px' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: '12px' }}>
                <div style={{ fontSize: isCompact ? '12.8px' : '13.5px', color: '#111' }}>
                  <strong style={{ fontFamily: headFont, fontWeight: 700 }}>{e.school}</strong>
                  {e.major ? `    ${e.major}` : ''}
                  {e.degree ? `（${e.degree}）` : ''}
                </div>
                <div
                  style={{
                    whiteSpace: 'nowrap',
                    color: '#333',
                    fontFamily: '"Times New Roman", "Songti SC", serif',
                    fontSize: '12.4px',
                  }}
                >
                  {e.period}
                </div>
              </div>
              {e.details && (
                <div style={{ marginTop: '3px', color: '#333', fontSize: '12.4px' }}>
                  {e.details}
                </div>
              )}
            </div>
          ))}
        </div>
      );
    }

    if (key === 'experiences') {
      return (
        <React.Fragment key="experiences">
          {[
            { title: '实习经历', list: internships },
            { title: '项目经历', list: projects },
          ].map(
            (group) =>
              group.list.length > 0 && (
                <div key={group.title} style={{ marginTop: isCompact ? '10px' : '15px' }}>
                  <div style={sectionHeadingStyle}>{group.title}</div>
                  {group.list.map((exp, eIdx) => (
                    <div
                      key={exp.id}
                      style={{ marginTop: eIdx === 0 ? '3px' : isCompact ? '8px' : '12px' }}
                    >
                      <div
                        style={{
                          display: 'flex',
                          justifyContent: 'space-between',
                          alignItems: 'baseline',
                          gap: '10px',
                        }}
                      >
                        <div style={{ fontSize: isCompact ? '13px' : '13.8px', color: '#111' }}>
                          <strong style={{ fontFamily: headFont, fontWeight: 700 }}>
                            {exp.title || '未命名经历'}
                          </strong>
                        </div>
                        <div style={{ whiteSpace: 'nowrap', color: '#333', fontSize: '12.4px' }}>
                          {exp.role && <span style={{ fontStyle: 'italic' }}>{exp.role}</span>}
                          {exp.role && exp.period ? ' · ' : ''}
                          {exp.period && (
                            <span style={{ fontFamily: '"Times New Roman", "Songti SC", serif' }}>
                              {exp.period}
                            </span>
                          )}
                        </div>
                      </div>
                      {exp.summary && (
                        <div style={{ margin: '3px 0 4px', color: '#2b2b2b' }}>{exp.summary}</div>
                      )}
                      {exp.link && (
                        <div
                          style={{
                            fontSize: '11.8px',
                            color: '#444',
                            marginTop: '1px',
                            fontFamily: '"Times New Roman", serif',
                          }}
                        >
                          {exp.link}
                        </div>
                      )}
                      {exp.bullets.length > 0 && (
                        <ul style={{ margin: '5px 0 0', paddingLeft: '18px' }}>
                          {exp.bullets
                            .filter((b) => b.trim())
                            .map((b, idx) => (
                              <li key={idx} style={{ margin: isCompact ? '3.5px 0' : '6px 0' }}>
                                {renderBulletItem(b, true)}
                              </li>
                            ))}
                        </ul>
                      )}
                    </div>
                  ))}
                </div>
              )
          )}
        </React.Fragment>
      );
    }

    if (key === 'skills') {
      if (validSkills.length === 0) return null;
      return (
        <div key="skills" style={{ marginTop: isCompact ? '10px' : '15px' }}>
          <div style={sectionHeadingStyle}>专业技术</div>
          <ul style={{ margin: 0, paddingLeft: '18px' }}>
            {validSkills.map((s) => (
              <li key={s.id} style={{ margin: isCompact ? '2.5px 0' : '4px 0' }}>
                <strong style={{ fontFamily: headFont, fontWeight: 700, color: '#111' }}>
                  {s.category}：
                </strong>
                <span style={{ color: '#262626' }}>{s.items}</span>
              </li>
            ))}
          </ul>
        </div>
      );
    }

    if (key === 'summary') {
      if (validSummary.length === 0) return null;
      return (
        <div key="summary" style={{ marginTop: isCompact ? '10px' : '15px' }}>
          <div style={sectionHeadingStyle}>个人总结</div>
          <ul style={{ margin: 0, paddingLeft: '18px' }}>
            {validSummary.map((s, idx) => (
              <li key={idx} style={{ margin: isCompact ? '2.5px 0' : '4px 0' }}>
                {renderBulletItem(s, false)}
              </li>
            ))}
          </ul>
        </div>
      );
    }

    return null;
  };

  return (
    <div
      ref={containerRef}
      className="relative flex w-full justify-center overflow-hidden rounded-2xl border border-[#E5E3DA] bg-[#EDEBE2] py-4 dark:border-[#20362F] dark:bg-[#15221D]"
      style={{ height: `${Math.max(540, Math.round(measuredHeight * scale) + 36)}px` }}
    >
      <div
        style={{
          width: `${A4_WIDTH_PX}px`,
          minHeight: `${A4_HEIGHT_PX}px`,
          transform: `scale(${scale})`,
          transformOrigin: 'top center',
        }}
        className="relative bg-white text-[#222] shadow-xl ring-1 ring-slate-900/5"
      >
        {usagePct > 96 && (
          <div
            className="pointer-events-none absolute right-0 left-0 z-10 border-t-2 border-dashed border-rose-500/75"
            style={{ top: `${A4_HEIGHT_PX}px` }}
          >
            <span className="absolute right-2 -top-5 rounded bg-rose-600 px-2 py-0.5 font-sans text-[11px] font-semibold text-white">
              ↑ 第 1 页 A4 底线（下方内容将自动排到第 2 页）
            </span>
          </div>
        )}

        <div
          ref={contentRef}
          style={{
            padding: isCompact ? '38px 48px 36px 48px' : '48px 60px 44px 60px',
            fontFamily: bodyFont,
            fontSize: isCompact ? '12.2px' : '12.9px',
            lineHeight: isCompact ? 1.44 : 1.58,
          }}
        >
          {/* Header */}
          <div
            style={{
              display: 'flex',
              justifyContent: headerLeft ? 'space-between' : 'center',
              alignItems: 'center',
              gap: '18px',
              textAlign: headerLeft ? 'left' : 'center',
              marginBottom: isCompact ? '10px' : '14px',
              ...(theme.headerBg !== 'transparent'
                ? {
                    backgroundColor: theme.headerBg,
                    padding: '13px 18px',
                    borderRadius: '6px',
                  }
                : {}),
              ...(theme.headerBorderLeft
                ? { borderLeft: theme.headerBorderLeft.replace('pt', 'px') }
                : {}),
              ...(theme.headerBottom
                ? {
                    borderBottom: theme.headerBottom.replace('pt', 'px'),
                    paddingBottom: theme.headerBg !== 'transparent' ? '13px' : '9px',
                  }
                : {}),
            }}
          >
            <div style={{ flex: 1 }}>
              <h1
                style={{
                  margin: '0 0 6px 0',
                  fontFamily: headFont,
                  fontSize: isCompact ? '26px' : '30px',
                  fontWeight: 700,
                  letterSpacing: '3.5px',
                  color:
                    templateId === 'forest-editorial' || templateId === 'photo-modern'
                      ? theme.accent
                      : '#111111',
                  lineHeight: 1.15,
                }}
              >
                {p.name || '待填写姓名'}
              </h1>
              <div
                style={{
                  fontSize: '12.5px',
                  color: '#333',
                  fontFamily: `"Times New Roman", ${bodyFont}`,
                }}
              >
                {[p.targetRole ? `求职意向：${p.targetRole}` : '', p.phone, p.email, p.city]
                  .filter(Boolean)
                  .join('  ·  ')}
              </div>
              {(p.github || p.website) && (
                <div
                  style={{
                    marginTop: '3px',
                    fontSize: '12.2px',
                    color: '#333',
                    fontFamily: `"Times New Roman", ${bodyFont}`,
                  }}
                >
                  {[
                    p.github ? `GitHub: ${p.github}` : '',
                    p.website ? `个人主页: ${p.website}` : '',
                  ]
                    .filter(Boolean)
                    .join('  ·  ')}
                </div>
              )}
            </div>

            {p.photoDataUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={p.photoDataUrl}
                alt="证件照"
                style={{
                  width: theme.photoEmphasis ? '94px' : '86px',
                  height: theme.photoEmphasis ? '124px' : '114px',
                  objectFit: 'cover',
                  borderRadius: theme.photoEmphasis ? '6px' : '4px',
                  border: theme.photoEmphasis ? '2px solid #fff' : '1px solid #d4d4d8',
                  boxShadow: theme.photoEmphasis ? '0 3px 10px rgba(15,23,42,0.12)' : 'none',
                  flexShrink: 0,
                }}
              />
            ) : (
              theme.photoEmphasis && (
                <button
                  type="button"
                  onClick={onRequestPhotoUpload}
                  style={{
                    width: '88px',
                    height: '116px',
                    borderRadius: '6px',
                    border: '1.5px dashed #94a3b8',
                    backgroundColor: '#ffffff',
                    color: '#475569',
                    fontSize: '11px',
                    lineHeight: 1.35,
                    padding: '6px',
                    cursor: 'pointer',
                    flexShrink: 0,
                    textAlign: 'center',
                  }}
                >
                  点此上传
                  <br />
                  一寸证件照
                  <br />
                  <span style={{ fontSize: '10px', color: '#94a3b8' }}>（打印不占空框）</span>
                </button>
              )
            )}
          </div>

          {sectionOrder.map((k) => renderSection(k))}

          {/* Other (only non-duplicate items) */}
          {validOther.length > 0 && (
            <div style={{ marginTop: isCompact ? '10px' : '15px' }}>
              <div style={sectionHeadingStyle}>其他</div>
              <ul style={{ margin: 0, paddingLeft: '18px' }}>
                {validOther.map((o, idx) => (
                  <li key={idx} style={{ margin: '2.5px 0' }}>
                    {o}
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
