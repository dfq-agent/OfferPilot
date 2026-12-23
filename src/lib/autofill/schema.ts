import type { StructuredResume } from '@/lib/resume-schema';

export interface AutofillInternship {
  company: string;
  role: string;
  period: string;
  summary: string;
}

export interface AutofillProject {
  name: string;
  role: string;
  period: string;
  techStack: string;
  link: string;
  highlights: string;
}

export interface AutofillPortfolioItem {
  name: string;
  url: string;
  accessCode: string;
  note: string;
}

export interface AutofillQaItem {
  question: string;
  answer: string;
}

export interface AutofillProfile {
  id: string;
  profileName: string;
  updatedAt: string;
  basic: {
    name: string;
    gender: string;
    phone: string;
    email: string;
    wechat: string;
    currentCity: string;
    hometown: string;
    birthDate: string;
    politicalStatus: string;
    idNumber: string;
    github: string;
    website: string;
    emergencyContact: string;
  };
  preferences: {
    targetRole: string;
    expectedCities: string;
    jobType: string;
    availableDate: string;
    daysPerWeek: string;
    internshipDuration: string;
    acceptRelocation: string;
    expectedSalary: string;
    referralCode: string;
  };
  education: {
    school: string;
    college: string;
    major: string;
    degree: string;
    period: string;
    gpaOrRank: string;
    englishLevel: string;
    labOrTutor: string;
  };
  skillsSummary: string;
  selfIntro: string;
  internships: AutofillInternship[];
  projects: AutofillProject[];
  portfolio: AutofillPortfolioItem[];
  qaBank: AutofillQaItem[];
}

const STORAGE_KEY = 'offerpilot_autofill_profiles_v1';

