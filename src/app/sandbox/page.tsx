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
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-amber-50 text-amber-600">
            <Code2 className="h-5 w-5" />
          </div>
          <div>
            <h1 className="text-lg font-bold text-slate-900">
              春招高频 JS/TS 代码手撕自由考场（15 题全隐藏用例）
            </h1>
            <p className="text-xs text-slate-500">
              基于浏览器独立 Web Worker 线程安全执行，支持同步与 async/await 异步判题，2 秒超时自动强杀防死循环。
            </p>
          </div>
        </div>
        <div className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1 text-xs font-semibold text-emerald-700">
          <ShieldCheck className="h-4 w-4" />
          零服务器算力消耗 · 100% 本地隔离
        </div>
      </div>

      <div className="grid gap-5 lg:grid-cols-12">
        <div className="space-y-2 rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs lg:col-span-4">
          <h2 className="mb-2 text-xs font-bold uppercase tracking-wide text-slate-500">
            全部题库 ({problems.length})
          </h2>
          <div className="max-h-[600px] space-y-1.5 overflow-y-auto pr-1">
            {problems.map((p, idx) => {
              const active = p.slug === activeSlug;
              return (
                <button
                  key={p.slug}
                  type="button"
                  onClick={() => setActiveSlug(p.slug)}
                  className={`flex w-full items-center justify-between rounded-xl border px-3 py-2.5 text-left text-xs transition ${
                    active
                      ? 'border-blue-500 bg-blue-50 font-semibold text-blue-900'
                      : 'border-slate-100 bg-slate-50/50 text-slate-700 hover:border-slate-300 hover:bg-white'
                  }`}
                >
                  <span className="truncate">
                    {idx + 1}. {p.title}
                  </span>
                  <span
                    className={`ml-2 shrink-0 rounded px-1.5 py-0.5 text-[10px] font-bold ${
                      p.difficulty === 'easy'
                        ? 'bg-emerald-100 text-emerald-700'
                        : p.difficulty === 'medium'
                        ? 'bg-amber-100 text-amber-700'
                        : 'bg-rose-100 text-rose-700'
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
