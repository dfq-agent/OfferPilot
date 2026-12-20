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
import { CheckCircle2, Database, Loader2, Play, Search, XCircle } from 'lucide-react';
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

interface RagHitItem {
  id: string;
  docKey: string;
  source: string;
  track: string;
  content: string;
  vectorScore: number;
  bm25Score: number;
  rrfScore: number;
  matchedTerms: string[];
  embeddingDim: number;
  embeddingMode: string;
}

interface RagSearchResponse {
  query: string;
  track: string;
  hits: RagHitItem[];
  totalChunksIndexed: number;
  storageSource: string;
  latencyMs: number;
}

export default function EvalDashboardPage() {
  const [data, setData] = useState<EvalDashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [runningBench, setRunningBench] = useState(false);
  const [ragQuery, setRagQuery] = useState('Next.js App Router 服务端组件 RSC 与 RAG 向量检索 RRF');
  const [ragTrack, setRagTrack] = useState('all');
  const [ragLoading, setRagLoading] = useState(false);
  const [ragResult, setRagResult] = useState<RagSearchResponse | null>(null);

  const runRagSearch = async (q = ragQuery, t = ragTrack) => {
    if (!q.trim()) return;
    setRagLoading(true);
    try {
      const res = await fetch('/api/rag/search', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ query: q.trim(), track: t, topK: 4 }),
      });
      if (res.ok) setRagResult(await res.json());
    } finally {
      setRagLoading(false);
    }
  };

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
    runRagSearch();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleRunAblation = async () => {
    setRunningBench(true);
    try {
      const res = await fetch('/api/eval/metrics', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ liveLlm: true }),
      });
      if (res.ok) await loadMetrics();
    } finally {
      setRunningBench(false);
    }
  };

  if (loading || !data) {
    return (
      <div className="flex min-h-[400px] items-center justify-center gap-2 text-sm text-zinc-500">
        <Loader2 className="h-4 w-4 animate-spin" />
        正在加载评测数据...
      </div>
    );
  }

  const ov = data.overview;
  const latestRun = data.evalRuns[0] || null;
  const chartData =
    latestRun?.results.groups.map((g) => ({
      name: g.groupName.replace(/^.*?：/, ''),
      判题准确率: g.codeJudgeAccuracy,
      源码覆盖率: g.sourceGroundingRate,
      结构校验率: g.schemaValidRate,
    })) || [];

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-zinc-800/80 pb-5">
        <div>
          <h1 className="text-xl font-semibold text-white">系统评测与真实用户反馈</h1>
          <p className="mt-1 text-xs text-zinc-400">
            实时聚合自数据库与真实消融实验脚本，用于毕业论文实证评估。
          </p>
        </div>

        <button
          type="button"
          disabled={runningBench}
          onClick={handleRunAblation}
          className="minimal-btn-primary inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-semibold disabled:opacity-50"
        >
          {runningBench ? (
            <>
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
              正在运行对比实验...
            </>
          ) : (
            <>
              <Play className="h-3.5 w-3.5 fill-current" />
              运行三组消融对比实验
            </>
          )}
        </button>
      </div>

      {/* 4 KPIs */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {[
          {
            label: '简历改写采纳率',
            val: `${ov.adoptionRate}%`,
            sub: `${ov.acceptedSuggestions} / ${ov.totalSuggestions} 条`,
          },
          {
            label: '模拟面试场次',
            val: `${ov.totalSessions} 场`,
            sub: `沙箱通过率 ${ov.sandboxPassRate}%`,
          },
          {
            label: '同学平均满意度',
            val: ov.feedbackCount > 0 ? `${ov.avgUsefulness} / 5` : '--',
            sub: `共 ${ov.feedbackCount} 份真实反馈`,
          },
          {
            label: '平均响应耗时',
            val: ov.avgLatencyMs > 0 ? `${ov.avgLatencyMs}ms` : '--',
            sub: `拦截死循环 ${ov.timeoutBlockedCount} 次`,
          },
        ].map((k) => (
          <div key={k.label} className="minimal-card rounded-2xl p-5">
            <div className="text-xs text-zinc-500">{k.label}</div>
            <div className="mt-2 font-mono text-2xl font-bold text-white">{k.val}</div>
            <div className="mt-1 text-[11px] text-zinc-500">{k.sub}</div>
          </div>
        ))}
      </div>

      {/* 消融实验 */}
      <section className="minimal-card rounded-2xl p-6">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-sm font-semibold text-white">三组消融对比实验</h2>
          {latestRun && <span className="text-xs text-zinc-500">{latestRun.name}</span>}
        </div>

        {!latestRun ? (
          <div className="rounded-xl border border-dashed border-zinc-800 py-12 text-center text-xs text-zinc-500">
            点击右上角「运行三组消融对比实验」，实测单轮大模型盲判与沙箱真判的准确率差异。
          </div>
        ) : (
          <div className="space-y-6">
            <p className="rounded-xl bg-zinc-900/90 px-4 py-3 text-xs leading-relaxed text-zinc-300">
              {latestRun.summaryMarkdown}
            </p>

            <div className="grid gap-6 lg:grid-cols-12">
              <div className="h-64 lg:col-span-6">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={chartData}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#27272a" />
                    <XAxis dataKey="name" tick={{ fill: '#a1a1aa', fontSize: 11 }} />
                    <YAxis domain={[0, 100]} tick={{ fill: '#71717a', fontSize: 11 }} />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: '#111114',
                        border: '1px solid #27272a',
                        borderRadius: '8px',
                        fontSize: '12px',
                        color: '#fafafa',
                      }}
                    />
                    <Legend wrapperStyle={{ fontSize: 12 }} />
                    <Bar dataKey="判题准确率" fill="#fafafa" radius={[4, 4, 0, 0]} />
                    <Bar dataKey="源码覆盖率" fill="#34d399" radius={[4, 4, 0, 0]} />
                    <Bar dataKey="结构校验率" fill="#71717a" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>

              <div className="space-y-2.5 lg:col-span-6">
                {latestRun.results.groups.map((g) => (
                  <div
                    key={g.groupId}
                    className="rounded-xl border border-zinc-800/80 bg-zinc-950/60 p-3.5 text-xs"
                  >
                    <div className="flex items-center justify-between font-medium text-zinc-100">
                      <span>{g.groupName}</span>
                      <span className="font-mono text-zinc-300">
                        {g.codeJudgeAccuracy}% · {g.avgLatencyMs}ms
                      </span>
                    </div>
                    <p className="mt-1 text-[11px] text-zinc-500">{g.notes}</p>
                  </div>
                ))}
              </div>
            </div>

            <div className="overflow-x-auto rounded-xl border border-zinc-800">
              <table className="w-full border-collapse text-left text-xs">
                <thead>
                  <tr className="border-b border-zinc-800 bg-zinc-950 text-zinc-500">
                    <th className="px-3.5 py-2.5">编号</th>
                    <th className="px-3.5 py-2.5">样本边界类型</th>
                    <th className="px-3.5 py-2.5">真实结果</th>
                    <th className="px-3.5 py-2.5">对照组 A（盲判）</th>
                    <th className="px-3.5 py-2.5">本系统（沙箱真判）</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-800/70">
                  {latestRun.results.details.map((d) => (
                    <tr key={d.caseId}>
                      <td className="px-3.5 py-2.5 font-mono text-zinc-400">{d.caseId}</td>
                      <td className="px-3.5 py-2.5 text-zinc-200">{d.bugType}</td>
                      <td className="px-3.5 py-2.5 font-mono text-zinc-300">{d.groundTruth}</td>
                      <td className="px-3.5 py-2.5">
                        <span
                          className={`inline-flex items-center gap-1 ${
                            d.baselineCorrect ? 'text-emerald-400' : 'text-rose-400'
                          }`}
                        >
                          {d.baselineCorrect ? (
                            <CheckCircle2 className="h-3.5 w-3.5" />
                          ) : (
                            <XCircle className="h-3.5 w-3.5" />
                          )}
                          {d.baselineCorrect ? '正确' : '误判'}
                        </span>
                      </td>
                      <td className="px-3.5 py-2.5">
                        <span
                          className={`inline-flex items-center gap-1 ${
                            d.sandboxCorrect ? 'text-emerald-400' : 'text-rose-400'
                          }`}
                        >
                          {d.sandboxCorrect ? (
                            <CheckCircle2 className="h-3.5 w-3.5" />
                          ) : (
                            <XCircle className="h-3.5 w-3.5" />
                          )}
                          {d.sandboxCorrect ? '正确' : '误判'}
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

      {/* Hybrid RAG 向量检索实测面板 */}
      <section className="minimal-card rounded-2xl p-6">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Database className="h-4 w-4 text-emerald-400" />
            <h2 className="text-sm font-semibold text-white">
              Hybrid RAG 向量知识库实测（Vector Cosine + BM25 + RRF）
            </h2>
          </div>
          {ragResult && (
            <span className="font-mono text-[11px] text-zinc-400">
              {ragResult.storageSource} · {ragResult.totalChunksIndexed} chunks · {ragResult.latencyMs}ms
            </span>
          )}
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            runRagSearch();
          }}
          className="mb-4 flex flex-wrap gap-2"
        >
          <input
            type="text"
            value={ragQuery}
            onChange={(e) => setRagQuery(e.target.value)}
            placeholder="输入任意前端 / 全栈 / AI 考点（如：Web Worker 死循环强杀、IDOR 越权防护、pgvector RRF）..."
            className="min-w-[240px] flex-1 rounded-xl border border-zinc-800 bg-zinc-950 px-3.5 py-2 text-xs text-zinc-100 placeholder:text-zinc-600 focus:border-zinc-500 focus:outline-none"
          />
          <select
            value={ragTrack}
            onChange={(e) => {
              setRagTrack(e.target.value);
              runRagSearch(ragQuery, e.target.value);
            }}
            className="rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2 text-xs text-zinc-200 focus:border-zinc-500 focus:outline-none"
          >
            <option value="all">全部领域</option>
            <option value="ai-agent">AI Agent / RAG</option>
            <option value="fullstack">全栈 / Next.js</option>
            <option value="frontend">前端 / React</option>
            <option value="security">安全 / 限流</option>
          </select>
          <button
            type="submit"
            disabled={ragLoading}
            className="inline-flex items-center gap-1.5 rounded-xl bg-white px-4 py-2 text-xs font-semibold text-black hover:bg-zinc-200 disabled:opacity-50"
          >
            {ragLoading ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Search className="h-3.5 w-3.5" />}
            混合召回
          </button>
        </form>

        {ragResult && ragResult.hits.length > 0 ? (
          <div className="grid gap-3 md:grid-cols-2">
            {ragResult.hits.map((hit, idx) => (
              <div
                key={hit.docKey}
                className="rounded-xl border border-zinc-800/80 bg-zinc-950/70 p-3.5 text-xs"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-medium text-zinc-100">
                    #{idx + 1} {hit.source}
                  </span>
                  <span className="rounded bg-zinc-900 px-1.5 py-0.5 font-mono text-[10px] text-emerald-400">
                    RRF {hit.rrfScore.toFixed(4)}
                  </span>
                </div>
                <div className="mt-1 flex flex-wrap gap-2 font-mono text-[10px] text-zinc-500">
                  <span>track: {hit.track}</span>
                  <span>vec({hit.embeddingDim}d): {hit.vectorScore.toFixed(3)}</span>
                  <span>bm25: {hit.bm25Score.toFixed(2)}</span>
                  <span>key: {hit.docKey}</span>
                </div>
                <p className="mt-2 leading-relaxed text-zinc-300">{hit.content}</p>
              </div>
            ))}
          </div>
        ) : (
          <p className="text-xs text-zinc-500">暂无匹配切片，请更换关键词检索。</p>
        )}
      </section>

      {/* 同学反馈 */}
      <section className="minimal-card rounded-2xl p-6">
        <h2 className="mb-3 text-sm font-semibold text-white">
          真实同学试用反馈（{data.feedbacks.length} 条）
        </h2>
        {data.feedbacks.length === 0 ? (
          <p className="text-xs text-zinc-500">
            完成模拟面试并在复盘页面提交「10 秒反馈」后将自动展示在此。
          </p>
        ) : (
          <div className="grid gap-3 sm:grid-cols-2">
            {data.feedbacks.map((fb) => (
              <div
                key={fb.id}
                className="rounded-xl border border-zinc-800/80 bg-zinc-950/60 p-4 text-xs"
              >
                <div className="flex items-center justify-between text-zinc-200">
                  <span className="font-medium">{fb.user.name}</span>
                  <span className="font-mono text-[11px] text-zinc-400">
                    贴合 {fb.relevanceScore} · 评分 {fb.gradingFairness} · 实用 {fb.usefulnessScore}
                  </span>
                </div>
                <p className="mt-1.5 text-zinc-400">{fb.comment || '仅评分未留文字'}</p>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
