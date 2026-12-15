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
      <div className="obsidian-grid relative overflow-hidden rounded-3xl border border-slate-800 p-6 text-white shadow-lg">
        <div className="pointer-events-none absolute -top-16 right-10 h-44 w-44 rounded-full bg-amber-500/15 blur-3xl" />
        <div className="relative z-10 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3.5">
            <div className="flex h-11 w-11 items-center justify-center rounded-2xl border border-amber-400/30 bg-amber-500/15 text-amber-300">
              <Code2 className="h-5 w-5" />
            </div>
            <div>
              <h1 className="text-lg font-extrabold tracking-tight text-white">
                校招高频代码手撕自由考场（15 题全隐藏边界用例）
              </h1>
              <p className="mt-0.5 text-xs text-slate-300">
                基于浏览器独立 Web Worker 线程安全执行，支持同步与 async/await 异步判题，2 秒超时自动强杀防死循环。
              </p>
            </div>
          </div>
          <div className="inline-flex items-center gap-1.5 rounded-full border border-emerald-400/35 bg-emerald-500/15 px-3.5 py-1.5 text-xs font-bold text-emerald-200">
            <ShieldCheck className="h-4 w-4 text-emerald-400" />
            零服务器算力消耗 · 100% 本地安全隔离
          </div>
        </div>
      </div>

      <div className="grid gap-5 lg:grid-cols-12">
        <div className="studio-card space-y-2.5 rounded-3xl p-4 lg:col-span-4">
          <h2 className="px-1 text-xs font-extrabold uppercase tracking-wider text-slate-500">
            全部题库 ({problems.length})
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
                      ? 'border-slate-900 bg-slate-950 font-bold text-white shadow-sm'
                      : 'border-slate-200/70 bg-white text-slate-700 hover:border-slate-300 hover:bg-slate-50'
                  }`}
                >
                  <span className="truncate">
                    <span className="tabular-nums mr-1.5 font-mono opacity-60">
                      {String(idx + 1).padStart(2, '0')}
                    </span>
                    {p.title}
                  </span>
                  <span
                    className={`ml-2 shrink-0 rounded-md px-1.5 py-0.5 text-[10px] font-bold ${
                      p.difficulty === 'easy'
                        ? active
                          ? 'bg-emerald-500/20 text-emerald-300'
                          : 'bg-emerald-50 text-emerald-700'
                        : p.difficulty === 'medium'
                        ? active
                          ? 'bg-amber-500/20 text-amber-300'
                          : 'bg-amber-50 text-amber-700'
                        : active
                        ? 'bg-rose-500/20 text-rose-300'
                        : 'bg-rose-50 text-rose-700'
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
