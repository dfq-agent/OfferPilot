'use client';

import React, { useEffect, useState } from 'react';
import { CodeSandboxPanel, type ProblemDTO } from '@/components/CodeSandboxPanel';

const DIFF_LABEL: Record<string, string> = {
  easy: '简单',
  medium: '中等',
  hard: '困难',
};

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
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-zinc-800/80 pb-5">
        <div>
          <h1 className="text-xl font-semibold text-white">校招手撕算法 & 牛客 ACM 练习场</h1>
          <p className="mt-1 text-xs text-zinc-400">
            支持「力扣核心代码模式」与「牛客/赛码 ACM 标准输入输出模式」一键切换：JavaScript（Web Worker）与 Python 3（Pyodide WASM）均在浏览器 100% 真跑，内置 Java / C++ / Go 笔试 IO 标准模板。
          </p>
        </div>
        <span className="text-xs text-zinc-500">共 {problems.length} 道高频题</span>
      </div>

      <div className="grid gap-6 lg:grid-cols-12">
        <div className="minimal-card space-y-1.5 rounded-2xl p-3 lg:col-span-4">
          <div className="max-h-[620px] space-y-1 overflow-y-auto pr-1">
            {problems.map((p, idx) => {
              const active = p.slug === activeSlug;
              return (
                <button
                  key={p.slug}
                  type="button"
                  onClick={() => setActiveSlug(p.slug)}
                  className={`flex w-full items-center justify-between rounded-xl px-3 py-2.5 text-left text-xs transition ${
                    active
                      ? 'bg-zinc-800 font-medium text-white'
                      : 'text-zinc-400 hover:bg-zinc-900 hover:text-zinc-200'
                  }`}
                >
                  <span className="truncate">
                    <span className="mr-2 font-mono text-zinc-600">
                      {String(idx + 1).padStart(2, '0')}
                    </span>
                    {p.title}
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
            onSelectSlug={setActiveSlug}
          />
        </div>
      </div>
    </div>
  );
}
