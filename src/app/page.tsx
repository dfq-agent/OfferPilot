'use client';

import React, { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import {
  ArrowRight,
  CheckCircle2,
  Clock,
  Copy,
  FileText,
  FolderGit2,
  GitBranch,
  History,
  Loader2,
  PlayCircle,
  Sparkles,
  Target,
  Upload,
  Wand2,
} from 'lucide-react';
import { DiffViewer, type SuggestionItem } from '@/components/DiffViewer';
import { SAMPLE_JD, SAMPLE_RESUME } from '@/data/sample-resume';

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
  const [jdAutoNotice, setJdAutoNotice] = useState(false);
  const [inferringJd, setInferringJd] = useState(false);
  const [githubUrl, setGithubUrl] = useState('');
  const [uploading, setUploading] = useState(false);
  const [uploadedFileName, setUploadedFileName] = useState('');
  const [isDraggingFile, setIsDraggingFile] = useState(false);
  const [analyzing, setAnalyzing] = useState(false);
  const [startingInterview, setStartingInterview] = useState(false);
  const [error, setError] = useState('');
  const [analysis, setAnalysis] = useState<AnalysisResult | null>(null);
  const [historyList, setHistoryList] = useState<AnalysisResult[]>([]);
  const [copiedNotice, setCopiedNotice] = useState(false);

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

  const handleLoadSample = () => {
    setTargetRole('AI 全栈 / 前端开发工程师');
    setRawResume(SAMPLE_RESUME);
    setTargetJd(SAMPLE_JD);
    setJdAutoNotice(false);
    setGithubUrl('https://github.com/dfq-agent/OfferPilot');
    setError('');
  };

  const autoInferFromResumeText = async (resumeText: string) => {
    if (resumeText.trim().length < 20) return;
    setInferringJd(true);
    setJdAutoNotice(false);
    try {
      const res = await fetch('/api/resume/infer-jd', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ rawResume: resumeText }),
      });
      const data = await res.json();
      if (res.ok) {
        if (data.inferredRole) setTargetRole(data.inferredRole);
        if (data.inferredJd) setTargetJd(data.inferredJd);
        setJdAutoNotice(true);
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
    await autoInferFromResumeText(rawResume);
  };

  const parseResumeFile = async (file: File) => {
    setUploading(true);
    setError('');
    setUploadedFileName('');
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
        // 若简历中自带公开 GitHub 仓库链接，顺手自动提取填充
        const ghMatch = text.match(/https?:\/\/github\.com\/[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+/i);
        if (ghMatch) {
          setGithubUrl(ghMatch[0]);
        }
        // 零点击：上传/拖入简历后自动识别目标求职岗位并生成匹配 JD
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
      setError('请先上传或粘贴至少 20 字简历内容（也可点击右上角“一键载入示例简历”）');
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
          setJdAutoNotice(true);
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

  const handleCopyMergedResume = async () => {
    if (!analysis) return;
    let merged = rawResume || SAMPLE_RESUME;
    for (const s of analysis.suggestions) {
      if (s.accepted && merged.includes(s.originalText)) {
        merged = merged.replace(s.originalText, s.improvedText);
      }
    }
    await navigator.clipboard.writeText(merged);
    setCopiedNotice(true);
    setTimeout(() => setCopiedNotice(false), 2000);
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
          recommendedProblemSlug: analysis.recommendedProblemSlug || 'flat-to-tree',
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
              支持直接拖入 .pdf / .txt / .md 简历文件，自动提取文字填入表单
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
              LangGraph 四角色协同 · MCP 源码读取 · Web Worker 代码沙箱判题
            </div>
            <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">
              改完简历，立刻进考场验证你真能讲透
            </h1>
            <p className="text-sm leading-relaxed text-slate-300">
              上传你的简历与公开 GitHub 仓库：出题官 Agent 逐条给出红绿对照 STAR 改写并读取真实源码生成专属考纲，一键切入全真模拟技术面、实时 4 维能力雷达评分与浏览器安全代码手撕考核。
            </p>
          </div>

          <div className="grid grid-cols-3 gap-2.5 text-center text-xs sm:w-auto">
            <div className="rounded-xl border border-white/10 bg-white/5 px-3.5 py-3">
              <div className="text-lg font-bold text-blue-300">4 角色</div>
              <div className="mt-0.5 text-[11px] text-slate-300">多智能体协同</div>
            </div>
            <div className="rounded-xl border border-white/10 bg-white/5 px-3.5 py-3">
              <div className="text-lg font-bold text-teal-300">15 题</div>
              <div className="mt-0.5 text-[11px] text-slate-300">隐藏用例沙箱</div>
            </div>
            <div className="rounded-xl border border-white/10 bg-white/5 px-3.5 py-3">
              <div className="text-lg font-bold text-amber-300">2 秒强杀</div>
              <div className="mt-0.5 text-[11px] text-slate-300">防死循环隔离</div>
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
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <FileText className="h-4 w-4 text-blue-600" />
              <h2 className="text-base font-bold text-slate-900">1. 提交简历、JD 与代码仓</h2>
            </div>
            <button
              type="button"
              onClick={handleLoadSample}
              className="inline-flex items-center gap-1 rounded-lg border border-blue-200 bg-blue-50 px-2.5 py-1 text-xs font-semibold text-blue-700 transition hover:bg-blue-100"
            >
              <Wand2 className="h-3.5 w-3.5" />
              一键载入示例简历
            </button>
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">
              目标求职岗位（选填）
            </label>
            <input
              type="text"
              value={targetRole}
              onChange={(e) => setTargetRole(e.target.value)}
              className="w-full rounded-xl border border-slate-200 bg-slate-50/70 px-3 py-2 text-sm outline-none focus:border-blue-500 focus:bg-white"
              placeholder="例如：Java 后端 / 前端 / AI 全栈（留空将根据简历自动识别）"
            />
          </div>

          <div>
            <div className="mb-1 flex items-center justify-between">
              <label className="text-xs font-semibold text-slate-700">
                候选人简历内容（支持上传 PDF / TXT / MD 或直接粘贴）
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
              onChange={(e) => setRawResume(e.target.value)}
              placeholder="直接把本地 PDF / TXT / MD 简历文件拖到网页任意位置即可自动加载，或在此粘贴文字、点右上角“一键载入示例简历”..."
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
            <div className="mb-1 flex items-center justify-between gap-2">
              <label className="text-xs font-semibold text-slate-700">
                目标岗位描述（JD，选填）
              </label>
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
                {inferringJd ? '推演中...' : '根据简历自动生成 JD'}
              </button>
            </div>
            <textarea
              rows={4}
              value={targetJd}
              onChange={(e) => {
                setTargetJd(e.target.value);
                setJdAutoNotice(false);
              }}
              placeholder="粘贴 Boss 直聘 / 官网的岗位职责与任职要求（留空则自动根据你的简历内容智能生成最匹配的岗位描述）"
              className="w-full rounded-xl border border-slate-200 bg-slate-50/70 p-3 text-xs leading-relaxed outline-none focus:border-blue-500 focus:bg-white"
            />
            {inferringJd && (
              <p className="mt-1 flex items-center gap-1 text-[11px] font-medium text-blue-600">
                <Loader2 className="h-3 w-3 animate-spin" />
                正在根据刚解析的简历自动识别目标岗位并生成匹配 JD...
              </p>
            )}
            {!inferringJd && jdAutoNotice && (
              <p className="mt-1 text-[11px] font-medium text-indigo-700">
                ✨ 已根据你的简历内容自动识别并填充目标岗位与 JD，可直接微调或点下方按钮开始诊断。
              </p>
            )}
          </div>

          <div>
            <label className="mb-1 flex items-center gap-1.5 text-xs font-semibold text-slate-700">
              <FolderGit2 className="h-3.5 w-3.5 text-indigo-600" />
              公开 GitHub 仓库链接（MCP 标准协议读取真实源码，选填）
            </label>
            <input
              type="url"
              value={githubUrl}
              onChange={(e) => setGithubUrl(e.target.value)}
              placeholder="https://github.com/owner/repo"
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
                出题官 Agent 诊断简历 & MCP 读取源码中...
              </>
            ) : (
              <>
                <Sparkles className="h-4 w-4" />
                启动简历诊断改写 + 生成专属面试考纲
              </>
            )}
          </button>
        </form>

        {/* Right: Diagnosis, Diff & Outline Output */}
        <div className="space-y-4 lg:col-span-7">
          {!analysis ? (
            <div className="flex h-full min-h-[460px] flex-col items-center justify-center rounded-2xl border border-dashed border-slate-300 bg-white/70 p-8 text-center">
              <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-blue-50 text-blue-600">
                <Target className="h-6 w-6" />
              </div>
              <h3 className="text-base font-bold text-slate-900">
                等待启动出题官 Agent
              </h3>
              <p className="mt-1.5 max-w-md text-xs leading-relaxed text-slate-500">
                点击左侧「一键载入示例简历」并提交，系统将展示：红绿对照 STAR 改写卡片、MCP 读取 GitHub 源码工具调用轨迹，以及 5 道贴合项目的深挖面试考纲。
              </p>
            </div>
          ) : (
            <>
              {/* Score + Action Banner */}
              <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs">
                <div className="flex flex-wrap items-center justify-between gap-4">
                  <div className="flex items-center gap-4">
                    <div className="flex h-16 w-16 flex-col items-center justify-center rounded-2xl bg-gradient-to-br from-blue-600 to-indigo-700 text-white shadow-sm">
                      <span className="text-2xl font-extrabold leading-none">
                        {analysis.overallScore}
                      </span>
                      <span className="mt-0.5 text-[10px] text-blue-100">初筛分</span>
                    </div>
                    <div>
                      <h2 className="text-base font-bold text-slate-900">
                        简历诊断完成 · {analysis.targetRole}
                      </h2>
                      <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-slate-500">
                        <span className="inline-flex items-center gap-1">
                          <Clock className="h-3.5 w-3.5" />
                          耗时 {analysis.latencyMs}ms
                        </span>
                        <span>·</span>
                        <span>
                          已采纳 {acceptedCount}/{analysis.suggestions.length} 条改写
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
                      onClick={handleCopyMergedResume}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                    >
                      {copiedNotice ? (
                        <>
                          <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
                          已复制新版简历
                        </>
                      ) : (
                        <>
                          <Copy className="h-3.5 w-3.5" />
                          复制采纳后简历
                        </>
                      )}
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
                      带着这份新简历开始模拟面试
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
                      <span className="font-bold text-emerald-700">已命中 JD 词：</span>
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
                        <span className="font-bold text-amber-700">待补强/缺失：</span>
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
                    <div className="mb-1 text-xs font-bold text-emerald-800">核心亮点</div>
                    <ul className="space-y-1 text-xs text-emerald-950/85">
                      {analysis.strengths.map((s, i) => (
                        <li key={i}>• {s}</li>
                      ))}
                    </ul>
                  </div>
                  <div className="rounded-xl bg-amber-50/70 p-3">
                    <div className="mb-1 text-xs font-bold text-amber-800">主要失分点</div>
                    <ul className="space-y-1 text-xs text-amber-950/85">
                      {analysis.gaps.map((g, i) => (
                        <li key={i}>• {g}</li>
                      ))}
                    </ul>
                  </div>
                </div>
              </div>

              {/* MCP Trace Card */}
              {analysis.repoSummary && (
                <div className="rounded-2xl border border-indigo-200 bg-indigo-50/40 p-4">
                  <div className="mb-2 flex items-center justify-between">
                    <div className="flex items-center gap-2 text-xs font-bold text-indigo-900">
                      <GitBranch className="h-4 w-4 text-indigo-600" />
                      MCP 协议源码探索轨迹：{analysis.repoSummary.repoFullName}
                    </div>
                    <span className="rounded-full bg-white px-2 py-0.5 text-[11px] font-medium text-indigo-700 ring-1 ring-indigo-200">
                      {analysis.repoSummary.source === 'github-mcp-live'
                        ? 'GitHub MCP 实连成功'
                        : 'MCP 离线降级'}
                    </span>
                  </div>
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
                <h3 className="text-sm font-bold text-slate-900">
                  2. 逐条简历红绿对照改写（点击“采纳”实时写入数据库统计采纳率）
                </h3>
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
                  3. 出题官生成的本场专属 5 题考纲（已关联简历与源码出处）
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
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-slate-900">
                      {item.targetRole}
                    </span>
                    <span className="rounded-full bg-blue-50 px-2 py-0.5 text-[11px] font-bold text-blue-700">
                      {item.overallScore} 分
                    </span>
                  </div>
                  <p className="mt-1 truncate text-[11px] text-slate-500">
                    {item.githubUrl || '纯简历诊断模式'}
                  </p>
                </div>
                <div className="mt-3 flex items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => setAnalysis(item)}
                    className="text-xs font-semibold text-blue-600 hover:underline"
                  >
                    查看诊断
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
    </div>
  );
}
