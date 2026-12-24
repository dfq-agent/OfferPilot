'use client';

import React, { Suspense, useEffect, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import {
  ArrowRight,
  BookmarkPlus,
  Check,
  CheckCircle2,
  Copy,
  Download,
  FilePenLine,
  FileSearch,
  History,
  Loader2,
  Mic,
  NotebookPen,
  Sparkles,
  X,
} from 'lucide-react';
import {
  buildDebriefHtmlReport,
  type HighlightedPhrase,
  type InterviewReviewReport,
  type SideBySideQuestionReview,
} from '@/lib/review-types';
import { useWorkspace } from '@/components/WorkspaceProvider';
import { getByokHeaders } from '@/lib/client-settings';
import type { StudyNote } from '@/lib/study-notes';

const SAMPLE_TRANSCRIPT = `面试官：先花一分钟简单介绍一下你自己，重点讲一个最贴合我们 AI Agent 实习岗的项目吧。
我：面试官你好，我是某某大学软件工程大四的，平时成绩还行，学过数据结构、计算机网络这些课。我性格挺开朗的，学习能力和抗压能力都很强。之前用 AI 工具帮自己写过一个求职助手项目，里面做了很多功能，用了大模型、提示词还有数据库，感觉效果还挺不错的，很希望有机会加入贵公司边学边干。

面试官：你刚说做了企业政策知识库问答和报表处理，如果员工问了一个不在文档里的敏感问题，或者故意套取别人薪资，你的 Agent 怎么防止它胡说八道或者越权泄露？
我：呃……我当时主要在提示词里写了一句“请严格按照文档回答，不要胡说八道”，然后觉得大模型应该挺聪明的不会乱说。权限越界这块我还没来得及写代码拦截，不过我觉得后面可以加个判断吧。`;

function renderHighlightedAnswer(original: string, highlights: HighlightedPhrase[]) {
  if (!highlights || highlights.length === 0) {
    return <span>{original}</span>;
  }

  type Span = { start: number; end: number; item: HighlightedPhrase };
  const spans: Span[] = [];
  for (const item of highlights) {
    const clean = item.phrase.trim();
    if (clean.length < 2) continue;
    const idx = original.indexOf(clean);
    if (idx >= 0) {
      const overlaps = spans.some((s) => !(idx + clean.length <= s.start || idx >= s.end));
      if (!overlaps) {
        spans.push({ start: idx, end: idx + clean.length, item });
      }
    }
  }
  spans.sort((a, b) => a.start - b.start);

  if (spans.length === 0) return <span>{original}</span>;

  const nodes: React.ReactNode[] = [];
  let cursor = 0;
  spans.forEach((sp, i) => {
    if (sp.start > cursor) {
      nodes.push(<React.Fragment key={`t-${i}`}>{original.slice(cursor, sp.start)}</React.Fragment>);
    }
    const cls =
      sp.item.severity === 'critical'
        ? 'rounded bg-rose-100 px-1 py-0.5 text-rose-900 underline decoration-rose-400 decoration-wavy underline-offset-4 dark:bg-rose-500/25 dark:text-rose-200'
        : 'rounded bg-amber-100 px-1 py-0.5 text-amber-950 underline decoration-amber-400 underline-offset-4 dark:bg-amber-500/25 dark:text-amber-200';
    nodes.push(
      <mark key={`m-${i}`} className={cls} title={sp.item.reason}>
        {original.slice(sp.start, sp.end)}
      </mark>
    );
    cursor = sp.end;
  });
  if (cursor < original.length) {
    nodes.push(<React.Fragment key="t-end">{original.slice(cursor)}</React.Fragment>);
  }
  return <>{nodes}</>;
}

function ReviewStudioContent() {
  const searchParams = useSearchParams();
  const {
    byok,
    activeTarget,
    recentSessions,
    refreshRecentSessions,
    latestReview,
    reviewHistory,
    saveReviewReport,
    updateLatestReview,
  } = useWorkspace();

  const [inputMode, setInputMode] = useState<'transcript' | 'mock'>('transcript');
  const [company, setCompany] = useState('');
  const [role, setRole] = useState('');
  const [roundLabel, setRoundLabel] = useState('业务一面');
  const [transcript, setTranscript] = useState('');
  const [selectedSessionId, setSelectedSessionId] = useState('');

  const [analyzing, setAnalyzing] = useState(false);
  const [errMsg, setErrMsg] = useState('');
  const [copiedId, setCopiedId] = useState('');
  const [sessionNotes, setSessionNotes] = useState<StudyNote[]>([]);
  const [savingNoteId, setSavingNoteId] = useState('');
  const [savedNoteMap, setSavedNoteMap] = useState<Record<string, boolean>>({});

  useEffect(() => {
    refreshRecentSessions();
    setCompany((c) => c || activeTarget?.intel?.canonicalCompany || activeTarget?.company || '');
    setRole((r) => r || activeTarget?.role || '');

    const qsSession = searchParams.get('sessionId');
    if (qsSession) {
      setInputMode('mock');
      setSelectedSessionId(qsSession);
    }
  }, [searchParams, activeTarget, refreshRecentSessions]);

  // 联动拉取本场模拟面试中随手记下的旁听助教笔记
  useEffect(() => {
    const sid = latestReview?.sessionId || selectedSessionId;
    if (!sid) {
      setSessionNotes([]);
      return;
    }
    fetch(`/api/notes?sessionId=${encodeURIComponent(sid)}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (Array.isArray(d?.notes)) setSessionNotes(d.notes);
      })
      .catch(() => {});
  }, [latestReview?.sessionId, selectedSessionId]);

  const handleSaveQuestionToNotes = async (q: SideBySideQuestionReview) => {
    if (!latestReview || savingNoteId) return;
    setSavingNoteId(q.id);
    try {
      const plainLines = [
        `面试官真实考察点：${q.interviewerIntent}`,
        q.whatsWrong.length > 0 ? `上次失分原因：${q.whatsWrong.join('；')}` : '',
        q.whatChanged.length > 0 ? `核心改法：${q.whatChanged.join('；')}` : '',
      ]
        .filter(Boolean)
        .join('\n');

      const res = await fetch('/api/notes', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          title: q.topic,
          category: '项目深挖与架构',
          company: `${latestReview.company} · ${latestReview.role}`.slice(0, 60),
          plainExplanation: plainLines,
          spokenScript: q.improvedScript,
          keyPoints: q.whatChanged.slice(0, 5),
          followUpTraps: q.whatsWrong.slice(0, 4),
          tags: [latestReview.company, latestReview.roundLabel].filter(Boolean),
          sourceSessionId: latestReview.sessionId || '',
          sourceQuestion: q.topic,
          origin: 'review',
          status: q.rating === 'good' ? 'shaky' : 'unverified',
        }),
      });
      if (res.ok) {
        const data = await res.json();
        setSavedNoteMap((prev) => ({ ...prev, [q.id]: true }));
        if (data?.note && latestReview.sessionId) {
          setSessionNotes((prev) => [data.note, ...prev.filter((n) => n.id !== data.note.id)]);
        }
      }
    } finally {
      setSavingNoteId('');
    }
  };

  const handleAnalyze = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrMsg('');
    if (inputMode === 'transcript' && transcript.trim().length < 25) {
      setErrMsg('请粘贴至少 25 字的真实面试录音文字稿（可点右上角「填入示例稿」快速体验）');
      return;
    }
    if (inputMode === 'mock' && !selectedSessionId) {
      setErrMsg('请先选择一场站内模拟面试记录');
      return;
    }

    setAnalyzing(true);
    try {
      const payload =
        inputMode === 'mock'
          ? { sessionId: selectedSessionId }
          : {
              transcript: transcript.trim(),
              company: company.trim() || '目标公司',
              role: role.trim() || '开发实习生',
              roundLabel: roundLabel.trim() || '业务一面',
            };

      const res = await fetch('/api/review/analyze', {
        method: 'POST',
        headers: { 'content-type': 'application/json', ...getByokHeaders(byok) },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || '生成复盘报告失败');
      saveReviewReport(data.report as InterviewReviewReport);
    } catch (err) {
      setErrMsg(err instanceof Error ? err.message : '分析失败，请稍后重试');
    } finally {
      setAnalyzing(false);
    }
  };

  const handleExportHtml = () => {
    if (!latestReview) return;
    const html = buildDebriefHtmlReport(latestReview);
    const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `面试复盘-${latestReview.company}-${latestReview.roundLabel}.html`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const copyScript = async (id: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      setTimeout(() => setCopiedId(''), 1800);
    } catch {
      // ignore
    }
  };

  return (
    <div className="space-y-6">
      {/* 顶部标题 */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <span className="inline-block rounded-full bg-[#EBF4F0] px-3 py-1 text-xs font-bold text-[#0F3D2E] dark:bg-[#1F7A5C]/25 dark:text-[#9DE0C3]">
            STEP 05 · 面试复盘（左右对照标红诊断 + 导出 HTML）
          </span>
          <h1 className="mt-2 text-2xl font-bold tracking-tight text-[#14261E] dark:text-white">
            把真实面试录音文字稿（或模拟面）拆成逐题左右对照复盘
          </h1>
          <p className="mt-1 text-sm text-[#65786E] dark:text-[#889E94]">
            真实面试后用飞书妙记 / 通义听悟转成文字贴进来：左边标红啰嗦与说虚的句子，右边给高分口述稿，顺手生成第 6 步「回写简历」清单。
          </p>
        </div>

        {latestReview && (
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleExportHtml}
              className="minimal-btn-secondary inline-flex items-center gap-1.5 rounded-xl px-4 py-2.5 text-sm font-semibold"
            >
              <Download className="h-4 w-4" />
              导出复盘 HTML
            </button>
            <Link
              href="/writeback"
              className="minimal-btn-primary inline-flex items-center gap-1.5 rounded-xl px-4 py-2.5 text-sm"
            >
              下一步：回写简历 ({latestReview.writebackSuggestions.length})
              <ArrowRight className="h-4 w-4" />
            </Link>
          </div>
        )}
      </div>

      {/* 输入与生成卡 */}
      <form onSubmit={handleAnalyze} className="minimal-card space-y-4 rounded-3xl p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="inline-flex rounded-xl border border-[#E5E3DA] bg-[#EFECE3] p-1 dark:border-[#20362F] dark:bg-[#14221D]">
            <button
              type="button"
              onClick={() => setInputMode('transcript')}
              className={`flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-semibold transition ${
                inputMode === 'transcript'
                  ? 'bg-[#0F3D2E] text-[#E8F7B4] dark:bg-[#1F7A5C] dark:text-white'
                  : 'text-[#3D5248] hover:text-[#14261E] dark:text-[#C5D4CD]'
              }`}
            >
              <Mic className="h-3.5 w-3.5" />
              粘贴真实面试录音文字稿
            </button>
            <button
              type="button"
              onClick={() => setInputMode('mock')}
              className={`flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-semibold transition ${
                inputMode === 'mock'
                  ? 'bg-[#0F3D2E] text-[#E8F7B4] dark:bg-[#1F7A5C] dark:text-white'
                  : 'text-[#3D5248] hover:text-[#14261E] dark:text-[#C5D4CD]'
              }`}
            >
              <History className="h-3.5 w-3.5" />
              导入站内模拟面试 ({recentSessions.length})
            </button>
          </div>

          {inputMode === 'transcript' && (
            <button
              type="button"
              onClick={() => {
                setCompany('Momenta · C&B 团队');
                setRole('AI Agent 实习生');
                setRoundLabel('业务一面');
                setTranscript(SAMPLE_TRANSCRIPT);
              }}
              className="text-xs font-semibold text-[#0F3D2E] hover:underline dark:text-[#9DE0C3]"
            >
              填入真实面试示例稿体验
            </button>
          )}
        </div>

        {inputMode === 'transcript' ? (
          <div className="space-y-3">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <input
                value={company}
                onChange={(e) => setCompany(e.target.value)}
                placeholder="面试公司（如 Momenta / 小米）"
                className="minimal-input rounded-xl px-3.5 py-2.5 text-sm"
              />
              <input
                value={role}
                onChange={(e) => setRole(e.target.value)}
                placeholder="面试岗位（如 AI Agent 实习生）"
                className="minimal-input rounded-xl px-3.5 py-2.5 text-sm"
              />
              <select
                value={roundLabel}
                onChange={(e) => setRoundLabel(e.target.value)}
                className="minimal-input rounded-xl px-3.5 py-2.5 text-sm"
              >
                <option value="业务一面">业务一面</option>
                <option value="项目深挖二面">项目深挖二面</option>
                <option value="主管/总监面">主管 / 总监面</option>
                <option value="HR 综合面">HR 综合面</option>
              </select>
            </div>
            <textarea
              rows={6}
              value={transcript}
              onChange={(e) => setTranscript(e.target.value)}
              placeholder="把飞书妙记 / 通义听悟转出来的面试对话文字直接粘贴到这里（不用排版，含面试官问题和你的原话即可）..."
              className="minimal-input w-full rounded-2xl p-4 text-sm leading-relaxed"
            />
          </div>
        ) : (
          <div className="space-y-2">
            {recentSessions.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-[#D0CEC2] bg-[#F7F6F1] p-6 text-center text-sm text-[#65786E] dark:border-[#20362F] dark:bg-[#182823]">
                还没有站内模拟面试记录，请先去{' '}
                <Link href="/mock" className="font-bold text-[#0F3D2E] underline dark:text-[#9DE0C3]">
                  第 4 步模拟面试
                </Link>{' '}
                聊几轮，或切回左侧「粘贴真实面试录音文字稿」。
              </div>
            ) : (
              <select
                value={selectedSessionId}
                onChange={(e) => setSelectedSessionId(e.target.value)}
                className="minimal-input w-full rounded-xl px-4 py-3 text-sm font-medium"
              >
                <option value="">请选择一场要深度复盘的模拟面试...</option>
                {recentSessions.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.title}（{s.updatedAt.slice(5, 10)} · 第 {s.roundCount} 轮）
                  </option>
                ))}
              </select>
            )}
          </div>
        )}

        {errMsg && (
          <div className="flex items-center justify-between rounded-xl border border-rose-200 bg-rose-50 px-4 py-2.5 text-sm text-rose-800 dark:border-rose-500/35 dark:bg-rose-500/15 dark:text-rose-200">
            <span>{errMsg}</span>
            <button type="button" onClick={() => setErrMsg('')}>
              <X className="h-4 w-4" />
            </button>
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-3">
          {reviewHistory.length > 1 ? (
            <div className="flex flex-wrap items-center gap-1.5 text-xs">
              <span className="text-[#65786E] dark:text-[#889E94]">历史复盘：</span>
              {reviewHistory.slice(0, 4).map((r) => (
                <button
                  key={r.id}
                  type="button"
                  onClick={() => updateLatestReview(r)}
                  className={`rounded-lg border px-2.5 py-1 font-medium transition ${
                    latestReview?.id === r.id
                      ? 'border-[#0F3D2E] bg-[#EBF4F0] text-[#0F3D2E] dark:border-[#26916D] dark:bg-[#1F7A5C]/25 dark:text-[#9DE0C3]'
                      : 'border-[#E5E3DA] bg-white text-[#65786E] hover:text-[#14261E] dark:border-[#20362F] dark:bg-[#121E1A]'
                  }`}
                >
                  {r.company} · {r.roundLabel}
                </button>
              ))}
            </div>
          ) : (
            <span className="text-xs text-[#65786E] dark:text-[#889E94]">
              复盘自动在本地留存，并无缝传给第 6 步「回写简历」
            </span>
          )}

          <button
            type="submit"
            disabled={analyzing}
            className="minimal-btn-primary inline-flex items-center gap-2 rounded-xl px-6 py-2.5 text-sm disabled:opacity-50"
          >
            {analyzing ? <Loader2 className="h-4.5 w-4.5 animate-spin" /> : <FileSearch className="h-4.5 w-4.5" />}
            {analyzing ? '正在逐句标红并生成左右对照复盘...' : '生成左右对照深度复盘报告'}
          </button>
        </div>
      </form>

      {/* 联动展示：本场模拟面试随手记下的旁听助教笔记 */}
      {sessionNotes.length > 0 && (
        <div className="minimal-card space-y-3 rounded-3xl border-[#CBE0D5] bg-[#EBF4F0]/45 p-5 dark:border-[#1F7A5C]/40 dark:bg-[#1F7A5C]/12">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-sm font-bold text-[#0F3D2E] dark:text-[#9DE0C3]">
              <NotebookPen className="h-4.5 w-4.5" />
              本场面试已沉淀 {sessionNotes.length} 条个人学习笔记（与旁听助教自动联动）
            </div>
            <Link
              href="/prep?tab=notes"
              className="text-xs font-bold text-[#0F3D2E] hover:underline dark:text-[#9DE0C3]"
            >
              去第 3 步「我的面试笔记」集中复习 →
            </Link>
          </div>
          <div className="grid grid-cols-1 gap-2.5 md:grid-cols-2">
            {sessionNotes.slice(0, 4).map((note) => (
              <div
                key={note.id}
                className="rounded-2xl border border-[#DCE5DF] bg-white p-3.5 text-xs dark:border-[#243D35] dark:bg-[#14221D]"
              >
                <div className="font-bold text-[#14261E] dark:text-white">{note.title}</div>
                {note.spokenScript && (
                  <p className="mt-1.5 line-clamp-2 leading-relaxed text-[#5A6B62] dark:text-[#9DB2A7]">
                    {note.spokenScript}
                  </p>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* 左右对照复盘正文 */}
      {latestReview && (
        <div className="space-y-6">
          {/* 1. 整体评价卡 */}
          <div className="minimal-card space-y-5 rounded-3xl p-6 sm:p-7">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E5E3DA] pb-4 dark:border-[#20362F]">
              <div>
                <h2 className="text-xl font-bold text-[#14261E] dark:text-white">
                  {latestReview.company} · {latestReview.role}（{latestReview.roundLabel}）
                </h2>
                <p className="mt-0.5 text-xs text-[#65786E] dark:text-[#889E94]">
                  共拆解 {latestReview.questionReviews.length} 道核心考察题 · 生成于{' '}
                  {latestReview.analyzedAt.slice(0, 16).replace('T', ' ')}
                </p>
              </div>
              <div className="flex flex-wrap gap-2 text-xs font-bold">
                <span className="rounded-full bg-[#EBF4F0] px-3 py-1 text-[#0F3D2E] dark:bg-[#1F7A5C]/25 dark:text-[#9DE0C3]">
                  答得不错 {latestReview.goodCount}
                </span>
                <span className="rounded-full bg-amber-100 px-3 py-1 text-amber-900 dark:bg-amber-500/20 dark:text-amber-300">
                  待加强 {latestReview.improveCount}
                </span>
                <span className="rounded-full bg-rose-100 px-3 py-1 text-rose-800 dark:bg-rose-500/20 dark:text-rose-300">
                  关键失分 {latestReview.criticalCount}
                </span>
              </div>
            </div>

            <p className="text-[15px] font-medium leading-relaxed text-[#14261E] dark:text-[#F1F5F3]">
              {latestReview.overallVerdict}
            </p>

            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              <div className="rounded-2xl border border-[#CBE0D5] bg-[#EBF4F0]/60 p-4 dark:border-[#1F7A5C]/35 dark:bg-[#1F7A5C]/10">
                <div className="mb-2 text-sm font-bold text-[#0F3D2E] dark:text-[#9DE0C3]">最稳的亮点</div>
                <ul className="space-y-1.5 text-sm text-[#14261E] dark:text-[#E9F1ED]">
                  {latestReview.topStrengths.map((s, i) => (
                    <li key={i}>• {s}</li>
                  ))}
                </ul>
              </div>
              <div className="rounded-2xl border border-rose-200 bg-rose-50/70 p-4 dark:border-rose-500/30 dark:bg-rose-500/10">
                <div className="mb-2 text-sm font-bold text-rose-800 dark:text-rose-300">最要紧的问题</div>
                <ul className="space-y-1.5 text-sm text-rose-950 dark:text-rose-100">
                  {latestReview.topIssues.map((s, i) => (
                    <li key={i}>• {s}</li>
                  ))}
                </ul>
              </div>
            </div>

            {latestReview.nextRoundPriorities.length > 0 && (
              <div className="rounded-2xl border border-[#E5E3DA] bg-[#F7F6F1] p-4 text-sm dark:border-[#20362F] dark:bg-[#182823]">
                <div className="mb-1.5 font-bold text-[#14261E] dark:text-white">下一轮前最先补齐这几件事：</div>
                <ol className="list-decimal space-y-1 pl-5 text-[#3D5248] dark:text-[#C5D4CD]">
                  {latestReview.nextRoundPriorities.map((p, i) => (
                    <li key={i}>{p}</li>
                  ))}
                </ol>
              </div>
            )}
          </div>

          {/* 2. 逐题左右对照卡 */}
          <div className="space-y-5">
            {latestReview.questionReviews.map((q) => (
              <section key={q.id} className="minimal-card space-y-4 rounded-3xl p-6">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2.5">
                    <span className="rounded-lg bg-[#0F3D2E] px-2.5 py-1 font-mono text-xs font-bold text-[#E8F7B4] dark:bg-[#1F7A5C] dark:text-white">
                      {q.id}
                    </span>
                    <h3 className="text-base font-bold text-[#14261E] dark:text-white">{q.topic}</h3>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      disabled={savingNoteId === q.id || savedNoteMap[q.id]}
                      onClick={() => handleSaveQuestionToNotes(q)}
                      className={`inline-flex items-center gap-1 rounded-full border px-3 py-1 text-xs font-bold transition ${
                        savedNoteMap[q.id]
                          ? 'border-[#CBE0D5] bg-[#EBF4F0] text-[#0F3D2E] dark:border-[#1F7A5C]/40 dark:bg-[#1F7A5C]/25 dark:text-[#9DE0C3]'
                          : 'border-[#DCE5DF] bg-white text-[#0F3D2E] hover:bg-[#EBF4F0] dark:border-[#243D35] dark:bg-[#14221D] dark:text-[#9DE0C3]'
                      }`}
                    >
                      {savingNoteId === q.id ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : savedNoteMap[q.id] ? (
                        <CheckCircle2 className="h-3.5 w-3.5" />
                      ) : (
                        <BookmarkPlus className="h-3.5 w-3.5" />
                      )}
                      {savedNoteMap[q.id] ? '已存入我的笔记' : '存入我的面试笔记'}
                    </button>
                    <span
                      className={`rounded-full px-3 py-1 text-xs font-bold ${
                        q.rating === 'good'
                          ? 'bg-[#EBF4F0] text-[#0F3D2E] dark:bg-[#1F7A5C]/25 dark:text-[#9DE0C3]'
                          : q.rating === 'critical'
                          ? 'bg-rose-100 text-rose-800 dark:bg-rose-500/20 dark:text-rose-300'
                          : 'bg-amber-100 text-amber-900 dark:bg-amber-500/20 dark:text-amber-300'
                      }`}
                    >
                      {q.rating === 'good' ? '答得不错' : q.rating === 'critical' ? '关键失分' : '待加强'}
                    </span>
                  </div>
                </div>

                <div className="rounded-xl bg-[#F7F6F1] px-4 py-2.5 text-xs text-[#3D5248] dark:bg-[#182823] dark:text-[#C5D4CD]">
                  <strong className="text-[#14261E] dark:text-white">面试官真实考察点：</strong>
                  {q.interviewerIntent}
                </div>

                {/* 核心左右分栏 */}
                <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
                  {/* 左栏：你的原话 + 标红/标黄注解 */}
                  <div className="space-y-3 lg:col-span-5">
                    <div className="text-xs font-bold text-[#65786E] dark:text-[#889E94]">
                      你的原话（标红/标黄为啰嗦或说虚片段）
                    </div>
                    <div className="rounded-2xl border border-[#E5E3DA] bg-[#FAF9F5] p-4 text-sm leading-7 text-[#14261E] whitespace-pre-wrap dark:border-[#20362F] dark:bg-[#14221D] dark:text-[#E9F1ED]">
                      {renderHighlightedAnswer(q.originalAnswer, q.highlightedPhrases)}
                    </div>
                    {q.highlightedPhrases.length > 0 && (
                      <ul className="space-y-1.5 text-xs leading-relaxed text-[#5A6B62] dark:text-[#9DB2A7]">
                        {q.highlightedPhrases.map((h, hi) => (
                          <li key={hi} className="flex items-start gap-1.5">
                            <span
                              className={`mt-1 h-2 w-2 shrink-0 rounded-full ${
                                h.severity === 'critical' ? 'bg-rose-500' : 'bg-amber-500'
                              }`}
                            />
                            <span>
                              <strong className="text-[#14261E] dark:text-white">「{h.phrase}」</strong>：
                              {h.reason}
                            </span>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>

                  {/* 右栏：诊断 + 改进后高分口述稿 + 改了什么 */}
                  <div className="space-y-3 lg:col-span-7">
                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                      {q.whatsGood.length > 0 && (
                        <div className="rounded-2xl border border-[#CBE0D5] bg-[#EBF4F0]/60 p-3.5 text-xs leading-relaxed dark:border-[#1F7A5C]/35 dark:bg-[#1F7A5C]/10">
                          <div className="mb-1.5 font-bold text-[#0F3D2E] dark:text-[#9DE0C3]">好在哪</div>
                          <ul className="space-y-1 text-[#14261E] dark:text-[#E9F1ED]">
                            {q.whatsGood.map((g, gi) => (
                              <li key={gi}>• {g}</li>
                            ))}
                          </ul>
                        </div>
                      )}
                      {q.whatsWrong.length > 0 && (
                        <div className="rounded-2xl border border-rose-200 bg-rose-50/70 p-3.5 text-xs leading-relaxed dark:border-rose-500/30 dark:bg-rose-500/10">
                          <div className="mb-1.5 font-bold text-rose-800 dark:text-rose-300">问题在哪</div>
                          <ul className="space-y-1 text-rose-950 dark:text-rose-100">
                            {q.whatsWrong.map((w, wi) => (
                              <li key={wi}>• {w}</li>
                            ))}
                          </ul>
                        </div>
                      )}
                    </div>

                    <div className="rounded-2xl border border-[#E5E3DA] border-l-4 border-l-[#0F3D2E] bg-[#F7F6F1] p-4 dark:border-[#20362F] dark:border-l-[#26916D] dark:bg-[#182823]">
                      <div className="mb-2 flex items-center justify-between gap-2">
                        <span className="flex items-center gap-1.5 text-xs font-bold text-[#0F3D2E] dark:text-[#9DE0C3]">
                          <Sparkles className="h-3.5 w-3.5" />
                          改进后的高分口述稿（大白话直接背顺）
                        </span>
                        <button
                          type="button"
                          onClick={() => copyScript(q.id, q.improvedScript)}
                          className="minimal-btn-secondary inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs"
                        >
                          {copiedId === q.id ? <Check className="h-3 w-3 text-emerald-600" /> : <Copy className="h-3 w-3" />}
                          {copiedId === q.id ? '已复制' : '复制'}
                        </button>
                      </div>
                      <p className="text-sm leading-7 text-[#14261E] whitespace-pre-wrap dark:text-[#F1F5F3]">
                        {q.improvedScript}
                      </p>
                    </div>

                    {q.whatChanged.length > 0 && (
                      <div className="px-1 text-xs leading-relaxed text-[#65786E] dark:text-[#889E94]">
                        <strong className="text-[#3D5248] dark:text-[#C5D4CD]">改了什么：</strong>
                        {q.whatChanged.join('；')}
                      </div>
                    )}
                  </div>
                </div>
              </section>
            ))}
          </div>

          {/* 底部强引导进入第 6 步回写简历 */}
          <div className="minimal-card flex flex-wrap items-center justify-between gap-4 rounded-3xl border-[#CBE0D5] bg-[#EBF4F0]/60 p-6 dark:border-[#1F7A5C]/40 dark:bg-[#1F7A5C]/15">
            <div>
              <div className="flex items-center gap-2 text-base font-bold text-[#0F3D2E] dark:text-[#9DE0C3]">
                <FilePenLine className="h-5 w-5" />
                已从本场复盘提炼出 {latestReview.writebackSuggestions.length} 条简历口径校准建议
              </div>
              <p className="mt-1 text-sm text-[#3D5248] dark:text-[#C5D4CD]">
                进入第 6 步逐条勾选确认，一键回写到母版简历，下场面试绝不再踩同一颗雷。
              </p>
            </div>
            <Link
              href="/writeback"
              className="minimal-btn-primary inline-flex items-center gap-2 rounded-xl px-5 py-3 text-sm"
            >
              进入第 6 步：回写简历
              <ArrowRight className="h-4 w-4" />
            </Link>
          </div>
        </div>
      )}
    </div>
  );
}

export default function ReviewPage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-[45vh] items-center justify-center gap-2 text-sm text-[#65786E]">
          <Loader2 className="h-5 w-5 animate-spin text-[#0F3D2E]" />
          正在加载面试复盘工作台...
        </div>
      }
    >
      <ReviewStudioContent />
    </Suspense>
  );
}
