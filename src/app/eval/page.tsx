'use client';

import React, { useEffect, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  BarChart3,
  CheckCircle2,
  Clock,
  FlaskConical,
  Loader2,
  MessageSquareHeart,
  Play,
  ShieldAlert,
  Sparkles,
  XCircle,
} from 'lucide-react';
import type {
  AblationCaseDetail,
  AblationGroupMetrics,
} from '@/lib/eval/ablation';

interface EvalDashboardData {
  overview: {
    totalAnalyses: number;
    totalSuggestions: number;
    acceptedSuggestions: number;
    adoptionRate: number;
    totalSessions: number;
    completedSessions: number;
    totalSubmissions: number;
    sandboxPassRate: number;
    timeoutBlockedCount: number;
    feedbackCount: number;
    avgRelevance: number;
    avgFairness: number;
    avgUsefulness: number;
    totalTokens: number;
    avgLatencyMs: number;
  };
  feedbacks: Array<{
    id: string;
    relevanceScore: number;
    gradingFairness: number;
    usefulnessScore: number;
    comment: string;
    createdAt: string;
    user: { name: string };
  }>;
  evalRuns: Array<{
    id: string;
    name: string;
    sampleCount: number;
    summaryMarkdown: string;
    createdAt: string;
    results: {
      groups: AblationGroupMetrics[];
      details: AblationCaseDetail[];
    };
  }>;
}

