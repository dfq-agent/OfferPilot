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
      <div className="obsidian-grid relative overflow-hidden rounded-3xl border border-white/[0.10] p-6 text-white shadow-xl">
        <div className="pointer-events-none absolute -top-16 right-10 h-44 w-44 rounded-full bg-amber-500/20 blur-3xl" />
        <div className="relative z-10 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3.5">
            <div className="flex h-11 w-11 items-center justify-center rounded-2xl border border-amber-400/35 bg-amber-500/15 text-amber-300">
              <Code2 className="h-5 w-5" />
            </div>
            <div>
              <div className="font-mono text-[10px] tracking-[0.22em] text-amber-300/80">
                SANDBOX_ARENA // 2000MS ISOLATION
              </div>
              <h1 className="mt-0.5 text-lg font-extrabold tracking-tight text-white">
                校招高频代码手撕自由考场（15 题全隐藏边界用例）
              </h1>
              <p className="mt-0.5 text-xs text-slate-400">
                基于浏览器独立 Web Worker 线程安全执行，支持同步与 async/await 异步判题，2 秒超时自动强杀防死循环。
              </p>
            </div>
          </div>
          <div className="inline-flex items-center gap-1.5 rounded-full border border-emerald-400/35 bg-emerald-500/15 px-3.5 py-1.5 font-mono text-[11px] font-bold text-emerald-200">
            <ShieldCheck className="h-4 w-4 text-emerald-400" />
            ZERO SERVER COST · LOCAL SANDBOX
          </div>
        </div>
      </div>

      <div className="grid gap-5 lg:grid-cols-12">
        <div className="studio-card space-y-2.5 rounded-3xl p-4 lg:col-span-4">
          <h2 className="px-1 font-mono text-[11px] font-bold uppercase tracking-widest text-slate-400">
            PROBLEMS // {problems.length} SEEDED
          </h2>
          <div className="max-h-[620px] space-y-1.5 overflow-y-auto pr-1">
            {problems.map((p, idx) => {
              const active = p.slug === activeSlug;
              return (
                <button
                  key={p.slug}
                  type="button"
                  onClick={() => setActiveSlug(p.slug)}
                  className={`flex w-full items-center justify-between rounded-xl border px-3.5 py-2.5 text-left text-xs transition ${
                    active
                      ? 'border-cyan-400/45 bg-cyan-500/15 font-bold text-white shadow-[0_0_16px_rgba(56,189,248,0.18)]'
                      : 'border-white/[0.07] bg-white/[0.03] text-slate-300 hover:border-white/20 hover:bg-white/[0.06] hover:text-white'
                  }`}
                >
                  <span className="truncate">
                    <span className="tabular-nums mr-1.5 font-mono text-slate-500">
                      {String(idx + 1).padStart(2, '0')}
                    </span>
                    {p.title}
                  </span>
                  <span
                    className={`ml-2 shrink-0 rounded-md px-1.5 py-0.5 font-mono text-[10px] font-bold ${
                      p.difficulty === 'easy'
                        ? 'bg-emerald-500/15 text-emerald-300'
                        : p.difficulty === 'medium'
                        ? 'bg-amber-500/15 text-amber-300'
                        : 'bg-rose-500/15 text-rose-300'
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
