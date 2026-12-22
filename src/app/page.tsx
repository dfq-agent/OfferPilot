'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import {
  ArrowRight,
  CheckCircle2,
  Copy,
  FileCheck2,
  FolderGit2,
  GitBranch,
  History,
  Loader2,
  Lock,
  MessageSquareQuote,
  Play,
  Sparkles,
  Trash2,
  Upload,
} from 'lucide-react';
import { DiffViewer, type SuggestionItem } from '@/components/DiffViewer';
import { ResumeExportModal } from '@/components/ResumeExportModal';
import { ScoreRing } from '@/components/ScoreRing';
import { SAMPLE_TRACKS, type SampleTrackPreset } from '@/data/sample-resume';
import { estimateUpgradedScore } from '@/lib/resume-merge';

interface OutlineItem {
  id: string;
  category: string;
  question: string;
  sourceBasis: string;
  followUpFocus: string;
}

interface RepoSummary {
  repoFullName: string;
  defaultBranch: string;
  description: string;
  languages?: string[];
  files: Array<{ path: string; size: number }>;
  mcpTraces: Array<{
    tool: string;
    status: string;
    durationMs: number;
    summary: string;
  }>;
  source: string;
}

interface AnalysisResult {
  id: string;
  targetRole: string;
  detectedTrack?: string;
  rawResume?: string;
  targetJd?: string;
  githubUrl?: string | null;
  overallScore: number;
  scoreBreakdown?: {
    jdMatch: number;
    engineeringDepth: number;
    quantification: number;
    interviewDefensibility: number;
  } | null;
  matchedKeywords?: string[];
  missingKeywords?: string[];
  keepAsIs?: string[];
  repoFactCheck?: string[];
  hrGreeting?: string;
  trace?: {
    status: 'ok' | 'fallback';
    detail: string;
  } | null;
  strengths: string[];
  gaps: string[];
  outline: OutlineItem[];
  recommendedProblemSlug?: string;
  repoSummary?: RepoSummary | null;
  suggestions: SuggestionItem[];
  latencyMs: number;
  latestSession?: { id: string; stage: string; roundCount: number } | null;
  createdAt?: string;
}

