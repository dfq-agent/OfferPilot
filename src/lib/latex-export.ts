import {
  DEFAULT_SECTION_ORDER,
  isDuplicateProfileLine,
  type ResumeSectionKey,
  type StructuredResume,
} from '@/lib/resume-schema';

const LATEX_ESCAPE_MAP: Record<string, string> = {
  '\\': '\\textbackslash{}',
  '&': '\\&',
  '%': '\\%',
  '$': '\\$',
  '#': '\\#',
  '_': '\\_',
  '{': '\\{',
  '}': '\\}',
  '~': '\\textasciitilde{}',
  '^': '\\textasciicircum{}',
};

/**
 * 安全转义 LaTeX 特殊字符（单趟替换，避免二次转义 {}），防止 Overleaf / XeLaTeX 编译报错
 */
export function escapeLatex(text: string): string {
  return text.replace(/[\\&%$#_{}~^]/g, (ch) => LATEX_ESCAPE_MAP[ch] || ch);
}

function formatBulletLatex(text: string, stacked = false): string {
  const idx = text.search(/[：:]/);
  if (idx > 0 && idx <= 28) {
    const head = escapeLatex(text.slice(0, idx + 1));
    const tail = escapeLatex(text.slice(idx + 1).trim());
    if (stacked && tail.length >= 22) {
      return `\\textbf{${head}}\\\\\n    ${tail}`;
    }
    return `\\textbf{${head}}${tail}`;
  }
  return escapeLatex(text);
}

/**
 * 导出可直接上传 Overleaf（编译器选 XeLaTeX）生成的 1 页中文技术简历 .tex 源码
 */
export function buildLatexResumeSource(resume: StructuredResume): string {
  const p = resume.profile;
  const contactParts = [
    p.targetRole ? `求职意向：${escapeLatex(p.targetRole)}` : '',
    p.phone ? escapeLatex(p.phone) : '',
    p.email ? escapeLatex(p.email) : '',
    p.city ? escapeLatex(p.city) : '',
  ].filter(Boolean);

  const linkParts = [
    p.github ? `GitHub: \\href{${escapeLatex(p.github)}}{${escapeLatex(p.github)}}` : '',
    p.website ? `在线作品: \\href{${escapeLatex(p.website)}}{${escapeLatex(p.website)}}` : '',
  ].filter(Boolean);

  const lines: string[] = [
    '% OfferPilot 导出 — 推荐在 Overleaf 中将 Compiler 设为 XeLaTeX 编译',
    '\\documentclass[10.5pt,a4paper]{article}',
    '\\usepackage[UTF8]{ctex}',
    '\\usepackage[left=1.5cm,right=1.5cm,top=1.2cm,bottom=1.2cm]{geometry}',
    '\\usepackage{enumitem}',
    '\\usepackage{titlesec}',
    '\\usepackage[hidelinks]{hyperref}',
    '\\pagestyle{empty}',
    '',
    '\\titleformat{\\section}{\\large\\bfseries}{}{0em}{}[\\titlerule]',
    '\\titlespacing*{\\section}{0pt}{8pt}{4pt}',
    '\\setlist[itemize]{leftmargin=1.4em,itemsep=2pt,topsep=2pt,parsep=0pt}',
    '',
    '\\begin{document}',
    '',
    '% ===== 基本信息 =====',
    '\\begin{center}',
    `  {\\LARGE\\bfseries ${escapeLatex(p.name || '待填写姓名')}}\\\\[4pt]`,
  ];

  if (contactParts.length > 0) {
    lines.push(`  {\\small ${contactParts.join(' \\quad|\\quad ')}}\\\\[2pt]`);
  }
  if (linkParts.length > 0) {
    lines.push(`  {\\small ${linkParts.join(' \\quad|\\quad ')}}`);
  }
  lines.push('\\end{center}', '');

  const renderExpSection = (
    title: string,
    list: StructuredResume['experiences']
  ): string[] => {
    if (list.length === 0) return [];
    const out: string[] = [`\\section{${title}}`];
    for (const exp of list) {
      const rightParts = [
        exp.role ? `\\textit{${escapeLatex(exp.role)}}` : '',
        exp.period ? escapeLatex(exp.period) : '',
      ].filter(Boolean);
      out.push(
        `\\noindent \\textbf{${escapeLatex(exp.title || '未命名经历')}} \\hfill ${rightParts.join(' \\cdot\\ ')}\\\\`
      );
      if (exp.summary) {
        out.push(`{\\small ${escapeLatex(exp.summary)}}\\\\`);
      }
      if (exp.link) {
        out.push(`{\\small \\href{${escapeLatex(exp.link)}}{${escapeLatex(exp.link)}}}\\\\`);
      }
      const bullets = exp.bullets.filter((b) => b.trim());
      if (bullets.length > 0) {
        out.push('\\begin{itemize}');
        for (const b of bullets) {
          out.push(`  \\item ${formatBulletLatex(b, true)}`);
        }
        out.push('\\end{itemize}');
      }
      out.push('\\vspace{4pt}');
    }
    out.push('');
    return out;
  };

  const sectionBlocks: Record<ResumeSectionKey, () => string[]> = {
    education: () => {
      if (resume.education.length === 0) return [];
      const out: string[] = ['\\section{教育背景}'];
      for (const e of resume.education) {
        const left = [
          `\\textbf{${escapeLatex(e.school)}}`,
          e.major ? escapeLatex(e.major) : '',
          e.degree ? `（${escapeLatex(e.degree)}）` : '',
        ]
          .filter(Boolean)
          .join(' \\quad ');
        out.push(`\\noindent ${left} \\hfill ${escapeLatex(e.period)}\\\\`);
        if (e.details) {
          out.push(`{\\small ${escapeLatex(e.details)}}\\\\[2pt]`);
        }
      }
      out.push('');
      return out;
    },
    experiences: () => [
      ...renderExpSection(
        '实习经历',
        resume.experiences.filter((e) => e.type === 'internship')
      ),
      ...renderExpSection(
        '项目经历',
        resume.experiences.filter((e) => e.type !== 'internship')
      ),
    ],
    skills: () => {
      const validSkills = resume.skills.filter((s) => s.items.trim());
      if (validSkills.length === 0) return [];
      return [
        '\\section{专业技术}',
        '\\begin{itemize}',
        ...validSkills.map(
          (s) => `  \\item \\textbf{${escapeLatex(s.category)}：}${escapeLatex(s.items)}`
        ),
        '\\end{itemize}',
        '',
      ];
    },
    summary: () => {
      const validSummary = resume.summary.filter((s) => s.trim());
      if (validSummary.length === 0) return [];
      return [
        '\\section{个人总结}',
        '\\begin{itemize}',
        ...validSummary.map((s) => `  \\item ${formatBulletLatex(s, false)}`),
        '\\end{itemize}',
        '',
      ];
    },
  };

  const order =
    resume.sectionOrder && resume.sectionOrder.length > 0
      ? resume.sectionOrder
      : DEFAULT_SECTION_ORDER;
  for (const key of order) {
    lines.push(...sectionBlocks[key]());
  }

  const validOther = resume.other.filter((o) => !isDuplicateProfileLine(o, resume));
  if (validOther.length > 0) {
    lines.push('\\section{其他}', '\\begin{itemize}');
    for (const o of validOther) {
      lines.push(`  \\item ${escapeLatex(o)}`);
    }
    lines.push('\\end{itemize}', '');
  }

  lines.push('\\end{document}', '');
  return lines.join('\n');
}