export default function EvalDashboardPage() {
  const [data, setData] = useState<EvalDashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [runningBench, setRunningBench] = useState(false);

  const loadMetrics = async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/eval/metrics');
      if (res.ok) setData(await res.json());
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadMetrics();
  }, []);

  const handleRunAblation = async () => {
    setRunningBench(true);
    try {
      const res = await fetch('/api/eval/metrics', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ liveLlm: true }),
      });
      if (res.ok) {
        await loadMetrics();
      }
    } finally {
      setRunningBench(false);
    }
  };

  if (loading || !data) {
    return (
      <div className="flex min-h-[400px] items-center justify-center gap-2 font-mono text-sm text-cyan-300">
        <Loader2 className="h-5 w-5 animate-spin" />
        LOADING // TELEMETRY & ABLATION BENCHMARK...
      </div>
    );
  }

  const ov = data.overview;
  const latestRun = data.evalRuns[0] || null;
  const chartData =
    latestRun?.results.groups.map((g) => ({
      name: g.groupName.replace(/^.*?：/, ''),
      代码判题准确率: g.codeJudgeAccuracy,
      源码定位覆盖率: g.sourceGroundingRate,
      结构化校验通过率: g.schemaValidRate,
    })) || [];

  return (
    <div className="space-y-6">
      {/* Obsidian Header */}
      <div className="obsidian-grid relative overflow-hidden rounded-3xl border border-white/[0.10] p-6 text-white shadow-xl">
        <div className="pointer-events-none absolute -top-16 left-1/3 h-44 w-56 rounded-full bg-indigo-500/20 blur-3xl" />
        <div className="relative z-10 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3.5">
            <div className="flex h-11 w-11 items-center justify-center rounded-2xl border border-cyan-400/35 bg-cyan-500/15 text-cyan-300">
              <BarChart3 className="h-5 w-5" />
            </div>
            <div>
              <div className="font-mono text-[10px] tracking-[0.22em] text-cyan-300/80">
                EVAL_TELEMETRY // THESIS CHAPTER 05
              </div>
              <h1 className="mt-0.5 text-lg font-extrabold tracking-tight text-white">
                毕设第 5 章 · 真实用户反馈与三组消融评测看板
              </h1>
              <p className="mt-0.5 text-xs text-slate-400">
                所有指标均实时聚合自数据库与真实沙箱对比实验脚本，绝不预填虚假数据。
              </p>
            </div>
          </div>

          <button
            type="button"
            disabled={runningBench}
            onClick={handleRunAblation}
            className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-cyan-400 to-blue-500 px-4 py-2.5 text-xs font-extrabold text-slate-950 shadow-[0_0_24px_rgba(56,189,248,0.4)] transition hover:brightness-110 disabled:opacity-60"
          >
            {runningBench ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                正在实测 6 条边界代码样本（单轮盲判 vs 沙箱真判）...
              </>
            ) : (
              <>
                <Play className="h-4 w-4" />
                一键运行三组真实消融对比评测
              </>
            )}
          </button>
        </div>
      </div>

      {/* Live DB KPIs */}
      <div className="grid gap-3.5 sm:grid-cols-2 lg:grid-cols-4">
        <div className="studio-card rounded-2xl p-4">
          <div className="text-xs font-semibold text-slate-400">简历改写采纳率（实时入库）</div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="tabular-nums font-mono text-3xl font-black text-cyan-300">
              {ov.adoptionRate}%
            </span>
            <span className="tabular-nums text-xs text-slate-400">
              {ov.acceptedSuggestions}/{ov.totalSuggestions} 条已采纳
            </span>
          </div>
        </div>

        <div className="studio-card rounded-2xl p-4">
          <div className="text-xs font-semibold text-slate-400">模拟面试场次 / 代码提交</div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="tabular-nums font-mono text-3xl font-black text-white">
              {ov.totalSessions} 场
            </span>
            <span className="tabular-nums text-xs font-semibold text-emerald-300">
              沙箱通过率 {ov.sandboxPassRate}%（{ov.totalSubmissions} 次）
            </span>
          </div>
        </div>

        <div className="studio-card rounded-2xl p-4">
          <div className="text-xs font-semibold text-slate-400">同学真实满意度（5 分制）</div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="tabular-nums font-mono text-3xl font-black text-teal-300">
              {ov.feedbackCount > 0 ? ov.avgUsefulness : '--'}
            </span>
            <span className="tabular-nums text-xs text-slate-400">
              共 {ov.feedbackCount} 份反馈（贴合度 {ov.avgRelevance || '--'}）
            </span>
          </div>
        </div>

        <div className="studio-card rounded-2xl p-4">
          <div className="text-xs font-semibold text-slate-400">工程护栏 & 耗时监控</div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="tabular-nums font-mono text-3xl font-black text-amber-300">
              {ov.avgLatencyMs > 0 ? `${ov.avgLatencyMs}ms` : '--'}
            </span>
            <span className="tabular-nums inline-flex items-center gap-1 text-xs text-slate-400">
              <ShieldAlert className="h-3.5 w-3.5 text-amber-400" />
              拦死循环 {ov.timeoutBlockedCount} 次 · {ov.totalTokens} tk
            </span>
          </div>
        </div>
      </div>

      {/* 3-Group Ablation Results */}
      <section className="studio-card rounded-3xl p-5 sm:p-6">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <FlaskConical className="h-5 w-5 text-indigo-400" />
            <h2 className="text-base font-extrabold tracking-tight text-white">
              三组消融对比实验（实测数据）
            </h2>
          </div>
          {latestRun && (
            <span className="inline-flex items-center gap-1 font-mono text-xs text-slate-400">
              <Clock className="h-3.5 w-3.5" />
              最近运行：{latestRun.name}
            </span>
          )}
        </div>

        {!latestRun ? (
          <div className="rounded-2xl border border-dashed border-white/15 bg-white/[0.02] p-10 text-center">
            <Sparkles className="mx-auto mb-2 h-6 w-6 text-cyan-400" />
            <p className="text-sm font-bold text-white">尚未运行过实测消融实验</p>
            <p className="mt-1 text-xs text-slate-400">
              点击右上角「一键运行三组真实消融对比评测」，系统将现场跑 6 条隐蔽边界 Bug 样本，直观对比“单轮大模型肉眼盲判”与“OfferPilot 沙箱真判”的真实准确率！
            </p>
          </div>
        ) : (
          <div className="space-y-6">
            <div className="rounded-2xl border border-cyan-400/25 bg-cyan-500/10 px-4 py-3 text-xs font-semibold text-cyan-100">
              {latestRun.summaryMarkdown}
            </div>

            <div className="grid gap-6 lg:grid-cols-12">
              <div className="h-72 lg:col-span-6">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={chartData}>
                    <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.16)" />
                    <XAxis dataKey="name" tick={{ fill: '#cbd5e1', fontSize: 11 }} />
                    <YAxis domain={[0, 100]} tick={{ fill: '#94a3b8', fontSize: 11 }} />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: '#090d16',
                        border: '1px solid rgba(255,255,255,0.12)',
                        borderRadius: '10px',
                        fontSize: '12px',
                        color: '#f1f5f9',
                      }}
                    />
                    <Legend wrapperStyle={{ fontSize: 12, color: '#cbd5e1' }} />
                    <Bar dataKey="代码判题准确率" fill="#38bdf8" radius={[6, 6, 0, 0]} />
                    <Bar dataKey="源码定位覆盖率" fill="#2dd4bf" radius={[6, 6, 0, 0]} />
                    <Bar dataKey="结构化校验通过率" fill="#818cf8" radius={[6, 6, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>

              <div className="space-y-2.5 lg:col-span-6">
                {latestRun.results.groups.map((g) => (
                  <div
                    key={g.groupId}
                    className="rounded-2xl border border-white/[0.08] bg-white/[0.04] p-3.5 text-xs"
                  >
                    <div className="flex items-center justify-between font-bold text-white">
                      <span>{g.groupName}</span>
                      <span className="tabular-nums font-mono text-cyan-300">
                        {g.codeJudgeAccuracy}% · {g.avgLatencyMs}ms
                      </span>
                    </div>
                    <p className="mt-1 text-[11px] leading-relaxed text-slate-400">{g.notes}</p>
                  </div>
                ))}
              </div>
            </div>

            <div className="overflow-x-auto rounded-2xl border border-white/[0.09]">
              <table className="w-full border-collapse text-left text-xs">
                <thead>
                  <tr className="border-b border-white/[0.08] bg-white/[0.04] text-slate-300">
                    <th className="px-3.5 py-2.5">编号</th>
                    <th className="px-3.5 py-2.5">题目与隐蔽边界类型</th>
                    <th className="px-3.5 py-2.5">真实标签</th>
                    <th className="px-3.5 py-2.5">对照组 A（单轮盲判）</th>
                    <th className="px-3.5 py-2.5">OfferPilot（沙箱真判）</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/[0.06] bg-black/25">
                  {latestRun.results.details.map((d) => (
                    <tr key={d.caseId} className="hover:bg-white/[0.04]">
                      <td className="px-3.5 py-2.5 font-mono font-bold text-slate-300">{d.caseId}</td>
                      <td className="px-3.5 py-2.5">
                        <span className="mr-1.5 rounded bg-white/10 px-1.5 py-0.5 font-mono text-[11px] text-cyan-200">
                          {d.problemSlug}
                        </span>
                        <span className="text-slate-200">{d.bugType}</span>
                      </td>
                      <td className="px-3.5 py-2.5 font-mono font-bold text-white">{d.groundTruth}</td>
                      <td className="px-3.5 py-2.5">
                        <span
                          className={`inline-flex items-center gap-1 font-semibold ${
                            d.baselineCorrect ? 'text-emerald-300' : 'text-rose-300'
                          }`}
                        >
                          {d.baselineCorrect ? (
                            <CheckCircle2 className="h-3.5 w-3.5" />
                          ) : (
                            <XCircle className="h-3.5 w-3.5" />
                          )}
                          {d.baselineVerdict}（{d.baselineCorrect ? '对' : '误判'}）
                        </span>
                      </td>
                      <td className="px-3.5 py-2.5">
                        <span
                          className={`inline-flex items-center gap-1 font-semibold ${
                            d.sandboxCorrect ? 'text-emerald-300' : 'text-rose-300'
                          }`}
                        >
                          {d.sandboxCorrect ? (
                            <CheckCircle2 className="h-3.5 w-3.5" />
                          ) : (
                            <XCircle className="h-3.5 w-3.5" />
                          )}
                          {d.sandboxVerdict}（{d.sandboxCorrect ? '对' : '误判'}）
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </section>

      {/* Real Classmate Feedback List */}
      <section className="studio-card rounded-3xl p-5 sm:p-6">
        <div className="mb-3.5 flex items-center gap-2">
          <MessageSquareHeart className="h-5 w-5 text-teal-400" />
          <h2 className="text-base font-extrabold tracking-tight text-white">
            真实同学试用反馈记录（共 {data.feedbacks.length} 条）
          </h2>
        </div>
        {data.feedbacks.length === 0 ? (
          <p className="text-xs text-slate-400">
            完成一场模拟面试并提交底部的「10 秒反馈」后，真实反馈将立即展示在这里。
          </p>
        ) : (
          <div className="grid gap-3 sm:grid-cols-2">
            {data.feedbacks.map((fb) => (
              <div
                key={fb.id}
                className="rounded-2xl border border-white/[0.08] bg-white/[0.03] p-4 text-xs"
              >
                <div className="flex items-center justify-between font-bold text-white">
                  <span>{fb.user.name}</span>
                  <span className="tabular-nums font-mono text-teal-300">
                    贴合 {fb.relevanceScore} · 评分 {fb.gradingFairness} · 实用 {fb.usefulnessScore}
                  </span>
                </div>
                <p className="mt-1.5 leading-relaxed text-slate-300">
                  {fb.comment || '（该同学仅打分未留文字意见）'}
                </p>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
