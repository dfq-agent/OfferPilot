'use client';

import React from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  ArrowDown,
  ClipboardList,
  FilePenLine,
  FileSearch,
  FileText,
  MessagesSquare,
  Play,
  RotateCcw,
  SlidersHorizontal,
} from 'lucide-react';
import { useWorkspace } from '@/components/WorkspaceProvider';

interface FlowStep {
  num: string;
  label: string;
  href: string;
  icon: React.ComponentType<{ className?: string }>;
  matchPaths: string[];
}

const FLOW_STEPS: FlowStep[] = [
  {
    num: '01',
    label: '写改简历',
    href: '/',
    icon: FileText,
    matchPaths: ['/'],
  },
  {
    num: '02',
    label: '按 JD 定制',
    href: '/tailor',
    icon: SlidersHorizontal,
    matchPaths: ['/tailor'],
  },
  {
    num: '03',
    label: '面试准备',
    href: '/prep',
    icon: ClipboardList,
    matchPaths: ['/prep', '/learn', '/defense'],
  },
  {
    num: '04',
    label: '模拟面试',
    href: '/mock',
    icon: MessagesSquare,
    matchPaths: ['/mock', '/interview'],
  },
  {
    num: '05',
    label: '面试复盘',
    href: '/review',
    icon: FileSearch,
    matchPaths: ['/review'],
  },
  {
    num: '06',
    label: '回写简历',
    href: '/writeback',
    icon: FilePenLine,
    matchPaths: ['/writeback'],
  },
];

function getActiveStepIndex(pathname: string): number {
  for (let i = 0; i < FLOW_STEPS.length; i++) {
    const step = FLOW_STEPS[i];
    if (step.href === '/' && pathname === '/') return 0;
    if (
      step.href !== '/' &&
      step.matchPaths.some((p) => pathname === p || pathname.startsWith(`${p}/`))
    ) {
      return i;
    }
  }
  return -1;
}

