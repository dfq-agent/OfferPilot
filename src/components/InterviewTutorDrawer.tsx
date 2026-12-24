'use client';

import React, { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import {
  BookmarkPlus,
  BookOpen,
  CheckCircle2,
  GraduationCap,
  Loader2,
  NotebookPen,
  Send,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import { useWorkspace } from '@/components/WorkspaceProvider';
import { getByokHeaders } from '@/lib/client-settings';
import { STUDY_NOTE_CATEGORIES } from '@/lib/study-notes';

interface TutorMsg {
  role: 'user' | 'assistant';
  content: string;
}

interface NoteDraft {
  title: string;
  category: string;
  company: string;
  plainExplanation: string;
  spokenScript: string;
  keyPoints: string[];
  followUpTraps: string[];
  tags: string[];
  sourceSessionId: string;
  sourceQuestion: string;
  userMemo: string;
}

interface InterviewTutorDrawerProps {
  open: boolean;
  onClose: () => void;
  sessionId: string;
  focusQuestion: string;
  companyAndRole: string;
  onNoteSaved?: () => void;
}

const QUICK_PROMPTS = [
  '用生活里的例子，大白话把这道题底层原理讲透',
  '给我一段 30 秒可直接对着面试官说的口述示范',
  '答完这道题后，面试官最可能继续追问哪两个坑？',
];

function renderMarkdownBold(text: string) {
  const parts = text.split(/(\*\*[^*]+\*\*)/g);
  return parts.map((part, i) =>
    part.startsWith('**') && part.endsWith('**') ? (
      <strong key={i} className="font-bold text-[#14261E] dark:text-white">
        {part.slice(2, -2)}
      </strong>
    ) : (
      <React.Fragment key={i}>{part}</React.Fragment>
    )
  );
}

export function InterviewTutorDrawer({
  open,
  onClose,
  sessionId,
  focusQuestion,
  companyAndRole,
  onNoteSaved,
}: InterviewTutorDrawerProps) {
  const { byok } = useWorkspace();
  const [messages, setMessages] = useState<TutorMsg[]>([]);
  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const [distilling, setDistilling] = useState(false);
  const [savingNote, setSavingNote] = useState(false);
  const [draft, setDraft] = useState<NoteDraft | null>(null);
  const [savedNotice, setSavedNotice] = useState('');
  const [errMsg, setErrMsg] = useState('');
  const endRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (open) {
      endRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [open, messages.length, draft]);

  if (!open) return null;

  const sendQuestion = async (rawText: string) => {
    const clean = rawText.trim();
    if (!clean || sending) return;
    setErrMsg('');
    setSavedNotice('');
    setDraft(null);

    const nextMessages: TutorMsg[] = [...messages, { role: 'user', content: clean }];
    setMessages(nextMessages);
    setInput('');
    setSending(true);

    try {
      const res = await fetch(`/api/interview/${sessionId}/tutor`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', ...getByokHeaders(byok) },
        body: JSON.stringify({
          mode: 'chat',
          focusQuestion,
          messages: nextMessages,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || '旁听助教回复失败');
      setMessages((prev) => [
        ...prev,
        { role: 'assistant', content: String(data.reply || '') },
      ]);
    } catch (err) {
      setErrMsg(err instanceof Error ? err.message : '助教暂时无法连接，请重试');
    } finally {
      setSending(false);
    }
  };

  const handleDistillNote = async () => {
    if (distilling) return;
    setErrMsg('');
    setSavedNotice('');
    setDistilling(true);

    const effectiveMessages: TutorMsg[] =
      messages.length > 0
        ? messages
        : [
            {
              role: 'user',
              content: `我在模拟面试中被这道题问住了，请帮我提炼一份面试学习笔记：${focusQuestion}`,
            },
          ];

    try {
      const res = await fetch(`/api/interview/${sessionId}/tutor`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', ...getByokHeaders(byok) },
        body: JSON.stringify({
          mode: 'distill',
          focusQuestion,
          messages: effectiveMessages,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || '提炼笔记失败');
      const d = data.draft;
      setDraft({
        title: d.title || focusQuestion.slice(0, 48),
        category: d.category || '项目深挖与架构',
        company: d.company || companyAndRole,
        plainExplanation: d.plainExplanation || '',
        spokenScript: d.spokenScript || '',
        keyPoints: Array.isArray(d.keyPoints) ? d.keyPoints : [],
        followUpTraps: Array.isArray(d.followUpTraps) ? d.followUpTraps : [],
        tags: Array.isArray(d.tags) ? d.tags : [],
        sourceSessionId: sessionId,
        sourceQuestion: focusQuestion.slice(0, 380),
        userMemo: '',
      });
    } catch (err) {
      setErrMsg(err instanceof Error ? err.message : '提炼笔记失败，请重试');
    } finally {
      setDistilling(false);
    }
  };

  const handleSaveDraftToNotes = async () => {
    if (!draft || savingNote) return;
    setSavingNote(true);
    setErrMsg('');
    try {
      const res = await fetch('/api/notes', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          ...draft,
          origin: 'tutor',
          status: 'unverified',
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || '存入笔记失败');
      setDraft(null);
      setSavedNotice('✓ 已存入「我的面试笔记」！随时可在第 3 步面试准备与第 5 步复盘中反复巩固');
      onNoteSaved?.();
    } catch (err) {
      setErrMsg(err instanceof Error ? err.message : '存入笔记失败');
    } finally {
      setSavingNote(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-[#0F231B]/35 backdrop-blur-[2px]">
      <div className="flex h-full w-full max-w-lg flex-col border-l border-[#E5E3DA] bg-[#FAF9F5] shadow-2xl dark:border-[#20362F] dark:bg-[#101C18]">
        {/* 顶栏 */}
        <div className="flex items-start justify-between gap-3 border-b border-[#E5E3DA] bg-white px-5 py-4 dark:border-[#20362F] dark:bg-[#14221D]">
          <div>
            <div className="flex items-center gap-2">
              <span className="inline-flex items-center gap-1 rounded-full bg-[#0F3D2E] px-2.5 py-0.5 text-[11px] font-bold text-[#E8F7B4] dark:bg-[#1F7A5C]">
                <GraduationCap className="h-3.5 w-3.5" />
                旁听 AI 助教
              </span>
              <span className="rounded-full bg-[#EBF4F0] px-2 py-0.5 text-[11px] font-semibold text-[#0F3D2E] dark:bg-[#1F7A5C]/25 dark:text-[#9DE0C3]">
                私下答疑 · 绝不影响面试评分
              </span>
            </div>
            <h2 className="mt-1.5 text-sm font-bold text-[#14261E] dark:text-white">
              被问住随时问我，搞懂后一键存成个人面试笔记
            </h2>
          </div>

          <div className="flex items-center gap-1">
            {messages.length > 0 && (
              <button
                type="button"
                onClick={() => {
                  setMessages([]);
                  setDraft(null);
                  setSavedNotice('');
                }}
                title="清空本轮私聊（不影响已保存笔记）"
                className="rounded-lg p-1.5 text-[#65786E] hover:bg-[#EFECE3] hover:text-[#14261E] dark:hover:bg-[#1D302A]"
              >
                <Trash2 className="h-4 w-4" />
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg p-1.5 text-[#65786E] hover:bg-[#EFECE3] hover:text-[#14261E] dark:hover:bg-[#1D302A]"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        {/* 当前面试官问题锚点 */}
        <div className="border-b border-[#E5E3DA] bg-[#F3F1E9] px-5 py-3 text-xs dark:border-[#20362F] dark:bg-[#162621]">
          <div className="font-bold text-[#0F3D2E] dark:text-[#9DE0C3]">
            当前聚焦的面试官提问（助教已自动读取上下文）：
          </div>
          <p className="mt-1 line-clamp-3 leading-relaxed text-[#3D5248] dark:text-[#C5D4CD]">
            {focusQuestion || '请向旁听助教输入任何你刚才被问住的技术名词或问题'}
          </p>
        </div>

        {/* 对话与笔记草稿滚动区 */}
        <div className="flex-1 space-y-4 overflow-y-auto px-5 py-4">
          {messages.length === 0 && !draft && (
            <div className="space-y-3 rounded-2xl border border-[#E5E3DA] bg-white p-4 dark:border-[#20362F] dark:bg-[#14221D]">
              <p className="text-xs leading-relaxed text-[#5A6B62] dark:text-[#9DB2A7]">
                严苛面试官不会在考场上教你知识点——你可以把任何卡壳的词（比如{' '}
                <code className="rounded bg-[#EFECE3] px-1 py-0.5 font-mono text-[11px] dark:bg-[#1F332C]">
                  epoll
                </code>
                、
                <code className="rounded bg-[#EFECE3] px-1 py-0.5 font-mono text-[11px] dark:bg-[#1F332C]">
                  RAG
                </code>
                、
                <code className="rounded bg-[#EFECE3] px-1 py-0.5 font-mono text-[11px] dark:bg-[#1F332C]">
                  事务隔离
                </code>
                ）直接问我，聊懂后点底部「提炼存笔记」，自动沉淀到你的复习本里。
              </p>
              <div className="space-y-2">
                <div className="text-[11px] font-bold text-[#0F3D2E] dark:text-[#9DE0C3]">
                  小白一键快捷追问：
                </div>
                {QUICK_PROMPTS.map((qp) => (
                  <button
                    key={qp}
                    type="button"
                    onClick={() => sendQuestion(qp)}
                    disabled={sending}
                    className="flex w-full items-center justify-between rounded-xl border border-[#DCE5DF] bg-[#F7F6F1] px-3 py-2 text-left text-xs font-medium text-[#14261E] transition hover:border-[#0F3D2E] hover:bg-[#EBF4F0] dark:border-[#243D35] dark:bg-[#182823] dark:text-[#E9F1ED]"
                  >
                    <span>{qp}</span>
                    <Sparkles className="h-3.5 w-3.5 shrink-0 text-[#0F3D2E] dark:text-[#9DE0C3]" />
                  </button>
                ))}
              </div>
            </div>
          )}

          {messages.map((m, idx) => (
            <div
              key={idx}
              className={`flex flex-col ${m.role === 'user' ? 'items-end' : 'items-start'}`}
            >
              <span className="mb-1 px-1 text-[11px] font-semibold text-[#65786E] dark:text-[#889E94]">
                {m.role === 'user' ? '你（私下追问）' : '旁听 AI 助教'}
              </span>
              <div
                className={`max-w-[92%] rounded-2xl px-4 py-3 text-sm leading-7 whitespace-pre-wrap ${
                  m.role === 'user'
                    ? 'bg-[#0F3D2E] text-white dark:bg-[#1F7A5C]'
                    : 'border border-[#E5E3DA] bg-white text-[#14261E] dark:border-[#20362F] dark:bg-[#14221D] dark:text-[#E9F1ED]'
                }`}
              >
                {renderMarkdownBold(m.content)}
              </div>
            </div>
          ))}

          {sending && (
            <div className="flex items-center gap-2 rounded-2xl border border-[#E5E3DA] bg-white px-4 py-3 text-xs text-[#5A6B62] dark:border-[#20362F] dark:bg-[#14221D] dark:text-[#9DB2A7]">
              <Loader2 className="h-4 w-4 animate-spin text-[#0F3D2E] dark:text-[#9DE0C3]" />
              助教正在用大白话帮你拆解原理...
            </div>
          )}

          {/* 提炼出的可编辑笔记确认卡 */}
          {draft && (
            <div className="space-y-3 rounded-2xl border-2 border-[#0F3D2E] bg-white p-4 shadow-md dark:border-[#26916D] dark:bg-[#14221D]">
              <div className="flex items-center justify-between">
                <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[#0F3D2E] dark:text-[#9DE0C3]">
                  <NotebookPen className="h-4 w-4" />
                  已为你提炼面试学习笔记（可微调后保存）
                </span>
                <button
                  type="button"
                  onClick={() => setDraft(null)}
                  className="text-xs text-[#65786E] hover:text-[#14261E]"
                >
                  取消
                </button>
              </div>

              <div className="space-y-2.5 text-xs">
                <div>
                  <label className="mb-1 block font-semibold text-[#5A6B62] dark:text-[#9DB2A7]">
                    笔记标题 / 核心问题
                  </label>
                  <input
                    value={draft.title}
                    onChange={(e) => setDraft({ ...draft, title: e.target.value })}
                    className="minimal-input w-full rounded-xl px-3 py-2 text-xs font-semibold"
                  />
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="mb-1 block font-semibold text-[#5A6B62] dark:text-[#9DB2A7]">
                      归类方向
                    </label>
                    <select
                      value={draft.category}
                      onChange={(e) => setDraft({ ...draft, category: e.target.value })}
                      className="minimal-input w-full rounded-xl px-2.5 py-2 text-xs"
                    >
                      {STUDY_NOTE_CATEGORIES.map((cat) => (
                        <option key={cat} value={cat}>
                          {cat}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="mb-1 block font-semibold text-[#5A6B62] dark:text-[#9DB2A7]">
                      关联公司 / 岗位
                    </label>
                    <input
                      value={draft.company}
                      onChange={(e) => setDraft({ ...draft, company: e.target.value })}
                      className="minimal-input w-full rounded-xl px-2.5 py-2 text-xs"
                    />
                  </div>
                </div>

                <div>
                  <label className="mb-1 block font-semibold text-[#5A6B62] dark:text-[#9DB2A7]">
                    大白话本质理解
                  </label>
                  <textarea
                    rows={3}
                    value={draft.plainExplanation}
                    onChange={(e) => setDraft({ ...draft, plainExplanation: e.target.value })}
                    className="minimal-input w-full rounded-xl p-2.5 text-xs leading-relaxed"
                  />
                </div>

                <div>
                  <label className="mb-1 block font-semibold text-[#5A6B62] dark:text-[#9DB2A7]">
                    面试 30 秒高分口述稿
                  </label>
                  <textarea
                    rows={3}
                    value={draft.spokenScript}
                    onChange={(e) => setDraft({ ...draft, spokenScript: e.target.value })}
                    className="minimal-input w-full rounded-xl p-2.5 text-xs leading-relaxed"
                  />
                </div>

                <div>
                  <label className="mb-1 block font-semibold text-[#5A6B62] dark:text-[#9DB2A7]">
                    我的个人补充批注（选填）
                  </label>
                  <input
                    value={draft.userMemo}
                    onChange={(e) => setDraft({ ...draft, userMemo: e.target.value })}
                    placeholder="记一句自己容易忘的点，比如和自己哪个项目挂钩..."
                    className="minimal-input w-full rounded-xl px-3 py-2 text-xs"
                  />
                </div>
              </div>

              <button
                type="button"
                disabled={savingNote || !draft.title.trim()}
                onClick={handleSaveDraftToNotes}
                className="minimal-btn-primary flex w-full items-center justify-center gap-1.5 rounded-xl py-2.5 text-xs font-bold disabled:opacity-50"
              >
                {savingNote ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <BookmarkPlus className="h-4 w-4" />
                )}
                {savingNote ? '正在写入云端笔记本...' : '确认存入「我的面试笔记」'}
              </button>
            </div>
          )}

          {savedNotice && (
            <div className="space-y-2 rounded-2xl border border-[#CBE0D5] bg-[#EBF4F0] p-3.5 text-xs text-[#0F3D2E] dark:border-[#1F7A5C]/40 dark:bg-[#1F7A5C]/20 dark:text-[#9DE0C3]">
              <div className="flex items-start gap-2 font-semibold">
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
                <span>{savedNotice}</span>
              </div>
              <Link
                href="/prep?tab=notes"
                target="_blank"
                className="inline-flex items-center gap-1 font-bold underline"
              >
                <BookOpen className="h-3.5 w-3.5" />
                新标签页打开「我的面试笔记」查看 ↗
              </Link>
            </div>
          )}

          {errMsg && (
            <div className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs text-rose-800 dark:border-rose-500/35 dark:bg-rose-500/15 dark:text-rose-200">
              {errMsg}
            </div>
          )}

          <div ref={endRef} />
        </div>

        {/* 底部操作与输入框 */}
        <div className="space-y-2.5 border-t border-[#E5E3DA] bg-white px-5 py-3.5 dark:border-[#20362F] dark:bg-[#14221D]">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <button
              type="button"
              onClick={handleDistillNote}
              disabled={distilling || sending}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#0F3D2E]/30 bg-[#EBF4F0] px-3 py-1.5 text-xs font-bold text-[#0F3D2E] transition hover:bg-[#DCECE5] disabled:opacity-50 dark:border-[#26916D]/50 dark:bg-[#1F7A5C]/25 dark:text-[#9DE0C3]"
            >
              {distilling ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <BookmarkPlus className="h-3.5 w-3.5" />
              )}
              {distilling ? '正在提炼学习笔记...' : '提炼当前答疑存入我的笔记'}
            </button>

            <Link
              href="/prep?tab=notes"
              target="_blank"
              className="text-[11px] font-semibold text-[#5A6B62] hover:text-[#0F3D2E] hover:underline dark:text-[#9DB2A7]"
            >
              查看全部笔记 ↗
            </Link>
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              sendQuestion(input);
            }}
            className="flex items-end gap-2 rounded-2xl border border-[#D8D6CB] bg-[#FAF9F5] p-2 dark:border-[#243D35] dark:bg-[#101C18]"
          >
            <textarea
              rows={2}
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey) {
                  e.preventDefault();
                  sendQuestion(input);
                }
              }}
              placeholder="继续追问助教不懂的地方（如：为什么 epoll 不算死循环？）..."
              className="flex-1 resize-none bg-transparent px-2 py-1 text-xs leading-relaxed text-[#14261E] placeholder:text-[#8A9990] focus:outline-none dark:text-white"
              disabled={sending}
            />
            <button
              type="submit"
              disabled={sending || !input.trim()}
              className="minimal-btn-primary inline-flex h-9 shrink-0 items-center gap-1 rounded-xl px-3.5 text-xs font-bold disabled:opacity-40"
            >
              <Send className="h-3.5 w-3.5" />
              追问
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}
