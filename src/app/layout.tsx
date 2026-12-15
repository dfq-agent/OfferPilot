import type { Metadata } from 'next';
import './globals.css';
import { Navbar } from '@/components/Navbar';

export const metadata: Metadata = {
  title: 'OfferPilot · 多智能体计算机简历优化与模拟面试系统',
  description:
    '基于 LangGraph 多智能体协同、MCP GitHub 源码解析与浏览器 Web Worker 代码判题沙箱的计算机校招模拟考核平台',
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="zh-CN">
      <body className="min-h-screen bg-slate-50 text-slate-900">
        <Navbar />
        <main className="mx-auto max-w-[1440px] px-4 py-6 sm:px-6">{children}</main>
      </body>
    </html>
  );
}