export function createBlankAutofillProfile(
  profileName = '通用校招/实习网申档案'
): AutofillProfile {
  return {
    id: `af-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    profileName,
    updatedAt: new Date().toISOString(),
    basic: {
      name: '',
      gender: '',
      phone: '',
      email: '',
      wechat: '',
      currentCity: '',
      hometown: '',
      birthDate: '',
      politicalStatus: '共青团员',
      idNumber: '',
      github: '',
      website: '',
      emergencyContact: '',
    },
    preferences: {
      targetRole: 'AI Agent 应用开发实习生 / Android 客户端开发',
      expectedCities: '北京 / 上海 / 深圳 / 杭州',
      jobType: '日常实习 / 2027 届校招',
      availableDate: '随时可到岗',
      daysPerWeek: '每周 4-5 天',
      internshipDuration: '3-6 个月',
      acceptRelocation: '接受城市与部门调剂',
      expectedSalary: '面议（按公司标准）',
      referralCode: '',
    },
    education: {
      school: '',
      college: '计算机科学与技术学院',
      major: '计算机科学与技术',
      degree: '本科（全日制）',
      period: '2023.09 - 2027.06',
      gpaOrRank: '',
      englishLevel: 'CET-4 / CET-6',
      labOrTutor: '',
    },
    skillsSummary: '',
    selfIntro: '',
    internships: [],
    projects: [],
    portfolio: [],
    qaBank: [
      {
        question: '为什么选择我们公司与这个岗位？',
        answer:
          '长期关注贵司在该业务方向上的真实产品落地，我希望能在真实业务场景中解决具体工程问题、快速迭代交付，并把自己的项目/实习积累转化为团队可复用的产出。',
      },
      {
        question: '你做过最有挑战的一件事 / 项目难点是什么？',
        answer:
          '（建议用 3 句话写清：当时遇到什么具体卡点 → 你排查/对比了哪两种方案并做了什么改动 → 最终上线后的可验证效果或学到的教训）',
      },
      {
        question: '你最快什么时候能到岗？每周可以实习几天、持续多久？',
        answer: '目前课程已基本结束，一周内即可到岗，保证每周出勤 4-5 天，可稳定实习 3-6 个月。',
      },
      {
        question: '个人优势与未来 1-2 年职业规划',
        answer:
          '执行力强、上手快、习惯用代码和小步验证解决问题；未来 1-2 年希望先在核心研发/AI 应用业务线上把工程基本功打牢，能独立承接模块需求并保障线上稳定。',
      },
    ],
  };
}

export function buildAutofillProfileFromResume(
  resume: StructuredResume,
  existing?: AutofillProfile | null,
  customName?: string
): AutofillProfile {
  const base = existing ? structuredClone(existing) : createBlankAutofillProfile();
  const edu = resume.education?.[0];

  base.profileName =
    customName ||
    (existing?.profileName && existing.profileName !== '通用校招/实习网申档案'
      ? existing.profileName
      : `${resume.profile.targetRole || '求职'} · 网申档案`);
  base.updatedAt = new Date().toISOString();

  base.basic.name = resume.profile.name || base.basic.name;
  base.basic.phone = resume.profile.phone || base.basic.phone;
  base.basic.email = resume.profile.email || base.basic.email;
  base.basic.currentCity = resume.profile.city || base.basic.currentCity;
  base.basic.github = resume.profile.github || base.basic.github;
  base.basic.website = resume.profile.website || base.basic.website;

  base.preferences.targetRole = resume.profile.targetRole || base.preferences.targetRole;
  if (resume.profile.city) {
    base.preferences.expectedCities = resume.profile.city;
  }

  if (edu) {
    base.education.school = edu.school || base.education.school;
    base.education.major = edu.major || base.education.major;
    base.education.degree = edu.degree || base.education.degree;
    base.education.period = edu.period || base.education.period;
    base.education.gpaOrRank = edu.details || base.education.gpaOrRank;
  }

  base.skillsSummary = (resume.skills || [])
    .map((s) => `${s.category}：${s.items}`)
    .filter(Boolean)
    .join('\n');

  if (resume.summary && resume.summary.length > 0) {
    base.selfIntro = resume.summary.join('\n');
  }

  const allExps = resume.experiences || [];
  base.internships = allExps
    .filter((item) => item.type === 'internship')
    .map((item) => ({
      company: item.title,
      role: item.role,
      period: item.period,
      summary: [item.summary, ...(item.bullets || [])].filter(Boolean).join('\n'),
    }));

  base.projects = allExps
    .filter((item) => item.type !== 'internship')
    .map((proj) => ({
      name: proj.title,
      role: proj.role,
      period: proj.period,
      techStack: proj.summary || '',
      link: proj.link || '',
      highlights: (proj.bullets || []).join('\n'),
    }));

  const portfolioLinks: AutofillPortfolioItem[] = [];
  if (resume.profile.github) {
    portfolioLinks.push({
      name: 'GitHub 代码主页',
      url: resume.profile.github,
      accessCode: '',
      note: '个人开源与项目源码',
    });
  }
  if (resume.profile.website) {
    portfolioLinks.push({
      name: '个人在线作品演示',
      url: resume.profile.website,
      accessCode: '',
      note: '可直接在线体验的完整项目',
    });
  }
  for (const proj of allExps) {
    if (proj.link && !portfolioLinks.some((p) => p.url === proj.link)) {
      portfolioLinks.push({
        name: `${proj.title} 在线链接`,
        url: proj.link,
        accessCode: '',
        note: proj.summary || proj.role,
      });
    }
  }
  if (portfolioLinks.length > 0) {
    base.portfolio = portfolioLinks;
  }

  return base;
}

export function loadAutofillProfiles(): AutofillProfile[] {
  if (typeof window === 'undefined') return [createBlankAutofillProfile()];
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return [createBlankAutofillProfile()];
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed) && parsed.length > 0) {
      return parsed as AutofillProfile[];
    }
  } catch {
    // ignore
  }
  return [createBlankAutofillProfile()];
}

export function saveAutofillProfiles(profiles: AutofillProfile[]): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(profiles));
  } catch {
    // ignore
  }
}