export default function HomePage() {
  const router = useRouter();
  const [targetRole, setTargetRole] = useState('');
  const [rawResume, setRawResume] = useState('');
  const [targetJd, setTargetJd] = useState('');
  const [jdAutoNotice, setJdAutoNotice] = useState('');
  const [inferringJd, setInferringJd] = useState(false);
  const jdTextareaRef = useRef<HTMLTextAreaElement | null>(null);
  const targetRoleRef = useRef('');
  const jdIsManualRef = useRef(false);

  const [githubUrl, setGithubUrl] = useState('');
  const [uploading, setUploading] = useState(false);
  const [uploadedFileName, setUploadedFileName] = useState('');
  const [isDraggingFile, setIsDraggingFile] = useState(false);
  const [analyzing, setAnalyzing] = useState(false);
  const [startingInterview, setStartingInterview] = useState(false);
  const [error, setError] = useState('');
  const [analysis, setAnalysis] = useState<AnalysisResult | null>(null);
  const [historyList, setHistoryList] = useState<AnalysisResult[]>([]);
  const [exportModalOpen, setExportModalOpen] = useState(false);
  const [activePresetId, setActivePresetId] = useState('');
  const [activeTab, setActiveTab] = useState<'overview' | 'diff' | 'outline'>('overview');
  const [copiedGreeting, setCopiedGreeting] = useState(false);
  const [copiedOutline, setCopiedOutline] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [confirmClearHistory, setConfirmClearHistory] = useState(false);

  const loadHistory = async () => {
    try {
      const res = await fetch('/api/resume/analyze');
      if (res.ok) {
        const data = await res.json();
        setHistoryList(data.analyses || []);
      }
    } catch {
      // ignore
    }
  };

  useEffect(() => {
    loadHistory();
  }, []);

  const handleLoadTrackSample = (preset: SampleTrackPreset) => {
    setActivePresetId(preset.id);
    setTargetRole(preset.targetRole);
    targetRoleRef.current = preset.targetRole;
    setRawResume(preset.resume);
    setTargetJd(preset.jd);
    jdIsManualRef.current = false;
    setGithubUrl(preset.githubUrl);
    setUploadedFileName('');
    setJdAutoNotice('');
    setError('');
  };

  const autoInferFromResumeText = async (
    resumeText: string,
    options: { forceReplaceJd?: boolean } = {}
  ) => {
    if (resumeText.trim().length < 20) return;
    const preserveManualJd = !options.forceReplaceJd && jdIsManualRef.current;

    if (preserveManualJd && targetRoleRef.current.trim().length > 0) {
      setJdAutoNotice('已保留你手动粘贴的真实岗位要求');
      return;
    }

    setInferringJd(true);
    setJdAutoNotice('');
    try {
      const res = await fetch('/api/resume/infer-jd', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ rawResume: resumeText }),
      });
      const data = await res.json();
      if (res.ok) {
        if (data.inferredRole && (options.forceReplaceJd || !targetRoleRef.current.trim())) {
          setTargetRole(data.inferredRole);
          targetRoleRef.current = data.inferredRole;
        }
        if (preserveManualJd) {
          setJdAutoNotice('已保留你手动粘贴的真实岗位要求');
        } else if (data.inferredJd) {
          setTargetJd(data.inferredJd);
          jdIsManualRef.current = false;
          setJdAutoNotice(
            `已识别方向「${data.detectedTrack || data.inferredRole}」，并自动填充市场通用 JD`
          );
        }
      }
    } catch {
      // ignore
    } finally {
      setInferringJd(false);
    }
  };

  const handleInferJd = async () => {
    if (rawResume.trim().length < 20) {
      setError('请先上传或粘贴简历内容');
      return;
    }
    setError('');
    await autoInferFromResumeText(rawResume, { forceReplaceJd: true });
  };

  const handleClearJdForPaste = () => {
    setTargetJd('');
    setJdAutoNotice('');
    jdIsManualRef.current = false;
    setTimeout(() => jdTextareaRef.current?.focus(), 0);
  };

  const parseResumeFile = async (file: File) => {
    setUploading(true);
    setError('');
    setUploadedFileName('');
    setActivePresetId('');
    try {
      const fd = new FormData();
      fd.append('file', file);
      const res = await fetch('/api/resume/parse-file', { method: 'POST', body: fd });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || '文件解析失败');
      } else {
        const text = String(data.text || '');
        setRawResume(text);
        setUploadedFileName(`${data.fileName || file.name}（${text.length} 字）`);
        const ghMatch = text.match(/https?:\/\/github\.com\/[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+/i);
        if (ghMatch) setGithubUrl(ghMatch[0]);
        void autoInferFromResumeText(text);
      }
    } catch {
      setError('上传解析异常，请直接粘贴简历文字');
    } finally {
      setUploading(false);
    }
  };

  useEffect(() => {
    let dragDepth = 0;
    const hasFiles = (e: DragEvent) =>
      Array.from(e.dataTransfer?.types || []).includes('Files');

    const handleDragEnter = (e: DragEvent) => {
      if (!hasFiles(e)) return;
      e.preventDefault();
      dragDepth += 1;
      setIsDraggingFile(true);
    };
    const handleDragOver = (e: DragEvent) => {
      if (!hasFiles(e)) return;
      e.preventDefault();
      if (e.dataTransfer) e.dataTransfer.dropEffect = 'copy';
    };
    const handleDragLeave = (e: DragEvent) => {
      if (!hasFiles(e)) return;
      e.preventDefault();
      dragDepth = Math.max(0, dragDepth - 1);
      if (dragDepth === 0) setIsDraggingFile(false);
    };
    const handleDrop = (e: DragEvent) => {
      if (!hasFiles(e)) return;
      e.preventDefault();
      dragDepth = 0;
      setIsDraggingFile(false);
      const file = e.dataTransfer?.files?.[0];
      if (file) void parseResumeFile(file);
    };

    window.addEventListener('dragenter', handleDragEnter);
    window.addEventListener('dragover', handleDragOver);
    window.addEventListener('dragleave', handleDragLeave);
    window.addEventListener('drop', handleDrop);
    return () => {
      window.removeEventListener('dragenter', handleDragEnter);
      window.removeEventListener('dragover', handleDragOver);
      window.removeEventListener('dragleave', handleDragLeave);
      window.removeEventListener('drop', handleDrop);
    };
  }, []);

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    await parseResumeFile(file);
    e.target.value = '';
  };

  const handleAnalyze = async (e: React.FormEvent) => {
    e.preventDefault();
    if (rawResume.trim().length < 20) {
      setError('请先上传、拖入或粘贴至少 20 字简历内容');
      return;
    }
    setError('');
    setAnalyzing(true);
    try {
      const res = await fetch('/api/resume/analyze', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          targetRole: targetRole.trim(),
          targetJd: targetJd.trim(),
          rawResume,
          githubUrl,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || '诊断失败');
      } else {
        setAnalysis(data.analysis);
        setActiveTab('overview');
        if (data.analysis?.jdWasAutoGenerated) {
          if (data.analysis.effectiveJd) setTargetJd(data.analysis.effectiveJd);
          if (!targetRole.trim() && data.analysis.targetRole) {
            setTargetRole(data.analysis.targetRole);
            targetRoleRef.current = data.analysis.targetRole;
          }
          setJdAutoNotice(
            `已识别方向「${data.analysis.detectedTrack || data.analysis.targetRole}」并生成市场标准 JD`
          );
        }
        loadHistory();
      }
    } catch {
      setError('网络请求异常，请重试');
    } finally {
      setAnalyzing(false);
    }
  };

  const handleToggleAccept = async (suggestionId: string, nextAccepted: boolean) => {
    const res = await fetch(`/api/resume/suggestions/${suggestionId}`, {
      method: 'PATCH',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ accepted: nextAccepted }),
    });
    if (res.ok && analysis) {
      setAnalysis({
        ...analysis,
        suggestions: analysis.suggestions.map((s) =>
          s.id === suggestionId ? { ...s, accepted: nextAccepted } : s
        ),
      });
    }
  };

  const handleRestoreHistory = (item: AnalysisResult) => {
    setAnalysis(item);
    setActiveTab('overview');
    setTargetRole(item.targetRole || '');
    targetRoleRef.current = item.targetRole || '';
    if (item.rawResume) setRawResume(item.rawResume);
    if (item.targetJd) {
      setTargetJd(item.targetJd);
      jdIsManualRef.current = false;
    }
    setGithubUrl(item.githubUrl || '');
    setJdAutoNotice('');
    setUploadedFileName('');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleDeleteHistoryItem = async (id: string) => {
    setDeletingId(id);
    try {
      const res = await fetch(`/api/resume/analyses/${id}`, { method: 'DELETE' });
      if (res.ok) {
        setHistoryList((prev) => prev.filter((item) => item.id !== id));
        if (analysis?.id === id) setAnalysis(null);
      }
    } finally {
      setDeletingId(null);
    }
  };

  const handleClearAllHistory = async () => {
    if (!confirmClearHistory) {
      setConfirmClearHistory(true);
      return;
    }
    const res = await fetch('/api/resume/analyze', { method: 'DELETE' });
    if (res.ok) {
      setHistoryList([]);
      setAnalysis(null);
      setConfirmClearHistory(false);
    }
  };

  const handleCopyGreeting = async () => {
    if (!analysis?.hrGreeting) return;
    await navigator.clipboard.writeText(analysis.hrGreeting);
    setCopiedGreeting(true);
    setTimeout(() => setCopiedGreeting(false), 2000);
  };

  const handleCopyOutline = async () => {
    if (!analysis?.outline?.length) return;
    const text = analysis.outline
      .map(
        (q, idx) =>
          `第 ${idx + 1} 题 [${q.category}]（出处：${q.sourceBasis}）\n问题：${q.question}\n追问点：${q.followUpFocus}`
      )
      .join('\n\n');
    await navigator.clipboard.writeText(text);
    setCopiedOutline(true);
    setTimeout(() => setCopiedOutline(false), 2000);
  };

  const handleStartInterview = async () => {
    if (!analysis) return;
    setStartingInterview(true);
    try {
      const res = await fetch('/api/interview/create', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          analysisId: analysis.id,
          targetRole: analysis.targetRole,
          recommendedProblemSlug: analysis.recommendedProblemSlug || 'lru-cache',
        }),
      });
      const data = await res.json();
      if (res.ok && data.sessionId) {
        router.push(`/interview/${data.sessionId}`);
      } else {
        setError(data.error || '启动面试失败');
      }
    } finally {
      setStartingInterview(false);
    }
  };

  const acceptedCount = analysis
    ? analysis.suggestions.filter((s) => s.accepted).length
    : 0;

  const estimatedScore = useMemo(() => {
    if (!analysis) return 0;
    return estimateUpgradedScore(analysis.overallScore, analysis.suggestions);
  }, [analysis]);

  const effectiveResumeForExport = analysis?.rawResume || rawResume;

  return (
    <div className="space-y-10">
      {/* 全屏文件拖拽提示 */}
      {isDraggingFile && (
        <div className="pointer-events-none fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-6 backdrop-blur-sm">
          <div className="minimal-card flex max-w-sm flex-col items-center rounded-2xl border-zinc-600 px-10 py-10 text-center">
            <Upload className="mb-3 h-7 w-7 text-zinc-100" />
            <p className="text-base font-semibold text-white">松手即可解析简历</p>
            <p className="mt-1.5 text-xs text-zinc-400">支持 PDF / Word (.docx) / TXT / MD，自动识别岗位方向</p>
          </div>
        </div>
      )}

      {/* 极简纯净标题区 */}
      <section className="max-w-3xl space-y-3 pt-2">
        <p className="text-xs font-medium tracking-wide text-zinc-500">
          计算机全方向 · 简历优化与全真技术模拟面试
        </p>
        <h1 className="text-2xl font-semibold tracking-tight text-white sm:text-4xl">
          改出能过初筛的简历，直接进入真实技术面试。
        </h1>
        <p className="text-sm leading-relaxed text-zinc-400">
          支持 Java、C++、Go、Python、Android、前端、AI 全栈与测试开发等方向。直接拖入 PDF 或 Word (.docx) 简历即可对标岗位要求、逐句防瞎编改写，改完马上进入一对一项目追问与多语言代码考核。
        </p>
      </section>

      {/* 主工作区：左提交，右结果 */}
      <div className="grid gap-8 lg:grid-cols-12">
        {/* 左侧表单 */}
        <form
          onSubmit={handleAnalyze}
          className="minimal-card space-y-5 rounded-2xl p-6 lg:col-span-5"
        >
          <div className="space-y-2.5">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold text-white">提交简历与目标岗位</h2>
              <span className="text-[11px] text-zinc-500">可点下方示例快速体验</span>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {SAMPLE_TRACKS.map((preset) => (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => handleLoadTrackSample(preset)}
                  className={`rounded-lg border px-2.5 py-1 text-[11px] font-medium transition ${
                    activePresetId === preset.id
                      ? 'border-zinc-400 bg-zinc-100 text-zinc-950'
                      : 'border-zinc-800 bg-zinc-950/60 text-zinc-400 hover:border-zinc-700 hover:text-zinc-200'
                  }`}
                >
                  {preset.label}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-1.5">
            <label className="block text-xs font-medium text-zinc-300">目标求职岗位（选填）</label>
            <input
              type="text"
              value={targetRole}
              onChange={(e) => {
                setTargetRole(e.target.value);
                targetRoleRef.current = e.target.value;
              }}
              className="minimal-input w-full rounded-xl px-3.5 py-2.5 text-sm"
              placeholder="留空将根据简历自动识别"
            />
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <label className="text-xs font-medium text-zinc-300">简历内容（支持 PDF / Word .docx）</label>
              <label className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-zinc-800 bg-zinc-900 px-2.5 py-1 text-[11px] text-zinc-300 hover:border-zinc-700 hover:text-white">
                <Upload className="h-3 w-3" />
                {uploading ? '解析中...' : '上传文件'}
                <input
                  type="file"
                  accept=".pdf,.docx,.txt,.md"
                  onChange={handleFileUpload}
                  className="hidden"
                />
              </label>
            </div>
            <textarea
              rows={8}
              value={rawResume}
              onChange={(e) => {
                setRawResume(e.target.value);
                setActivePresetId('');
              }}
              placeholder="把本地 PDF / Word (.docx) / TXT / MD 简历直接拖到页面任意处，或在此粘贴文字..."
              className="minimal-input w-full rounded-xl p-3.5 text-xs leading-relaxed"
            />
            {uploadedFileName && (
              <div className="flex items-center gap-1.5 text-[11px] text-emerald-400">
                <CheckCircle2 className="h-3.5 w-3.5" />
                已加载：{uploadedFileName}
              </div>
            )}
          </div>

          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center justify-between gap-1.5">
              <label className="text-xs font-medium text-zinc-300">目标岗位要求 JD（选填）</label>
              <div className="flex items-center gap-1.5">
                {targetJd.trim().length > 0 && (
                  <button
                    type="button"
                    onClick={handleClearJdForPaste}
                    className="rounded-md border border-zinc-800 px-2 py-0.5 text-[11px] text-zinc-400 hover:border-zinc-700 hover:text-zinc-200"
                  >
                    清空，贴真实 JD
                  </button>
                )}
                <button
                  type="button"
                  disabled={inferringJd || rawResume.trim().length < 20}
                  onClick={handleInferJd}
                  className="inline-flex items-center gap-1 rounded-md border border-zinc-800 bg-zinc-900 px-2 py-0.5 text-[11px] text-zinc-300 hover:border-zinc-700 hover:text-white disabled:opacity-40"
                >
                  {inferringJd ? <Loader2 className="h-3 w-3 animate-spin" /> : <Sparkles className="h-3 w-3" />}
                  生成市场 JD
                </button>
              </div>
            </div>
            <textarea
              ref={jdTextareaRef}
              rows={4}
              value={targetJd}
              onChange={(e) => {
                setTargetJd(e.target.value);
                jdIsManualRef.current = e.target.value.trim().length > 0;
                setJdAutoNotice('');
              }}
              placeholder="粘贴 Boss 直聘或大厂官网的岗位职责（留空则自动按你的方向生成市场通用 JD）"
              className="minimal-input w-full rounded-xl p-3.5 text-xs leading-relaxed"
            />
            {inferringJd && (
              <p className="text-[11px] text-zinc-400">正在根据简历生成对应方向的市场 JD...</p>
            )}
            {!inferringJd && jdAutoNotice && (
              <p className="text-[11px] text-zinc-500">{jdAutoNotice}</p>
            )}
          </div>

          <div className="space-y-1.5">
            <label className="flex items-center gap-1.5 text-xs font-medium text-zinc-300">
              <FolderGit2 className="h-3.5 w-3.5 text-zinc-500" />
              公开 GitHub 仓库链接（选填，用于核查真实源码）
            </label>
            <input
              type="url"
              value={githubUrl}
              onChange={(e) => setGithubUrl(e.target.value)}
              placeholder="https://github.com/owner/repo"
              className="minimal-input w-full rounded-xl px-3.5 py-2.5 font-mono text-xs"
            />
          </div>

          {error && (
            <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-3.5 py-2.5 text-xs text-rose-300">
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={analyzing}
            className="minimal-btn-primary flex w-full items-center justify-center gap-2 rounded-xl py-3 text-sm font-semibold disabled:opacity-50"
          >
            {analyzing ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                正在诊断简历与生成考纲...
              </>
            ) : (
              <>开始简历诊断与出题</>
            )}
          </button>

          <p className="flex items-center justify-center gap-1.5 text-[11px] text-zinc-500">
            <Lock className="h-3 w-3 shrink-0 text-emerald-400/80" />
            <span>你的简历仅保存在本浏览器独立隔离空间，他人不可见，可随时一键清空</span>
          </p>
        </form>

        {/* 右侧诊断结果 */}
        <div className="space-y-5 lg:col-span-7">
          {!analysis ? (
            <div className="minimal-card flex h-full min-h-[520px] flex-col items-center justify-center rounded-2xl p-10 text-center">
              <div className="max-w-sm space-y-3">
                <p className="text-xs font-medium text-zinc-500">真实求职流程</p>
                <h3 className="text-lg font-semibold text-white">
                  上传简历，15 秒获取专业体检与模拟面
                </h3>
                <p className="text-xs leading-relaxed text-zinc-400">
                  先逐句对比改写简历并导出 A4 PDF，再直接进入一对一模拟技术一面——项目深挖达标后自动切入在线代码手撕，结束后输出完整复盘报告。
                </p>
              </div>
              <div className="mt-8 grid w-full max-w-md grid-cols-3 gap-3 text-left">
                {[
                  { step: '01', title: '简历对标改写', desc: '红绿对比 + 防翻车预警' },
                  { step: '02', title: '一对一项目面', desc: '纯净沉浸式模拟问答' },
                  { step: '03', title: '达标手撕复盘', desc: '通过门槛后现场写代码' },
                ].map((s) => (
                  <div
                    key={s.step}
                    className="rounded-xl border border-zinc-800/80 bg-zinc-950/60 p-3.5"
                  >
                    <div className="font-mono text-[11px] text-zinc-500">{s.step}</div>
                    <div className="mt-1 text-xs font-medium text-zinc-200">{s.title}</div>
                    <div className="mt-0.5 text-[11px] text-zinc-500">{s.desc}</div>
                  </div>
                ))}
              </div>
            </div>
          ) : (
            <>
              {/* 顶部评分与操作栏 */}
              <div className="minimal-card rounded-2xl p-6">
                <div className="flex flex-wrap items-center justify-between gap-5">
                  <div className="flex items-center gap-5">
                    <ScoreRing
                      score={analysis.overallScore}
                      projectedScore={estimatedScore}
                      size={88}
                      label="初筛分"
                    />
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <h2 className="text-base font-semibold text-white">
                          {analysis.targetRole}
                        </h2>
                        {analysis.detectedTrack && (
                          <span className="rounded bg-zinc-800 px-2 py-0.5 text-[11px] text-zinc-300">
                            {analysis.detectedTrack}
                          </span>
                        )}
                      </div>
                      <p className="mt-1 text-xs text-zinc-500">
                        已采纳 {acceptedCount}/{analysis.suggestions.length} 条改写 · 耗时{' '}
                        {(analysis.latencyMs / 1000).toFixed(1)} 秒
                      </p>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setExportModalOpen(true)}
                      className="minimal-btn-secondary inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-medium"
                    >
                      <FileCheck2 className="h-3.5 w-3.5" />
                      预览与导出 PDF
                    </button>

                    <button
                      type="button"
                      disabled={startingInterview}
                      onClick={handleStartInterview}
                      className="minimal-btn-primary inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-semibold disabled:opacity-50"
                    >
                      {startingInterview ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <Play className="h-3.5 w-3.5 fill-current" />
                      )}
                      开始模拟技术面
                    </button>
                  </div>
                </div>

                {/* 4 维进度条 */}
                {analysis.scoreBreakdown && (
                  <div className="mt-5 grid grid-cols-2 gap-4 border-t border-zinc-800/80 pt-5 sm:grid-cols-4">
                    {[
                      { label: '岗位匹配', val: analysis.scoreBreakdown.jdMatch },
                      { label: '工程深度', val: analysis.scoreBreakdown.engineeringDepth },
                      { label: '量化说服力', val: analysis.scoreBreakdown.quantification },
                      { label: '面试可讲清度', val: analysis.scoreBreakdown.interviewDefensibility },
                    ].map((dim) => (
                      <div key={dim.label} className="space-y-1.5">
                        <div className="flex justify-between text-[11px]">
                          <span className="text-zinc-400">{dim.label}</span>
                          <span className="font-mono text-zinc-200">{dim.val}</span>
                        </div>
                        <div className="h-1 w-full overflow-hidden rounded-full bg-zinc-800">
                          <div
                            className="h-full rounded-full bg-zinc-200 transition-all duration-500"
                            style={{ width: `${Math.min(100, Math.max(0, dim.val))}%` }}
                          />
                        </div>
                      </div>
                    ))}
                  </div>
                )}

                {/* 极简三段式标签切换 */}
                <div className="mt-5 flex gap-1 rounded-xl bg-zinc-950 p-1">
                  {[
                    { id: 'overview' as const, label: '诊断总览' },
                    { id: 'diff' as const, label: `逐条改写 (${analysis.suggestions.length})` },
                    { id: 'outline' as const, label: `面试考纲 (${analysis.outline.length})` },
                  ].map((tab) => (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => setActiveTab(tab.id)}
                      className={`flex-1 rounded-lg py-2 text-xs font-medium transition ${
                        activeTab === tab.id
                          ? 'bg-zinc-800 text-white'
                          : 'text-zinc-500 hover:text-zinc-300'
                      }`}
                    >
                      {tab.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* TAB 1: 总览与源码核验 */}
              {activeTab === 'overview' && (
                <div className="space-y-4">
                  {((analysis.matchedKeywords && analysis.matchedKeywords.length > 0) ||
                    (analysis.missingKeywords && analysis.missingKeywords.length > 0)) && (
                    <div className="minimal-card space-y-3 rounded-2xl p-5">
                      <div className="text-xs font-medium text-zinc-300">岗位关键词覆盖</div>
                      <div className="flex flex-wrap gap-1.5">
                        {(analysis.matchedKeywords || []).map((kw, i) => (
                          <span
                            key={`m-${i}`}
                            className="rounded-md border border-zinc-800 bg-zinc-900 px-2.5 py-1 text-[11px] text-zinc-200"
                          >
                            ✓ {kw}
                          </span>
                        ))}
                        {(analysis.missingKeywords || []).map((kw, i) => (
                          <span
                            key={`x-${i}`}
                            className="rounded-md border border-amber-500/20 bg-amber-500/[0.06] px-2.5 py-1 text-[11px] text-amber-300/90"
                          >
                            + 缺 {kw}
                          </span>
                        ))}
                      </div>
                    </div>
                  )}

                  <div className="grid gap-4 sm:grid-cols-2">
                    <div className="minimal-card rounded-2xl p-5">
                      <div className="mb-2.5 text-xs font-medium text-emerald-400">核心优势</div>
                      <ul className="space-y-2 text-xs leading-relaxed text-zinc-300">
                        {analysis.strengths.map((s, i) => (
                          <li key={i}>· {s}</li>
                        ))}
                      </ul>
                    </div>
                    <div className="minimal-card rounded-2xl p-5">
                      <div className="mb-2.5 text-xs font-medium text-amber-400">主要失分点</div>
                      <ul className="space-y-2 text-xs leading-relaxed text-zinc-300">
                        {analysis.gaps.map((g, i) => (
                          <li key={i}>· {g}</li>
                        ))}
                      </ul>
                    </div>
                  </div>

                  {analysis.keepAsIs && analysis.keepAsIs.length > 0 && (
                    <div className="minimal-card rounded-2xl p-5">
                      <div className="mb-2 text-xs font-medium text-zinc-200">
                        建议原样保留（无需为改而改）
                      </div>
                      <ul className="space-y-1.5 text-xs leading-relaxed text-zinc-400">
                        {analysis.keepAsIs.map((item, i) => (
                          <li key={i}>· {item}</li>
                        ))}
                      </ul>
                    </div>
                  )}

                  {analysis.hrGreeting && (
                    <div className="minimal-card rounded-2xl p-5">
                      <div className="mb-2.5 flex items-center justify-between gap-2">
                        <div className="flex items-center gap-1.5 text-xs font-medium text-zinc-200">
                          <MessageSquareQuote className="h-3.5 w-3.5 text-emerald-400" />
                          Boss 直聘 / 投递打招呼话术（基于简历真实亮点）
                        </div>
                        <button
                          type="button"
                          onClick={handleCopyGreeting}
                          className="minimal-btn-secondary inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-[11px]"
                        >
                          {copiedGreeting ? (
                            <>
                              <CheckCircle2 className="h-3 w-3 text-emerald-400" />
                              已复制
                            </>
                          ) : (
                            <>
                              <Copy className="h-3 w-3" />
                              复制话术
                            </>
                          )}
                        </button>
                      </div>
                      <p className="rounded-xl bg-zinc-950/70 p-3.5 text-xs leading-relaxed text-zinc-300">
                        {analysis.hrGreeting}
                      </p>
                    </div>
                  )}

                  {analysis.repoSummary && (
                    <div className="minimal-card rounded-2xl p-5">
                      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2 text-xs font-medium text-white">
                          <GitBranch className="h-3.5 w-3.5 text-zinc-400" />
                          GitHub 源码核验：{analysis.repoSummary.repoFullName}
                        </div>
                        <span className="text-[11px] text-zinc-500">
                          {analysis.repoSummary.source === 'github-mcp-live'
                            ? `已实读 ${analysis.repoSummary.files.length} 个核心文件`
                            : '离线降级'}
                        </span>
                      </div>

                      {analysis.repoSummary.files.length > 0 && (
                        <div className="mb-3 flex flex-wrap gap-1.5">
                          {analysis.repoSummary.files.map((f) => (
                            <code
                              key={f.path}
                              className="rounded bg-zinc-900 px-2 py-0.5 font-mono text-[11px] text-zinc-300"
                            >
                              {f.path}
                            </code>
                          ))}
                        </div>
                      )}

                      {analysis.repoFactCheck && analysis.repoFactCheck.length > 0 && (
                        <div className="space-y-2 rounded-xl bg-zinc-950/70 p-3.5 text-xs leading-relaxed text-zinc-300">
                          {analysis.repoFactCheck.map((fact, idx) => (
                            <div key={idx}>{fact}</div>
                          ))}
                        </div>
                      )}
                    </div>
                  )}

                  <div className="flex justify-end">
                    <button
                      type="button"
                      onClick={() => setActiveTab('diff')}
                      className="inline-flex items-center gap-1 text-xs font-medium text-zinc-200 hover:text-white"
                    >
                      去查看 {analysis.suggestions.length} 条逐句改写建议
                      <ArrowRight className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              )}

              {/* TAB 2: 逐条改写 */}
              {activeTab === 'diff' && (
                <div className="space-y-3.5">
                  {analysis.suggestions.map((sug) => (
                    <DiffViewer
                      key={sug.id}
                      suggestion={sug}
                      onToggleAccept={handleToggleAccept}
                    />
                  ))}
                </div>
              )}

              {/* TAB 3: 面试考纲 */}
              {activeTab === 'outline' && (
                <div className="minimal-card space-y-3 rounded-2xl p-5">
                  <div className="flex items-center justify-between gap-2 pb-1">
                    <span className="text-xs font-medium text-zinc-300">
                      针对你这份简历生成的高频追问清单
                    </span>
                    <button
                      type="button"
                      onClick={handleCopyOutline}
                      className="minimal-btn-secondary inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-[11px]"
                    >
                      {copiedOutline ? (
                        <>
                          <CheckCircle2 className="h-3 w-3 text-emerald-400" />
                          已复制考纲
                        </>
                      ) : (
                        <>
                          <Copy className="h-3 w-3" />
                          复制全部考纲
                        </>
                      )}
                    </button>
                  </div>
                  {analysis.outline.map((q, idx) => (
                    <div
                      key={q.id || idx}
                      className="rounded-xl border border-zinc-800/80 bg-zinc-950/50 p-4"
                    >
                      <div className="mb-1.5 flex flex-wrap items-center gap-2 text-[11px]">
                        <span className="rounded bg-zinc-800 px-2 py-0.5 font-medium text-zinc-200">
                          第 {idx + 1} 题 · {q.category}
                        </span>
                        <span className="text-zinc-500">出处：{q.sourceBasis}</span>
                      </div>
                      <p className="text-xs leading-relaxed font-medium text-zinc-100">
                        {q.question}
                      </p>
                      <p className="mt-1.5 text-[11px] text-zinc-500">追问点：{q.followUpFocus}</p>
                    </div>
                  ))}
                </div>
              )}
            </>
          )}
        </div>
      </div>

      {/* 历史记录 */}
      {historyList.length > 0 && (
        <section className="space-y-3 border-t border-zinc-800/80 pt-7">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-xs font-medium text-zinc-400">
              <History className="h-3.5 w-3.5" />
              我的历史诊断与面试记录（仅本设备可见）
            </div>
            <button
              type="button"
              onClick={handleClearAllHistory}
              className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-[11px] transition ${
                confirmClearHistory
                  ? 'border-rose-500/60 bg-rose-500/20 text-rose-200'
                  : 'border-zinc-800 text-zinc-500 hover:border-rose-500/40 hover:text-rose-300'
              }`}
            >
              <Trash2 className="h-3 w-3" />
              {confirmClearHistory ? '再次点击确认清空全部' : '清空全部记录'}
            </button>
          </div>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {historyList.map((item) => (
              <div
                key={item.id}
                className="minimal-card flex flex-col justify-between rounded-xl p-4 transition hover:border-zinc-700"
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="truncate text-xs font-medium text-zinc-100">
                      {item.targetRole}
                    </span>
                    <div className="flex shrink-0 items-center gap-2">
                      <span className="font-mono text-xs font-semibold text-zinc-300">
                        {item.overallScore} 分
                      </span>
                      <button
                        type="button"
                        disabled={deletingId === item.id}
                        onClick={() => handleDeleteHistoryItem(item.id)}
                        title="删除这条记录"
                        className="rounded p-1 text-zinc-500 hover:bg-rose-500/10 hover:text-rose-300 disabled:opacity-40"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                  <p className="mt-1 truncate text-[11px] text-zinc-500">
                    {item.detectedTrack ? `${item.detectedTrack} · ` : ''}
                    {item.githubUrl || '纯简历诊断'}
                  </p>
                </div>
                <div className="mt-3.5 flex items-center justify-between border-t border-zinc-800/80 pt-3">
                  <button
                    type="button"
                    onClick={() => handleRestoreHistory(item)}
                    className="text-xs text-zinc-300 hover:text-white"
                  >
                    查看诊断
                  </button>
                  {item.latestSession && (
                    <Link
                      href={`/interview/${item.latestSession.id}`}
                      className="rounded-md bg-zinc-800 px-2.5 py-1 text-[11px] text-zinc-200 hover:bg-zinc-700"
                    >
                      继续面试（第 {item.latestSession.roundCount} 轮）
                    </Link>
                  )}
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {analysis && (
        <ResumeExportModal
          open={exportModalOpen}
          onClose={() => setExportModalOpen(false)}
          targetRole={analysis.targetRole}
          baseScore={analysis.overallScore}
          rawResume={effectiveResumeForExport}
          suggestions={analysis.suggestions}
        />
      )}
    </div>
  );
}
