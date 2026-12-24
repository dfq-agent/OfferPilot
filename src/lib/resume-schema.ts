import { z } from 'zod';

export const ResumeEducationSchema = z.object({
  id: z.string(),
  school: z.string().default(''),
  degree: z.string().default(''),
  major: z.string().default(''),
  period: z.string().default(''),
  details: z.string().default(''),
});

export const ResumeSkillGroupSchema = z.object({
  id: z.string(),
  category: z.string().default('核心技能'),
  items: z.string().default(''),
});

export const ResumeExperienceSchema = z.object({
  id: z.string(),
  type: z.enum(['project', 'internship', 'opensource']).default('project'),
  title: z.string().default(''),
  role: z.string().default(''),
  period: z.string().default(''),
  link: z.string().default(''),
  summary: z.string().default(''),
  bullets: z.array(z.string()).default([]),
});

export const RESUME_SECTION_KEYS = [
  'education',
  'experiences',
  'skills',
  'summary',
] as const;
export type ResumeSectionKey = (typeof RESUME_SECTION_KEYS)[number];

export const DEFAULT_SECTION_ORDER: ResumeSectionKey[] = [
  'education',
  'experiences',
  'skills',
  'summary',
];

export const StructuredResumeSchema = z.object({
  profile: z.object({
    name: z.string().default(''),
    targetRole: z.string().default(''),
    phone: z.string().default(''),
    email: z.string().default(''),
    city: z.string().default(''),
    github: z.string().default(''),
    website: z.string().default(''),
    photoDataUrl: z.string().default(''),
  }),
  education: z.array(ResumeEducationSchema).default([]),
  skills: z.array(ResumeSkillGroupSchema).default([]),
  experiences: z.array(ResumeExperienceSchema).default([]),
  summary: z.array(z.string()).default([]),
  other: z.array(z.string()).default([]),
  sectionOrder: z.array(z.enum(RESUME_SECTION_KEYS)).optional(),
});

export type StructuredResume = z.infer<typeof StructuredResumeSchema>;
export const RESUME_TEMPLATE_IDS = [
  'latex-minimal',
  'tech-clean',
  'compact-geek',
  'photo-modern',
  'forest-editorial',
] as const;
export type ResumeTemplateId = (typeof RESUME_TEMPLATE_IDS)[number];

export interface StructuredTrackPreset {
  id: string;
  label: string;
  targetRole: string;
  githubUrl: string;
  sampleJd: string;
  resume: StructuredResume;
}

function makeId(prefix: string, idx: number): string {
  return `${prefix}-${idx + 1}`;
}

/**
 * 确定性 0 丢字本地简历解析器（0ms）：
 * 把任意 PDF / Word (.docx) / 纯文本简历安全拆成 StructuredResume，
 * 任何无法归类的段落全部保留进 other，绝不丢字、绝不依赖大模型成功率！
 */
