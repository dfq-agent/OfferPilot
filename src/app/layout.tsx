import type { Metadata } from 'next';
import './globals.css';
import { Navbar } from '@/components/Navbar';

export const metadata: Metadata = {
  title: 'OfferPilot · 多智能体计算机简历优化与数字人模拟面试系统',
  description:
    '基于 LangGraph 多分支多智能体协同、MCP GitHub 源码核验、数字人实时语音面试官与浏览器 Web Worker 评分门控代码沙箱的计算机校招考核平台',
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="zh-CN">
      <body className="min-h-screen antialiased selection:bg-blue-600/15 selection:text-blue-900">
        <Navbar />
        <main className="mx-auto max-w-[1440px] px-4 py-6 sm:px-6 lg:px-8">{children}</main>
      </body>
    </html>
  );
}
