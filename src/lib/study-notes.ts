export type StudyNoteStatus = 'unverified' | 'shaky' | 'defended';

export interface StudyNoteMeta {
  keyPoints: string[];
  followUpTraps: string[];
  tags: string[];
  sourceSessionId?: string;
  sourceQuestion?: string;
  userMemo?: string;
  origin?: 'tutor' | 'review' | 'manual';
}

export interface StudyNote {
  id: string;
  title: string; // mapped to claimText
  category: string; // mapped to section
  company: string; // mapped to sourceCompany
  plainExplanation: string; // mapped to plainAnswer
  spokenScript: string; // mapped to honestFallback
  status: StudyNoteStatus;
  keyPoints: string[];
  followUpTraps: string[];
  tags: string[];
  sourceSessionId: string;
  sourceQuestion: string;
  userMemo: string;
  origin: 'tutor' | 'review' | 'manual';
  practiceCount: number;
  createdAt: string;
  updatedAt: string;
}

export interface StudyNoteDbRow {
  id: string;
  section: string;
  claimText: string;
  status: string;
  probeLadderJson: string;
  plainAnswer: string;
  honestFallback: string;
  sourceCompany: string;
  practiceCount: number;
  createdAt: Date | string;
  updatedAt: Date | string;
}

export const STUDY_NOTE_CATEGORIES = [
  'AI Agent / 大模型',
  'Android / 客户端',
  '后端与数据库',
  '计算机基础八股',
  '前端与全栈',
  '项目深挖与架构',
  '算法与数据结构',
  '其他面试笔记',
] as const;

export function parseStudyNoteMeta(rawJson: string): StudyNoteMeta {
  try {
    const parsed = JSON.parse(rawJson);
    if (Array.isArray(parsed)) {
      return {
        keyPoints: parsed.filter((x): x is string => typeof x === 'string').slice(0, 6),
        followUpTraps: [],
        tags: [],
        origin: 'manual',
      };
    }
    if (parsed && typeof parsed === 'object') {
      const obj = parsed as Record<string, unknown>;
      return {
        keyPoints: Array.isArray(obj.keyPoints)
          ? obj.keyPoints.filter((x): x is string => typeof x === 'string').slice(0, 8)
          : [],
        followUpTraps: Array.isArray(obj.followUpTraps)
          ? obj.followUpTraps.filter((x): x is string => typeof x === 'string').slice(0, 6)
          : [],
        tags: Array.isArray(obj.tags)
          ? obj.tags.filter((x): x is string => typeof x === 'string').slice(0, 8)
          : [],
        sourceSessionId: typeof obj.sourceSessionId === 'string' ? obj.sourceSessionId : '',
        sourceQuestion: typeof obj.sourceQuestion === 'string' ? obj.sourceQuestion : '',
        userMemo: typeof obj.userMemo === 'string' ? obj.userMemo : '',
        origin:
          obj.origin === 'tutor' || obj.origin === 'review' || obj.origin === 'manual'
            ? obj.origin
            : 'manual',
      };
    }
  } catch {
    // ignore malformed json
  }
  return {
    keyPoints: [],
    followUpTraps: [],
    tags: [],
    sourceSessionId: '',
    sourceQuestion: '',
    userMemo: '',
    origin: 'manual',
  };
}

export function encodeStudyNoteMeta(meta: Partial<StudyNoteMeta>): string {
  const payload: StudyNoteMeta = {
    keyPoints: (meta.keyPoints || []).map((s) => s.trim()).filter(Boolean).slice(0, 8),
    followUpTraps: (meta.followUpTraps || []).map((s) => s.trim()).filter(Boolean).slice(0, 6),
    tags: (meta.tags || []).map((s) => s.trim()).filter(Boolean).slice(0, 8),
    sourceSessionId: (meta.sourceSessionId || '').trim().slice(0, 80),
    sourceQuestion: (meta.sourceQuestion || '').trim().slice(0, 400),
    userMemo: (meta.userMemo || '').trim().slice(0, 1200),
    origin: meta.origin || 'manual',
  };
  return JSON.stringify(payload);
}

export function serializeStudyNote(row: StudyNoteDbRow): StudyNote {
  const meta = parseStudyNoteMeta(row.probeLadderJson);
  const status: StudyNoteStatus =
    row.status === 'defended' || row.status === 'shaky' ? row.status : 'unverified';
  return {
    id: row.id,
    title: row.claimText,
    category: row.section || '项目深挖与架构',
    company: row.sourceCompany || '',
    plainExplanation: row.plainAnswer || '',
    spokenScript: row.honestFallback || '',
    status,
    keyPoints: meta.keyPoints,
    followUpTraps: meta.followUpTraps,
    tags: meta.tags,
    sourceSessionId: meta.sourceSessionId || '',
    sourceQuestion: meta.sourceQuestion || '',
    userMemo: meta.userMemo || '',
    origin: meta.origin || 'manual',
    practiceCount: row.practiceCount || 0,
    createdAt:
      row.createdAt instanceof Date ? row.createdAt.toISOString() : String(row.createdAt || ''),
    updatedAt:
      row.updatedAt instanceof Date ? row.updatedAt.toISOString() : String(row.updatedAt || ''),
  };
}

export function studyNoteStatusLabel(status: StudyNoteStatus): string {
  if (status === 'defended') return '已吃透';
  if (status === 'shaky') return '复习中';
  return '待消化';
}

export function buildStudyNotesMarkdown(notes: StudyNote[]): string {
  const header = [
    '# 我的面试成长笔记（OfferPilot）',
    '',
    `> 导出时间：${new Date().toISOString().slice(0, 16).replace('T', ' ')} · 共 ${notes.length} 条知识点`,
    '',
  ];

  if (notes.length === 0) {
    return [...header, '暂无笔记。在模拟面试室点「旁听 AI 助教」或在面试复盘页一键收藏即可自动沉淀。'].join('\n');
  }

  const body = notes.map((n, idx) => {
    const lines: string[] = [];
    const metaBadges = [
      `状态：${studyNoteStatusLabel(n.status)}`,
      `分类：${n.category}`,
      n.company ? `关联公司/岗位：${n.company}` : '',
      n.tags.length > 0 ? `标签：${n.tags.join(' / ')}` : '',
    ].filter(Boolean);

    lines.push(`## ${idx + 1}. ${n.title}`);
    lines.push(`- ${metaBadges.join(' · ')}`);
    if (n.sourceQuestion && n.sourceQuestion !== n.title) {
      lines.push(`- **面试原题**：${n.sourceQuestion}`);
    }
    if (n.plainExplanation) {
      lines.push('', '### 大白话本质理解', n.plainExplanation);
    }
    if (n.spokenScript) {
      lines.push('', '### 面试 30 秒高分口述稿', n.spokenScript);
    }
    if (n.keyPoints.length > 0) {
      lines.push('', '### 核心要点');
      for (const kp of n.keyPoints) lines.push(`- ${kp}`);
    }
    if (n.followUpTraps.length > 0) {
      lines.push('', '### 面试官可能继续追问');
      for (const ft of n.followUpTraps) lines.push(`- ${ft}`);
    }
    if (n.userMemo) {
      lines.push('', '### 我的补充笔记', n.userMemo);
    }
    lines.push('', '---', '');
    return lines.join('\n');
  });

  return [...header, ...body].join('\n').trim();
}
