'use client';

import React, { useMemo, useState } from 'react';
import {
  ArrowUp,
  CheckCircle2,
  FileCheck2,
  RotateCcw,
  Sparkles,
  X,
} from 'lucide-react';
import {
  buildResumeFromCalibratedBlocks,
  IMPORT_SECTION_OPTIONS,
  type ImportBlockSection,
  type ImportTextBlock,
} from '@/lib/resume-import';
import type { StructuredResume } from '@/lib/resume-schema';

export interface PendingResumeImport {
  fileName: string;
  rawText: string;
  aiStructured: StructuredResume;
  initialBlocks: ImportTextBlock[];
  usedAiStructuring: boolean;
  detectedTwoColumn: boolean;
  pageCount: number;
}

interface ImportCalibrationModalProps {
  pending: PendingResumeImport | null;
  confirming: boolean;
  onCancel: () => void;
  onConfirm: (finalResume: StructuredResume, modeLabel: string) => void;
}

export function ImportCalibrationModal({
  pending,
  confirming,
  onCancel,
  onConfirm,
}: ImportCalibrationModalProps) {
  const [blocks, setBlocks] = useState<ImportTextBlock[]>(() => pending?.initialBlocks || []);
  const [modified, setModified] = useState(false);

  // 当 pending 切换为新文件时同步重置
  React.useEffect(() => {
    if (pending) {
      setBlocks(pending.initialBlocks);
      setModified(false);
    }
  }, [pending]);

  const previewResume = useMemo(() => {
    if (!pending) return null;
    if (!modified && pending.usedAiStructuring) {
      return pending.aiStructured;
    }
    return buildResumeFromCalibratedBlocks(blocks, pending.aiStructured);
  }, [pending, blocks, modified]);

  if (!pending || !previewResume) return null;

  const updateBlockSection = (id: string, section: ImportBlockSection) => {
    setModified(true);
    setBlocks((prev) => prev.map((b) => (b.id === id ? { ...b, section } : b)));
  };

  const updateBlockText = (id: string, text: string) => {
    setModified(true);
    setBlocks((prev) => prev.map((b) => (b.id === id ? { ...b, text } : b)));
  };

  const mergeWithPrevious = (idx: number) => {
    if (idx <= 0) return;
    setModified(true);
    setBlocks((prev) => {
      const next = [...prev];
      const cur = next[idx];
      const target = next[idx - 1];
      next[idx - 1] = {
        ...target,
        text: `${target.text} ${cur.text}`.replace(/\s+/g, ' ').trim(),
      };
      next.splice(idx, 1);
      return next;
    });
  };

  const internships = previewResume.experiences.filter((e) => e.type === 'internship');
  const projects = previewResume.experiences.filter((e) => e.type !== 'internship');

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#0F231B]/50 p-3 backdrop-blur-sm sm:p-5"
      onClick={onCancel}
    >
      <div
        className="minimal-card flex max-h-[90vh] w-full max-w-5xl flex-col overflow-hidden rounded-3xl shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* 顶栏 */}
        <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#E5E3DA] bg-white px-6 py-4 dark:border-[#20362F] dark:bg-[#14221D]">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1 rounded-full bg-[#0F3D2E] px-2.5 py-0.5 text-xs font-bold text-[#E8F7B4] dark:bg-[#1F7A5C]">
                <FileCheck2 className="h-3.5 w-3.5" />
                导入前 10 秒归属校准
              </span>
              {pending.usedAiStructuring && (
                <span className="inline-flex items-center gap-1 rounded-full bg-[#EBF4F0] px-2.5 py-0.5 text-xs font-bold text-[#0F3D2E] dark:bg-[#1F7A5C]/25 dark:text-[#9DE0C3]">
                  <Sparkles className="h-3 w-3" />
                  DeepSeek 已完成零编造清洗
                </span>
              )}
              {pending.detectedTwoColumn && (
                <span className="rounded-full bg-amber-100 px-2.5 py-0.5 text-xs font-semibold text-amber-900 dark:bg-amber-500/20 dark:text-amber-300">
                  已还原双栏排版
                </span>
              )}
            </div>
            <h2 className="mt-1.5 text-lg font-bold text-[#14261E] dark:text-white">
              核对「{pending.fileName}」分块归属（哪块归错直接改下拉，碎片点「并到上一块」）
            </h2>
          </div>

          <button
            type="button"
            onClick={onCancel}
            className="rounded-xl p-1.5 text-[#65786E] hover:bg-[#EFECE3] hover:text-[#14261E] dark:hover:bg-[#1D302A]"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* 主体左右双栏 */}
        <div className="grid flex-1 grid-cols-1 overflow-hidden lg:grid-cols-12">
          {/* 左：原文块手动划区校准列表 */}
          <div className="flex flex-col overflow-hidden border-b border-[#E5E3DA] lg:col-span-7 lg:border-r lg:border-b-0 dark:border-[#20362F]">
            <div className="flex items-center justify-between border-b border-[#ECEAE2] bg-[#FAF9F5] px-5 py-2.5 text-xs dark:border-[#20362F] dark:bg-[#121E1A]">
              <span className="font-semibold text-[#3D5248] dark:text-[#C5D4CD]">
                共抽出 {blocks.length} 个文本块 · {modified ? '已按你的手动划区实时重排' : '右侧可先看结构预览，若无误直接确认导入'}
              </span>
              {modified && (
                <button
                  type="button"
                  onClick={() => {
                    setBlocks(pending.initialBlocks);
                    setModified(false);
                  }}
                  className="inline-flex items-center gap-1 font-semibold text-[#0F3D2E] hover:underline dark:text-[#9DE0C3]"
                >
                  <RotateCcw className="h-3 w-3" />
                  恢复默认
                </button>
              )}
            </div>

            <div className="flex-1 space-y-2.5 overflow-y-auto p-4">
              {blocks.map((blk, idx) => {
                const secMeta =
                  IMPORT_SECTION_OPTIONS.find((o) => o.value === blk.section) ||
                  IMPORT_SECTION_OPTIONS[0];
                return (
                  <div
                    key={blk.id}
                    className={`rounded-2xl border p-3 transition ${
                      blk.section === 'ignore'
                        ? 'border-dashed border-rose-200 bg-rose-50/40 opacity-60 dark:border-rose-500/30 dark:bg-rose-500/5'
                        : 'border-[#E5E3DA] bg-white dark:border-[#20362F] dark:bg-[#14221D]'
                    }`}
                  >
                    <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-[11px] text-[#7B8E84]">#{idx + 1}</span>
                        <select
                          value={blk.section}
                          onChange={(e) =>
                            updateBlockSection(blk.id, e.target.value as ImportBlockSection)
                          }
                          className={`rounded-lg border border-transparent px-2 py-1 text-xs font-bold focus:outline-none ${secMeta.badgeClass}`}
                        >
                          {IMPORT_SECTION_OPTIONS.map((opt) => (
                            <option
                              key={opt.value}
                              value={opt.value}
                              className="bg-white text-slate-900"
                            >
                              {opt.label}
                            </option>
                          ))}
                        </select>
                      </div>

                      {idx > 0 && (
                        <button
                          type="button"
                          onClick={() => mergeWithPrevious(idx)}
                          title="如果这行是被 PDF 拆断的碎片（如半句技能或型号），点一下合并到上一块"
                          className="inline-flex items-center gap-1 rounded-lg border border-[#E5E3DA] bg-[#F7F6F1] px-2 py-0.5 text-[11px] font-medium text-[#495C52] hover:border-[#0F3D2E] hover:text-[#0F3D2E] dark:border-[#243D35] dark:bg-[#182823] dark:text-[#C5D4CD]"
                        >
                          <ArrowUp className="h-3 w-3" />
                          并到上一块
                        </button>
                      )}
                    </div>

                    <textarea
                      rows={Math.min(4, Math.max(1, Math.ceil(blk.text.length / 44)))}
                      value={blk.text}
                      onChange={(e) => updateBlockText(blk.id, e.target.value)}
                      className="w-full resize-none rounded-xl border border-[#ECEAE2] bg-[#FAF9F5] px-2.5 py-1.5 text-xs leading-relaxed text-[#14261E] focus:border-[#0F3D2E] focus:outline-none dark:border-[#243D35] dark:bg-[#101C18] dark:text-[#E9F1ED]"
                    />
                  </div>
                );
              })}
            </div>
          </div>

          {/* 右：实时结构化落盘预览 */}
          <div className="flex flex-col overflow-hidden bg-[#F7F6F1] lg:col-span-5 dark:bg-[#101C18]">
            <div className="border-b border-[#ECEAE2] px-5 py-2.5 text-xs font-bold text-[#0F3D2E] dark:border-[#20362F] dark:text-[#9DE0C3]">
              导入后实时结构预览（{modified ? '已按你的手动划区生成' : pending.usedAiStructuring ? 'AI 智能清洗版' : '规则清洗版'}）
            </div>
            <div className="flex-1 space-y-3 overflow-y-auto p-4 text-xs">
              <div className="rounded-2xl border border-[#E5E3DA] bg-white p-3.5 dark:border-[#20362F] dark:bg-[#14221D]">
                <div className="font-bold text-[#0F3D2E] dark:text-[#9DE0C3]">1. 基本信息</div>
                <div className="mt-1.5 space-y-1 text-[#3D5248] dark:text-[#C5D4CD]">
                  <div>
                    姓名：<strong>{previewResume.profile.name || '待补全'}</strong> · 意向：
                    <strong>{previewResume.profile.targetRole || '待补全'}</strong>
                  </div>
                  <div className="truncate">
                    电话：{previewResume.profile.phone || '—'} · 邮箱：{previewResume.profile.email || '—'}
                  </div>
                  {previewResume.profile.github && (
                    <div className="truncate">GitHub：{previewResume.profile.github}</div>
                  )}
                </div>
              </div>

              <div className="rounded-2xl border border-[#E5E3DA] bg-white p-3.5 dark:border-[#20362F] dark:bg-[#14221D]">
                <div className="font-bold text-[#0F3D2E] dark:text-[#9DE0C3]">
                  2. 教育背景（{previewResume.education.length} 段）
                </div>
                {previewResume.education.length === 0 ? (
                  <p className="mt-1 text-[#7B8E84]">暂未识别到教育经历，可在左侧把对应块改成「教育背景」</p>
                ) : (
                  <ul className="mt-1.5 space-y-1 text-[#3D5248] dark:text-[#C5D4CD]">
                    {previewResume.education.map((e) => (
                      <li key={e.id}>
                        • <strong>{e.school}</strong> {e.major} {e.degree} {e.period}
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              <div className="rounded-2xl border border-[#E5E3DA] bg-white p-3.5 dark:border-[#20362F] dark:bg-[#14221D]">
                <div className="font-bold text-[#0F3D2E] dark:text-[#9DE0C3]">
                  3. 专业技能（{previewResume.skills.length} 组）
                </div>
                {previewResume.skills.length === 0 ? (
                  <p className="mt-1 text-[#7B8E84]">暂未识别到技能，可在左侧把对应块改成「专业技能」</p>
                ) : (
                  <ul className="mt-1.5 space-y-1 text-[#3D5248] dark:text-[#C5D4CD]">
                    {previewResume.skills.slice(0, 5).map((s) => (
                      <li key={s.id} className="line-clamp-2">
                        • <strong>{s.category}：</strong>
                        {s.items}
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              <div className="rounded-2xl border border-[#E5E3DA] bg-white p-3.5 dark:border-[#20362F] dark:bg-[#14221D]">
                <div className="font-bold text-[#0F3D2E] dark:text-[#9DE0C3]">
                  4. 实习（{internships.length} 段）与项目（{projects.length} 段）
                </div>
                {previewResume.experiences.length === 0 ? (
                  <p className="mt-1 text-[#7B8E84]">暂未识别到经历，可在左侧改归属为「实习经历/项目经历」</p>
                ) : (
                  <ul className="mt-1.5 space-y-1.5 text-[#3D5248] dark:text-[#C5D4CD]">
                    {previewResume.experiences.map((exp) => (
                      <li key={exp.id}>
                        •{' '}
                        <span className="rounded bg-[#EFECE3] px-1.5 py-0.5 text-[10px] font-bold dark:bg-[#1D302A]">
                          {exp.type === 'internship' ? '实习' : '项目'}
                        </span>{' '}
                        <strong>{exp.title}</strong>（{exp.bullets.length} 条要点）
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </div>
          </div>
        </div>

        {/* 底栏按钮 */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#E5E3DA] bg-white px-6 py-3.5 dark:border-[#20362F] dark:bg-[#14221D]">
          <span className="text-xs text-[#65786E] dark:text-[#889E94]">
            导入后仍可随时在主编辑器里自由增删改字，右侧 1:1 A4 实时预览。
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onCancel}
              className="minimal-btn-secondary rounded-xl px-4 py-2 text-xs font-semibold"
            >
              取消
            </button>
            <button
              type="button"
              disabled={confirming}
              onClick={() =>
                onConfirm(
                  previewResume,
                  modified
                    ? '手动划区校准'
                    : pending.usedAiStructuring
                    ? 'AI 零编造智能清洗'
                    : '规则清洗'
                )
              }
              className="minimal-btn-primary inline-flex items-center gap-1.5 rounded-xl px-5 py-2 text-xs font-bold disabled:opacity-50"
            >
              <CheckCircle2 className="h-4 w-4" />
              {confirming ? '正在写入编辑器...' : '确认导入到简历编辑器'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
