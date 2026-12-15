import type { Metadata } from 'next';
import './globals.css';
import { Navbar } from '@/components/Navbar';

export const metadata: Metadata = {
  title: 'OfferPilot · 计算机简历优化与模拟面试系统',
  description:
    '面向计算机应届生的简历深度诊断、GitHub 真实源码核验与全真模拟技术面试平台',
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="zh-CN" className="dark">
      <body className="minimal-canvas min-h-screen text-zinc-100 antialiased selection:bg-zinc-700 selection:text-white">
        <Navbar />
        <main className="mx-auto max-w-[1360px] px-4 py-7 sm:px-6 lg:py-9">
          {children}
        </main>
      </body>
    </html>
  );
}
