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
    <div className="flex flex-wrap items-center gap-2 pt-1.5">
      <span className="text-xs font-medium text-slate-500 dark:text-slate-400">{label}</span>
      {terms.map((card) => {
        const mastered = (learnProgress[card.id]?.level || 0) > 0;
        return (
          <button
            key={card.id}
            type="button"
            onClick={() => openTermCard(card)}
            className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-xs font-medium transition ${
              mastered
                ? 'border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100 dark:border-emerald-500/35 dark:bg-emerald-500/15 dark:text-emerald-300'
                : 'border-slate-200 bg-slate-50 text-slate-700 hover:border-blue-400 hover:bg-blue-50 hover:text-blue-700 dark:border-slate-700 dark:bg-slate-800/80 dark:text-slate-200 dark:hover:border-blue-500'
            }`}
          >
            <HelpCircle className="h-3.5 w-3.5 shrink-0" />
            {card.term.split('（')[0]}
          </button>
        );
      })}
    </div>
  );
}
