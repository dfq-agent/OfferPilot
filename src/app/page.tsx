'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import {
  ArrowRight,
  CheckCircle2,
  Clock,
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

    // 若用户已经手动贴好了真实岗位 JD 且也填好了目标岗位，完全尊重用户输入，不发多余请求覆盖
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
      // 静默忽略，用户仍可手动填写或点击重新生成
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
        // 若简历中自带公开 GitHub 仓库链接，自动提取填充
        const ghMatch = text.match(/https?:\/\/github\.com\/[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+/i);
        if (ghMatch) {
          setGithubUrl(ghMatch[0]);
        }
        // 零点击：上传/拖入简历后自动识别真实赛道并生成市场标准 JD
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
      {/* 全屏文件拖拽高亮蒙层：把 PDF/TXT/MD 拖到网页任意位置松手即可自动解析 */}
      {isDraggingFile && (
        <div className="pointer-events-none fixed inset-0 z-50 flex items-center justify-center bg-blue-950/55 p-6 backdrop-blur-xs">
          <div className="flex max-w-md flex-col items-center rounded-3xl border-2 border-dashed border-blue-300 bg-white/95 px-10 py-10 text-center shadow-2xl">
            <div className="mb-3 flex h-14 w-14 items-center justify-center rounded-2xl bg-blue-600 text-white shadow-md">
              <Upload className="h-7 w-7" />
            </div>
            <p className="text-lg font-bold text-slate-900">松开鼠标，立即解析你的简历</p>
            <p className="mt-1.5 text-xs text-slate-500">
              支持直接拖入 .pdf / .txt / .md 简历文件，自动识别方向、填充目标岗位与市场标准 JD
            </p>
          </div>
        </div>
      )}

      {/* Hero Banner */}
      <section className="relative overflow-hidden rounded-2xl border border-slate-200 bg-gradient-to-br from-slate-950 via-slate-900 to-blue-950 p-6 text-white shadow-md sm:p-8">
        <div className="relative z-10 flex flex-col justify-between gap-5 lg:flex-row lg:items-center">
          <div className="max-w-2xl space-y-2.5">
            <div className="inline-flex items-center gap-1.5 rounded-full border border-blue-400/30 bg-blue-500/15 px-3 py-1 text-xs font-medium text-blue-200">
              <Sparkles className="h-3.5 w-3.5" />
              全计算机方向适配 · MCP 源码核验 · LangGraph 四角色协同模拟面
            </div>
            <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">
              改出真正能过初筛的简历，立刻进考场验证你能讲透
            </h1>
            <p className="text-sm leading-relaxed text-slate-300">
              全面覆盖 <strong className="text-white">Java / C++ / Go / Python 算法 / 前端 / AI 全栈 / 测试开发 / 嵌入式</strong> 等计算机全方向：拖入简历自动对标一线市场真实 JD，拒绝为了改而改；附带面试官初筛心理对照、改完防翻车预警、一键填空导出 A4 PDF 与全真模拟技术面。
            </p>
          </div>

          <div className="grid grid-cols-3 gap-2.5 text-center text-xs sm:w-auto">
            <div className="rounded-xl border border-white/10 bg-white/5 px-3.5 py-3">
              <div className="text-lg font-bold text-blue-300">全方向</div>
              <div className="mt-0.5 text-[11px] text-slate-300">多赛道大厂标准</div>
            </div>
            <div className="rounded-xl border border-white/10 bg-white/5 px-3.5 py-3">
              <div className="text-lg font-bold text-teal-300">MCP 核验</div>
              <div className="mt-0.5 text-[11px] text-slate-300">直读真实源码</div>
            </div>
            <div className="rounded-xl border border-white/10 bg-white/5 px-3.5 py-3">
              <div className="text-lg font-bold text-amber-300">闭环验证</div>
              <div className="mt-0.5 text-[11px] text-slate-300">改完即面+手撕</div>
            </div>
          </div>
        </div>
      </section>

      {/* Main 2-Column Workspace */}
      <div className="grid gap-6 lg:grid-cols-12">
        {/* Left: Input Form */}
        <form
          onSubmit={handleAnalyze}
          className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs lg:col-span-5"
        >
          <div>
            <div className="flex items-center gap-2">
              <FileText className="h-4 w-4 text-blue-600" />
              <h2 className="text-base font-bold text-slate-900">1. 提交简历、JD 与代码仓</h2>
            </div>

            {/* 5-Track CS Sample Switcher */}
            <div className="mt-2.5 rounded-xl border border-slate-100 bg-slate-50/90 p-2.5">
              <div className="mb-1.5 text-[11px] font-semibold text-slate-500">
                快速体验不同计算机方向示例简历：
              </div>
              <div className="flex flex-wrap gap-1.5">
                {SAMPLE_TRACKS.map((preset) => (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => handleLoadTrackSample(preset)}
                    className={`rounded-lg px-2.5 py-1 text-[11px] font-semibold transition ${
                      activePresetId === preset.id
                        ? 'bg-blue-600 text-white shadow-2xs'
                        : 'border border-slate-200 bg-white text-slate-700 hover:border-blue-300 hover:text-blue-700'
                    }`}
                  >
                    {preset.label}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">
              目标求职岗位（选填）
            </label>
            <input
              type="text"
              value={targetRole}
              onChange={(e) => {
                setTargetRole(e.target.value);
                targetRoleRef.current = e.target.value;
              }}
              className="w-full rounded-xl border border-slate-200 bg-slate-50/70 px-3 py-2 text-sm outline-none focus:border-blue-500 focus:bg-white"
              placeholder="例如：Java 后端 / C++ 系统 / Python 算法 / 前端（留空自动识别）"
            />
          </div>

          <div>
            <div className="mb-1 flex items-center justify-between">
              <label className="text-xs font-semibold text-slate-700">
                候选人简历内容（拖入或上传 PDF / TXT / MD，或直接粘贴）
              </label>
              <label className="inline-flex cursor-pointer items-center gap-1 rounded-md bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-700 hover:bg-slate-200">
                <Upload className="h-3 w-3" />
                {uploading ? '解析中...' : '上传简历文件'}
                <input
                  type="file"
                  accept=".pdf,.txt,.md"
                  onChange={handleFileUpload}
                  className="hidden"
                />
              </label>
            </div>
            <textarea
              rows={9}
              value={rawResume}
              onChange={(e) => {
                setRawResume(e.target.value);
                setActivePresetId('');
              }}
              placeholder="直接把本地 PDF / TXT / MD 简历文件拖到网页任意位置即可自动加载并识别方向，或在此粘贴文字、点上方 5 大方向示例快速体验..."
              className="w-full rounded-xl border border-slate-200 bg-slate-50/70 p-3 text-xs leading-relaxed outline-none focus:border-blue-500 focus:bg-white"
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
              <label className="text-xs font-semibold text-slate-700">
                目标岗位描述（JD，选填）
              </label>
              <div className="flex items-center gap-1.5">
                {targetJd.trim().length > 0 && (
                  <button
                    type="button"
                    onClick={handleClearJdForPaste}
                    className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2 py-0.5 text-[11px] font-medium text-slate-600 transition hover:border-slate-300 hover:bg-slate-100 hover:text-slate-900"
                  >
                    清空，贴真实 JD
                  </button>
                )}
                <button
                  type="button"
                  disabled={inferringJd || rawResume.trim().length < 20}
                  onClick={handleInferJd}
                  className="inline-flex items-center gap-1 rounded-md border border-indigo-200 bg-indigo-50 px-2 py-0.5 text-[11px] font-medium text-indigo-700 transition hover:bg-indigo-100 disabled:opacity-45"
                >
                  {inferringJd ? (
                    <Loader2 className="h-3 w-3 animate-spin" />
                  ) : (
                    <Sparkles className="h-3 w-3" />
                  )}
                  {inferringJd ? '生成市场标准 JD 中...' : '按简历生成市场 JD'}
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
              placeholder="直接从 Boss 直聘 / 牛客 / 大厂官网复制目标岗位职责与任职要求粘贴到这里（留空则自动按你的简历方向生成市场标准 JD）"
              className="w-full rounded-xl border border-slate-200 bg-slate-50/70 p-3 text-xs leading-relaxed outline-none focus:border-blue-500 focus:bg-white"
            />
            {inferringJd && (
              <p className="mt-1 flex items-center gap-1 text-[11px] font-medium text-blue-600">
                <Loader2 className="h-3 w-3 animate-spin" />
                正在识别你的专业赛道并生成真实市场标准 JD...
              </p>
            )}
            {!inferringJd && jdAutoNotice && (
              <p className="mt-1 text-[11px] font-medium text-indigo-700">
                ✨ {jdAutoNotice}
              </p>
            )}
          </div>

          <div>
            <label className="mb-1 flex items-center gap-1.5 text-xs font-semibold text-slate-700">
              <FolderGit2 className="h-3.5 w-3.5 text-indigo-600" />
              公开 GitHub 仓库链接（MCP 读取源码做简历真实性核验，选填）
            </label>
            <input
              type="url"
              value={githubUrl}
              onChange={(e) => setGithubUrl(e.target.value)}
              placeholder="https://github.com/owner/repo（支持 Java / C++ / Go / Python / TS 等仓库）"
              className="w-full rounded-xl border border-slate-200 bg-slate-50/70 px-3 py-2 text-xs outline-none focus:border-blue-500 focus:bg-white"
            />
          </div>

          {error && (
            <div className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={analyzing}
            className="flex w-full items-center justify-center gap-2 rounded-xl bg-blue-600 py-3 text-sm font-semibold text-white shadow-sm transition hover:bg-blue-700 disabled:opacity-60"
          >
            {analyzing ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                资深面试官 Agent 深度诊断 & MCP 核查源码中...
              </>
            ) : (
              <>
                <Sparkles className="h-4 w-4" />
                启动专业简历诊断改写 + 生成专属考纲
              </>
            )}
          </button>
        </form>

        {/* Right: Diagnosis, Diff & Outline Output */}
        <div className="space-y-4 lg:col-span-7">
          {!analysis ? (
            <div className="flex h-full min-h-[480px] flex-col items-center justify-center rounded-2xl border border-dashed border-slate-300 bg-white/75 p-8 text-center">
              <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-blue-50 text-blue-600">
                <Target className="h-6 w-6" />
              </div>
              <h3 className="text-base font-bold text-slate-900">
                等待启动专业简历诊断与出题官 Agent
              </h3>
              <p className="mt-1.5 max-w-md text-xs leading-relaxed text-slate-500">
                把你的 PDF 简历直接拖进页面，或点左侧 5 大计算机方向示例一键体验：系统将自动匹配该方向 10 年资深技术负责人视角，给出 4 维透明评分、JD 词矩阵、拒绝瞎改清单、红绿对照 STAR 改写与 5 道专属深挖考纲。
              </p>
            </div>
          ) : (
            <>
              {/* Score + Action Banner */}
              <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs">
                <div className="flex flex-wrap items-center justify-between gap-4">
                  <div className="flex items-center gap-4">
                    <div className="flex h-16 min-w-[68px] flex-col items-center justify-center rounded-2xl bg-gradient-to-br from-blue-600 to-indigo-700 px-2.5 text-white shadow-sm">
                      <div className="flex items-baseline gap-1 leading-none">
                        <span className="text-2xl font-extrabold">{analysis.overallScore}</span>
                        {estimatedScore > analysis.overallScore && (
                          <span className="text-xs font-bold text-emerald-300">
                            →{estimatedScore}
                          </span>
                        )}
                      </div>
                      <span className="mt-1 text-[10px] text-blue-100">
                        {estimatedScore > analysis.overallScore ? '采纳预估分' : '当前初筛分'}
                      </span>
                    </div>
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <h2 className="text-base font-bold text-slate-900">
                          {analysis.targetRole}
                        </h2>
                        {analysis.detectedTrack && (
                          <span className="rounded-md border border-blue-200 bg-blue-50 px-2 py-0.5 text-[11px] font-semibold text-blue-700">
                            赛道：{analysis.detectedTrack}
                          </span>
                        )}
                      </div>
                      <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-slate-500">
                        <span className="inline-flex items-center gap-1">
                          <Clock className="h-3.5 w-3.5" />
                          耗时 {analysis.latencyMs}ms
                        </span>
                        <span>·</span>
                        <span>
                          已采纳 <strong className="text-slate-800">{acceptedCount}/{analysis.suggestions.length}</strong> 条改写
                        </span>
                        {analysis.trace && (
                          <span
                            className={`rounded-full border px-2 py-0.5 text-[11px] font-semibold ${
                              analysis.trace.status === 'ok'
                                ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                                : 'border-amber-300 bg-amber-50 text-amber-800'
                            }`}
                          >
                            {analysis.trace.status === 'ok'
                              ? 'DeepSeek 实时诊断'
                              : '本地规则兜底（请检查模型连接）'}
                          </span>
                        )}
                      </div>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setExportModalOpen(true)}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-800 shadow-2xs transition hover:border-blue-300 hover:bg-blue-50/40"
                    >
                      <FileCheck2 className="h-3.5 w-3.5 text-blue-600" />
                      预览 / 填空 & 导出新版简历 (PDF/MD)
                    </button>

                    <button
                      type="button"
                      disabled={startingInterview}
                      onClick={handleStartInterview}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-blue-600 to-indigo-600 px-4 py-2 text-xs font-bold text-white shadow-sm transition hover:from-blue-700 hover:to-indigo-700 disabled:opacity-60"
                    >
                      {startingInterview ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <PlayCircle className="h-4 w-4" />
                      )}
                      带着新简历开始模拟面
                      <ArrowRight className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>

                {/* 4-Dimension Transparent Score Breakdown */}
                {analysis.scoreBreakdown && (
                  <div className="mt-4 grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                    {[
                      { label: 'JD 关键词匹配', val: analysis.scoreBreakdown.jdMatch, color: 'bg-blue-600' },
                      { label: '工程架构深度', val: analysis.scoreBreakdown.engineeringDepth, color: 'bg-indigo-600' },
                      { label: '量化结果说服力', val: analysis.scoreBreakdown.quantification, color: 'bg-amber-500' },
                      { label: '面试可讲清度', val: analysis.scoreBreakdown.interviewDefensibility, color: 'bg-teal-600' },
                    ].map((dim) => (
                      <div key={dim.label} className="rounded-xl border border-slate-100 bg-slate-50 p-2.5">
                        <div className="flex items-center justify-between text-[11px]">
                          <span className="font-medium text-slate-600">{dim.label}</span>
                          <span className="font-bold text-slate-900">{dim.val}</span>
                        </div>
                        <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-slate-200">
                          <div
                            className={`h-full rounded-full ${dim.color}`}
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
                  <div className="mt-3 rounded-xl border border-slate-200/80 bg-slate-50/70 p-3 text-xs">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="font-bold text-emerald-700">已命中市场 JD 词：</span>
                      {(analysis.matchedKeywords || []).map((kw, i) => (
                        <span
                          key={`m-${i}`}
                          className="rounded-md bg-emerald-100/80 px-2 py-0.5 text-[11px] font-medium text-emerald-800"
                        >
                          ✓ {kw}
                        </span>
                      ))}
                    </div>
                    {analysis.missingKeywords && analysis.missingKeywords.length > 0 && (
                      <div className="mt-2 flex flex-wrap items-center gap-1.5">
                        <span className="font-bold text-amber-700">市场要求待补强：</span>
                        {analysis.missingKeywords.map((kw, i) => (
                          <span
                            key={`x-${i}`}
                            className="rounded-md bg-amber-100/80 px-2 py-0.5 text-[11px] font-medium text-amber-900"
                          >
                            + {kw}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                )}

                {/* Keep As Is (Refuse to rewrite already-strong parts) */}
                {analysis.keepAsIs && analysis.keepAsIs.length > 0 && (
                  <div className="mt-3 rounded-xl border border-blue-200/80 bg-blue-50/50 p-3 text-xs">
                    <div className="mb-1 font-bold text-blue-900">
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
                <div className="mt-4 grid gap-3 sm:grid-cols-2">
                  <div className="rounded-xl bg-emerald-50/70 p-3">
                    <div className="mb-1 text-xs font-bold text-emerald-800">核心竞争亮点</div>
                    <ul className="space-y-1 text-xs text-emerald-950/85">
                      {analysis.strengths.map((s, i) => (
                        <li key={i}>• {s}</li>
                      ))}
                    </ul>
                  </div>
                  <div className="rounded-xl bg-amber-50/70 p-3">
                    <div className="mb-1 text-xs font-bold text-amber-800">主要初筛失分点</div>
                    <ul className="space-y-1 text-xs text-amber-950/85">
                      {analysis.gaps.map((g, i) => (
                        <li key={i}>• {g}</li>
                      ))}
                    </ul>
                  </div>
                </div>
              </div>

              {/* MCP Trace & Real Source Fact-Check Card */}
              {analysis.repoSummary && (
                <div className="rounded-2xl border border-indigo-200 bg-indigo-50/40 p-4">
                  <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2 text-xs font-bold text-indigo-900">
                      <GitBranch className="h-4 w-4 text-indigo-600" />
                      MCP 源码探索与简历核验：{analysis.repoSummary.repoFullName}
                      {analysis.repoSummary.languages && analysis.repoSummary.languages.length > 0 && (
                        <span className="rounded bg-indigo-100 px-1.5 py-0.5 text-[10px] font-semibold text-indigo-700">
                          {analysis.repoSummary.languages.join(' / ')}
                        </span>
                      )}
                    </div>
                    <span className="rounded-full bg-white px-2.5 py-0.5 text-[11px] font-semibold text-indigo-700 ring-1 ring-indigo-200">
                      {analysis.repoSummary.source === 'github-mcp-live'
                        ? `GitHub MCP 实连成功 · 已读 ${analysis.repoSummary.files.length} 个关键源码`
                        : 'MCP 离线降级'}
                    </span>
                  </div>

                  {analysis.repoSummary.files.length > 0 && (
                    <div className="mb-2.5 flex flex-wrap items-center gap-1.5 text-[11px]">
                      <span className="font-semibold text-slate-600">已核查文件：</span>
                      {analysis.repoSummary.files.map((f) => (
                        <code
                          key={f.path}
                          className="rounded bg-white px-2 py-0.5 font-mono text-[11px] text-indigo-700 ring-1 ring-indigo-100"
                        >
                          {f.path}
                        </code>
                      ))}
                    </div>
                  )}

                  {analysis.repoFactCheck && analysis.repoFactCheck.length > 0 && (
                    <div className="mb-2.5 rounded-xl border border-emerald-200 bg-white/95 p-3 text-xs">
                      <div className="mb-1 flex items-center gap-1.5 font-bold text-emerald-800">
                        <ShieldCheck className="h-4 w-4 text-emerald-600" />
                        源码与简历一致性核查 & 遗漏亮点挖掘（真实代码背书）
                      </div>
                      <ul className="space-y-1 text-slate-700">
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
                        className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-white/90 px-3 py-1.5 text-[11px] text-slate-700 ring-1 ring-indigo-100"
                      >
                        <span>
                          <code className="mr-1.5 font-semibold text-indigo-700">
                            {tr.tool}
                          </code>
                          {tr.summary}
                        </span>
                        <span className="text-slate-400">{tr.durationMs}ms</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Red/Green Diff Cards */}
              <div className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="text-sm font-bold text-slate-900">
                    2. 逐条简历红绿对照改写（点击「采纳」后可一键预览/导出新版简历并同步入面试场）
                  </h3>
                  <button
                    type="button"
                    onClick={() => setExportModalOpen(true)}
                    className="text-xs font-semibold text-blue-600 hover:underline"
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

              {/* Tailored 5-Question Outline */}
              <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs">
                <h3 className="mb-3 text-sm font-bold text-slate-900">
                  3. 出题官生成的本场专属考纲（已关联简历与源码出处）
                </h3>
                <div className="space-y-2.5">
                  {analysis.outline.map((q, idx) => (
                    <div
                      key={q.id || idx}
                      className="rounded-xl border border-slate-100 bg-slate-50/80 p-3"
                    >
                      <div className="mb-1 flex flex-wrap items-center gap-2 text-[11px]">
                        <span className="rounded bg-blue-600 px-1.5 py-0.5 font-bold text-white">
                          Q{idx + 1} · {q.category}
                        </span>
                        <span className="rounded bg-white px-2 py-0.5 font-medium text-indigo-700 ring-1 ring-slate-200">
                          出处：{q.sourceBasis}
                        </span>
                      </div>
                      <p className="text-xs font-semibold text-slate-900">{q.question}</p>
                      <p className="mt-1 text-[11px] text-slate-500">
                        深挖考点：{q.followUpFocus}
                      </p>
                    </div>
                  ))}
                </div>
              </div>
            </>
          )}
        </div>
      </div>

      {/* Recent History */}
      {historyList.length > 0 && (
        <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs">
          <div className="mb-3 flex items-center gap-2">
            <History className="h-4 w-4 text-slate-600" />
            <h3 className="text-sm font-bold text-slate-900">我的历史诊断与模拟面试记录</h3>
          </div>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {historyList.map((item) => (
              <div
                key={item.id}
                className="flex flex-col justify-between rounded-xl border border-slate-200/80 bg-slate-50/50 p-3.5 transition hover:border-blue-300"
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="truncate text-xs font-bold text-slate-900">
                      {item.targetRole}
                    </span>
                    <span className="shrink-0 rounded-full bg-blue-50 px-2 py-0.5 text-[11px] font-bold text-blue-700">
                      {item.overallScore} 分
                    </span>
                  </div>
                  <p className="mt-1 truncate text-[11px] text-slate-500">
                    {item.detectedTrack ? `${item.detectedTrack} · ` : ''}
                    {item.githubUrl || '纯简历诊断模式'}
                  </p>
                </div>
                <div className="mt-3 flex items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => handleRestoreHistory(item)}
                    className="text-xs font-semibold text-blue-600 hover:underline"
                  >
                    查看诊断与导出
                  </button>
                  {item.latestSession ? (
                    <Link
                      href={`/interview/${item.latestSession.id}`}
                      className="inline-flex items-center gap-1 rounded-lg bg-slate-900 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-slate-800"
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

      {/* Resume Preview / Placeholder Filler / PDF & Markdown Export Modal */}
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
