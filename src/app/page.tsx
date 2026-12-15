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
  Loader2,
  PlayCircle,
  ShieldCheck,
  Sparkles,
  Target,
  Upload,
} from 'lucide-react';
import { DiffViewer, type SuggestionItem } from '@/components/DiffViewer';
import { ResumeExportModal } from '@/components/ResumeExportModal';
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

function ScoreRingGauge({ baseScore, upgradedScore }: { baseScore: number; upgradedScore: number }) {
  const displayScore = upgradedScore > baseScore ? upgradedScore : baseScore;
  const radius = 34;
  const circumference = 2 * Math.PI * radius;
  const progress = Math.min(100, Math.max(0, displayScore));
  const strokeDashoffset = circumference - (progress / 100) * circumference;

  const strokeColor =
    displayScore >= 80 ? '#10b981' : displayScore >= 68 ? '#2563eb' : '#f59e0b';

  return (
    <div className="relative flex h-20 w-20 shrink-0 items-center justify-center">
      <svg className="h-20 w-20 -rotate-90" viewBox="0 0 80 80">
        <circle
          cx="40"
          cy="40"
          r={radius}
          fill="none"
          stroke="rgba(15,23,42,0.08)"
          strokeWidth="6.5"
        />
        <circle
          cx="40"
          cy="40"
          r={radius}
          fill="none"
          stroke={strokeColor}
          strokeWidth="6.5"
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={strokeDashoffset}
          className="transition-all duration-700 ease-out"
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center">
        <span className="tabular-nums text-xl font-black tracking-tight text-slate-950 leading-none">
          {displayScore}
        </span>
        {upgradedScore > baseScore ? (
          <span className="mt-0.5 rounded bg-emerald-100 px-1 text-[9px] font-bold text-emerald-700">
            +{upgradedScore - baseScore}
          </span>
        ) : (
          <span className="mt-0.5 text-[9.5px] font-semibold text-slate-400">初筛分</span>
        )}
      </div>
    </div>
  );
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
      setJdAutoNotice('已保留你手动粘贴的真实岗位 JD（如需改用市场通用标准，可点右上角重新生成）');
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
          setJdAutoNotice('已保留你手动粘贴的真实岗位 JD（如需改用市场通用标准，可点右上角重新生成）');
        } else if (data.inferredJd) {
          setTargetJd(data.inferredJd);
          jdIsManualRef.current = false;
          setJdAutoNotice(
            `已自动识别方向「${data.detectedTrack || data.inferredRole}」，并生成一线市场标准 JD（有心仪岗位时可直接清空粘贴招聘网站 JD）`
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
      setError('请先上传或粘贴简历内容，再根据简历自动生成目标 JD');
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
      if (file) {
        void parseResumeFile(file);
      }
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
      setError('请先上传、拖入或粘贴至少 20 字简历内容（也可点上方任意方向示例快速体验）');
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
        if (data.analysis?.jdWasAutoGenerated) {
          if (data.analysis.effectiveJd) setTargetJd(data.analysis.effectiveJd);
          if (!targetRole.trim() && data.analysis.targetRole) {
            setTargetRole(data.analysis.targetRole);
            targetRoleRef.current = data.analysis.targetRole;
          }
          setJdAutoNotice(
            `已自动识别方向「${data.analysis.detectedTrack || data.analysis.targetRole}」，并生成市场标准 JD 完成诊断`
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
    <div className="space-y-6">
      {/* Global Drag-and-Drop Curtain */}
      {isDraggingFile && (
        <div className="pointer-events-none fixed inset-0 z-50 flex items-center justify-center bg-slate-950/65 p-6 backdrop-blur-sm">
          <div className="animate-fade-up flex max-w-md flex-col items-center rounded-3xl border-2 border-dashed border-blue-400 bg-[#0B0F1A]/95 px-10 py-10 text-center text-white shadow-2xl">
            <div className="mb-3 flex h-14 w-14 items-center justify-center rounded-2xl bg-blue-600 text-white shadow-lg">
              <Upload className="h-7 w-7" />
            </div>
            <p className="text-lg font-bold">松开鼠标，立即解析你的简历</p>
            <p className="mt-1.5 text-xs text-slate-300">
              支持 .pdf / .txt / .md 简历文件，自动识别专业方向并生成市场标准 JD
            </p>
          </div>
        </div>
      )}

      {/* Flagship Obsidian Studio Hero Command Banner */}
      <section className="obsidian-grid relative overflow-hidden rounded-3xl border border-slate-800/90 px-6 py-7 text-white shadow-xl sm:px-8">
        <div className="pointer-events-none absolute -top-24 -left-16 h-64 w-64 rounded-full bg-blue-600/20 blur-3xl" />
        <div className="pointer-events-none absolute -right-12 -bottom-24 h-64 w-64 rounded-full bg-emerald-500/15 blur-3xl" />

        <div className="relative z-10 flex flex-col justify-between gap-6 lg:flex-row lg:items-center">
          <div className="max-w-2xl space-y-3">
            <div className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/[0.06] px-3 py-1 text-[11px] font-semibold text-blue-200 backdrop-blur-md">
              <Cpu className="h-3.5 w-3.5 text-blue-400" />
              多智能体协同 · MCP 真实源码核验 · 数字人语音面试官 · 评分门控代码沙箱
            </div>
            <h1 className="text-2xl font-extrabold tracking-tight text-white sm:text-[32px] sm:leading-[1.18]">
              改出真正能过初筛的简历，
              <span className="bg-gradient-to-r from-blue-400 via-cyan-300 to-emerald-300 bg-clip-text text-transparent">
                立刻进数字人考场验证
              </span>
            </h1>
            <p className="text-xs leading-relaxed text-slate-300 sm:text-sm">
              覆盖 <strong className="text-white">Java / C++ / Go / Python 算法 / 前端 / AI 全栈 / 测开 / 嵌入式</strong> 等计算机全方向：直读 GitHub 源码核验真伪，红绿对照 STAR 改写附面试官心理点评，进入考场后由数字人主面官与后台评分官紧密协同，达 70 分门控解锁代码手撕。
            </p>
          </div>

          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4 lg:grid-cols-2 lg:w-[320px]">
            {[
              { k: '数字人面官', v: '语音+表情联动', col: 'text-blue-300' },
              { k: '紧密协同网', v: '5 分支状态图', col: 'text-indigo-300' },
              { k: '评分门控', v: '≥70分锁算法', col: 'text-emerald-300' },
              { k: 'MCP 核验', v: '直读真实源码', col: 'text-amber-300' },
            ].map((item) => (
              <div
                key={item.k}
                className="rounded-2xl border border-white/10 bg-white/[0.04] px-3.5 py-2.5 backdrop-blur-sm"
              >
                <div className={`text-xs font-extrabold tracking-tight ${item.col}`}>{item.k}</div>
                <div className="mt-0.5 text-[10.5px] text-slate-400">{item.v}</div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Main 2-Column Editorial Studio Workspace */}
      <div className="grid gap-6 lg:grid-cols-12">
        {/* Left: Input Studio Card */}
        <form
          onSubmit={handleAnalyze}
          className="studio-card space-y-4 rounded-3xl p-5 sm:p-6 lg:col-span-5"
        >
          <div>
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-slate-950 text-white">
                  <FileText className="h-3.5 w-3.5 text-blue-300" />
                </div>
                <h2 className="text-sm font-extrabold tracking-tight text-slate-950">
                  1. 提交简历、目标 JD 与代码仓
                </h2>
              </div>
              <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-700 shadow-2xs transition hover:border-blue-400 hover:text-blue-700">
                <Upload className="h-3.5 w-3.5 text-blue-600" />
                {uploading ? '解析中...' : '上传 PDF/TXT'}
                <input
                  type="file"
                  accept=".pdf,.txt,.md"
                  onChange={handleFileUpload}
                  className="hidden"
                />
              </label>
            </div>

            {/* 5-Track CS Sample Switcher */}
            <div className="mt-3 rounded-2xl border border-slate-200/70 bg-slate-50/80 p-2.5">
              <div className="mb-1.5 text-[11px] font-semibold text-slate-500">
                一键切换 5 大计算机方向示例体验：
              </div>
              <div className="flex flex-wrap gap-1.5">
                {SAMPLE_TRACKS.map((preset) => (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => handleLoadTrackSample(preset)}
                    className={`rounded-lg px-2.5 py-1 text-[11px] font-semibold transition ${
                      activePresetId === preset.id
                        ? 'bg-slate-950 text-white shadow-xs'
                        : 'border border-slate-200 bg-white text-slate-700 hover:border-slate-400 hover:text-slate-950'
                    }`}
                  >
                    {preset.label}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-bold text-slate-700">
              目标求职岗位（选填）
            </label>
            <input
              type="text"
              value={targetRole}
              onChange={(e) => {
                setTargetRole(e.target.value);
                targetRoleRef.current = e.target.value;
              }}
              className="w-full rounded-xl border border-slate-200 bg-slate-50/60 px-3.5 py-2.5 text-xs font-medium text-slate-900 outline-none transition focus:border-blue-500 focus:bg-white focus:ring-2 focus:ring-blue-500/15"
              placeholder="例如：Java 后端 / C++ 系统 / Python 算法 / 前端（留空自动识别）"
            />
          </div>

          <div>
            <div className="mb-1 flex items-center justify-between">
              <label className="text-xs font-bold text-slate-700">
                候选人简历内容（支持全屏拖入 PDF / TXT / MD）
              </label>
              <span className="tabular-nums text-[10.5px] font-medium text-slate-400">
                {rawResume.length} 字
              </span>
            </div>
            <textarea
              rows={8}
              value={rawResume}
              onChange={(e) => {
                setRawResume(e.target.value);
                setActivePresetId('');
              }}
              placeholder="直接把本地 PDF / TXT / MD 简历拖到网页任意位置即可自动加载并识别方向，或在此粘贴文字、点上方 5 大方向示例体验..."
              className="w-full rounded-xl border border-slate-200 bg-slate-50/60 p-3.5 text-xs leading-relaxed text-slate-800 outline-none transition focus:border-blue-500 focus:bg-white focus:ring-2 focus:ring-blue-500/15"
            />
            {uploadedFileName && (
              <div className="mt-1.5 flex items-center gap-1.5 text-[11px] font-semibold text-emerald-700">
                <CheckCircle2 className="h-3.5 w-3.5" />
                已自动解析加载：{uploadedFileName}
              </div>
            )}
          </div>

          <div>
            <div className="mb-1 flex flex-wrap items-center justify-between gap-1.5">
              <label className="text-xs font-bold text-slate-700">
                目标岗位描述（JD，选填）
              </label>
              <div className="flex items-center gap-1.5">
                {targetJd.trim().length > 0 && (
                  <button
                    type="button"
                    onClick={handleClearJdForPaste}
                    className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2 py-0.5 text-[11px] font-semibold text-slate-600 transition hover:border-slate-300 hover:bg-slate-100 hover:text-slate-950"
                  >
                    清空，贴真实 JD
                  </button>
                )}
                <button
                  type="button"
                  disabled={inferringJd || rawResume.trim().length < 20}
                  onClick={handleInferJd}
                  className="inline-flex items-center gap-1 rounded-lg border border-indigo-200 bg-indigo-50 px-2 py-0.5 text-[11px] font-semibold text-indigo-700 transition hover:bg-indigo-100 disabled:opacity-45"
                >
                  {inferringJd ? (
                    <Loader2 className="h-3 w-3 animate-spin" />
                  ) : (
                    <Sparkles className="h-3 w-3" />
                  )}
                  {inferringJd ? '生成市场 JD...' : '按简历生成市场 JD'}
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
              placeholder="直接从 Boss 直聘 / 牛客 / 大厂官网复制岗位职责与任职要求粘贴到这里（留空则自动按简历生成一线市场标准 JD）"
              className="w-full rounded-xl border border-slate-200 bg-slate-50/60 p-3 text-xs leading-relaxed text-slate-800 outline-none transition focus:border-blue-500 focus:bg-white focus:ring-2 focus:ring-blue-500/15"
            />
            {inferringJd && (
              <p className="mt-1 flex items-center gap-1 text-[11px] font-medium text-blue-600">
                <Loader2 className="h-3 w-3 animate-spin" />
                正在识别你的专业赛道并生成一线市场标准 JD...
              </p>
            )}
            {!inferringJd && jdAutoNotice && (
              <p className="mt-1 text-[11px] font-medium text-indigo-700">✨ {jdAutoNotice}</p>
            )}
          </div>

          <div>
            <label className="mb-1 flex items-center gap-1.5 text-xs font-bold text-slate-700">
              <FolderGit2 className="h-3.5 w-3.5 text-indigo-600" />
              公开 GitHub 仓库链接（MCP 直读源码核验真伪，选填）
            </label>
            <input
              type="url"
              value={githubUrl}
              onChange={(e) => setGithubUrl(e.target.value)}
              placeholder="https://github.com/owner/repo（支持 Java / C++ / Go / Python / TS）"
              className="w-full rounded-xl border border-slate-200 bg-slate-50/60 px-3.5 py-2.5 font-mono text-xs text-slate-800 outline-none transition focus:border-blue-500 focus:bg-white focus:ring-2 focus:ring-blue-500/15"
            />
          </div>

          {error && (
            <div className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-700">
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={analyzing}
            className="flex w-full items-center justify-center gap-2 rounded-2xl bg-slate-950 py-3.5 text-sm font-bold text-white shadow-md transition hover:bg-blue-600 disabled:opacity-60"
          >
            {analyzing ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                资深面试官 Agent 诊断 & MCP 核查源码中...
              </>
            ) : (
              <>
                <Sparkles className="h-4 w-4 text-blue-300" />
                启动专业简历诊断改写 + 生成专属考纲
              </>
            )}
          </button>
        </form>

        {/* Right: Executive Diagnosis Dossier */}
        <div className="space-y-4 lg:col-span-7">
          {!analysis ? (
            <div className="studio-card flex h-full min-h-[520px] flex-col items-center justify-center rounded-3xl border-dashed p-10 text-center">
              <div className="mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-slate-950 text-blue-400 shadow-md">
                <Target className="h-7 w-7" />
              </div>
              <h3 className="text-base font-extrabold tracking-tight text-slate-950">
                等待启动出题官 Agent 与 MCP 源码核验
              </h3>
              <p className="mt-2 max-w-md text-xs leading-relaxed text-slate-500">
                拖入你的 PDF 简历，或点左侧 5 大计算机方向示例一键体验：系统将切换为该方向 10 年大厂技术负责人视角，给出环形初筛评分、市场 JD 词矩阵、拒绝瞎改清单、红绿对照改写与专属考纲，一键进入数字人模拟考场。
              </p>
              <div className="mt-6 grid max-w-lg grid-cols-3 gap-2.5 text-left text-[11px]">
                {[
                  { t: '01 精准对标', d: '识别赛道 + 市场 JD 体检' },
                  { t: '02 源码核查', d: 'MCP 直读 GitHub 挖亮点' },
                  { t: '03 数字人面', d: '达 70 分解锁代码沙箱' },
                ].map((s) => (
                  <div key={s.t} className="rounded-xl border border-slate-200/70 bg-slate-50/80 p-3">
                    <div className="font-bold text-slate-900">{s.t}</div>
                    <div className="mt-0.5 text-slate-500">{s.d}</div>
                  </div>
                ))}
              </div>
            </div>
          ) : (
            <div className="animate-fade-up space-y-4">
              {/* Executive Score & Action Dossier Card */}
              <div className="studio-card rounded-3xl p-5 sm:p-6">
                <div className="flex flex-wrap items-center justify-between gap-4">
                  <div className="flex items-center gap-4">
                    <ScoreRingGauge
                      baseScore={analysis.overallScore}
                      upgradedScore={estimatedScore}
                    />
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <h2 className="text-base font-extrabold tracking-tight text-slate-950">
                          {analysis.targetRole}
                        </h2>
                        {analysis.detectedTrack && (
                          <span className="rounded-lg border border-blue-200 bg-blue-50 px-2 py-0.5 text-[11px] font-bold text-blue-700">
                            {analysis.detectedTrack}
                          </span>
                        )}
                      </div>
                      <div className="mt-1.5 flex flex-wrap items-center gap-2 text-xs text-slate-500">
                        <span className="tabular-nums inline-flex items-center gap-1">
                          <Clock className="h-3.5 w-3.5" />
                          {analysis.latencyMs}ms
                        </span>
                        <span>·</span>
                        <span className="tabular-nums">
                          已采纳 <strong className="text-slate-900">{acceptedCount}/{analysis.suggestions.length}</strong> 条
                        </span>
                        {analysis.trace && (
                          <span
                            className={`rounded-full border px-2 py-0.5 text-[10.5px] font-bold ${
                              analysis.trace.status === 'ok'
                                ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                                : 'border-amber-300 bg-amber-50 text-amber-800'
                            }`}
                          >
                            {analysis.trace.status === 'ok'
                              ? 'DeepSeek 实时诊断'
                              : '本地规则兜底'}
                          </span>
                        )}
                      </div>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setExportModalOpen(true)}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-xs font-bold text-slate-800 shadow-2xs transition hover:border-slate-400 hover:bg-slate-50"
                    >
                      <FileCheck2 className="h-3.5 w-3.5 text-blue-600" />
                      填空 & 导出 PDF
                    </button>

                    <button
                      type="button"
                      disabled={startingInterview}
                      onClick={handleStartInterview}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-slate-950 px-4 py-2.5 text-xs font-bold text-white shadow-sm transition hover:bg-blue-600 disabled:opacity-60"
                    >
                      {startingInterview ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <PlayCircle className="h-4 w-4 text-blue-300" />
                      )}
                      进入数字人模拟考场
                      <ArrowRight className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>

                {/* 4-Dimension Score Breakdown */}
                {analysis.scoreBreakdown && (
                  <div className="mt-5 grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                    {[
                      { label: 'JD 关键词匹配', val: analysis.scoreBreakdown.jdMatch, color: 'bg-blue-600' },
                      { label: '工程架构深度', val: analysis.scoreBreakdown.engineeringDepth, color: 'bg-indigo-600' },
                      { label: '量化说服力', val: analysis.scoreBreakdown.quantification, color: 'bg-amber-500' },
                      { label: '面试可讲清度', val: analysis.scoreBreakdown.interviewDefensibility, color: 'bg-emerald-600' },
                    ].map((dim) => (
                      <div key={dim.label} className="rounded-2xl border border-slate-200/70 bg-slate-50/70 p-3">
                        <div className="flex items-center justify-between text-[11px]">
                          <span className="font-semibold text-slate-600">{dim.label}</span>
                          <span className="tabular-nums text-sm font-black text-slate-950">{dim.val}</span>
                        </div>
                        <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-slate-200/90">
                          <div
                            className={`h-full rounded-full transition-all duration-700 ${dim.color}`}
                            style={{ width: `${Math.min(100, Math.max(0, dim.val))}%` }}
                          />
                        </div>
                      </div>
                    ))}
                  </div>
                )}

                {/* JD Keyword Hit vs Missing Matrix */}
                {((analysis.matchedKeywords && analysis.matchedKeywords.length > 0) ||
                  (analysis.missingKeywords && analysis.missingKeywords.length > 0)) && (
                  <div className="mt-3.5 rounded-2xl border border-slate-200/70 bg-slate-50/70 p-3.5 text-xs">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="font-bold text-emerald-700">已命中市场 JD：</span>
                      {(analysis.matchedKeywords || []).map((kw, i) => (
                        <span
                          key={`m-${i}`}
                          className="rounded-lg border border-emerald-200/80 bg-emerald-50 px-2 py-0.5 text-[11px] font-semibold text-emerald-800"
                        >
                          ✓ {kw}
                        </span>
                      ))}
                    </div>
                    {analysis.missingKeywords && analysis.missingKeywords.length > 0 && (
                      <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
                        <span className="font-bold text-amber-700">市场要求待补强：</span>
                        {analysis.missingKeywords.map((kw, i) => (
                          <span
                            key={`x-${i}`}
                            className="rounded-lg border border-amber-200/80 bg-amber-50 px-2 py-0.5 text-[11px] font-semibold text-amber-900"
                          >
                            + {kw}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                )}

                {/* Keep As Is */}
                {analysis.keepAsIs && analysis.keepAsIs.length > 0 && (
                  <div className="mt-3.5 rounded-2xl border border-blue-200/70 bg-blue-50/50 p-3.5 text-xs">
                    <div className="mb-1 font-bold text-blue-950">
                      ✅ 建议原样保留（拒绝为了改而改）
                    </div>
                    <ul className="space-y-1 text-blue-950/85">
                      {analysis.keepAsIs.map((item, i) => (
                        <li key={i}>• {item}</li>
                      ))}
                    </ul>
                  </div>
                )}

                {/* Strengths & Gaps */}
                <div className="mt-3.5 grid gap-3 sm:grid-cols-2">
                  <div className="rounded-2xl border border-emerald-200/60 bg-emerald-50/55 p-3.5">
                    <div className="mb-1 text-xs font-bold text-emerald-900">核心竞争亮点</div>
                    <ul className="space-y-1 text-xs leading-relaxed text-emerald-950/85">
                      {analysis.strengths.map((s, i) => (
                        <li key={i}>• {s}</li>
                      ))}
                    </ul>
                  </div>
                  <div className="rounded-2xl border border-amber-200/60 bg-amber-50/55 p-3.5">
                    <div className="mb-1 text-xs font-bold text-amber-900">主要初筛失分点</div>
                    <ul className="space-y-1 text-xs leading-relaxed text-amber-950/85">
                      {analysis.gaps.map((g, i) => (
                        <li key={i}>• {g}</li>
                      ))}
                    </ul>
                  </div>
                </div>
              </div>

              {/* Obsidian MCP Source Code Fact-Check Terminal Card */}
              {analysis.repoSummary && (
                <div className="obsidian-grid rounded-3xl border border-slate-800 p-5 text-white shadow-md">
                  <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2 text-xs font-bold text-white">
                      <GitBranch className="h-4 w-4 text-blue-400" />
                      MCP 源码探索与简历核验 · {analysis.repoSummary.repoFullName}
                      {analysis.repoSummary.languages && analysis.repoSummary.languages.length > 0 && (
                        <span className="rounded-md bg-white/10 px-2 py-0.5 font-mono text-[10px] text-blue-200">
                          {analysis.repoSummary.languages.join(' / ')}
                        </span>
                      )}
                    </div>
                    <span className="rounded-full border border-emerald-400/35 bg-emerald-500/15 px-2.5 py-0.5 text-[10.5px] font-bold text-emerald-200">
                      {analysis.repoSummary.source === 'github-mcp-live'
                        ? `GitHub MCP 实连成功 · 已读 ${analysis.repoSummary.files.length} 个源码`
                        : 'MCP 离线降级'}
                    </span>
                  </div>

                  {analysis.repoSummary.files.length > 0 && (
                    <div className="mb-3 flex flex-wrap items-center gap-1.5 text-[11px]">
                      <span className="font-semibold text-slate-400">已读源码：</span>
                      {analysis.repoSummary.files.map((f) => (
                        <code
                          key={f.path}
                          className="rounded-md border border-white/10 bg-white/[0.06] px-2 py-0.5 font-mono text-[10.5px] text-cyan-200"
                        >
                          {f.path}
                        </code>
                      ))}
                    </div>
                  )}

                  {analysis.repoFactCheck && analysis.repoFactCheck.length > 0 && (
                    <div className="mb-3 rounded-2xl border border-emerald-400/25 bg-emerald-500/[0.08] p-3.5 text-xs">
                      <div className="mb-1.5 flex items-center gap-1.5 font-bold text-emerald-200">
                        <ShieldCheck className="h-4 w-4 text-emerald-400" />
                        源码与简历一致性核查 & 遗漏工程亮点挖掘
                      </div>
                      <ul className="space-y-1.5 text-[11.5px] leading-relaxed text-slate-200">
                        {analysis.repoFactCheck.map((fact, idx) => (
                          <li key={idx}>• {fact}</li>
                        ))}
                      </ul>
                    </div>
                  )}

                  <div className="space-y-1.5">
                    {analysis.repoSummary.mcpTraces.map((tr, i) => (
                      <div
                        key={i}
                        className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-white/10 bg-white/[0.04] px-3 py-1.5 text-[11px] text-slate-300"
                      >
                        <span>
                          <code className="mr-2 font-mono font-bold text-blue-300">{tr.tool}</code>
                          {tr.summary}
                        </span>
                        <span className="tabular-nums font-mono text-slate-500">{tr.durationMs}ms</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Red/Green Diff Cards */}
              <div className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2 px-1">
                  <h3 className="text-sm font-extrabold tracking-tight text-slate-950">
                    2. 逐条红绿对照 STAR 改写（勾选采纳后自动带入数字人考场）
                  </h3>
                  <button
                    type="button"
                    onClick={() => setExportModalOpen(true)}
                    className="text-xs font-bold text-blue-600 hover:underline"
                  >
                    打开新版简历导出器 →
                  </button>
                </div>
                {analysis.suggestions.map((sug) => (
                  <DiffViewer
                    key={sug.id}
                    suggestion={sug}
                    onToggleAccept={handleToggleAccept}
                  />
                ))}
              </div>

              {/* Tailored 5-Question Interview Blueprint */}
              <div className="studio-card rounded-3xl p-5 sm:p-6">
                <h3 className="mb-3.5 text-sm font-extrabold tracking-tight text-slate-950">
                  3. 出题官生成的本场专属面试考纲（已关联简历与源码出处）
                </h3>
                <div className="space-y-2.5">
                  {analysis.outline.map((q, idx) => (
                    <div
                      key={q.id || idx}
                      className="rounded-2xl border border-slate-200/75 bg-slate-50/70 p-3.5 transition hover:border-slate-300 hover:bg-white"
                    >
                      <div className="mb-1.5 flex flex-wrap items-center gap-2 text-[11px]">
                        <span className="rounded-lg bg-slate-950 px-2 py-0.5 font-mono font-bold text-blue-300">
                          Q{idx + 1} · {q.category}
                        </span>
                        <span className="rounded-lg border border-indigo-200/80 bg-indigo-50/70 px-2 py-0.5 font-semibold text-indigo-800">
                          出处：{q.sourceBasis}
                        </span>
                      </div>
                      <p className="text-xs font-bold leading-relaxed text-slate-950">{q.question}</p>
                      <p className="mt-1 text-[11px] text-slate-500">
                        深挖考点：{q.followUpFocus}
                      </p>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Recent History */}
      {historyList.length > 0 && (
        <section className="studio-card rounded-3xl p-5 sm:p-6">
          <div className="mb-3.5 flex items-center gap-2">
            <History className="h-4 w-4 text-slate-600" />
            <h3 className="text-sm font-extrabold tracking-tight text-slate-950">
              我的历史诊断与模拟面试档案
            </h3>
          </div>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {historyList.map((item) => (
              <div
                key={item.id}
                className="flex flex-col justify-between rounded-2xl border border-slate-200/80 bg-white/90 p-4 transition hover:border-blue-300 hover:shadow-sm"
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="truncate text-xs font-extrabold text-slate-950">
                      {item.targetRole}
                    </span>
                    <span className="tabular-nums shrink-0 rounded-full bg-slate-950 px-2.5 py-0.5 text-[11px] font-bold text-blue-300">
                      {item.overallScore} 分
                    </span>
                  </div>
                  <p className="mt-1 truncate text-[11px] text-slate-500">
                    {item.detectedTrack ? `${item.detectedTrack} · ` : ''}
                    {item.githubUrl || '纯简历诊断模式'}
                  </p>
                </div>
                <div className="mt-3.5 flex items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => handleRestoreHistory(item)}
                    className="text-xs font-bold text-blue-600 hover:underline"
                  >
                    查看诊断与导出
                  </button>
                  {item.latestSession ? (
                    <Link
                      href={`/interview/${item.latestSession.id}`}
                      className="inline-flex items-center gap-1 rounded-xl bg-slate-950 px-3 py-1 text-[11px] font-bold text-white transition hover:bg-blue-600"
                    >
                      继续面试（第 {item.latestSession.roundCount} 轮）
                    </Link>
                  ) : null}
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Resume Export Modal */}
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
