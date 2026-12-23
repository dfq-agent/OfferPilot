'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { ArrowRight, Loader2 } from 'lucide-react';

/**
 * OfferPilot 3.0 已取消臃肿的站内手撕代码编辑器，
 * 升级为「备考清单 · 力扣/牛客可勾选原题打卡」，直接跳转至 /learn?tab=algo。
 */
export default function SandboxRedirectPage() {
  const router = useRouter();

  useEffect(() => {
    router.replace('/learn?tab=algo');
  }, [router]);

  return (
    <div className="flex min-h-[55vh] flex-col items-center justify-center gap-4 text-center">
      <Loader2 className="h-7 w-7 animate-spin text-blue-600 dark:text-blue-400" />
      <div className="space-y-1">
        <h1 className="text-base font-bold text-slate-900 dark:text-white">
          正在前往「备考清单 · 力扣/牛客刷题打卡」...
        </h1>
        <p className="text-sm text-slate-600 dark:text-slate-400">
          不再用低效站内玩具编辑器，直接按你的目标公司直达力扣/牛客原题并勾选打卡。
        </p>
      </div>
      <Link
        href="/learn?tab=algo"
        className="minimal-btn-primary inline-flex items-center gap-1.5 rounded-xl px-4 py-2.5 text-sm font-semibold"
      >
        立即进入刷题清单
        <ArrowRight className="h-4 w-4" />
      </Link>
    </div>
  );
}
