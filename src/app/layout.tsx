import type { Metadata } from 'next';
import './globals.css';
import { Navbar } from '@/components/Navbar';
import { ActiveTargetBar } from '@/components/ActiveTargetBar';
import { WorkflowStepper } from '@/components/WorkflowStepper';
import { WorkspaceProvider } from '@/components/WorkspaceProvider';

export const metadata: Metadata = {
  title: 'OfferPilot · 全流程极简求职工作台',
  description:
    '从写改简历、按 JD 定制、面试准备、模拟面试、左右对照复盘到一键回写简历的 6 步求职闭环工具。',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="zh-CN" suppressHydrationWarning>
      <body className="min-h-screen bg-[#F7F6F1] text-[#14261E] antialiased dark:bg-[#0C1411] dark:text-[#F1F5F3]">
        <WorkspaceProvider>
          <Navbar />
          <ActiveTargetBar />
          <div className="mx-auto flex min-h-[calc(100vh-140px)] w-full max-w-[1440px] flex-col gap-5 px-4 pt-5 pb-16 sm:px-6 lg:flex-row lg:items-start lg:gap-7">
            <WorkflowStepper />
            <main className="min-w-0 flex-1">{children}</main>
          </div>
          <footer className="border-t border-[#E5E3DA] bg-[#F7F6F1] py-6 text-center text-xs text-[#65786E] dark:border-[#20362F] dark:bg-[#0C1411] dark:text-[#889E94]">
            OfferPilot 5.0 · 独立隐私空间 · 写改简历 → 按 JD 定制 → 面试准备 → 模拟面试 → 面试复盘 → 回写简历
          </footer>
        </WorkspaceProvider>
      </body>
    </html>
  );
}
