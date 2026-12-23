'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { ExternalLink, Flame, Target } from 'lucide-react';
import { CodeSandboxPanel, type ProblemDTO } from '@/components/CodeSandboxPanel';
import { useWorkspace } from '@/components/WorkspaceProvider';
import { loadSandboxUiState, saveSandboxUiState } from '@/lib/client-settings';

const DIFF_LABEL: Record<string, string> = {
  easy: '简单',
  medium: '中等',
  hard: '困难',
};

const DEFAULT_EXTERNAL_PLANS = [
  {
    title: '力扣 Hot 100（校招最高性价比题单）',
    url: 'https://leetcode.cn/studyplan/top-100-liked/',
    reason: '国内中大厂一面手撕命中率最高的 100 道核心题',
  },
  {
    title: 'CodeTop 企业真题高频榜',
    url: 'https://codetop.cc/home',
    reason: '可按字节/腾讯/美团/小米等具体公司与部门筛最近真实面试题',
  },
  {
    title: '牛客网 ACM 输入输出专项练习',
    url: 'https://ac.nowcoder.com/acm/contest/5657',
    reason: '华为/美团/拼多多/银行软开等笔试前必练，避免不会写 stdin 爆零',
  },
  {
    title: '力扣 · 剑指 Offer (LCR)',
    url: 'https://leetcode.cn/studyplan/coding-interviews/',
    reason: '零基础上手最平滑的经典数据结构与边界题单',
  },
];

