'use client';

import React from 'react';
import { HelpCircle } from 'lucide-react';
import { matchKnowledgeTermsInText } from '@/data/knowledge-cards';
import { useWorkspace } from '@/components/WorkspaceProvider';

interface TermChipsBarProps {
  text: string;
  limit?: number;
  label?: string;
}

export function TermChipsBar({
  text,
  limit = 4,
  label = '名词不懂点一下（15 秒听懂）：',
}: TermChipsBarProps) {
  const { openTermCard } = useWorkspace();
  const matched = matchKnowledgeTermsInText(text, limit);

  if (matched.length === 0) return null;

  return (
    <div className="mt-2 flex flex-wrap items-center gap-1.5">
      <span className="text-xs font-medium text-[#65786E] dark:text-[#889E94]">{label}</span>
      {matched.map((card) => (
        <button
          key={card.id}
          type="button"
          onClick={() => openTermCard(card)}
          className="inline-flex items-center gap-1 rounded-full border border-[#D4E2DA] bg-[#EBF4F0] px-2.5 py-0.5 text-xs font-semibold text-[#0F3D2E] transition hover:border-[#0F3D2E] hover:bg-[#DCECE5] dark:border-[#1F7A5C]/40 dark:bg-[#1F7A5C]/20 dark:text-[#9DE0C3] dark:hover:border-[#26916D]"
          title={`点击 15 秒听懂「${card.term}」`}
        >
          <HelpCircle className="h-3 w-3 opacity-80" />
          {card.term.split(' / ')[0]}
        </button>
      ))}
    </div>
  );
}
