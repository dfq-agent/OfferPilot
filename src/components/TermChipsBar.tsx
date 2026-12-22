'use client';

import React, { useMemo } from 'react';
import { HelpCircle } from 'lucide-react';
import { matchKnowledgeTermsInText } from '@/data/knowledge-cards';
import { useWorkspace } from '@/components/WorkspaceProvider';

export function TermChipsBar({
  text,
  limit = 4,
  label = '不懂这些词？点一下 15 秒秒懂：',
}: {
  text: string;
  limit?: number;
  label?: string;
}) {
  const { openTermCard, learnProgress } = useWorkspace();
  const terms = useMemo(() => matchKnowledgeTermsInText(text, limit), [text, limit]);

  if (terms.length === 0) return null;

  return (
    <div className="flex flex-wrap items-center gap-1.5 pt-1">
      <span className="text-[10.5px] text-zinc-500">{label}</span>
      {terms.map((card) => {
        const mastered = (learnProgress[card.id]?.level || 0) > 0;
        return (
          <button
            key={card.id}
            type="button"
            onClick={() => openTermCard(card)}
            className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[10.5px] transition ${
              mastered
                ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-300 hover:bg-emerald-500/20'
                : 'border-zinc-700/90 bg-zinc-900/90 text-zinc-300 hover:border-zinc-500 hover:text-white'
            }`}
          >
            <HelpCircle className="h-2.5 w-2.5" />
            {card.term.split('（')[0]}
          </button>
        );
      })}
    </div>
  );
}
