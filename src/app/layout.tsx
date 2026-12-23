import type { Metadata } from 'next';
import './globals.css';
import { Navbar } from '@/components/Navbar';
import { ActiveTargetBar } from '@/components/ActiveTargetBar';
import { WorkspaceProvider } from '@/components/WorkspaceProvider';

export const metadata: Metadata = {
  title: 'OfferPilot · 计算机应届生全链路活态求职工作台',
  description:
    '围绕目标公司、岗位与 JD 实时联动的 1:1 A4 简历工坊、100+ 热门企业考情与面经情报、防穿帮红绿灯账本、扫盲与八股、投递作战台及多语言 ACM 刷题面试系统',
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="zh-CN" className="dark">
      <body className="minimal-canvas min-h-screen text-zinc-100 antialiased selection:bg-zinc-700 selection:text-white">
        <WorkspaceProvider>
          <Navbar />
          <ActiveTargetBar />
          <main className="mx-auto max-w-[1440px] px-4 py-5 sm:px-6 lg:py-6">
            {children}
          </main>
          <footer className="mt-12 border-t border-zinc-900 py-6 text-center text-[11px] text-zinc-500">
            OfferPilot 2.1 · 围绕目标公司实时联动的计算机求职工作台 · 独立浏览器隐私空间，支持整包档案导出与随时一键清空
          </footer>
        </WorkspaceProvider>
      </body>
    </html>
  );
}
