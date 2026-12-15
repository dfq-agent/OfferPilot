'use client';

import React, { useEffect, useState } from 'react';
import { Code2, ShieldCheck } from 'lucide-react';
import { CodeSandboxPanel, type ProblemDTO } from '@/components/CodeSandboxPanel';

export default function SandboxPracticePage() {
  const [problems, setProblems] = useState<ProblemDTO[]>([]);
  const [activeSlug, setActiveSlug] = useState('two-sum');

  useEffect(() => {
    fetch('/api/problems')
      .then((r) => r.json())
      .then((d) => {
        if (d.problems?.length) {
          setProblems(d.problems);
          setActiveSlug(d.problems[0].slug);
        }
      })
      .catch(() => {});
  }, []);

  return (
    <div className="space-y-6">
      <div className="studio-card flex flex-wrap items-center justify-between gap-4 rounded-3xl px-6 py-5">
        <div className="flex items-center gap-3.5">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-sky-400/25 bg-sky-500/10 text-sky-300">
            <Code2 className="h-5 w-5" />
          </div>
          <div>
            <h1 className="text-base font-bold text-white">
              校招高频算法与工程手撕考场（15 题全隐藏用例）
            </h1>
            <p className="mt-0.5 text-xs text-slate-400">
              浏览器独立 Web Worker 线程安全执行，支持同步与 async/await 异步判题，2 秒超时自动强杀防死循环。
            </p>
          </div>
        </div>
        <div className="inline-flex items-center gap-1.5 rounded-full border border-emerald-400/20 bg-emerald-500/[0.08] px-3 py-1 text-xs font-medium text-emerald-300">
          <ShieldCheck className="h-3.5 w-3.5" />
          零服务器算力 · 100% 本地隔离
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-12">
        <div className="studio-card space-y-2 rounded-2xl p-4 lg:col-span-4">
          <div className="mb-2 flex items-center justify-between px-1">
            <h2 className="font-mono text-[11px] font-semibold tracking-wider text-slate-400 uppercase">
              PROBLEM SET ({problems.length})
            </h2>
          </div>
          <div className="max-h-[620px] space-y-1.5 overflow-y-auto pr-1">
            {problems.map((p, idx) => {
              const active = p.slug === activeSlug;
              return (
                <button
                  key={p.slug}
                  type="button"
                  onClick={() => setActiveSlug(p.slug)}
                  className={`flex w-full items-center justify-between rounded-xl border px-3 py-2.5 text-left text-xs transition ${
                    active
                      ? 'border-sky-400/45 bg-sky-500/15 font-semibold text-white'
                      : 'border-white/[0.06] bg-white/[0.02] text-slate-300 hover:border-white/15 hover:bg-white/[0.05]'
                  }`}
                >
                  <span className="truncate">
                    <span className="mr-1.5 font-mono text-slate-500">
                      {String(idx + 1).padStart(2, '0')}
                    </span>
                    {p.title}
                  </span>
                  <span
                    className={`ml-2 shrink-0 rounded-md border px-1.5 py-0.5 font-mono text-[10px] uppercase ${
                      p.difficulty === 'easy'
                        ? 'border-emerald-400/25 bg-emerald-500/10 text-emerald-300'
                        : p.difficulty === 'medium'
                        ? 'border-amber-400/25 bg-amber-500/10 text-amber-300'
                        : 'border-rose-400/25 bg-rose-500/10 text-rose-300'
                    }`}
                  >
                    {p.difficulty}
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
            onSelectSlug={setActiveSlug}
          />
        </div>
      </div>
    </div>
  );
}