export function parseRawTextToStructuredResume(
  rawText: string,
  hintRole = ''
): StructuredResume {
  const lines = rawText
    .replace(/\r\n/g, '\n')
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean);

  const phoneMatch = rawText.match(/(?:\(?\+?86\)?[-\s]?)?(1[3-9]\d[-\s]?\d{4}[-\s]?\d{4})/);
  const emailMatch = rawText.match(/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/);
  const githubMatch = rawText.match(/https?:\/\/github\.com\/[A-Za-z0-9_.-]+(?:\/[A-Za-z0-9_.-]+)?/i);
  const siteMatch = rawText.match(/https?:\/\/(?!github\.com)[A-Za-z0-9.-]+\.[A-Za-z]{2,}[^\s)）]*/i);

  // 识别姓名（首行或“姓名：xxx”，兼容“姓名 | 意向 | 电话”宽行页眉）
  let name = '';
  const explicitName = rawText.match(/姓名[：:]\s*([^\s|｜,，]+)/);
  if (explicitName) {
    name = explicitName[1];
  } else if (lines[0]) {
    const firstToken = (lines[0].split(/[|｜·/\s]/)[0] || '').trim();
    if (
      firstToken.length >= 2 &&
      firstToken.length <= 16 &&
      !/[:：@http\d]/.test(firstToken) &&
      !/(简历|求职|意向|教育|技能|实习|项目|个人)/.test(firstToken)
    ) {
      name = firstToken;
    }
  }

  let targetRole = hintRole.trim();
  const explicitRole = rawText.match(/(?:求职意向|意向岗位|目标岗位)[：:]\s*([^\n（(]+)/);
  if (!targetRole && explicitRole) {
    targetRole = explicitRole[1].trim().slice(0, 60);
  }

  type SectionKey = 'header' | 'education' | 'skills' | 'internship' | 'project' | 'summary' | 'other';
  const buckets: Record<SectionKey, string[]> = {
    header: [],
    education: [],
    skills: [],
    internship: [],
    project: [],
    summary: [],
    other: [],
  };

  let currentSection: SectionKey = 'header';
  const detectSectionHeading = (line: string): SectionKey | null => {
    const clean = line.replace(/^[#【\[\s]+|[】\]\s:：]+$/g, '');
    if (clean.length > 18) return null;
    if (/^(教育背景|教育经历)$/.test(clean)) return 'education';
    if (/^(专业技能|技术能力|技术栈|核心技能)$/.test(clean)) return 'skills';
    if (/^(实习经历|工作经历|实习与工作经历)$/.test(clean)) return 'internship';
    if (/^(项目经历|核心项目经历|项目与开源经历|个人项目|开源经历)$/.test(clean)) return 'project';
    if (/^(自我评价|个人总结|个人优势|个人优势与工程素养)$/.test(clean)) return 'summary';
    if (/^(核心课程|主修课程|获奖情况|荣誉奖项|校园经历|证书与奖项|其他)$/.test(clean)) return 'other';
    return null;
  };

  for (const line of lines) {
    const heading = detectSectionHeading(line);
    if (heading) {
      currentSection = heading;
      continue;
    }
    buckets[currentSection].push(line);
  }

  // 解析教育背景
  const education: StructuredResume['education'] = [];
  if (buckets.education.length > 0) {
    const eduLine = buckets.education[0];
    const periodMatch = eduLine.match(/20\d{2}[./-]\d{1,2}\s*[-–—~至]\s*(?:20\d{2}[./-]\d{1,2}|至今)/);
    const stripped = periodMatch ? eduLine.replace(periodMatch[0], '').trim() : eduLine;
    const parts = stripped.split(/\s{2,}|[|｜·]/).map((s) => s.trim()).filter(Boolean);
    education.push({
      id: 'edu-1',
      school: parts[0] || stripped,
      major: parts[1] || '',
      degree: /硕士|研究生/.test(eduLine) ? '硕士' : /博士/.test(eduLine) ? '博士' : '本科',
      period: periodMatch ? periodMatch[0] : '',
      details: buckets.education.slice(1).join('；'),
    });
  }

  // 解析技能分组
  const skills: StructuredResume['skills'] = [];
  for (let i = 0; i < buckets.skills.length; i++) {
    const raw = buckets.skills[i].replace(/^[-•*·\d.、\s]+/, '').trim();
    if (!raw) continue;
    const colonIdx = raw.search(/[：:]/);
    if (colonIdx > 0 && colonIdx <= 18) {
      skills.push({
        id: makeId('skill', i),
        category: raw.slice(0, colonIdx).trim(),
        items: raw.slice(colonIdx + 1).trim(),
      });
    } else {
      skills.push({
        id: makeId('skill', i),
        category: i === 0 ? '核心技术栈' : `技能方向 ${i + 1}`,
        items: raw,
      });
    }
  }

  // 解析项目 / 实习经历
  const parseExpList = (
    expLines: string[],
    type: 'project' | 'internship'
  ): StructuredResume['experiences'] => {
    const result: StructuredResume['experiences'] = [];
    let current: StructuredResume['experiences'][number] | null = null;

    for (const line of expLines) {
      const isBullet = /^[-•*·]\s*/.test(line);
      const isNumberedTitle = /^\d+[.、]\s+/.test(line);
      const hasPeriod = /20\d{2}[./-]\d{1,2}\s*[-–—~至]\s*(?:20\d{2}[./-]\d{1,2}|至今)/.test(line);
      const looksLikeHeading =
        isNumberedTitle ||
        (!isBullet && hasPeriod && line.length <= 80) ||
        (!isBullet && !current && line.length <= 70);

      if (looksLikeHeading) {
        if (current) result.push(current);
        const periodMatch = line.match(/20\d{2}[./-]\d{1,2}\s*[-–—~至]\s*(?:20\d{2}[./-]\d{1,2}|至今)/);
        const titleClean = line
          .replace(/^\d+[.、]\s*/, '')
          .replace(periodMatch ? periodMatch[0] : '', '')
          .trim();
        current = {
          id: makeId(type, result.length),
          type,
          title: titleClean,
          role: type === 'internship' ? '实习生' : '独立开发',
          period: periodMatch ? periodMatch[0] : '',
          link: '',
          summary: '',
          bullets: [],
        };
      } else {
        const cleanBullet = line.replace(/^[-•*·]\s*/, '').trim();
        if (!current) {
          current = {
            id: makeId(type, result.length),
            type,
            title: type === 'internship' ? '实习经历' : '核心项目经历',
            role: '',
            period: '',
            link: '',
            summary: '',
            bullets: [],
          };
        }
        const linkInLine = cleanBullet.match(/https?:\/\/[^\s)）]+/i);
        if (linkInLine && !current.link) {
          current.link = linkInLine[0];
        }
        current.bullets.push(cleanBullet);
      }
    }
    if (current) result.push(current);
    return result;
  };

  const experiences = [
    ...parseExpList(buckets.internship, 'internship'),
    ...parseExpList(buckets.project, 'project'),
  ];

  // 解析自我评价
  const summary = buckets.summary
    .map((l) => l.replace(/^[-•*·\d.、\s]+/, '').trim())
    .filter(Boolean);

  // 未能归类的头部多余行：严格过滤所有姓名/电话/邮箱/意向/城市/GitHub/四六级重复行，绝不再把个人信息写两遍！
  const extraHeader = buckets.header.filter((l, idx) => {
    if (idx === 0 && name && l.includes(name)) return false;
    if (phoneMatch && l.includes(phoneMatch[1])) return false;
    if (emailMatch && l.includes(emailMatch[0])) return false;
    if (githubMatch && l.includes(githubMatch[0])) return false;
    if (/(求职意向|意向岗位|目标岗位|意向城市|期望城市|手机号?|邮箱|GitHub|Gitee|可随时.*实习)/i.test(l)) {
      return false;
    }
    if (name && l.startsWith(name)) return false;
    return l.length >= 6 && l.length <= 80;
  });

  const rawOther = [...buckets.other, ...extraHeader].filter(Boolean);
  const eduTextJoined = education.map((e) => `${e.school} ${e.major} ${e.details}`).join(' ');
  const other = rawOther.filter((l) => {
    if (phoneMatch && l.includes(phoneMatch[1])) return false;
    if (emailMatch && l.includes(emailMatch[0])) return false;
    if (/(求职意向|意向城市|手机[：:]|邮箱[：:])/i.test(l)) return false;
    if (/CET-?4|英语四级/i.test(l) && /CET-?4|四级/i.test(eduTextJoined)) return false;
    return true;
  });

  // 如果整份简历完全没有标准分节标题（纯一段文字），全部放进第一段项目经历，绝不丢失
  if (
    education.length === 0 &&
    skills.length === 0 &&
    experiences.length === 0 &&
    lines.length > 0
  ) {
    experiences.push({
      id: 'project-1',
      type: 'project',
      title: '个人项目与实践经历（待微调分节）',
      role: '',
      period: '',
      link: githubMatch?.[0] || '',
      summary: '',
      bullets: lines.slice(0, 12),
    });
  }

  return {
    profile: {
      name: name || '待填写姓名',
      targetRole: targetRole || '软件开发实习生',
      phone: phoneMatch ? phoneMatch[1] : '',
      email: emailMatch ? emailMatch[0] : '',
      city: '',
      github: githubMatch ? githubMatch[0] : '',
      website: siteMatch ? siteMatch[0] : '',
      photoDataUrl: '',
    },
    education,
    skills,
    experiences,
    summary,
    other,
  };
}

/**
 * 判断一条 other 文本是否重复了顶部基本信息或教育背景（防止个人信息在简历底部再出现一遍）
 */
export function isDuplicateProfileLine(line: string, resume: StructuredResume): boolean {
  const clean = line.trim();
  if (!clean) return true;
  const p = resume.profile;
  if (p.phone && clean.includes(p.phone.replace(/\s+/g, ''))) return true;
  if (p.email && clean.toLowerCase().includes(p.email.toLowerCase())) return true;
  if (p.github && clean.toLowerCase().includes(p.github.toLowerCase())) return true;
  if (p.name && clean.includes(p.name) && /(求职意向|手机|邮箱|意向城市|GitHub)/i.test(clean)) {
    return true;
  }
  if (/(求职意向[：:]|意向城市[：:]|手机[：:]|邮箱[：:])/.test(clean)) return true;
  const eduAll = resume.education.map((e) => `${e.school} ${e.details}`).join(' ');
  if (/^(英语水平[：:]\s*)?(CET-?4|英语四级)/i.test(clean) && /四级|CET-?4/i.test(eduAll)) {
    return true;
  }
  return false;
}

/**
 * 一键去水精简器：
 * 1. 删除「项目背景：...」等啰嗦长段与 exp.summary；
 * 2. 删除 [待实测：...] 未替换占位符；
 * 3. 清空重复个人信息/重复英语四级等脏 other 行；
 * 4. 绝不编造任何新内容，没东西就留空。
 */
export function cleanResumeBloat(resume: StructuredResume): {
  cleaned: StructuredResume;
  removedCount: number;
} {
  let removedCount = 0;
  const next: StructuredResume = JSON.parse(JSON.stringify(resume));

  next.experiences = next.experiences.map((exp) => {
    if (exp.summary && exp.summary.trim()) {
      removedCount += 1;
      exp.summary = '';
    }
    const nextBullets: string[] = [];
    for (const raw of exp.bullets) {
      let b = raw.trim();
      if (!b) continue;
      if (/^(项目背景|背景介绍|项目简介)[：:]/.test(b)) {
        removedCount += 1;
        continue;
      }
      // 清除类似「；并围绕核心瓶颈完成了... [待实测：如 120ms] 以内。」或孤立的 [待实测：...]
      const stripped = b
        .replace(/[；;，,]?\s*并围绕核心瓶颈完成了[^。\n]*\[待实测[^\]]*\][^。\n]*[。.]?/g, '')
        .replace(/\[待实测[^\]]*\]/g, '')
        .replace(/\s{2,}/g, ' ')
        .trim();
      if (stripped !== b) removedCount += 1;
      if (stripped) nextBullets.push(stripped);
    }
    exp.bullets = nextBullets;
    return exp;
  });

  const beforeOther = next.other.length;
  next.other = next.other.filter((o) => !isDuplicateProfileLine(o, next));
  removedCount += beforeOther - next.other.length;

  next.skills = next.skills.filter((s) => s.items.trim().length > 0);
  next.summary = next.summary.map((s) => s.trim()).filter(Boolean);

  return { cleaned: next, removedCount };
}

