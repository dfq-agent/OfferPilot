'use client';

import React from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  ArrowRight,
  ClipboardList,
  FilePenLine,
  FileSearch,
  FileText,
  MessagesSquare,
  Play,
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

  // 在沉浸式面试通话页或投递作战台页隐藏大步进器，腾出干净专注空间
  if (pathname.startsWith('/interview/') || pathname.startsWith('/apply')) {
    return null;
  }

  const activeIdx = getActiveStepIndex(pathname);
  const displayNum = activeIdx >= 0 ? FLOW_STEPS[activeIdx].num : '01';
  const ongoingSession = recentSessions.find((s) => s.stage !== 'completed') || null;

  return (
    <section
      aria-label="求职 6 步闭环流程"
      className="mx-auto w-full max-w-[1280px] px-4 pt-6 pb-2 sm:px-6"
    >
      {/* 极简顶部说明与进度计数 */}
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <span className="text-xs font-medium tracking-wide text-[#65786E] dark:text-[#889E94]">
            全流程求职闭环 · 点任意一步即刻切换
          </span>
          {ongoingSession && (
            <Link
              href={`/interview/${ongoingSession.id}`}
              className="inline-flex items-center gap-1 rounded-full border border-[#0F3D2E]/25 bg-[#EBF4F0] px-2.5 py-0.5 text-xs font-semibold text-[#0F3D2E] transition hover:bg-[#DCECE5] dark:border-[#26916D]/40 dark:bg-[#1F7A5C]/20 dark:text-[#9DE0C3]"
            >
              <Play className="h-3 w-3" />
              回到进行中的面试
            </Link>
          )}
        </div>
        <div className="font-mono text-xs font-semibold tracking-widest text-[#65786E] dark:text-[#889E94]">
          {displayNum} / 06
        </div>
      </div>

      {/* 桌面端：完整复刻「6 张大圆角卡片 + 箭头 + 下方『下一轮』闭环回环」 */}
      <div className="hidden md:block">
        <div className="grid grid-cols-6 items-center gap-4 lg:gap-5">
          {FLOW_STEPS.map((step, idx) => {
            const Icon = step.icon;
            const isActive = idx === activeIdx;
            return (
              <div key={step.href} className="relative flex items-center">
                <Link
                  href={step.href}
                  className={`group flex h-[112px] w-full flex-col items-center justify-center gap-2.5 rounded-2xl border transition-all duration-200 ${
                    isActive
                      ? 'scale-[1.03] border-[#0F3D2E] bg-[#0F3D2E] text-[#E8F7B4] shadow-[0_14px_30px_-10px_rgba(15,61,46,0.45)] dark:border-[#26916D] dark:bg-[#164A39] dark:text-[#E8F7B4]'
                      : 'border-[#E5E3DA] bg-white text-[#3D5248] hover:-translate-y-0.5 hover:border-[#0F3D2E]/35 hover:text-[#0F3D2E] hover:shadow-sm dark:border-[#20362F] dark:bg-[#121E1A] dark:text-[#C5D4CD] dark:hover:border-[#26916D]/60 dark:hover:text-white'
                  }`}
                >
                  <Icon
                    className={`h-6 w-6 stroke-[1.75] transition-transform group-hover:scale-105 ${
                      isActive ? 'text-[#E8F7B4]' : 'text-[#5A6E64] group-hover:text-[#0F3D2E] dark:text-[#889E94] dark:group-hover:text-[#E8F7B4]'
                    }`}
                  />
                  <span
                    className={`text-[15px] tracking-tight ${
                      isActive ? 'font-bold text-[#E8F7B4]' : 'font-semibold'
                    }`}
                  >
                    {step.label}
                  </span>
                </Link>

                {/* 右侧步骤连接箭头 */}
                {idx < FLOW_STEPS.length - 1 && (
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute -right-3.5 lg:-right-4 z-10 flex items-center justify-center text-[#96A69E] dark:text-[#4F6B60]"
                  >
                    <ArrowRight className="h-3.5 w-3.5 stroke-[2]" />
                  </div>
                )}
              </div>
            );
          })}
        </div>

        {/* 底部标志性「下一轮」闭环回环箭头：从第 6 步（回写简历）回指第 3 步（面试准备） */}
        <div className="relative mt-1 h-12 w-full">
          <svg
            viewBox="0 0 1200 52"
            fill="none"
            preserveAspectRatio="none"
            className="h-full w-full text-[#7FA393] dark:text-[#3A6B5A]"
            aria-hidden="true"
          >
            {/* 第 6 列中心 ≈ x=1100，第 3 列中心 ≈ x=500 */}
            <path
              d="M 1100 0 L 1100 24 Q 1100 34 1090 34 L 510 34 Q 500 34 500 24 L 500 5"
              stroke="currentColor"
              strokeWidth="1.5"
              strokeLinecap="round"
            />
            <path
              d="M 494 11 L 500 4 L 506 11"
              stroke="currentColor"
              strokeWidth="1.5"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
          <Link
            href="/prep"
            title="带着校准后的新简历进入下一轮面试准备"
            className="absolute top-[22px] left-[66.66%] -translate-x-1/2 rounded-full border border-[#8BAE9F] bg-[#F7F6F1] px-4 py-0.5 text-xs font-semibold text-[#0F3D2E] transition hover:bg-[#0F3D2E] hover:text-[#E8F7B4] dark:border-[#3A6B5A] dark:bg-[#0C1411] dark:text-[#9DE0C3] dark:hover:bg-[#1F7A5C] dark:hover:text-white"
          >
            下一轮
          </Link>
        </div>
      </div>

      {/* 移动端：干净 3×2 网格，杜绝横向截断 */}
      <div className="grid grid-cols-3 gap-2 md:hidden">
        {FLOW_STEPS.map((step, idx) => {
          const Icon = step.icon;
          const isActive = idx === activeIdx;
          return (
            <Link
              key={step.href}
              href={step.href}
              className={`flex flex-col items-center justify-center gap-1.5 rounded-xl border py-3 text-center transition ${
                isActive
                  ? 'border-[#0F3D2E] bg-[#0F3D2E] text-[#E8F7B4] shadow-sm dark:border-[#26916D] dark:bg-[#164A39]'
                  : 'border-[#E5E3DA] bg-white text-[#3D5248] dark:border-[#20362F] dark:bg-[#121E1A] dark:text-[#C5D4CD]'
              }`}
            >
              <Icon className="h-4.5 w-4.5" />
              <span className="text-xs font-semibold">{step.label}</span>
            </Link>
          );
        })}
      </div>
    </section>
  );
}
