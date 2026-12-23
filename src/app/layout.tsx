import type { Metadata } from 'next';
import './globals.css';
import { Navbar } from '@/components/Navbar';
import { ActiveTargetBar } from '@/components/ActiveTargetBar';
import { WorkspaceProvider } from '@/components/WorkspaceProvider';

export const metadata: Metadata = {
  title: 'OfferPilot · 计算机求职高效工作台',
  description:
    '围绕目标公司与 JD 实时联动的 1:1 A4 简历工坊、逐句大白话吃透、109 家热门企业考情与近期面经核验、防穿帮红绿灯账本、八股与力扣刷题打卡、投递作战台',
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="zh-CN" suppressHydrationWarning>
      <body className="minimal-canvas min-h-screen text-slate-900 antialiased selection:bg-blue-100 selection:text-blue-900 dark:text-slate-100 dark:selection:bg-blue-900/60 dark:selection:text-white">
        <WorkspaceProvider>
          <Navbar />
          <ActiveTargetBar />
          <main className="mx-auto max-w-[1440px] px-4 py-6 sm:px-6 lg:py-8">
            {children}
          </main>
          <footer className="mt-14 border-t border-slate-200 py-7 text-center text-xs text-slate-500 dark:border-slate-800 dark:text-slate-400">
            OfferPilot · 极致实用的计算机求职工作台 · 独立浏览器隐私空间，支持整包档案导出与随时一键清空
          </footer>
        </WorkspaceProvider>
      </body>
    </html>
  );
}