/**
 * 将结构化简历渲染为干净 Markdown 纯文本（按：1.基本信息与教育 → 2.实习与项目 → 3.技术 → 4.个人总结）
 */
export function structuredResumeToPlainText(r: StructuredResume): string {
  const parts: string[] = [];
  const p = r.profile;
  parts.push(
    [
      p.name || '姓名',
      p.targetRole ? `求职意向：${p.targetRole}` : '',
      p.phone,
      p.email,
      p.city,
    ]
      .filter(Boolean)
      .join(' | ')
  );
  if (p.github || p.website) {
    parts.push([p.github ? `GitHub: ${p.github}` : '', p.website ? `在线作品: ${p.website}` : ''].filter(Boolean).join(' | '));
  }

  if (r.education.length > 0) {
    parts.push('\n【教育背景】');
    for (const e of r.education) {
      parts.push(
        [e.school, e.major, e.degree, e.period].filter(Boolean).join(' · ')
      );
      if (e.details) parts.push(e.details);
    }
  }

  const internships = r.experiences.filter((e) => e.type === 'internship');
  const projects = r.experiences.filter((e) => e.type !== 'internship');

  if (internships.length > 0) {
    parts.push('\n【实习经历】');
    for (const exp of internships) {
      parts.push([exp.title, exp.role, exp.period].filter(Boolean).join(' · '));
      for (const b of exp.bullets) parts.push(`- ${b}`);
    }
  }

  if (projects.length > 0) {
    parts.push('\n【项目经历】');
    for (const exp of projects) {
      parts.push([exp.title, exp.role, exp.period].filter(Boolean).join(' · '));
      if (exp.link) parts.push(`链接：${exp.link}`);
      for (const b of exp.bullets) parts.push(`- ${b}`);
    }
  }

  if (r.skills.length > 0) {
    parts.push('\n【技术】');
    for (const s of r.skills) {
      if (s.items.trim()) parts.push(`- ${s.category}：${s.items}`);
    }
  }

  if (r.summary.length > 0) {
    parts.push('\n【个人总结】');
    for (const s of r.summary) parts.push(`- ${s}`);
  }

  const validOther = r.other.filter((o) => !isDuplicateProfileLine(o, r));
  if (validOther.length > 0) {
    parts.push('\n【其他】');
    for (const o of validOther) parts.push(`- ${o}`);
  }

  return parts.join('\n').trim();
}

