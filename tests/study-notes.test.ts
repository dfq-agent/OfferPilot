import { describe, expect, it } from 'vitest';
import {
  buildStudyNotesMarkdown,
  encodeStudyNoteMeta,
  parseStudyNoteMeta,
  serializeStudyNote,
} from '@/lib/study-notes';
import { buildLatexResumeSource, escapeLatex } from '@/lib/latex-export';
import { STRUCTURED_PRESETS } from '@/lib/resume-schema';

describe('study-notes serialization & markdown export', () => {
  it('round-trips structured note metadata safely', () => {
    const encoded = encodeStudyNoteMeta({
      keyPoints: ['无消息时通过 epoll_wait 休眠释放 CPU', '新消息入队通过 write eventfd 唤醒'],
      followUpTraps: ['为什么主线程 Looper 死循环不会导致 ANR？'],
      tags: ['Android', 'Handler', 'epoll'],
      sourceSessionId: 'sess-123',
      sourceQuestion: 'MessageQueue 无消息时如何通过 epoll 阻塞唤醒？',
      userMemo: '面试前再画一遍 nativePollOnce 调用链',
      origin: 'tutor',
    });

    const parsed = parseStudyNoteMeta(encoded);
    expect(parsed.keyPoints).toHaveLength(2);
    expect(parsed.followUpTraps[0]).toContain('ANR');
    expect(parsed.sourceSessionId).toBe('sess-123');
    expect(parsed.origin).toBe('tutor');

    const note = serializeStudyNote({
      id: 'note-1',
      section: 'Android / 客户端',
      claimText: 'MessageQueue 的 epoll 阻塞与唤醒原理',
      status: 'shaky',
      probeLadderJson: encoded,
      plainAnswer: '就像快递驿站没人取件时店员去休息，来新快递按门铃叫醒，不占 CPU。',
      honestFallback: '核心靠 Linux epoll 的 nativePollOnce 挂起等待，有新消息时通过 nativeWake 写管道唤醒。',
      sourceCompany: '小米 · Android 实习生',
      practiceCount: 2,
      createdAt: '2026-12-24T10:00:00.000Z',
      updatedAt: '2026-12-24T10:30:00.000Z',
    });

    const md = buildStudyNotesMarkdown([note]);
    expect(md).toContain('# 我的面试成长笔记');
    expect(md).toContain('MessageQueue 的 epoll 阻塞与唤醒原理');
    expect(md).toContain('状态：复习中');
    expect(md).toContain('nativePollOnce');
    expect(md).toContain('面试前再画一遍 nativePollOnce 调用链');
  });

  it('handles legacy plain array probeLadderJson without throwing', () => {
    const parsed = parseStudyNoteMeta(JSON.stringify(['要点 A', '要点 B']));
    expect(parsed.keyPoints).toEqual(['要点 A', '要点 B']);
    expect(parsed.origin).toBe('manual');
  });
});

describe('latex-export: Overleaf-ready XeLaTeX generation', () => {
  it('escapes all reserved LaTeX characters', () => {
    const escaped = escapeLatex('QPS 提升 35% & 延迟 <100ms, $cost_1 #tag {ok} ~a ^b \\path');
    expect(escaped).toContain('35\\%');
    expect(escaped).toContain('\\&');
    expect(escaped).toContain('\\$cost\\_1');
    expect(escaped).toContain('\\#tag');
    expect(escaped).toContain('\\{ok\\}');
    expect(escaped).toContain('\\textasciitilde{}a');
    expect(escaped).toContain('\\textasciicircum{}b');
    expect(escaped).toContain('\\textbackslash{}path');
  });

  it('generates a complete XeLaTeX document from a structured resume', () => {
    const tex = buildLatexResumeSource(STRUCTURED_PRESETS[0].resume);
    expect(tex).toContain('\\documentclass[10.5pt,a4paper]{article}');
    expect(tex).toContain('\\usepackage[UTF8]{ctex}');
    expect(tex).toContain('\\section{教育背景}');
    expect(tex).toContain('\\section{项目经历}');
    expect(tex).toContain('\\section{专业技术}');
    expect(tex).toContain('\\end{document}');
  });
});