export function WorkflowStepper() {
  const pathname = usePathname();
  const { recentSessions } = useWorkspace();

  // 沉浸式面试通话页隐藏侧边步进器，腾出专注对话空间
  if (pathname.startsWith('/interview/')) {
    return null;
  }

  const activeIdx = getActiveStepIndex(pathname);
  const displayNum = activeIdx >= 0 ? FLOW_STEPS[activeIdx].num : '--';
  const ongoingSession = recentSessions.find((s) => s.stage !== 'completed') || null;

  return (
    <aside
      aria-label="求职 6 步闭环流程"
      className="w-full shrink-0 lg:sticky lg:top-20 lg:w-[232px]"
    >
      {/* 桌面端左侧竖排 6 步闭环 + 右侧「下一轮」纵向回环箭头 */}
      <div className="hidden lg:block">
        <div className="mb-3 flex items-center justify-between px-1">
          <span className="text-xs font-semibold tracking-wide text-[#65786E] dark:text-[#889E94]">
            求职 6 步闭环
          </span>
          <span className="font-mono text-xs font-semibold tracking-widest text-[#65786E] dark:text-[#889E94]">
            {displayNum} / 06
          </span>
        </div>

        {ongoingSession && (
          <Link
            href={`/interview/${ongoingSession.id}`}
            className="mb-3 flex w-full items-center justify-center gap-1.5 rounded-xl border border-[#0F3D2E]/25 bg-[#EBF4F0] px-3 py-2 text-xs font-semibold text-[#0F3D2E] transition hover:bg-[#DCECE5] dark:border-[#26916D]/40 dark:bg-[#1F7A5C]/20 dark:text-[#9DE0C3]"
          >
            <Play className="h-3.5 w-3.5 shrink-0" />
            回到进行中的面试
          </Link>
        )}

        {/* 固定节距竖排卡片（每步 52px + 箭头 16px = 68px）+ 右侧精确对齐的「下一轮」回环 */}
        <div className="flex items-stretch">
          <div className="w-[184px] shrink-0">
            {FLOW_STEPS.map((step, idx) => {
              const Icon = step.icon;
              const isActive = idx === activeIdx;
              return (
                <div key={step.href}>
                  <Link
                    href={step.href}
                    className={`group flex h-[52px] w-full items-center gap-3 rounded-2xl border px-3.5 transition-all duration-200 ${
                      isActive
                        ? 'border-[#0F3D2E] bg-[#0F3D2E] text-[#E8F7B4] shadow-[0_12px_24px_-10px_rgba(15,61,46,0.5)] dark:border-[#26916D] dark:bg-[#164A39] dark:text-[#E8F7B4]'
                        : 'border-[#E5E3DA] bg-white text-[#3D5248] hover:border-[#0F3D2E]/40 hover:text-[#0F3D2E] hover:shadow-xs dark:border-[#20362F] dark:bg-[#121E1A] dark:text-[#C5D4CD] dark:hover:border-[#26916D]/60 dark:hover:text-white'
                    }`}
                  >
                    <Icon
                      className={`h-4.5 w-4.5 shrink-0 stroke-[1.85] transition-transform group-hover:scale-105 ${
                        isActive
                          ? 'text-[#E8F7B4]'
                          : 'text-[#5A6E64] group-hover:text-[#0F3D2E] dark:text-[#889E94] dark:group-hover:text-[#E8F7B4]'
                      }`}
                    />
                    <span
                      className={`truncate text-[14px] tracking-tight ${
                        isActive ? 'font-bold text-[#E8F7B4]' : 'font-semibold'
                      }`}
                    >
                      {step.label}
                    </span>
                    <span
                      className={`ml-auto font-mono text-[11px] ${
                        isActive ? 'text-[#E8F7B4]/75' : 'text-[#96A69E] dark:text-[#5B776C]'
                      }`}
                    >
                      {step.num}
                    </span>
                  </Link>

                  {idx < FLOW_STEPS.length - 1 && (
                    <div
                      aria-hidden="true"
                      className="flex h-[16px] items-center justify-center text-[#96A69E] dark:text-[#4F6B60]"
                    >
                      <ArrowDown className="h-3 w-3 stroke-[2]" />
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          {/* 右侧标志性「下一轮」纵向闭环回环箭头：从第 6 步（y=366）精准回指第 3 步（y=162） */}
          <div className="relative w-[48px] shrink-0" style={{ height: 392 }}>
            <svg
              viewBox="0 0 48 392"
              fill="none"
              className="h-full w-full text-[#7FA393] dark:text-[#3A6B5A]"
              aria-hidden="true"
            >
              {/* 第 6 步中心 y=366，第 3 步中心 y=162 */}
              <path
                d="M 2 366 L 20 366 Q 30 366 30 356 L 30 172 Q 30 162 20 162 L 6 162"
                stroke="currentColor"
                strokeWidth="1.5"
                strokeLinecap="round"
              />
              <path
                d="M 11 157 L 5 162 L 11 167"
                stroke="currentColor"
                strokeWidth="1.5"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
            <Link
              href="/prep"
              title="带着校准后的新简历进入下一轮面试准备"
              className="absolute top-[264px] left-[30px] -translate-x-1/2 -translate-y-1/2 rounded-full border border-[#8BAE9F] bg-[#F7F6F1] px-1.5 py-2 text-[11px] font-semibold leading-tight text-[#0F3D2E] transition hover:bg-[#0F3D2E] hover:text-[#E8F7B4] dark:border-[#3A6B5A] dark:bg-[#0C1411] dark:text-[#9DE0C3] dark:hover:bg-[#1F7A5C] dark:hover:text-white"
              style={{ writingMode: 'vertical-rl' }}
            >
              下一轮
            </Link>
          </div>
        </div>
      </div>

      {/* 移动端 / 平板端：紧凑 3×2 网格 + 下一轮按钮，保证内容区不挤压 */}
      <div className="space-y-2.5 lg:hidden">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span className="text-xs font-semibold text-[#65786E] dark:text-[#889E94]">
              求职 6 步闭环 · {displayNum} / 06
            </span>
            {ongoingSession && (
              <Link
                href={`/interview/${ongoingSession.id}`}
                className="inline-flex items-center gap-1 rounded-full border border-[#0F3D2E]/25 bg-[#EBF4F0] px-2.5 py-0.5 text-[11px] font-semibold text-[#0F3D2E] dark:border-[#26916D]/40 dark:bg-[#1F7A5C]/20 dark:text-[#9DE0C3]"
              >
                <Play className="h-3 w-3" />
                回到面试
              </Link>
            )}
          </div>
          <Link
            href="/prep"
            className="inline-flex items-center gap-1 rounded-full border border-[#8BAE9F] bg-white px-2.5 py-0.5 text-[11px] font-semibold text-[#0F3D2E] dark:border-[#3A6B5A] dark:bg-[#121E1A] dark:text-[#9DE0C3]"
          >
            <RotateCcw className="h-3 w-3" />
            下一轮
          </Link>
        </div>

        <div className="grid grid-cols-3 gap-2 sm:grid-cols-6">
          {FLOW_STEPS.map((step, idx) => {
            const Icon = step.icon;
            const isActive = idx === activeIdx;
            return (
              <Link
                key={step.href}
                href={step.href}
                className={`flex flex-col items-center justify-center gap-1 rounded-xl border py-2.5 text-center transition ${
                  isActive
                    ? 'border-[#0F3D2E] bg-[#0F3D2E] text-[#E8F7B4] shadow-sm dark:border-[#26916D] dark:bg-[#164A39]'
                    : 'border-[#E5E3DA] bg-white text-[#3D5248] dark:border-[#20362F] dark:bg-[#121E1A] dark:text-[#C5D4CD]'
                }`}
              >
                <Icon className="h-4 w-4" />
                <span className="text-xs font-semibold">{step.label}</span>
              </Link>
            );
          })}
        </div>
      </div>
    </aside>
  );
}