export default function SandboxPracticePage() {
  const { activeTarget, setBattlePanelOpen } = useWorkspace();
  const [problems, setProblems] = useState<ProblemDTO[]>([]);
  const [activeSlug, setActiveSlug] = useState('two-sum');

  useEffect(() => {
    const saved = loadSandboxUiState();
    fetch('/api/problems')
      .then((r) => r.json())
      .then((d) => {
        if (d.problems?.length) {
          setProblems(d.problems);
          const validSaved = saved.activeSlug && d.problems.some((p: ProblemDTO) => p.slug === saved.activeSlug);
          if (validSaved) {
            setActiveSlug(saved.activeSlug!);
          } else {
            const targetFirst = activeTarget?.intel?.recommendedProblemSlugs?.[0];
            const validTarget = targetFirst && d.problems.some((p: ProblemDTO) => p.slug === targetFirst);
            setActiveSlug(validTarget ? targetFirst : d.problems[0].slug);
          }
        }
      })
      .catch(() => {});
  }, []);

  const handleSelectSlug = (slug: string) => {
    setActiveSlug(slug);
    saveSandboxUiState({ activeSlug: slug });
  };

  const recommendedSlugSet = useMemo(
    () => new Set(activeTarget?.intel?.recommendedProblemSlugs || []),
    [activeTarget]
  );

  const sortedProblems = useMemo(() => {
    if (recommendedSlugSet.size === 0) return problems;
    return [...problems].sort((a, b) => {
      const ha = recommendedSlugSet.has(a.slug) ? 0 : 1;
      const hb = recommendedSlugSet.has(b.slug) ? 0 : 1;
      return ha - hb;
    });
  }, [problems, recommendedSlugSet]);

  const intel = activeTarget?.intel || null;

  return (
    <div className="space-y-5">
      {/* 动态目标算法刷题策略 + 外部优质题单直达（力扣 Hot 100 / CodeTop / 牛客 ACM） */}
      {intel ? (
        <div className="minimal-card rounded-2xl border-indigo-500/30 bg-indigo-500/[0.05] p-5 space-y-3">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center gap-1 rounded-full bg-indigo-500/20 px-2.5 py-0.5 text-[11px] font-semibold text-indigo-200">
                  <Target className="h-3 w-3" />
                  已按「{intel.canonicalCompany} · {intel.role}」定制刷题策略
                </span>
                <span className="rounded bg-zinc-900 px-2 py-0.5 text-[10.5px] text-amber-300">
                  推荐题型：{intel.codingFormat === 'acm' ? '牛客/赛码 ACM 输入输出为主' : intel.codingFormat === 'leetcode' ? '力扣核心代码为主' : '高频基础题 + 实战手写'}
                </span>
              </div>
              <p className="mt-2 text-xs leading-relaxed text-zinc-200">{intel.algoStrategy}</p>
            </div>
            <button
              type="button"
              onClick={() => setBattlePanelOpen(true)}
              className="minimal-btn-secondary shrink-0 rounded-xl px-3 py-1.5 text-xs"
            >
              切换目标公司
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <span className="text-[11px] font-medium text-zinc-400">外部精准题单直达：</span>
            {intel.algoLinks.map((lk, i) => (
              <a
                key={i}
                href={lk.url}
                target="_blank"
                rel="noreferrer"
                title={lk.reason}
                className="inline-flex items-center gap-1.5 rounded-lg border border-indigo-500/35 bg-indigo-500/10 px-3 py-1.5 text-[11.5px] font-medium text-indigo-200 transition hover:bg-indigo-500/20"
              >
                <ExternalLink className="h-3 w-3" />
                {lk.title}
              </a>
            ))}
          </div>
        </div>
      ) : (
        <div className="minimal-card rounded-2xl p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="text-zinc-300">
              <strong className="text-white">常用外部核心题单直达</strong>
              <span className="ml-1.5 text-zinc-400">
                （设定目标公司与 JD 后，这里会自动按该司真实难度定制刷题量与重点题单）
              </span>
            </div>
            <button
              type="button"
              onClick={() => setBattlePanelOpen(true)}
              className="minimal-btn-primary rounded-xl px-3 py-1.5 text-xs font-semibold"
            >
              按目标公司定制刷题路线
            </button>
          </div>
          <div className="flex flex-wrap gap-2">
            {DEFAULT_EXTERNAL_PLANS.map((lk, i) => (
              <a
                key={i}
                href={lk.url}
                target="_blank"
                rel="noreferrer"
                title={lk.reason}
                className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-800 bg-zinc-900/80 px-3 py-1.5 text-[11.5px] font-medium text-zinc-200 transition hover:border-indigo-500/40 hover:text-indigo-200"
              >
                <ExternalLink className="h-3 w-3" />
                {lk.title}
              </a>
            ))}
          </div>
        </div>
      )}

      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-zinc-800/80 pb-4">
        <div>
          <h1 className="text-xl font-semibold text-white">站内交互手撕 & 牛客 ACM 练习场</h1>
          <p className="mt-1 text-xs text-zinc-400">
            JavaScript（Web Worker）与 Python 3（Pyodide WASM）均在浏览器 100% 真跑，支持一键切换「力扣核心代码 / 牛客 ACM 输入输出」，内置 Java / C++ / Go 笔试 IO 标准模板。
          </p>
        </div>
        <span className="text-xs text-zinc-500">站内即时可跑 {problems.length} 道代表题</span>
      </div>

      <div className="grid gap-6 lg:grid-cols-12">
        <div className="minimal-card space-y-1.5 rounded-2xl p-3 lg:col-span-4">
          <div className="max-h-[620px] space-y-1 overflow-y-auto pr-1">
            {sortedProblems.map((p, idx) => {
              const active = p.slug === activeSlug;
              const isRec = recommendedSlugSet.has(p.slug);
              return (
                <button
                  key={p.slug}
                  type="button"
                  onClick={() => handleSelectSlug(p.slug)}
                  className={`flex w-full items-center justify-between gap-2 rounded-xl px-3 py-2.5 text-left text-xs transition ${
                    active
                      ? 'bg-zinc-800 font-medium text-white'
                      : 'text-zinc-400 hover:bg-zinc-900 hover:text-zinc-200'
                  }`}
                >
                  <span className="flex min-w-0 items-center gap-1.5">
                    <span className="font-mono text-zinc-600">{String(idx + 1).padStart(2, '0')}</span>
                    {isRec && (
                      <span className="inline-flex shrink-0 items-center gap-0.5 rounded bg-indigo-500/20 px-1 py-0.5 text-[9.5px] font-semibold text-indigo-300">
                        <Flame className="h-2.5 w-2.5" />
                        匹配
                      </span>
                    )}
                    <span className="truncate">{p.title}</span>
                  </span>
                  <span className="ml-2 shrink-0 text-[11px] text-zinc-500">
                    {DIFF_LABEL[p.difficulty] || p.difficulty}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        <div className="lg:col-span-8">
          <CodeSandboxPanel
            problems={problems}
            activeSlug={activeSlug}
            onSelectSlug={handleSelectSlug}
            targetRole={activeTarget?.role}
            defaultCodingMode={intel?.codingFormat === 'acm' ? 'acm' : undefined}
          />
        </div>
      </div>
    </div>
  );
}
