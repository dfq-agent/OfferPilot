import type { Metadata } from 'next';
import './globals.css';
import { Navbar } from '@/components/Navbar';

export const metadata: Metadata = {
  title: 'OfferPilot · 多智能体计算机简历优化与模拟面试系统',
  description:
    '基于 LangGraph 多智能体协同、数字人交互面试官、MCP GitHub 源码解析与动态评分门控代码沙箱的计算机校招平台',
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="zh-CN" className="dark">
      <body className="studio-canvas min-h-screen text-slate-100 antialiased selection:bg-sky-500/30 selection:text-sky-100">
        <Navbar />
        <main className="mx-auto max-w-[1440px] px-4 py-6 sm:px-6 lg:py-8">
          {children}
        </main>
      </body>
    </html>
  );
}
