'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import {
  ArrowRight,
  CheckCircle2,
  Clock,
  Cpu,
  FileCheck2,
  FileText,
  FolderGit2,
  GitBranch,
  History,
  Layers,
  Loader2,
  PlayCircle,
  ShieldCheck,
  Sparkles,
  Upload,
} from 'lucide-react';
import { DiffViewer, type SuggestionItem } from '@/components/DiffViewer';
import { ResumeExportModal } from '@/components/ResumeExportModal';
import { ScoreRing } from '@/components/ScoreRing';
import { HeroOrbGraphic } from '@/components/HeroOrbGraphic';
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
  const [activePresetId, setActivePresetId] = useState<string>('');
  const [activeTab, setActiveTab] = useState<'overview' | 'diff' | 'outline'>('overview');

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
      setJdAutoNotice('已保留你手动粘贴的真实岗位 JD（点右上角可切换市场标准 JD）');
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
          setJdAutoNotice('已保留你手动粘贴的真实岗位 JD（点右上角可切换市场标准 JD）');
        } else if (data.inferredJd) {
          setTargetJd(data.inferredJd);
          jdIsManualRef.current = false;
          setJdAutoNotice(
            `已识别方向「${data.detectedTrack || data.inferredRole}」，并自动填充市场标准 JD`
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
      setError('请先上传或粘贴简历内容，再生成目标 JD');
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
        if (ghMatch) {
          setGithubUrl(ghMatch[0]);
        }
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
      setError('请先上传、拖入或粘贴至少 20 字简历内容（也可点上方示例快速体验）');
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
    <div className="space-y-7">
      {/* Full-Window Drag-and-Drop Overlay */}
      {isDraggingFile && (
        <div className="pointer-events-none fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-6 backdrop-blur-md">
          <div className="studio-card flex max-w-md flex-col items-center rounded-3xl border-sky-400/50 px-12 py-12 text-center shadow-[0_0_60px_-10px_rgba(56,189,248,0.45)]">
            <div className="mb-4 flex h-14 w-14 items-center justify-center rounded-2xl border border-sky-400/40 bg-sky-500/20 text-sky-300">
              <Upload className="h-7 w-7" />
            </div>
            <p className="text-lg font-semibold text-white">松开鼠标，立即解析简历</p>
            <p className="mt-2 text-xs text-slate-400">
              支持 .pdf / .txt / .md · 自动识别计算机赛道与市场标准 JD
            </p>
          </div>
        </div>
      )}

      {/* Minimalist Futuristic Hero */}
      <section className="studio-card relative overflow-hidden rounded-3xl px-6 py-7 sm:px-9 sm:py-8">
        <div className="pointer-events-none absolute -right-20 -top-24 h-72 w-72 rounded-full bg-sky-500/12 blur-3xl" />
        <div className="pointer-events-none absolute -bottom-24 left-1/3 h-56 w-72 rounded-full bg-indigo-500/10 blur-3xl" />

        <div className="relative z-10 grid items-center gap-6 lg:grid-cols-12">
          <div className="space-y-4 lg:col-span-8">
            <div className="inline-flex items-center gap-2 rounded-full border border-white/10 bg-white/[0.04] px-3 py-1 font-mono text-[11px] text-sky-300">
              <span className="h-1.5 w-1.5 rounded-full bg-sky-400" />
              MULTI-AGENT · DIGITAL INTERVIEWER · MCP · SCORE-GATED SANDBOX
            </div>

            <h1 className="bg-gradient-to-b from-white via-slate-100 to-slate-400 bg-clip-text text-2xl font-bold tracking-tight text-transparent sm:text-4xl sm:leading-tight">
              改出真正能过初筛的简历，
              <br className="hidden sm:block" />
              立刻由数字人考官验证你能讲透
            </h1>

            <p className="max-w-2xl text-sm leading-relaxed text-slate-400">
              覆盖 Java / C++ / Go / Python 算法 / 前端 / AI 全栈 / 测开全方向。拖入简历即自动对标一线市场 JD，通过 MCP 协议直读 GitHub 源码核验真伪，并由 LangGraph 多智能体与动态 70 分门控驱动全真技术面与代码沙箱。
            </p>

            <div className="flex flex-wrap items-center gap-3 pt-1">
              {[
                { k: '数字人考官', v: '语音口型 + 情绪联动' },
                { k: '紧密协同', v: 'LangGraph 条件分支' },
                { k: '动态门控', v: '项目 ≥70 分解锁算法' },
              ].map((item) => (
                <div
                  key={item.k}
                  className="flex items-center gap-2 rounded-xl border border-white/[0.08] bg-white/[0.03] px-3.5 py-2"
                >
                  <span className="text-xs font-semibold text-white">{item.k}</span>
                  <span className="text-[11px] text-slate-500">{item.v}</span>
                </div>
              ))}
            </div>
          </div>

          <div className="hidden lg:col-span-4 lg:flex lg:justify-end">
            <HeroOrbGraphic compact />
          </div>
        </div>
      </section>

      {/* Main 2-Column Studio Workspace */}
      <div className="grid gap-6 lg:grid-cols-12">
        {/* Left: Input Form */}
        <form
          onSubmit={handleAnalyze}
          className="studio-card space-y-5 rounded-3xl p-5 sm:p-6 lg:col-span-5"
        >
          <div>
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <FileText className="h-4 w-4 text-sky-400" />
                <h2 className="text-sm font-semibold text-white">提交简历、JD 与代码仓</h2>
              </div>
              <span className="font-mono text-[10px] text-slate-500 uppercase">STEP 01</span>
            </div>

            {/* 5-Track Preset Switcher */}
            <div className="mt-3 flex flex-wrap gap-1.5">
              {SAMPLE_TRACKS.map((preset) => (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => handleLoadTrackSample(preset)}
                  className={`rounded-lg border px-2.5 py-1 text-[11px] font-medium transition ${
                    activePresetId === preset.id
                      ? 'border-sky-400/50 bg-sky-500/15 text-sky-200'
                      : 'border-white/[0.08] bg-white/[0.03] text-slate-400 hover:border-white/20 hover:text-slate-200'
                  }`}
                >
                  {preset.label}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-1.5">
            <label className="block text-xs font-medium text-slate-300">
              目标求职岗位 <span className="text-slate-500">（选填）</span>
            </label>
            <input
              type="text"
              value={targetRole}
              onChange={(e) => {
                setTargetRole(e.target.value);
                targetRoleRef.current = e.target.value;
              }}
              className="studio-input w-full rounded-xl px-3.5 py-2.5 text-sm"
              placeholder="如：Java 后端 / C++ 系统 / AI 全栈（留空自动识别）"
            />
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <label className="text-xs font-medium text-slate-300">
                候选人简历 <span className="text-slate-500">（支持拖拽 PDF / TXT / MD）</span>
              </label>
              <label className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-white/10 bg-white/[0.04] px-2.5 py-1 text-[11px] font-medium text-slate-300 transition hover:border-sky-400/40 hover:text-white">
                <Upload className="h-3 w-3 text-sky-400" />
                {uploading ? '解析中...' : '上传文件'}
                <input
                  type="file"
                  accept=".pdf,.txt,.md"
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
              placeholder="将本地 PDF / TXT / MD 简历拖入窗口任意位置自动加载，或在此粘贴文字..."
              className="studio-input w-full rounded-xl p-3.5 text-xs leading-relaxed"
            />
            {uploadedFileName && (
              <div className="flex items-center gap-1.5 text-[11px] text-emerald-300">
                <CheckCircle2 className="h-3.5 w-3.5" />
                已解析：{uploadedFileName}
              </div>
            )}
          </div>

          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center justify-between gap-1.5">
              <label className="text-xs font-medium text-slate-300">
                目标岗位描述 JD <span className="text-slate-500">（选填）</span>
              </label>
              <div className="flex items-center gap-1.5">
                {targetJd.trim().length > 0 && (
                  <button
                    type="button"
                    onClick={handleClearJdForPaste}
                    className="rounded-lg border border-white/10 bg-white/[0.03] px-2 py-0.5 text-[11px] text-slate-400 transition hover:border-white/20 hover:text-slate-200"
                  >
                    清空，贴真实 JD
                  </button>
                )}
                <button
                  type="button"
                  disabled={inferringJd || rawResume.trim().length < 20}
                  onClick={handleInferJd}
                  className="inline-flex items-center gap-1 rounded-lg border border-sky-400/25 bg-sky-500/10 px-2.5 py-0.5 text-[11px] font-medium text-sky-300 transition hover:bg-sky-500/20 disabled:opacity-40"
                >
                  {inferringJd ? (
                    <Loader2 className="h-3 w-3 animate-spin" />
                  ) : (
                    <Sparkles className="h-3 w-3" />
                  )}
                  {inferringJd ? '生成中...' : '生成市场 JD'}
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
              placeholder="直接从 Boss 直聘 / 大厂官网复制目标岗位职责粘贴至此（留空将自动按简历方向生成市场标准 JD）"
              className="studio-input w-full rounded-xl p-3.5 text-xs leading-relaxed"
            />
            {inferringJd && (
              <p className="flex items-center gap-1.5 text-[11px] text-sky-300">
                <Loader2 className="h-3 w-3 animate-spin" />
                正在识别专业赛道并生成市场标准 JD...
              </p>
            )}
            {!inferringJd && jdAutoNotice && (
              <p className="text-[11px] text-slate-400">{jdAutoNotice}</p>
            )}
          </div>

          <div className="space-y-1.5">
            <label className="flex items-center gap-1.5 text-xs font-medium text-slate-300">
              <FolderGit2 className="h-3.5 w-3.5 text-sky-400" />
              公开 GitHub 仓库 <span className="text-slate-500">（MCP 源码核验，选填）</span>
            </label>
            <input
              type="url"
              value={githubUrl}
              onChange={(e) => setGithubUrl(e.target.value)}
              placeholder="https://github.com/owner/repo"
              className="studio-input w-full rounded-xl px-3.5 py-2.5 font-mono text-xs"
            />
          </div>

          {error && (
            <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-3.5 py-2.5 text-xs text-rose-200">
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={analyzing}
            className="studio-btn-primary flex w-full items-center justify-center gap-2 rounded-xl py-3 text-sm font-semibold text-white disabled:opacity-60"
          >
            {analyzing ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                出题官 Agent 诊断 & MCP 源码核验中...
              </>
            ) : (
              <>
                <Sparkles className="h-4 w-4" />
                启动深度诊断与专属考纲生成
              </>
            )}
          </button>
        </form>

        {/* Right: Clean Tabbed Diagnosis Studio */}
        <div className="space-y-5 lg:col-span-7">
          {!analysis ? (
            <div className="studio-card flex h-full min-h-[540px] flex-col items-center justify-center rounded-3xl p-8 text-center">
              <HeroOrbGraphic />
              <h3 className="mt-4 text-base font-semibold text-white">
                等待启动多智能体诊断引擎
              </h3>
              <p className="mt-2 max-w-md text-xs leading-relaxed text-slate-400">
                拖入 PDF 简历或点击左侧 5 大计算机方向示例，立即获得 4 维评分仪表盘、MCP 真实源码核查、红绿对照 STAR 改写与数字人全真模拟面试。
              </p>
              <div className="mt-6 grid w-full max-w-lg grid-cols-3 gap-2.5 text-left">
                {[
                  { icon: ShieldCheck, t: 'MCP 源码核验', d: '核查真伪并挖掘漏写亮点' },
                  { icon: Layers, t: 'STAR 精准改写', d: '附初筛印象与防翻车预警' },
                  { icon: Cpu, t: '数字人考场', d: '语音互动 + 70分门控沙箱' },
                ].map((f) => {
                  const Icon = f.icon;
                  return (
                    <div
                      key={f.t}
                      className="rounded-2xl border border-white/[0.07] bg-white/[0.02] p-3"
                    >
                      <Icon className="mb-1.5 h-4 w-4 text-sky-400" />
                      <div className="text-xs font-semibold text-slate-200">{f.t}</div>
                      <div className="mt-0.5 text-[11px] text-slate-500">{f.d}</div>
                    </div>
                  );
                })}
              </div>
            </div>
          ) : (
            <>
              {/* Top Telemetry Score Card */}
              <div className="studio-card rounded-3xl p-5 sm:p-6">
                <div className="flex flex-wrap items-center justify-between gap-5">
                  <div className="flex items-center gap-5">
                    <ScoreRing
                      score={analysis.overallScore}
                      projectedScore={estimatedScore}
                      size={98}
                      label="初筛分"
                    />
                    <div className="space-y-1.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <h2 className="text-lg font-bold text-white">
                          {analysis.targetRole}
                        </h2>
                        {analysis.detectedTrack && (
                          <span className="rounded-md border border-sky-400/25 bg-sky-500/10 px-2 py-0.5 font-mono text-[11px] font-medium text-sky-300">
                            {analysis.detectedTrack}
                          </span>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center gap-2.5 font-mono text-[11px] text-slate-400">
                        <span className="inline-flex items-center gap-1">
                          <Clock className="h-3 w-3 text-slate-500" />
                          {analysis.latencyMs}ms
                        </span>
                        <span className="text-slate-600">·</span>
                        <span>
                          已采纳 <strong className="text-white">{acceptedCount}</strong>/
                          {analysis.suggestions.length}
                        </span>
                        {analysis.trace && (
                          <>
                            <span className="text-slate-600">·</span>
                            <span
                              className={
                                analysis.trace.status === 'ok'
                                  ? 'text-emerald-400'
                                  : 'text-amber-400'
                              }
                            >
                              {analysis.trace.status === 'ok' ? 'DeepSeek Live' : 'Local Fallback'}
                            </span>
                          </>
                        )}
                      </div>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2.5">
                    <button
                      type="button"
                      onClick={() => setExportModalOpen(true)}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-white/10 bg-white/[0.04] px-3.5 py-2.5 text-xs font-medium text-slate-200 transition hover:border-sky-400/40 hover:bg-white/[0.08] hover:text-white"
                    >
                      <FileCheck2 className="h-3.5 w-3.5 text-sky-400" />
                      预览 / 导出 PDF
                    </button>

                    <button
                      type="button"
                      disabled={startingInterview}
                      onClick={handleStartInterview}
                      className="studio-btn-primary inline-flex items-center gap-1.5 rounded-xl px-4 py-2.5 text-xs font-semibold text-white disabled:opacity-60"
                    >
                      {startingInterview ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <PlayCircle className="h-4 w-4" />
                      )}
                      进入数字人模拟考场
                      <ArrowRight className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>

                {/* Minimalist 4-Dimension Bar Telemetry */}
                {analysis.scoreBreakdown && (
                  <div className="mt-5 grid grid-cols-2 gap-3 border-t border-white/[0.07] pt-5 sm:grid-cols-4">
                    {[
                      { label: 'JD 关键词匹配', val: analysis.scoreBreakdown.jdMatch },
                      { label: '工程架构深度', val: analysis.scoreBreakdown.engineeringDepth },
                      { label: '量化说服力', val: analysis.scoreBreakdown.quantification },
                      { label: '面试可讲清度', val: analysis.scoreBreakdown.interviewDefensibility },
                    ].map((dim) => (
                      <div key={dim.label} className="space-y-1.5">
                        <div className="flex items-center justify-between text-[11px]">
                          <span className="text-slate-400">{dim.label}</span>
                          <span className="font-mono font-semibold text-white tabular-nums">
                            {dim.val}
                          </span>
                        </div>
                        <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/[0.08]">
                          <div
                            className="h-full rounded-full bg-gradient-to-r from-sky-400 to-blue-500 transition-all duration-700"
                            style={{ width: `${Math.min(100, Math.max(0, dim.val))}%` }}
                          />
                        </div>
                      </div>
                    ))}
                  </div>
                )}

                {/* Sleek Segmented View Tabs (Eliminates Endless Text Wall!) */}
                <div className="mt-5 flex items-center gap-1 rounded-xl border border-white/[0.07] bg-black/40 p-1">
                  {[
                    { id: 'overview' as const, label: '总览与源码核验' },
                    { id: 'diff' as const, label: `红绿 STAR 改写 (${analysis.suggestions.length})` },
                    { id: 'outline' as const, label: `专属考纲 (${analysis.outline.length})` },
                  ].map((tab) => (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => setActiveTab(tab.id)}
                      className={`flex-1 rounded-lg py-2 text-xs font-medium transition ${
                        activeTab === tab.id
                          ? 'bg-white/10 text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.12)]'
                          : 'text-slate-400 hover:text-slate-200'
                      }`}
                    >
                      {tab.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* TAB 1: Overview + Keywords + KeepAsIs + MCP Fact Check */}
              {activeTab === 'overview' && (
                <div className="space-y-4">
                  {/* Keywords Matrix */}
                  {((analysis.matchedKeywords && analysis.matchedKeywords.length > 0) ||
                    (analysis.missingKeywords && analysis.missingKeywords.length > 0)) && (
                    <div className="studio-card space-y-3 rounded-2xl p-5">
                      <div className="text-xs font-semibold text-white">市场 JD 关键词对标</div>
                      <div className="flex flex-wrap gap-1.5">
                        {(analysis.matchedKeywords || []).map((kw, i) => (
                          <span
                            key={`m-${i}`}
                            className="rounded-lg border border-emerald-400/20 bg-emerald-500/[0.08] px-2.5 py-1 text-[11px] text-emerald-300"
                          >
                            ✓ {kw}
                          </span>
                        ))}
                        {(analysis.missingKeywords || []).map((kw, i) => (
                          <span
                            key={`x-${i}`}
                            className="rounded-lg border border-amber-400/20 bg-amber-500/[0.07] px-2.5 py-1 text-[11px] text-amber-200"
                          >
                            + 缺 {kw}
                          </span>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Strengths & Gaps in clean 2-col dark cards */}
                  <div className="grid gap-4 sm:grid-cols-2">
                    <div className="studio-card rounded-2xl p-5">
                      <div className="mb-2.5 flex items-center gap-2 text-xs font-semibold text-white">
                        <span className="h-2 w-2 rounded-full bg-emerald-400" />
                        核心竞争亮点
                      </div>
                      <ul className="space-y-2 text-xs leading-relaxed text-slate-300">
                        {analysis.strengths.map((s, i) => (
                          <li key={i} className="flex gap-2">
                            <span className="text-slate-600">—</span>
                            <span>{s}</span>
                          </li>
                        ))}
                      </ul>
                    </div>

                    <div className="studio-card rounded-2xl p-5">
                      <div className="mb-2.5 flex items-center gap-2 text-xs font-semibold text-white">
                        <span className="h-2 w-2 rounded-full bg-amber-400" />
                        主要初筛失分点
                      </div>
                      <ul className="space-y-2 text-xs leading-relaxed text-slate-300">
                        {analysis.gaps.map((g, i) => (
                          <li key={i} className="flex gap-2">
                            <span className="text-slate-600">—</span>
                            <span>{g}</span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  </div>

                  {/* Keep As Is */}
                  {analysis.keepAsIs && analysis.keepAsIs.length > 0 && (
                    <div className="studio-card rounded-2xl p-5">
                      <div className="mb-2 flex items-center gap-2 text-xs font-semibold text-white">
                        <CheckCircle2 className="h-4 w-4 text-sky-400" />
                        建议原样保留（拒绝为了改而改）
                      </div>
                      <ul className="space-y-1.5 text-xs leading-relaxed text-slate-400">
                        {analysis.keepAsIs.map((item, i) => (
                          <li key={i}>• {item}</li>
                        ))}
                      </ul>
                    </div>
                  )}

                  {/* MCP Live GitHub Source Verification */}
                  {analysis.repoSummary && (
                    <div className="studio-card rounded-2xl p-5">
                      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2 text-xs font-semibold text-white">
                          <GitBranch className="h-4 w-4 text-sky-400" />
                          MCP 源码核验：{analysis.repoSummary.repoFullName}
                        </div>
                        <span className="rounded-full border border-sky-400/25 bg-sky-500/10 px-2.5 py-0.5 font-mono text-[10px] text-sky-300">
                          {analysis.repoSummary.source === 'github-mcp-live'
                            ? `LIVE · ${analysis.repoSummary.files.length} FILES`
                            : 'OFFLINE FALLBACK'}
                        </span>
                      </div>

                      {analysis.repoSummary.files.length > 0 && (
                        <div className="mb-3 flex flex-wrap gap-1.5">
                          {analysis.repoSummary.files.map((f) => (
                            <code
                              key={f.path}
                              className="rounded-md border border-white/[0.08] bg-black/40 px-2 py-0.5 font-mono text-[11px] text-sky-300/90"
                            >
                              {f.path}
                            </code>
                          ))}
                        </div>
                      )}

                      {analysis.repoFactCheck && analysis.repoFactCheck.length > 0 && (
                        <div className="mb-3 space-y-2 rounded-xl border border-white/[0.07] bg-white/[0.02] p-3.5 text-xs leading-relaxed text-slate-300">
                          {analysis.repoFactCheck.map((fact, idx) => (
                            <div key={idx}>{fact}</div>
                          ))}
                        </div>
                      )}

                      <div className="space-y-1.5">
                        {analysis.repoSummary.mcpTraces.map((tr, i) => (
                          <div
                            key={i}
                            className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-white/[0.06] bg-black/30 px-3 py-1.5 text-[11px] text-slate-400"
                          >
                            <span>
                              <code className="mr-2 font-mono text-sky-400">{tr.tool}</code>
                              {tr.summary}
                            </span>
                            <span className="font-mono text-slate-500">{tr.durationMs}ms</span>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  <div className="flex justify-end">
                    <button
                      type="button"
                      onClick={() => setActiveTab('diff')}
                      className="inline-flex items-center gap-1.5 text-xs font-semibold text-sky-400 hover:text-sky-300"
                    >
                      查看 {analysis.suggestions.length} 条红绿对照 STAR 改写
                      <ArrowRight className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              )}

              {/* TAB 2: Red/Green STAR Diffs */}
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

              {/* TAB 3: Tailored Outline */}
              {activeTab === 'outline' && (
                <div className="studio-card space-y-3 rounded-2xl p-5">
                  <div className="text-xs font-semibold text-white">
                    出题官 Agent 专属考纲（已关联简历与源码出处）
                  </div>
                  {analysis.outline.map((q, idx) => (
                    <div
                      key={q.id || idx}
                      className="rounded-xl border border-white/[0.07] bg-white/[0.02] p-4 transition hover:border-white/15"
                    >
                      <div className="mb-1.5 flex flex-wrap items-center gap-2 text-[11px]">
                        <span className="rounded-md bg-sky-500/15 px-2 py-0.5 font-mono font-semibold text-sky-300">
                          Q{idx + 1} · {q.category}
                        </span>
                        <span className="font-mono text-slate-500">出处：{q.sourceBasis}</span>
                      </div>
                      <p className="text-xs leading-relaxed font-medium text-slate-100">
                        {q.question}
                      </p>
                      <p className="mt-1.5 text-[11px] text-slate-400">
                        深挖焦点：{q.followUpFocus}
                      </p>
                    </div>
                  ))}
                </div>
              )}
            </>
          )}
        </div>
      </div>

      {/* History Strip */}
      {historyList.length > 0 && (
        <section className="studio-card rounded-3xl p-5 sm:p-6">
          <div className="mb-4 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <History className="h-4 w-4 text-slate-400" />
              <h3 className="text-sm font-semibold text-white">历史诊断与模拟面试档案</h3>
            </div>
            <span className="font-mono text-[11px] text-slate-500">
              {historyList.length} RECORDS
            </span>
          </div>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {historyList.map((item) => (
              <div
                key={item.id}
                className="studio-card-hover flex flex-col justify-between rounded-2xl border border-white/[0.07] bg-white/[0.02] p-4"
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="truncate text-xs font-semibold text-slate-100">
                      {item.targetRole}
                    </span>
                    <span className="shrink-0 rounded-md border border-sky-400/20 bg-sky-500/10 px-2 py-0.5 font-mono text-[11px] font-semibold text-sky-300">
                      {item.overallScore}
                    </span>
                  </div>
                  <p className="mt-1 truncate text-[11px] text-slate-500">
                    {item.detectedTrack ? `${item.detectedTrack} · ` : ''}
                    {item.githubUrl || '纯简历诊断'}
                  </p>
                </div>
                <div className="mt-4 flex items-center justify-between gap-2 border-t border-white/[0.06] pt-3">
                  <button
                    type="button"
                    onClick={() => handleRestoreHistory(item)}
                    className="text-xs font-medium text-sky-400 hover:text-sky-300"
                  >
                    载入诊断
                  </button>
                  {item.latestSession ? (
                    <Link
                      href={`/interview/${item.latestSession.id}`}
                      className="rounded-lg border border-white/10 bg-white/[0.06] px-2.5 py-1 text-[11px] font-medium text-slate-200 transition hover:border-sky-400/40 hover:text-white"
                    >
                      进入考场 · R{item.latestSession.roundCount}
                    </Link>
                  ) : null}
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