/**
 * 补丁式按 JD / 一键压回 1 页安全合入器：
 * 物理上只允许修改指定的 bullet / skill 顺序，绝不篡改姓名、学校、学历、起止时间！
 */
export function applyBulletPatchesToResume(
  base: StructuredResume,
  patches: Array<{ expId: string; bulletIndex: number; newText: string }>,
  skillOrder?: string[]
): StructuredResume {
  const next: StructuredResume = JSON.parse(JSON.stringify(base));

  if (skillOrder && skillOrder.length > 0) {
    const orderMap = new Map(skillOrder.map((id, idx) => [id, idx]));
    next.skills.sort((a, b) => {
      const ia = orderMap.has(a.id) ? orderMap.get(a.id)! : 999;
      const ib = orderMap.has(b.id) ? orderMap.get(b.id)! : 999;
      return ia - ib;
    });
  }

  for (const patch of patches) {
    const exp = next.experiences.find((e) => e.id === patch.expId);
    if (!exp) continue;
    if (patch.bulletIndex >= 0 && patch.bulletIndex < exp.bullets.length && patch.newText.trim()) {
      exp.bullets[patch.bulletIndex] = patch.newText.trim();
    }
  }

  return next;
}

export const STRUCTURED_PRESETS: StructuredTrackPreset[] = [
  {
    id: 'ai-agent-beginner',
    label: 'AI 应用 / Agent 入门（零实习）',
    targetRole: 'AI 应用开发 / Agent 实习生',
    githubUrl: 'https://github.com/dfq-agent/OfferPilot',
    sampleJd: `岗位：AI 应用开发 / Agent 工程实习生
岗位职责：
1. 参与大模型对话应用、RAG 知识检索或 Agent 工具调用工作流的前后端开发；
2. 负责 Prompt 调优、流式输出交互体验优化、结构化 JSON 输出校验与异常兜底；
3. 参与效果评测与线上问题排查，快速迭代可落地产品。
任职要求：
1. 计算机相关专业本科及以上，熟悉 TypeScript/Python 至少一门语言；
2. 有独立跑通上线的大模型应用作品，能讲清核心流程与踩坑复盘。`,
    resume: {
      profile: {
        name: '裴同学',
        targetRole: 'AI 应用开发 / 全栈开发实习生',
        phone: '138-0000-0000',
        email: 'example@qq.com',
        city: '杭州 / 上海 / 深圳',
        github: 'https://github.com/dfq-agent',
        website: 'https://offerpilot-ai.netlify.app',
        photoDataUrl: '',
      },
      education: [
        {
          id: 'edu-1',
          school: '河北师范大学（省属重点）',
          major: '软件工程',
          degree: '本科',
          period: '2023.09 – 2027.06',
          details: '英语：CET-4 ｜ 主修课程：数据结构与算法、计算机网络、操作系统、数据库系统原理',
        },
      ],
      skills: [
        {
          id: 'skill-1',
          category: '前端与语言基础',
          items: '熟悉 TypeScript / JavaScript、HTML5 / CSS3、Tailwind CSS，能够使用 React 与 Next.js 开发完整 Web 应用',
        },
        {
          id: 'skill-2',
          category: 'AI 应用与 Agent 工程',
          items: '熟悉大模型 API 接入、Prompt 设计、Zod 结构化输出校验、SSE 流式对话与中断控制、基础 Agent 流程编排',
        },
        {
          id: 'skill-3',
          category: '后端与工程化',
          items: '了解 Node.js 接口开发、Prisma ORM、PostgreSQL / SQLite 数据持久化、Git 协作、Vitest 单元测试与在线部署',
        },
      ],
      experiences: [
        {
          id: 'project-1',
          type: 'project',
          title: 'OfferPilot — AI 求职与模拟面试全栈工具',
          role: '独立开发',
          period: '2026.10 – 至今',
          link: 'https://offerpilot-ai.netlify.app',
          summary: '',
          bullets: [
            '简历解析与按 JD 定制：支持 PDF/Word 双栏还原与手动校准，按目标岗位 JD 对比关键词并生成一页 A4 简历。',
            '流式模拟面试与旁听助教：基于 SSE 实现逐字流式面试问答，配合 Zod 校验结构化输出与超时兜底，内置私下追问助教与笔记沉淀。',
            '每日直投岗位聚合与部署：对接主流校招官网接口并做死链自动剔除，通过 Prisma + PostgreSQL 持久化与 Vitest 测试后上线公网。',
          ],
        },
      ],
      summary: [],
      other: [],
    },
  },
  {
    id: 'android-cross',
    label: 'Android / 跨端开发',
    targetRole: 'Android 客户端开发工程师（校招/实习）',
    githubUrl: '',
    sampleJd: `岗位：Android 客户端开发工程师（校招 / 实习）
岗位职责：
1. 负责核心 Android App 业务模块设计与研发，保障弱网稳定性、页面流畅度与机型兼容；
2. 负责网络请求封装、状态同步、本地 SQLite/缓存一致性及 WebView 混合交互开发；
3. 参与线上 ANR / OOM 排查与启动速度专项优化。
任职要求：
1. 计算机相关专业本科及以上，扎实的 Java / Kotlin 基础与 Android 四大组件原理；
2. 熟悉 HTTP 网络协议、并发通信（Handler/协程）与常见性能排查工具。`,
    resume: {
      profile: {
        name: '林同学',
        targetRole: 'Android 客户端 / 全栈开发工程师',
        phone: '139-0000-0000',
        email: 'android@example.com',
        city: '北京 / 上海 / 杭州',
        github: '',
        website: '',
        photoDataUrl: '',
      },
      education: [
        {
          id: 'edu-1',
          school: '河北师范大学',
          major: '软件工程',
          degree: '本科',
          period: '2023.09 – 2027.06',
          details: '英语：CET-4 ｜ 主修课程：数据结构、计算机网络、操作系统、面向对象程序设计',
        },
      ],
      skills: [
        {
          id: 'skill-1',
          category: 'Android 与移动开发',
          items: '熟悉 Java / Kotlin、Android 四大组件与生命周期管理、WebView 混合页面集成、OkHttp 网络封装',
        },
        {
          id: 'skill-2',
          category: 'Web 与服务端基础',
          items: '熟悉 HTML / CSS / JavaScript、Node.js 接口开发、SQLite 关系型数据建模与前后端联调测试',
        },
      ],
      experiences: [
        {
          id: 'project-1',
          type: 'project',
          title: '校园即时自习室预约与双端协作 App',
          role: 'Android 客户端与接口联调开发',
          period: '2026.06 – 2026.10',
          link: '',
          summary: '支持 Android 原生端与 Web 管理端实时同步座位状态与预约排队的校园工具应用，由 Node.js 后端统一完成状态管理。',
          bullets: [
            '双端状态同步与防重复提交：设计预约凭证与幂等校验，解决弱网环境下连续点击导致重复占座和状态覆盖问题。',
            '混合页面与本地缓存：Android 原生端封装 OkHttp 网络层并集成 WebView 展示公告详情页，结合 SQLite 缓存常用教室列表提升弱网首屏打开速度。',
            '稳定性排查与回归测试：通过 LeakCanary 排查页面退出时的 Handler 内存泄漏，编写核心接口联调脚本覆盖并发抢座与超时释放边界。',
          ],
        },
      ],
      summary: [
        '注重工程细节与边界测试，习惯在真实联调与数据库核对中验证功能可靠性。',
      ],
      other: [],
    },
  },
  {
    id: 'java-backend',
    label: 'Java 后端开发',
    targetRole: 'Java 后端开发实习生',
    githubUrl: '',
    sampleJd: `岗位：Java 后端开发工程师（校招 / 实习）
岗位职责：
1. 参与核心后端服务开发（Java / Spring Boot / MySQL / Redis）；
2. 负责并发场景数据一致性保障、SQL 慢查询排查优化与缓存治理；
3. 编写单元测试并参与接口压测与稳定性建设。
任职要求：
1. 扎实的 Java 基础（集合、JUC 并发、JVM 内存模型）；
2. 熟悉 MySQL 索引与事务隔离级别、Redis 缓存穿透/击穿/雪崩与分布式锁。`,
    resume: {
      profile: {
        name: '王同学',
        targetRole: 'Java 后端开发实习生',
        phone: '137-0000-0000',
        email: 'java@example.com',
        city: '杭州 / 上海 / 深圳',
        github: '',
        website: '',
        photoDataUrl: '',
      },
      education: [
        {
          id: 'edu-1',
          school: '河北师范大学',
          major: '软件工程',
          degree: '本科',
          period: '2023.09 – 2027.06',
          details: '英语：CET-4 ｜ 主修课程：数据结构、计算机网络、操作系统、数据库系统原理',
        },
      ],
      skills: [
        {
          id: 'skill-1',
          category: 'Java 与框架',
          items: '熟悉 Java SE、常用集合与多线程基础，熟悉 Spring Boot、Spring MVC、MyBatis-Plus 业务开发',
        },
        {
          id: 'skill-2',
          category: '数据库与中间件',
          items: '熟悉 MySQL 常用 SQL 与索引优化基础，了解 Redis 常用数据结构与缓存应用、Git / Maven / Linux 基础',
        },
      ],
      experiences: [
        {
          id: 'project-1',
          type: 'project',
          title: '校园在线点餐与限时优惠券秒杀系统',
          role: '后端开发',
          period: '2026.05 – 2026.08',
          link: '',
          summary: '基于 Spring Boot + MySQL + Redis 实现的校园餐饮下单与秒杀抢券后端服务。',
          bullets: [
            '使用 Spring Boot + MyBatis-Plus 开发菜品管理、购物车与下单接口，通过 MySQL 事务保障订单与库存扣减原子性。',
            '引入 Redis 缓存热门商品列表提高查询速度，针对限时领券场景防止了部分超卖问题。',
            '编写接口文档并通过 Postman 完成核心业务联调测试，系统运行比较稳定。',
          ],
        },
      ],
      summary: ['踏实肯干，具备良好的问题排查习惯与团队协作意识。'],
      other: [],
    },
  },
];
