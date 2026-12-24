import {
  parseRawTextToStructuredResume,
  type StructuredResume,
} from '@/lib/resume-schema';

export type ImportBlockSection =
  | 'profile'
  | 'education'
  | 'skills'
  | 'internship'
  | 'project'
  | 'summary'
  | 'other'
  | 'ignore';

export interface ImportTextBlock {
  id: string;
  text: string;
  section: ImportBlockSection;
}

export const IMPORT_SECTION_OPTIONS: Array<{
  value: ImportBlockSection;
  label: string;
  badgeClass: string;
}> = [
  {
    value: 'profile',
    label: '基本信息',
    badgeClass: 'bg-sky-100 text-sky-900 dark:bg-sky-500/20 dark:text-sky-200',
  },
  {
    value: 'education',
    label: '教育背景',
    badgeClass: 'bg-indigo-100 text-indigo-900 dark:bg-indigo-500/20 dark:text-indigo-200',
  },
  {
    value: 'skills',
    label: '专业技能',
    badgeClass: 'bg-emerald-100 text-emerald-900 dark:bg-emerald-500/20 dark:text-emerald-200',
  },
  {
    value: 'internship',
    label: '实习经历',
    badgeClass: 'bg-amber-100 text-amber-900 dark:bg-amber-500/20 dark:text-amber-200',
  },
  {
    value: 'project',
    label: '项目经历',
    badgeClass: 'bg-violet-100 text-violet-900 dark:bg-violet-500/20 dark:text-violet-200',
  },
  {
    value: 'summary',
    label: '个人总结',
    badgeClass: 'bg-teal-100 text-teal-900 dark:bg-teal-500/20 dark:text-teal-200',
  },
  {
    value: 'other',
    label: '其他奖项/课程',
    badgeClass: 'bg-slate-100 text-slate-800 dark:bg-slate-700/50 dark:text-slate-200',
  },
  {
    value: 'ignore',
    label: '忽略此块',
    badgeClass: 'bg-rose-100 text-rose-800 dark:bg-rose-500/20 dark:text-rose-200',
  },
];

