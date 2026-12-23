'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { ArrowRight, Loader2 } from 'lucide-react';

export default function SandboxRedirectPage() {
  const router = useRouter();

  useEffect(() => {
    router.replace('/prep?tab=algo');
  }, [router]);

  return (
    <div className="flex min-h-[50vh] flex-col items-center justify-center gap-4 text-center">
      <Loader2 className="h-7 w-7 animate-spin text-[#0F3D2E] dark:text-[#9DE0C3]" />
      <div className="space-y-1">
        <h1 className="text-base font-bold text-[#14261E] dark:text-white">
          正在前往「面试准备 · 力扣/牛客刷题打卡」...
        </h1>
        <p className="text-sm text-[#65786E] dark:text-[#889E94]">
          按目标公司直达力扣/牛客原题并勾选打卡，省去臃肿站内代码编辑器。
        </p>
      </div>
      <Link
        href="/prep?tab=algo"
        className="minimal-btn-primary inline-flex items-center gap-1.5 rounded-xl px-4 py-2.5 text-sm"
      >
        立即进入刷题清单
        <ArrowRight className="h-4 w-4" />
      </Link>
    </div>
  );
}
