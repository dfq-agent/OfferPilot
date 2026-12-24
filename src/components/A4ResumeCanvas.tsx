'use client';

import React, { useEffect, useRef, useState } from 'react';
import {
  isDuplicateProfileLine,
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

function formatBulletBoldHtml(text: string): string {
  const safe = escapeHtml(text);
  const idx = safe.search(/[：:]/);
  if (idx > 0 && idx <= 20) {
    return `<strong>${safe.slice(0, idx + 1)}</strong>${safe.slice(idx + 1)}`;
  }
  return safe;
}

function getTemplateTheme(templateId: ResumeTemplateId) {
  if (templateId === 'tech-clean') {
    return {
      accent: '#1d4ed8',
      headerBg: 'transparent',
      headerBorderLeft: '',
      headerBottom: '1.5pt solid #1d4ed8',
      secBorderLeft: '',
      secBorderBottom: '1.2pt solid #1d4ed8',
      leftAlignHeader: false,
      serif: false,
      photoEmphasis: false,
    };
  }
  if (templateId === 'photo-modern') {
    return {
      accent: '#1e40af',
      headerBg: '#f3f6fb',
      headerBorderLeft: '3.5pt solid #1e40af',
      headerBottom: '0.8pt solid #dbe4f3',
      secBorderLeft: '3pt solid #1e40af',
      secBorderBottom: '0.9pt solid #cbd5e1',
      leftAlignHeader: true,
      serif: false,
      photoEmphasis: true,
    };
  }
  if (templateId === 'forest-editorial') {
    return {
      accent: '#0f3d2e',
      headerBg: '#f6f8f5',
      headerBorderLeft: '',
      headerBottom: '1.6pt solid #0f3d2e',
      secBorderLeft: '3pt solid #0f3d2e',
      secBorderBottom: '0.9pt solid #c9dcd2',
      leftAlignHeader: true,
      serif: false,
      photoEmphasis: false,
    };
  }
  if (templateId === 'compact-geek') {
    return {
      accent: '#111111',
      headerBg: 'transparent',
      headerBorderLeft: '',
      headerBottom: '1pt solid #222222',
      secBorderLeft: '',
      secBorderBottom: '0.9pt solid #1a1a1a',
      leftAlignHeader: false,
      serif: false,
      photoEmphasis: false,
    };
  }
  // latex-minimal
  return {
    accent: '#111111',
    headerBg: 'transparent',
    headerBorderLeft: '',
    headerBottom: '',
    secBorderLeft: '',
    secBorderBottom: '0.85pt solid #1a1a1a',
    leftAlignHeader: false,
    serif: true,
    photoEmphasis: false,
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
    ? '"SimSun", "Songti SC", "Noto Serif CJK SC", "Times New Roman", serif'
    : '"Microsoft YaHei", "PingFang SC", "Noto Sans SC", -apple-system, sans-serif';
  const headFont = '"SimHei", "Microsoft YaHei", "PingFang SC", sans-serif';
  const marginCss = isCompact ? '9.5mm 13mm 9mm 13mm' : '11.5mm 15mm 11mm 15mm';
  const fontSize = isCompact ? '9.1pt' : '9.7pt';
  const lineHeight = isCompact ? '1.36' : '1.46';
  const secGap = isCompact ? '6pt' : '9pt';
  const liGap = isCompact ? '1.8pt' : '3pt';

  const p = resume.profile;
  const headerLeft = Boolean(p.photoDataUrl) || theme.leftAlignHeader;

  const contactItems = [p.targetRole ? `求职意向：${p.targetRole}` : '', p.phone, p.email, p.city]
    .filter(Boolean)
    .map(escapeHtml)
    .join(' &nbsp;&middot;&nbsp; ');

  const linkItems = [
    p.github ? `GitHub：<a href="${escapeHtml(p.github)}">${escapeHtml(p.github)}</a>` : '',
    p.website ? `在线作品：<a href="${escapeHtml(p.website)}">${escapeHtml(p.website)}</a>` : '',
  ]
    .filter(Boolean)
    .join(' &nbsp;&middot;&nbsp; ');

  const renderExperiences = (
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
              <div class="entry-title"><strong>${escapeHtml(exp.title || '未命名经历')}</strong>${
                exp.role ? `<span class="entry-role"> · ${escapeHtml(exp.role)}</span>` : ''
              }</div>
              ${exp.period ? `<div class="entry-period">${escapeHtml(exp.period)}</div>` : ''}
            </div>
            ${exp.summary ? `<p class="entry-summary">${escapeHtml(exp.summary)}</p>` : ''}
            ${
              exp.link
                ? `<p class="entry-link">链接：<a href="${escapeHtml(exp.link)}">${escapeHtml(exp.link)}</a></p>`
                : ''
            }
            ${
              exp.bullets.length > 0
                ? `<ul class="bullets">${exp.bullets
                    .filter((b) => b.trim())
                    .map((b) => `<li>${formatBulletBoldHtml(b)}</li>`)
                    .join('')}</ul>`
                : ''
            }
          </div>`
          )
          .join('')}
      </section>`;
  };

  const internships = resume.experiences.filter((e) => e.type === 'internship');
  const projects = resume.experiences.filter((e) => e.type !== 'internship');
  const validSkills = resume.skills.filter((s) => s.items.trim());
  const validSummary = resume.summary.filter((s) => s.trim());
  const validOther = resume.other.filter((o) => !isDuplicateProfileLine(o, resume));

  return `<!doctype html>
<html lang="zh-CN">
<head>
  <meta charset="utf-8" />
  <title>${escapeHtml(p.name || '简历')} - ${escapeHtml(p.targetRole || '求职简历')}</title>
  <style>
    @page { size: A4; margin: ${marginCss}; }
    * { box-sizing: border-box; }
    html, body {
      margin: 0; padding: 0;
      background: #e5e7eb;
      color: #111111;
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
    a { color: #111111; text-decoration: none; }
    .header {
      display: flex;
      justify-content: ${headerLeft ? 'space-between' : 'center'};
      align-items: center;
      gap: 12pt;
      text-align: ${headerLeft ? 'left' : 'center'};
      margin-bottom: ${isCompact ? '5pt' : '8pt'};
      ${theme.headerBg !== 'transparent' ? `background: ${theme.headerBg}; padding: 9pt 12pt; border-radius: 4pt;` : ''}
      ${theme.headerBorderLeft ? `border-left: ${theme.headerBorderLeft};` : ''}
      ${theme.headerBottom ? `border-bottom: ${theme.headerBottom}; padding-bottom: 7pt;` : ''}
    }
    .header-main { flex: 1; }
    .name {
      margin: 0 0 3pt;
      font-family: ${headFont};
      font-size: ${isCompact ? '19pt' : '21pt'};
      font-weight: 700;
      letter-spacing: 2pt;
      color: ${templateId === 'forest-editorial' || templateId === 'photo-modern' ? theme.accent : '#000'};
      line-height: 1.15;
    }
    .meta { margin: 1.5pt 0; font-size: ${isCompact ? '8.9pt' : '9.3pt'}; color: #222; }
    .photo {
      width: ${theme.photoEmphasis ? '25mm' : '24mm'};
      height: ${theme.photoEmphasis ? '33mm' : '32mm'};
      object-fit: cover;
      border-radius: ${theme.photoEmphasis ? '4pt' : '3pt'};
      border: ${theme.photoEmphasis ? '1.5pt solid #ffffff' : '0.5pt solid #d4d4d8'};
      box-shadow: ${theme.photoEmphasis ? '0 2pt 6pt rgba(15,23,42,0.12)' : 'none'};
      flex-shrink: 0;
    }
    .sec { margin-top: ${secGap}; }
    .sec-title {
      margin: 0 0 ${isCompact ? '3pt' : '4.5pt'};
      padding-bottom: 1.8pt;
      ${theme.secBorderLeft ? `border-left: ${theme.secBorderLeft}; padding-left: 6pt;` : ''}
      border-bottom: ${theme.secBorderBottom};
      font-family: ${headFont};
      font-size: ${isCompact ? '10.6pt' : '11.2pt'};
      font-weight: 700;
      color: ${theme.accent};
      letter-spacing: 0.5pt;
    }
    .edu-row, .entry-head {
      display: flex; justify-content: space-between; align-items: baseline; gap: 8pt;
    }
    .edu-left, .entry-title { font-size: ${isCompact ? '9.5pt' : '10pt'}; color: #000; }
    .edu-left strong, .entry-title strong { font-family: ${headFont}; font-weight: 700; }
    .entry-role { font-weight: 400; color: #333; font-size: 9.2pt; }
    .edu-right, .entry-period {
      font-family: "Times New Roman", "SimSun", serif;
      font-size: 9pt; color: #333; white-space: nowrap;
    }
    .edu-detail { margin: 1.5pt 0 2pt; color: #222; font-size: 9.2pt; }
    .entry { margin-top: ${isCompact ? '4pt' : '5.5pt'}; page-break-inside: avoid; }
    .entry:first-of-type { margin-top: 2pt; }
    .entry-summary { margin: 1.5pt 0 2pt; color: #222; }
    .entry-link { margin: 0 0 2pt; font-size: 8.8pt; color: #333; font-family: "Times New Roman", serif; }
    .bullets { margin: 2pt 0 0; padding-left: 14pt; }
    .bullets li { margin: ${liGap} 0; text-align: left; }
    .bullets li strong { font-family: ${headFont}; color: #000; }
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
        ${contactItems ? `<div class="meta">${contactItems}</div>` : ''}
        ${linkItems ? `<div class="meta">${linkItems}</div>` : ''}
      </div>
      ${p.photoDataUrl ? `<img class="photo" src="${escapeHtml(p.photoDataUrl)}" alt="证件照" />` : ''}
    </header>

    ${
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
        : ''
    }

    ${renderExperiences(internships, '实习经历')}
    ${renderExperiences(projects, '项目经历')}

    ${
      validSkills.length > 0
        ? `<section class="sec">
            <h2 class="sec-title">专业技术</h2>
            <ul class="bullets">
              ${validSkills
                .map(
                  (s) =>
                    `<li><strong>${escapeHtml(s.category)}：</strong>${escapeHtml(s.items)}</li>`
                )
                .join('')}
            </ul>
          </section>`
        : ''
    }

    ${
      validSummary.length > 0
        ? `<section class="sec">
            <h2 class="sec-title">个人总结</h2>
            <ul class="bullets">
              ${validSummary.map((s) => `<li>${formatBulletBoldHtml(s)}</li>`).join('')}
            </ul>
          </section>`
        : ''
    }

    ${
      validOther.length > 0
        ? `<section class="sec">
            <h2 class="sec-title">其他</h2>
            <ul class="bullets">
              ${validOther.map((o) => `<li>${escapeHtml(o)}</li>`).join('')}
            </ul>
          </section>`
        : ''
    }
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
 * 支持 5 套单页模板（含带证件照版式），内置 ResizeObserver 实时测算单页占用百分比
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

  const sectionHeadingStyle: React.CSSProperties = {
    fontFamily: '"SimHei", "Microsoft YaHei", sans-serif',
    fontSize: isCompact ? '14px' : '15px',
    fontWeight: 700,
    color: theme.accent,
    borderBottom: theme.secBorderBottom.replace('pt', 'px'),
    ...(theme.secBorderLeft
      ? {
          borderLeft: theme.secBorderLeft.replace('pt', 'px'),
          paddingLeft: '8px',
        }
      : {}),
    paddingBottom: '3px',
    marginBottom: isCompact ? '4px' : '6px',
  };

  const renderBoldPrefix = (text: string) => {
    const idx = text.search(/[：:]/);
    if (idx > 0 && idx <= 20) {
      return (
        <>
          <strong style={{ fontWeight: 700, color: '#000' }}>{text.slice(0, idx + 1)}</strong>
          {text.slice(idx + 1)}
        </>
      );
    }
    return text;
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
        className="relative bg-white text-[#111] shadow-xl ring-1 ring-slate-900/5"
      >
        {usagePct > 96 && (
          <div
            className="pointer-events-none absolute right-0 left-0 z-10 border-t-2 border-dashed border-rose-500/80"
            style={{ top: `${A4_HEIGHT_PX}px` }}
          >
            <span className="absolute right-2 -top-5 rounded bg-rose-600 px-2 py-0.5 font-sans text-[11px] font-semibold text-white">
              ↑ 第 1 页 A4 底线（下方内容将溢出至第 2 页）
            </span>
          </div>
        )}

        <div
          ref={contentRef}
          style={{
            padding: isCompact ? '36px 48px 34px 48px' : '44px 56px 42px 56px',
            fontFamily: theme.serif
              ? '"SimSun", "Songti SC", "Times New Roman", serif'
              : '"Microsoft YaHei", "PingFang SC", sans-serif',
            fontSize: isCompact ? '12.2px' : '13px',
            lineHeight: isCompact ? 1.38 : 1.48,
          }}
        >
          {/* Header */}
          <div
            style={{
              display: 'flex',
              justifyContent: headerLeft ? 'space-between' : 'center',
              alignItems: 'center',
              gap: '16px',
              textAlign: headerLeft ? 'left' : 'center',
              marginBottom: isCompact ? '8px' : '12px',
              ...(theme.headerBg !== 'transparent'
                ? {
                    backgroundColor: theme.headerBg,
                    padding: '12px 16px',
                    borderRadius: '6px',
                  }
                : {}),
              ...(theme.headerBorderLeft
                ? { borderLeft: theme.headerBorderLeft.replace('pt', 'px') }
                : {}),
              ...(theme.headerBottom
                ? {
                    borderBottom: theme.headerBottom.replace('pt', 'px'),
                    paddingBottom: theme.headerBg !== 'transparent' ? '12px' : '8px',
                  }
                : {}),
            }}
          >
            <div style={{ flex: 1 }}>
              <h1
                style={{
                  margin: '0 0 4px 0',
                  fontFamily: '"SimHei", "Microsoft YaHei", sans-serif',
                  fontSize: isCompact ? '25px' : '28px',
                  fontWeight: 700,
                  letterSpacing: '2.5px',
                  color:
                    templateId === 'forest-editorial' || templateId === 'photo-modern'
                      ? theme.accent
                      : '#000',
                  lineHeight: 1.15,
                }}
              >
                {p.name || '待填写姓名'}
              </h1>
              <div style={{ fontSize: '12.2px', color: '#222' }}>
                {[p.targetRole ? `求职意向：${p.targetRole}` : '', p.phone, p.email, p.city]
                  .filter(Boolean)
                  .join(' · ')}
              </div>
              {(p.github || p.website) && (
                <div style={{ marginTop: '2px', fontSize: '12px', color: '#222' }}>
                  {[
                    p.github ? `GitHub: ${p.github}` : '',
                    p.website ? `在线作品: ${p.website}` : '',
                  ]
                    .filter(Boolean)
                    .join(' · ')}
                </div>
              )}
            </div>

            {p.photoDataUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={p.photoDataUrl}
                alt="证件照"
                style={{
                  width: theme.photoEmphasis ? '94px' : '88px',
                  height: theme.photoEmphasis ? '124px' : '118px',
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

          {/* Education */}
          {resume.education.length > 0 && (
            <div style={{ marginTop: isCompact ? '8px' : '12px' }}>
              <div style={sectionHeadingStyle}>教育背景</div>
              {resume.education.map((e) => (
                <div key={e.id} style={{ marginBottom: '4px' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', gap: '10px' }}>
                    <div>
                      <strong style={{ fontWeight: 700 }}>{e.school}</strong>
                      {e.major ? `  ${e.major}` : ''}
                      {e.degree ? `（${e.degree}）` : ''}
                    </div>
                    <div style={{ whiteSpace: 'nowrap', color: '#333' }}>{e.period}</div>
                  </div>
                  {e.details && (
                    <div style={{ marginTop: '2px', color: '#222', fontSize: '12.2px' }}>
                      {e.details}
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}

          {/* 2. Internships & Projects */}
          {[
            { title: '实习经历', list: internships },
            { title: '项目经历', list: projects },
          ].map(
            (group) =>
              group.list.length > 0 && (
                <div key={group.title} style={{ marginTop: isCompact ? '8px' : '12px' }}>
                  <div style={sectionHeadingStyle}>{group.title}</div>
                  {group.list.map((exp) => (
                    <div key={exp.id} style={{ marginTop: isCompact ? '5px' : '7px' }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', gap: '8px' }}>
                        <div style={{ fontSize: isCompact ? '12.8px' : '13.4px' }}>
                          <strong style={{ fontWeight: 700 }}>{exp.title || '未命名经历'}</strong>
                          {exp.role ? <span style={{ color: '#333' }}> · {exp.role}</span> : ''}
                        </div>
                        <div style={{ whiteSpace: 'nowrap', color: '#333', fontSize: '12px' }}>
                          {exp.period}
                        </div>
                      </div>
                      {exp.summary && (
                        <div style={{ margin: '2px 0', color: '#222' }}>{exp.summary}</div>
                      )}
                      {exp.link && (
                        <div style={{ fontSize: '11.8px', color: '#333', marginBottom: '2px' }}>
                          链接：{exp.link}
                        </div>
                      )}
                      {exp.bullets.length > 0 && (
                        <ul style={{ margin: '2px 0 0', paddingLeft: '18px' }}>
                          {exp.bullets
                            .filter((b) => b.trim())
                            .map((b, idx) => (
                              <li key={idx} style={{ margin: isCompact ? '2px 0' : '3.5px 0' }}>
                                {renderBoldPrefix(b)}
                              </li>
                            ))}
                        </ul>
                      )}
                    </div>
                  ))}
                </div>
              )
          )}

          {/* 3. Skills */}
          {validSkills.length > 0 && (
            <div style={{ marginTop: isCompact ? '8px' : '12px' }}>
              <div style={sectionHeadingStyle}>专业技术</div>
              <ul style={{ margin: 0, paddingLeft: '18px' }}>
                {validSkills.map((s) => (
                  <li key={s.id} style={{ margin: isCompact ? '2px 0' : '3.5px 0' }}>
                    <strong style={{ fontWeight: 700 }}>{s.category}：</strong>
                    {s.items}
                  </li>
                ))}
              </ul>
            </div>
          )}

          {/* 4. Summary */}
          {validSummary.length > 0 && (
            <div style={{ marginTop: isCompact ? '8px' : '12px' }}>
              <div style={sectionHeadingStyle}>个人总结</div>
              <ul style={{ margin: 0, paddingLeft: '18px' }}>
                {validSummary.map((s, idx) => (
                  <li key={idx} style={{ margin: isCompact ? '2px 0' : '3px 0' }}>
                    {renderBoldPrefix(s)}
                  </li>
                ))}
              </ul>
            </div>
          )}

          {/* Other (only non-duplicate items) */}
          {validOther.length > 0 && (
            <div style={{ marginTop: isCompact ? '8px' : '12px' }}>
              <div style={sectionHeadingStyle}>其他</div>
              <ul style={{ margin: 0, paddingLeft: '18px' }}>
                {validOther.map((o, idx) => (
                  <li key={idx} style={{ margin: '2px 0' }}>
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