function stripDecorativeHeading(raw: string): string {
  return raw
    .replace(/^[\s•·▪▸►◆★☆■□▎▏|\-_=【\[\(（#]+/, '')
    .replace(/[\s】\]\)）：:|]+$/, '')
    .replace(/\s+/g, '')
    .trim();
}

export function detectLooseSectionHeading(line: string): ImportBlockSection | null {
  const clean = stripDecorativeHeading(line);
  if (!clean || clean.length > 26) return null;

  if (/^(基本信息|个人信息|联系方式|个人资料|profile|contact)$/i.test(clean)) {
    return 'profile';
  }
  if (/^(教育背景|教育经历|学历背景|学业背景|education|教育经历education)$/i.test(clean)) {
    return 'education';
  }
  if (/^(专业技能|技术能力|技术栈|核心技能|技能清单|技能特长|专业能力|skills|technicalskills)$/i.test(clean)) {
    return 'skills';
  }
  if (/^(实习经历|工作经历|实习与工作经历|工作与实习经历|企业实习|internship|experience|workexperience)$/i.test(clean)) {
    return 'internship';
  }
  if (/^(项目经历|核心项目经历|项目经验|核心项目|项目与开源经历|科研与项目经历|个人项目|代表项目|projects|projectexperience)$/i.test(clean)) {
    return 'project';
  }
  if (/^(个人总结|自我评价|个人优势|个人优势与工程素养|个人简介|summary|aboutme)$/i.test(clean)) {
    return 'summary';
  }
  if (/^(校园经历|获奖情况|荣誉奖项|获奖经历|核心课程|主修课程|开源贡献|证书与奖项|awards|honors)$/i.test(clean)) {
    return 'other';
  }
  return null;
}

function isPureContactLine(line: string): boolean {
  const trimmed = line.trim();
  if (trimmed.length > 105) return false;
  const hasEmail = /[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/.test(trimmed);
  const hasPhone = /(?:\(?\+?86\)?[-\s]?)?1[3-9]\d[\s-]?\d{4}[\s-]?\d{4}/.test(trimmed);
  const hasProfilePrefix =
    /^[\W_]*(求职意向|意向岗位|目标岗位|期望城市|电话|手机|邮箱|微信|年龄|性别|籍贯|GitHub|Gitee|CSDN|掘金|个人主页|博客)[：:\s]/i.test(
      trimmed
    );
  const hasProfileUrl =
    /https?:\/\/(github\.com|gitee\.com|blog\.csdn\.net|juejin\.cn)/i.test(trimmed) &&
    !/(负责|实现|开发|优化|设计|构建|上线|解决)/.test(trimmed);
  if (hasProfilePrefix || hasProfileUrl) return true;
  if ((hasEmail || hasPhone) && !/(负责|实现|开发|优化|设计|构建|上线|解决)/.test(trimmed)) {
    return true;
  }
  return false;
}

function looksLikeTechStackLine(line: string): boolean {
  const trimmed = line.trim();
  if (/^[:：]\s*[A-Za-z]/.test(trimmed)) return true;
  if (
    /^(熟练掌握|熟悉|掌握|了解|精通|技术栈|核心技术|开发工具|Android|前端|后端|编程语言|框架|数据库|AI)[：:\s]/i.test(
      trimmed
    ) &&
    trimmed.length < 180
  ) {
    return true;
  }
  // 逗号/斜杠分隔的纯英文框架列表（如 "Jetpack Compose, Retrofit, Room, Hilt, Coil, WorkManager"）
  const commaParts = trimmed.replace(/^[:：\-•\s]+/, '').split(/[,，、/|]+/).map((s) => s.trim()).filter(Boolean);
  if (
    commaParts.length >= 4 &&
    commaParts.every((p) => p.length <= 28) &&
    commaParts.filter((p) => /[A-Za-z]{2,}/.test(p)).length >= 3 &&
    !/(负责|实现|完成|提升|降低|解决|支撑)/.test(trimmed)
  ) {
    return true;
  }
  return false;
}

function looksLikeEducationLine(line: string): boolean {
  const trimmed = line.trim();
  if (trimmed.length > 110) return false;
  return /(大学|学院|University|Institute|College)/i.test(trimmed) &&
    /(本科|硕士|研究生|博士|软件工程|计算机|人工智能|通信|电子|20\d{2}|GPA|保研|统招)/i.test(trimmed);
}

/**
 * 预处理 PDF/Word 抽取文本：修复碎片断行（如冒号开头、斜杠型号碎片、被硬拆成半句的中文行）
 * 并切分为适合「导入前分块归属校准」的语义文本块。
 */
export function extractImportBlocks(rawText: string): ImportTextBlock[] {
  const rawLines = rawText
    .replace(/\r\n/g, '\n')
    .split('\n')
    .map((l) => l.replace(/\s+/g, ' ').trim())
    .filter(Boolean);

  if (rawLines.length === 0) return [];

  // 第一步：把明显的 PDF 异常断行碎片，以及 LaTeX「• 小标题：\n 正文」两行格式安全拼接（绝不丢字）
  const stitched: string[] = [];
  for (const line of rawLines) {
    const prev = stitched[stitched.length - 1];
    const isHeading = detectLooseSectionHeading(line) !== null;
    const isContact = isPureContactLine(line);
    const prevIsStandaloneBulletTitle =
      Boolean(prev) &&
      !detectLooseSectionHeading(prev) &&
      /^[-•·*]\s*[^：:]{2,36}[：:]\s*$/.test(prev);
    const curIsNewBulletOrHeading = isHeading || isContact || /^[-•·*]/.test(line);

    const isOrphanContinuation =
      Boolean(prev) &&
      !isHeading &&
      !isContact &&
      !detectLooseSectionHeading(prev) &&
      (/^[\/|,，、)）\]】]/.test(line) ||
        (/^[:：]\s*\S+/.test(line) && prev.length <= 22 && !/[。；;.]$/.test(prev)) ||
        (prevIsStandaloneBulletTitle && !curIsNewBulletOrHeading));

    if (isOrphanContinuation) {
      const glue = prevIsStandaloneBulletTitle ? '' : ' ';
      stitched[stitched.length - 1] = `${prev}${glue}${line}`
        .replace(/\s+([:：,，、])/g, '$1')
        .trim();
    } else {
      stitched.push(line);
    }
  }

  // 第二步：逐行判定归属并合并成清晰易审的语义块
  const blocks: ImportTextBlock[] = [];
  let currentSection: ImportBlockSection = 'profile';
  let seenAnyHeading = false;

  const pushBlock = (section: ImportBlockSection, text: string) => {
    const cleaned = text.replace(/^[:：]\s*/, '').trim();
    if (!cleaned) return;
    blocks.push({
      id: `blk-${blocks.length + 1}`,
      text: cleaned,
      section,
    });
  };

  for (let i = 0; i < stitched.length; i++) {
    const line = stitched[i];
    const detectedHeading = detectLooseSectionHeading(line);
    if (detectedHeading) {
      currentSection = detectedHeading;
      seenAnyHeading = true;
      continue;
    }

    // 无论当前处于哪一节，纯邮箱/电话行强制回正到基本信息，避免误进项目经历
    if (isPureContactLine(line)) {
      pushBlock('profile', line);
      continue;
    }

    if (!seenAnyHeading) {
      if (looksLikeEducationLine(line)) {
        pushBlock('education', line);
        continue;
      }
      if (looksLikeTechStackLine(line)) {
        pushBlock('skills', line);
        continue;
      }
      if (i <= 3 && line.length <= 45 && !/(负责|实现|设计|开发|优化)/.test(line)) {
        pushBlock('profile', line);
        continue;
      }
      if (/实习/.test(line) && /20\d{2}/.test(line)) {
        currentSection = 'internship';
        pushBlock('internship', line);
        continue;
      }
      if (line.length >= 28 || /^[-•·*\d.、]/.test(line)) {
        pushBlock('project', line);
        continue;
      }
    }

    // 即使在项目/实习节内，如果出现孤立的纯技术栈冒号行且上一块并不是项目正文，仍可准确归到技能或跟随当前节
    if (
      currentSection === 'profile' &&
      looksLikeTechStackLine(line)
    ) {
      pushBlock('skills', line);
      continue;
    }

    pushBlock(currentSection, line);
  }

  return blocks;
}

/**
 * 将用户校准后的分块归属重组为干净的 StructuredResume（100% 尊重用户的每个归属选择，忽略 ignore 块）
 */
export function buildResumeFromCalibratedBlocks(
  blocks: ImportTextBlock[],
  fallback?: StructuredResume | null
): StructuredResume {
  const grouped: Record<Exclude<ImportBlockSection, 'ignore'>, string[]> = {
    profile: [],
    education: [],
    skills: [],
    internship: [],
    project: [],
    summary: [],
    other: [],
  };

  for (const blk of blocks) {
    if (blk.section === 'ignore') continue;
    const clean = blk.text.trim();
    if (!clean) continue;
    grouped[blk.section].push(clean);
  }

  const assembledParts: string[] = [];
  if (grouped.profile.length > 0) {
    assembledParts.push(grouped.profile.join('\n'));
  }
  if (grouped.education.length > 0) {
    assembledParts.push('教育背景\n' + grouped.education.join('\n'));
  }
  if (grouped.skills.length > 0) {
    assembledParts.push('专业技能\n' + grouped.skills.join('\n'));
  }
  if (grouped.internship.length > 0) {
    assembledParts.push('实习经历\n' + grouped.internship.join('\n'));
  }
  if (grouped.project.length > 0) {
    assembledParts.push('项目经历\n' + grouped.project.join('\n'));
  }
  if (grouped.other.length > 0) {
    assembledParts.push('获奖情况\n' + grouped.other.join('\n'));
  }
  if (grouped.summary.length > 0) {
    assembledParts.push('个人总结\n' + grouped.summary.join('\n'));
  }

  const parsed = parseRawTextToStructuredResume(assembledParts.join('\n\n'));

  // 合并基本信息缺口（不覆盖已从校准块提取到的明确字段）
  if (fallback) {
    if ((!parsed.profile.name || parsed.profile.name === '待填写姓名') && fallback.profile.name) {
      parsed.profile.name = fallback.profile.name;
    }
    if (
      (!parsed.profile.targetRole || parsed.profile.targetRole === '软件开发实习生') &&
      fallback.profile.targetRole
    ) {
      parsed.profile.targetRole = fallback.profile.targetRole;
    }
    if (!parsed.profile.phone && fallback.profile.phone) parsed.profile.phone = fallback.profile.phone;
    if (!parsed.profile.email && fallback.profile.email) parsed.profile.email = fallback.profile.email;
    if (!parsed.profile.city && fallback.profile.city) parsed.profile.city = fallback.profile.city;
    if (!parsed.profile.github && fallback.profile.github) parsed.profile.github = fallback.profile.github;
    if (!parsed.profile.website && fallback.profile.website) parsed.profile.website = fallback.profile.website;
    if (!parsed.profile.photoDataUrl && fallback.profile.photoDataUrl) {
      parsed.profile.photoDataUrl = fallback.profile.photoDataUrl;
    }
  }

  return parsed;
}
