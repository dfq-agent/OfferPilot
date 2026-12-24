'use client';

import React, { Suspense, useEffect, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import {
  ArrowRight,
  BookOpen,
  Compass,
  ListChecks,
  Loader2,
  NotebookPen,
  ShieldAlert,
  Target,
} from 'lucide-react';
import DefenseLedgerPage from '@/app/defense/page';
import LearnPage from '@/app/learn/page';
import { StudyNotesPanel } from '@/components/StudyNotesPanel';
import { useWorkspace } from '@/components/WorkspaceProvider';
import { saveLearnUiState } from '@/lib/client-settings';

type PrepTab = 'defense' | 'bagu' | 'algo' | 'notes';

function PrepHubContent() {
  const searchParams = useSearchParams();
  const { activeTarget, setBattlePanelOpen } = useWorkspace();
  const [tab, setTab] = useState<PrepTab>('defense');

  useEffect(() => {
    const q = searchParams.get('tab');
    if (q === 'defense' || q === 'bagu' || q === 'algo' || q === 'notes') {
      setTab(q);
      if (q === 'bagu' || q === 'algo') {
        saveLearnUiState({ tab: q });
      }
    }
  }, [searchParams]);

  const switchTab = (next: PrepTab) => {
    setTab(next);
    if (next === 'bagu' || next === 'algo') {
      saveLearnUiState({ tab: next });
    }
  };

  return (
    <div className="space-y-6">
      {/* 极简顶部标题 + 3 项清晰准备切换 */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <span className="inline-block rounded-full bg-[#EBF4F0] px-3 py-1 text-xs font-bold text-[#0F3D2E] dark:bg-[#1F7A5C]/25 dark:text-[#9DE0C3]">
            STEP 03 · 面试准备（考情 · 防穿帮 · 八股 · 刷题 · 个人笔记）
          </span>
          <h1 className="mt-2 text-2xl font-bold tracking-tight text-[#14261E] dark:text-white">
            上场前把简历漏洞、高频八股和必刷题一次扫清
          </h1>
          <p className="mt-1 text-sm text-[#65786E] dark:text-[#889E94]">
            先消灭防穿帮红灯，再按目标公司过核心八股与力扣/牛客必刷题，准备稳妥立刻进第 4 步开模拟面。
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setBattlePanelOpen(true)}
            className="minimal-btn-secondary inline-flex items-center gap-1.5 rounded-xl px-4 py-2.5 text-sm font-semibold"
          >
            {activeTarget ? <Compass className="h-4 w-4 text-[#0F3D2E] dark:text-[#9DE0C3]" /> : <Target className="h-4 w-4" />}
            {activeTarget ? `查看「${activeTarget.intel?.canonicalCompany || activeTarget.company}」2026 考情` : '设定目标公司考情'}
          </button>
          <Link
            href="/mock"
            className="minimal-btn-primary inline-flex items-center gap-1.5 rounded-xl px-4 py-2.5 text-sm"
          >
            下一步：模拟面试
            <ArrowRight className="h-4 w-4" />
          </Link>
        </div>
      </div>

      {/* 3 枚极简切换胶囊 */}
      <div className="inline-flex flex-wrap gap-1.5 rounded-2xl border border-[#E5E3DA] bg-[#EFECE3] p-1.5 dark:border-[#20362F] dark:bg-[#14221D]">
        <button
          type="button"
          onClick={() => switchTab('defense')}
          className={`flex items-center gap-2 rounded-xl px-4 py-2 text-sm font-semibold transition ${
            tab === 'defense'
              ? 'bg-[#0F3D2E] text-[#E8F7B4] shadow-xs dark:bg-[#1F7A5C] dark:text-white'
              : 'text-[#3D5248] hover:text-[#14261E] dark:text-[#C5D4CD] dark:hover:text-white'
          }`}
        >
          <ShieldAlert className="h-4 w-4" />
          ① 防穿帮红绿灯账本
        </button>
        <button
          type="button"
          onClick={() => switchTab('bagu')}
          className={`flex items-center gap-2 rounded-xl px-4 py-2 text-sm font-semibold transition ${
            tab === 'bagu'
              ? 'bg-[#0F3D2E] text-[#E8F7B4] shadow-xs dark:bg-[#1F7A5C] dark:text-white'
              : 'text-[#3D5248] hover:text-[#14261E] dark:text-[#C5D4CD] dark:hover:text-white'
          }`}
        >
          <BookOpen className="h-4 w-4" />
          ② 八股大白话扫盲 (42卡)
        </button>
        <button
          type="button"
          onClick={() => switchTab('algo')}
          className={`flex items-center gap-2 rounded-xl px-4 py-2 text-sm font-semibold transition ${
            tab === 'algo'
              ? 'bg-[#0F3D2E] text-[#E8F7B4] shadow-xs dark:bg-[#1F7A5C] dark:text-white'
              : 'text-[#3D5248] hover:text-[#14261E] dark:text-[#C5D4CD] dark:hover:text-white'
          }`}
        >
          <ListChecks className="h-4 w-4" />
          ③ 力扣 / 牛客刷题打卡
        </button>
        <button
          type="button"
          onClick={() => switchTab('notes')}
          className={`flex items-center gap-2 rounded-xl px-4 py-2 text-sm font-semibold transition ${
            tab === 'notes'
              ? 'bg-[#0F3D2E] text-[#E8F7B4] shadow-xs dark:bg-[#1F7A5C] dark:text-white'
              : 'text-[#3D5248] hover:text-[#14261E] dark:text-[#C5D4CD] dark:hover:text-white'
          }`}
        >
          <NotebookPen className="h-4 w-4" />
          ④ 我的面试笔记
        </button>
      </div>

      {/* 内容区 */}
      <div>
        {tab === 'defense' && <DefenseLedgerPage />}
        {tab === 'bagu' && <LearnPage key="prep-bagu" />}
        {tab === 'algo' && <LearnPage key="prep-algo" />}
        {tab === 'notes' && <StudyNotesPanel />}
      </div>
    </div>
  );
}

export default function PrepPage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-[45vh] items-center justify-center gap-2 text-sm text-[#65786E]">
          <Loader2 className="h-5 w-5 animate-spin text-[#0F3D2E]" />
          正在加载面试准备中心...
        </div>
      }
    >
      <PrepHubContent />
    </Suspense>
  );
}
