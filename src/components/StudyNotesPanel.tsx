'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import {
  Check,
  CheckCircle2,
  Copy,
  Download,
  Edit3,
  Loader2,
  NotebookPen,
  Plus,
  Search,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import {
  buildStudyNotesMarkdown,
  STUDY_NOTE_CATEGORIES,
  studyNoteStatusLabel,
  type StudyNote,
  type StudyNoteStatus,
} from '@/lib/study-notes';

const STATUS_STYLE: Record<StudyNoteStatus, string> = {
  unverified: 'bg-rose-100 text-rose-800 dark:bg-rose-500/20 dark:text-rose-300',
  shaky: 'bg-amber-100 text-amber-900 dark:bg-amber-500/20 dark:text-amber-300',
  defended: 'bg-[#EBF4F0] text-[#0F3D2E] dark:bg-[#1F7A5C]/25 dark:text-[#9DE0C3]',
};

export function StudyNotesPanel() {
  const [notes, setNotes] = useState<StudyNote[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('全部');
  const [statusFilter, setStatusFilter] = useState<'all' | StudyNoteStatus>('all');
  const [copiedId, setCopiedId] = useState('');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editDraft, setEditDraft] = useState<{
    title: string;
    category: string;
    company: string;
    plainExplanation: string;
    spokenScript: string;
    userMemo: string;
  } | null>(null);
  const [savingEdit, setSavingEdit] = useState(false);

  // 手动新增笔记弹窗
  const [showAddForm, setShowAddForm] = useState(false);
  const [newTitle, setNewTitle] = useState('');
  const [newCategory, setNewCategory] = useState<string>('AI Agent / 大模型');
  const [newCompany, setNewCompany] = useState('');
  const [newPlain, setNewPlain] = useState('');
  const [newScript, setNewScript] = useState('');
  const [creating, setCreating] = useState(false);

  const loadNotes = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/notes');
      if (res.ok) {
        const data = await res.json();
        setNotes(Array.isArray(data.notes) ? data.notes : []);
      }
    } catch {
      // ignore
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadNotes();
  }, [loadNotes]);

  const categories = useMemo(() => {
    const set = new Set<string>();
    for (const n of notes) {
      if (n.category) set.add(n.category);
    }
    return ['全部', ...Array.from(set)];
  }, [notes]);

  const filteredNotes = useMemo(() => {
    const kw = search.trim().toLowerCase();
    return notes.filter((n) => {
      if (categoryFilter !== '全部' && n.category !== categoryFilter) return false;
      if (statusFilter !== 'all' && n.status !== statusFilter) return false;
      if (!kw) return true;
      const hay = [
        n.title,
        n.category,
        n.company,
        n.plainExplanation,
        n.spokenScript,
        n.userMemo,
        ...n.tags,
        ...n.keyPoints,
      ]
        .join(' ')
        .toLowerCase();
      return hay.includes(kw);
    });
  }, [notes, search, categoryFilter, statusFilter]);

  const counts = useMemo(
    () => ({
      total: notes.length,
      unverified: notes.filter((n) => n.status === 'unverified').length,
      shaky: notes.filter((n) => n.status === 'shaky').length,
      defended: notes.filter((n) => n.status === 'defended').length,
    }),
    [notes]
  );

  const handleStatusChange = async (note: StudyNote, nextStatus: StudyNoteStatus) => {
    setNotes((prev) =>
      prev.map((n) => (n.id === note.id ? { ...n, status: nextStatus } : n))
    );
    await fetch('/api/notes', {
      method: 'PATCH',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ id: note.id, status: nextStatus }),
    }).catch(() => {});
  };

  const handleDelete = async (id: string) => {
    setNotes((prev) => prev.filter((n) => n.id !== id));
    await fetch(`/api/notes?id=${encodeURIComponent(id)}`, {
      method: 'DELETE',
    }).catch(() => {});
  };

  const startEdit = (note: StudyNote) => {
    setEditingId(note.id);
    setEditDraft({
      title: note.title,
      category: note.category,
      company: note.company,
      plainExplanation: note.plainExplanation,
      spokenScript: note.spokenScript,
      userMemo: note.userMemo,
    });
  };

  const saveEdit = async () => {
    if (!editingId || !editDraft || savingEdit) return;
    setSavingEdit(true);
    try {
      const res = await fetch('/api/notes', {
        method: 'PATCH',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          id: editingId,
          ...editDraft,
        }),
      });
      if (res.ok) {
        const data = await res.json();
        setNotes((prev) => prev.map((n) => (n.id === editingId ? data.note : n)));
        setEditingId(null);
        setEditDraft(null);
      }
    } finally {
      setSavingEdit(false);
    }
  };

  const handleCreateManual = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTitle.trim() || creating) return;
    setCreating(true);
    try {
      const res = await fetch('/api/notes', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          title: newTitle.trim(),
          category: newCategory,
          company: newCompany.trim(),
          plainExplanation: newPlain.trim(),
          spokenScript: newScript.trim(),
          origin: 'manual',
          status: 'unverified',
        }),
      });
      if (res.ok) {
        const data = await res.json();
        setNotes((prev) => [data.note, ...prev.filter((x) => x.id !== data.note.id)]);
        setNewTitle('');
        setNewCompany('');
        setNewPlain('');
        setNewScript('');
        setShowAddForm(false);
      }
    } finally {
      setCreating(false);
    }
  };

  const handleExportMd = () => {
    const md = buildStudyNotesMarkdown(filteredNotes);
    const blob = new Blob([md], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `我的面试笔记-${new Date().toISOString().slice(0, 10)}.md`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const copyScript = async (id: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      setTimeout(() => setCopiedId(''), 1800);
    } catch {
      // ignore
    }
  };

  return (
    <div className="space-y-5">
      {/* 顶栏说明与操作 */}
      <div className="minimal-card space-y-4 rounded-3xl p-5 sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-[#0F3D2E] px-3 py-1 text-xs font-bold text-[#E8F7B4] dark:bg-[#1F7A5C]">
                <NotebookPen className="h-3.5 w-3.5" />
                个人持续积累 · 面试成长笔记本
              </span>
              <span className="text-xs font-semibold text-[#5A6B62] dark:text-[#9DB2A7]">
                共 {counts.total} 条（待消化 {counts.unverified} · 复习中 {counts.shaky} · 已吃透 {counts.defended}）
              </span>
            </div>
            <p className="mt-2 text-sm text-[#5A6B62] dark:text-[#9DB2A7]">
              你在模拟面试「旁听 AI 助教」里问懂的知识点、以及「面试复盘」一键收藏的失分题，都会长期沉淀在这里；越面越厚，考前 10 分钟刷一遍最管用。
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setShowAddForm((v) => !v)}
              className="minimal-btn-primary inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold"
            >
              <Plus className="h-4 w-4" />
              手动记一条
            </button>
            <button
              type="button"
              disabled={filteredNotes.length === 0}
              onClick={handleExportMd}
              className="minimal-btn-secondary inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold disabled:opacity-40"
            >
              <Download className="h-4 w-4" />
              导出 Markdown
            </button>
          </div>
        </div>

        {/* 手动新建表单 */}
        {showAddForm && (
          <form
            onSubmit={handleCreateManual}
            className="space-y-3 rounded-2xl border border-[#DCE5DF] bg-[#F7F6F1] p-4 dark:border-[#243D35] dark:bg-[#162621]"
          >
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-[#0F3D2E] dark:text-[#9DE0C3]">
                新建个人面试笔记
              </span>
              <button type="button" onClick={() => setShowAddForm(false)}>
                <X className="h-4 w-4 text-[#65786E]" />
              </button>
            </div>
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
              <input
                required
                value={newTitle}
                onChange={(e) => setNewTitle(e.target.value)}
                placeholder="问题或知识点标题（如：MCP 和 Function Calling 的区别）"
                className="minimal-input rounded-xl px-3 py-2 text-xs sm:col-span-2"
              />
              <select
                value={newCategory}
                onChange={(e) => setNewCategory(e.target.value)}
                className="minimal-input rounded-xl px-3 py-2 text-xs"
              >
                {STUDY_NOTE_CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>
            <input
              value={newCompany}
              onChange={(e) => setNewCompany(e.target.value)}
              placeholder="关联公司 / 岗位（选填，如：字节跳动 · Android 实习生）"
              className="minimal-input w-full rounded-xl px-3 py-2 text-xs"
            />
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              <textarea
                rows={3}
                value={newPlain}
                onChange={(e) => setNewPlain(e.target.value)}
                placeholder="大白话理解（自己真正听懂的底层逻辑）..."
                className="minimal-input rounded-xl p-3 text-xs leading-relaxed"
              />
              <textarea
                rows={3}
                value={newScript}
                onChange={(e) => setNewScript(e.target.value)}
                placeholder="面试 30 秒口述稿（下次直接照这个逻辑讲）..."
                className="minimal-input rounded-xl p-3 text-xs leading-relaxed"
              />
            </div>
            <div className="flex justify-end">
              <button
                type="submit"
                disabled={creating || !newTitle.trim()}
                className="minimal-btn-primary inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-bold disabled:opacity-50"
              >
                {creating ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Check className="h-3.5 w-3.5" />}
                保存到笔记本
              </button>
            </div>
          </form>
        )}

        {/* 搜索与筛选 */}
        <div className="flex flex-wrap items-center gap-2.5">
          <div className="relative min-w-[220px] flex-1">
            <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[#7B8E84]" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="搜知识点、公司名、技术关键词（如 epoll / RAG / ANR）..."
              className="minimal-input w-full rounded-xl py-2 pr-3 pl-9 text-xs"
            />
          </div>

          <div className="flex flex-wrap gap-1.5">
            {(['all', 'unverified', 'shaky', 'defended'] as const).map((st) => (
              <button
                key={st}
                type="button"
                onClick={() => setStatusFilter(st)}
                className={`rounded-xl px-3 py-1.5 text-xs font-semibold transition ${
                  statusFilter === st
                    ? 'bg-[#0F3D2E] text-[#E8F7B4] dark:bg-[#1F7A5C] dark:text-white'
                    : 'bg-[#F1EFE8] text-[#495C52] hover:text-[#14261E] dark:bg-[#182823] dark:text-[#C5D4CD]'
                }`}
              >
                {st === 'all' ? '全部状态' : studyNoteStatusLabel(st)}
              </button>
            ))}
          </div>
        </div>

        {categories.length > 2 && (
          <div className="flex flex-wrap gap-1.5">
            {categories.map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setCategoryFilter(cat)}
                className={`rounded-full border px-3 py-1 text-xs font-medium transition ${
                  categoryFilter === cat
                    ? 'border-[#0F3D2E] bg-[#EBF4F0] font-bold text-[#0F3D2E] dark:border-[#26916D] dark:bg-[#1F7A5C]/25 dark:text-[#9DE0C3]'
                    : 'border-[#E5E3DA] bg-white text-[#5A6B62] hover:border-[#0F3D2E]/40 dark:border-[#20362F] dark:bg-[#14221D] dark:text-[#9DB2A7]'
                }`}
              >
                {cat}
              </button>
            ))}
          </div>
        )}
      </div>

      {/* 笔记列表 */}
      {loading ? (
        <div className="flex items-center justify-center gap-2 py-12 text-sm text-[#65786E]">
          <Loader2 className="h-5 w-5 animate-spin text-[#0F3D2E]" />
          正在读取你的面试成长笔记...
        </div>
      ) : filteredNotes.length === 0 ? (
        <div className="minimal-card space-y-3 rounded-3xl border-dashed p-10 text-center">
          <NotebookPen className="mx-auto h-9 w-9 text-[#0F3D2E]/50 dark:text-[#9DE0C3]/50" />
          <div className="text-base font-bold text-[#14261E] dark:text-white">
            {notes.length === 0 ? '你的面试笔记库还是空的' : '当前筛选条件下暂无匹配的笔记'}
          </div>
          <p className="mx-auto max-w-lg text-xs leading-relaxed text-[#65786E] dark:text-[#889E94]">
            在「第 4 步模拟面试」遇到答不上来的题时，点右上角或底部的「旁听 AI 助教」追问搞懂后，一键提炼就能存到这里；或者去「第 5 步面试复盘」把失分题一键收进笔记。
          </p>
          <div className="flex flex-wrap justify-center gap-2 pt-2">
            <Link
              href="/mock"
              className="minimal-btn-primary inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-bold"
            >
              去模拟面试边面边学
            </Link>
            <button
              type="button"
              onClick={() => setShowAddForm(true)}
              className="minimal-btn-secondary inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-semibold"
            >
              先手动记第一条笔记
            </button>
          </div>
        </div>
      ) : (
        <div className="space-y-4">
          {filteredNotes.map((note) => {
            const isEditing = editingId === note.id && editDraft;
            return (
              <article
                key={note.id}
                className="minimal-card space-y-3.5 rounded-3xl p-5 sm:p-6"
              >
                {isEditing ? (
                  <div className="space-y-3">
                    <input
                      value={editDraft.title}
                      onChange={(e) => setEditDraft({ ...editDraft, title: e.target.value })}
                      className="minimal-input w-full rounded-xl px-3 py-2 text-sm font-bold"
                    />
                    <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                      <select
                        value={editDraft.category}
                        onChange={(e) => setEditDraft({ ...editDraft, category: e.target.value })}
                        className="minimal-input rounded-xl px-3 py-2 text-xs"
                      >
                        {STUDY_NOTE_CATEGORIES.map((c) => (
                          <option key={c} value={c}>
                            {c}
                          </option>
                        ))}
                      </select>
                      <input
                        value={editDraft.company}
                        onChange={(e) => setEditDraft({ ...editDraft, company: e.target.value })}
                        placeholder="关联公司 / 岗位"
                        className="minimal-input rounded-xl px-3 py-2 text-xs"
                      />
                    </div>
                    <textarea
                      rows={3}
                      value={editDraft.plainExplanation}
                      onChange={(e) =>
                        setEditDraft({ ...editDraft, plainExplanation: e.target.value })
                      }
                      placeholder="大白话本质理解"
                      className="minimal-input w-full rounded-xl p-3 text-xs leading-relaxed"
                    />
                    <textarea
                      rows={3}
                      value={editDraft.spokenScript}
                      onChange={(e) =>
                        setEditDraft({ ...editDraft, spokenScript: e.target.value })
                      }
                      placeholder="面试 30 秒口述稿"
                      className="minimal-input w-full rounded-xl p-3 text-xs leading-relaxed"
                    />
                    <input
                      value={editDraft.userMemo}
                      onChange={(e) => setEditDraft({ ...editDraft, userMemo: e.target.value })}
                      placeholder="我的个人补充笔记"
                      className="minimal-input w-full rounded-xl px-3 py-2 text-xs"
                    />
                    <div className="flex justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          setEditingId(null);
                          setEditDraft(null);
                        }}
                        className="minimal-btn-secondary rounded-xl px-3.5 py-1.5 text-xs"
                      >
                        取消
                      </button>
                      <button
                        type="button"
                        disabled={savingEdit}
                        onClick={saveEdit}
                        className="minimal-btn-primary inline-flex items-center gap-1 rounded-xl px-4 py-1.5 text-xs font-bold"
                      >
                        {savingEdit ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Check className="h-3.5 w-3.5" />}
                        保存修改
                      </button>
                    </div>
                  </div>
                ) : (
                  <>
                    {/* 标题与状态栏 */}
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="space-y-1.5">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${STATUS_STYLE[note.status]}`}>
                            {studyNoteStatusLabel(note.status)}
                          </span>
                          <span className="rounded-full bg-[#EFECE3] px-2.5 py-0.5 text-[11px] font-semibold text-[#3D5248] dark:bg-[#1B2D27] dark:text-[#C5D4CD]">
                            {note.category}
                          </span>
                          {note.company && (
                            <span className="rounded-full bg-[#EBF4F0] px-2.5 py-0.5 text-[11px] font-semibold text-[#0F3D2E] dark:bg-[#1F7A5C]/20 dark:text-[#9DE0C3]">
                              {note.company}
                            </span>
                          )}
                          <span className="text-[11px] text-[#7B8E84]">
                            {note.origin === 'tutor'
                              ? '来自旁听助教'
                              : note.origin === 'review'
                              ? '来自面试复盘'
                              : '手动记录'}
                            {note.updatedAt ? ` · ${note.updatedAt.slice(0, 10)}` : ''}
                          </span>
                        </div>
                        <h3 className="text-base font-bold text-[#14261E] dark:text-white">
                          {note.title}
                        </h3>
                      </div>

                      <div className="flex flex-wrap items-center gap-1.5">
                        {(['unverified', 'shaky', 'defended'] as const).map((st) => (
                          <button
                            key={st}
                            type="button"
                            onClick={() => handleStatusChange(note, st)}
                            className={`rounded-lg border px-2 py-1 text-[11px] font-semibold transition ${
                              note.status === st
                                ? 'border-[#0F3D2E] bg-[#0F3D2E] text-[#E8F7B4] dark:border-[#26916D] dark:bg-[#1F7A5C] dark:text-white'
                                : 'border-[#E5E3DA] bg-white text-[#5A6B62] hover:border-[#0F3D2E]/40 dark:border-[#20362F] dark:bg-[#14221D] dark:text-[#9DB2A7]'
                            }`}
                          >
                            {studyNoteStatusLabel(st)}
                          </button>
                        ))}
                        <button
                          type="button"
                          onClick={() => startEdit(note)}
                          title="编辑笔记"
                          className="rounded-lg p-1.5 text-[#5A6B62] hover:bg-[#EFECE3] hover:text-[#14261E] dark:hover:bg-[#1B2D27]"
                        >
                          <Edit3 className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDelete(note.id)}
                          title="删除笔记"
                          className="rounded-lg p-1.5 text-[#5A6B62] hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-500/15"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>

                    {/* 正文双块：大白话本质理解 + 30 秒口述稿 */}
                    <div className="grid grid-cols-1 gap-3.5 lg:grid-cols-2">
                      {note.plainExplanation && (
                        <div className="rounded-2xl border border-[#E5E3DA] bg-[#FAF9F5] p-4 dark:border-[#20362F] dark:bg-[#14221D]">
                          <div className="mb-1.5 text-xs font-bold text-[#0F3D2E] dark:text-[#9DE0C3]">
                            大白话本质理解
                          </div>
                          <p className="text-sm leading-7 text-[#14261E] whitespace-pre-wrap dark:text-[#E9F1ED]">
                            {note.plainExplanation}
                          </p>
                        </div>
                      )}

                      {note.spokenScript && (
                        <div className="rounded-2xl border border-[#CBE0D5] border-l-4 border-l-[#0F3D2E] bg-[#EBF4F0]/55 p-4 dark:border-[#1F7A5C]/40 dark:border-l-[#26916D] dark:bg-[#1F7A5C]/12">
                          <div className="mb-1.5 flex items-center justify-between gap-2">
                            <span className="inline-flex items-center gap-1 text-xs font-bold text-[#0F3D2E] dark:text-[#9DE0C3]">
                              <Sparkles className="h-3.5 w-3.5" />
                              面试 30 秒高分口述稿
                            </span>
                            <button
                              type="button"
                              onClick={() => copyScript(note.id, note.spokenScript)}
                              className="minimal-btn-secondary inline-flex items-center gap-1 rounded-lg px-2 py-0.5 text-[11px]"
                            >
                              {copiedId === note.id ? (
                                <CheckCircle2 className="h-3 w-3 text-emerald-600" />
                              ) : (
                                <Copy className="h-3 w-3" />
                              )}
                              {copiedId === note.id ? '已复制' : '复制'}
                            </button>
                          </div>
                          <p className="text-sm leading-7 text-[#14261E] whitespace-pre-wrap dark:text-[#F1F5F3]">
                            {note.spokenScript}
                          </p>
                        </div>
                      )}
                    </div>

                    {/* 记忆要点 & 追问防坑 */}
                    {(note.keyPoints.length > 0 || note.followUpTraps.length > 0) && (
                      <div className="grid grid-cols-1 gap-3 text-xs sm:grid-cols-2">
                        {note.keyPoints.length > 0 && (
                          <div className="rounded-xl bg-[#F7F6F1] px-3.5 py-2.5 dark:bg-[#182823]">
                            <div className="mb-1 font-bold text-[#3D5248] dark:text-[#C5D4CD]">
                              核心记忆锚点
                            </div>
                            <ul className="space-y-1 text-[#5A6B62] dark:text-[#9DB2A7]">
                              {note.keyPoints.map((kp, i) => (
                                <li key={i}>• {kp}</li>
                              ))}
                            </ul>
                          </div>
                        )}
                        {note.followUpTraps.length > 0 && (
                          <div className="rounded-xl bg-amber-50/70 px-3.5 py-2.5 dark:bg-amber-500/10">
                            <div className="mb-1 font-bold text-amber-900 dark:text-amber-300">
                              面试官后续常追问的坑
                            </div>
                            <ul className="space-y-1 text-amber-950/90 dark:text-amber-200/90">
                              {note.followUpTraps.map((ft, i) => (
                                <li key={i}>• {ft}</li>
                              ))}
                            </ul>
                          </div>
                        )}
                      </div>
                    )}

                    {/* 个人批注 & 标签 */}
                    {(note.userMemo || note.tags.length > 0) && (
                      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#ECEAE2] pt-2.5 text-xs dark:border-[#20362F]">
                        {note.userMemo ? (
                          <span className="text-[#3D5248] dark:text-[#C5D4CD]">
                            <strong className="text-[#0F3D2E] dark:text-[#9DE0C3]">我的批注：</strong>
                            {note.userMemo}
                          </span>
                        ) : (
                          <span />
                        )}
                        {note.tags.length > 0 && (
                          <div className="flex flex-wrap gap-1">
                            {note.tags.map((t, i) => (
                              <span
                                key={i}
                                className="rounded-md bg-[#F1EFE8] px-2 py-0.5 text-[11px] font-medium text-[#5A6B62] dark:bg-[#1B2D27] dark:text-[#9DB2A7]"
                              >
                                #{t}
                              </span>
                            ))}
                          </div>
                        )}
                      </div>
                    )}
                  </>
                )}
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
