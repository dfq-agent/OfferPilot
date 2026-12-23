'use client';

import React, { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  Briefcase,
  Check,
  ChevronDown,
  ChevronUp,
  Compass,
  Copy,
  Flame,
  Loader2,
  Play,
  Plus,
  ShieldAlert,
  Sparkles,
  Target,
  Trash2,
  X,
} from 'lucide-react';
import { useWorkspace } from '@/components/WorkspaceProvider';
import { getByokHeaders } from '@/lib/client-settings';
import { resolveCompanyOrSmallStartup } from '@/data/china-companies';

interface ApplicationItem {
  id: string;
  company: string;
  role: string;
  city: string;
  channel: string;
  jdText: string;
  status: 'planned' | 'applied' | 'read' | 'written_test' | 'interview' | 'offer' | 'rejected';
  variantId: string | null;
  sessionId: string | null;
  hrGreeting: string;
  followUpMessage: string;
  notes: string;
  appliedAt: string | null;
  updatedAt: string;
}

const STATUS_META: Record<ApplicationItem['status'], { label: string; color: string }> = {
  planned: {
    label: '待投递',
    color: 'border-slate-200 bg-slate-100 text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300',
  },
  applied: {
    label: '已投递',
    color: 'border-sky-200 bg-sky-50 text-sky-800 dark:border-sky-500/40 dark:bg-sky-500/15 dark:text-sky-300',
  },
  read: {
    label: '已读待跟进',
    color: 'border-amber-200 bg-amber-50 text-amber-900 dark:border-amber-500/40 dark:bg-amber-500/15 dark:text-amber-300',
  },
  written_test: {
    label: '待笔试',
    color: 'border-purple-200 bg-purple-50 text-purple-800 dark:border-purple-500/40 dark:bg-purple-500/15 dark:text-purple-300',
  },
  interview: {
    label: '已约面',
    color: 'border-blue-200 bg-blue-50 text-blue-800 dark:border-blue-500/40 dark:bg-blue-500/15 dark:text-blue-300',
  },
  offer: {
    label: '已拿 Offer',
    color: 'border-emerald-300 bg-emerald-50 text-emerald-800 dark:border-emerald-500/50 dark:bg-emerald-500/20 dark:text-emerald-300',
  },
  rejected: {
    label: '已挂复盘',
    color: 'border-rose-200 bg-rose-50 text-rose-800 dark:border-rose-500/40 dark:bg-rose-500/15 dark:text-rose-300',
  },
};

const CHANNELS = ['Boss直聘', '牛客实习', '官网直投', 'V2EX / 掘金', '小红书研发直招', '校友内推'];

export default function ApplyWarRoomPage() {
  const router = useRouter();
  const { byok, activeTarget, generateTargetIntel, refreshRecentSessions } = useWorkspace();

  const [apps, setApps] = useState<ApplicationItem[]>([]);
  const [todayAppliedCount, setTodayAppliedCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [filterStatus, setFilterStatus] = useState<string>('all');
  const [showGuide, setShowGuide] = useState(false);
  const [showAddForm, setShowAddForm] = useState(false);
  const [copiedId, setCopiedId] = useState('');
  const [notice, setNotice] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  // 新建投递表单
  const [company, setCompany] = useState('');
  const [role, setRole] = useState('');
  const [city, setCity] = useState('');
  const [channel, setChannel] = useState('Boss直聘');
  const [status, setStatus] = useState<ApplicationItem['status']>('planned');
  const [jdText, setJdText] = useState('');
  const [creating, setCreating] = useState(false);

  const [launchingId, setLaunchingId] = useState<string | null>(null);

  // 导入真实挂题弹窗
  const [realFailApp, setRealFailApp] = useState<ApplicationItem | null>(null);
  const [failQuestion, setFailQuestion] = useState('');
  const [failMyAnswer, setFailMyAnswer] = useState('');
  const [importingFail, setImportingFail] = useState(false);
  const [failResult, setFailResult] = useState<{ diagnosis: string; resumeWarning: string } | null>(null);

  const flash = (type: 'ok' | 'err', text: string) => {
    setNotice({ type, text });
    setTimeout(() => setNotice((p) => (p?.text === text ? null : p)), 4800);
  };

  const loadApps = async () => {
    try {
      const res = await fetch('/api/applications');
      if (res.ok) {
        const data = await res.json();
        setApps(data.applications || []);
        setTodayAppliedCount(data.todayAppliedCount || 0);
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadApps();
  }, []);

  const copyText = async (key: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(key);
      setTimeout(() => setCopiedId(''), 1800);
    } catch {
      flash('err', '复制失败，请手动选中复制');
    }
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!company.trim() || !role.trim()) return;
    setCreating(true);
    try {
      const res = await fetch('/api/applications', {
        method: 'POST',
        headers: { 'content-type': 'application/json', ...getByokHeaders(byok) },
        body: JSON.stringify({
          company: company.trim(),
          role: role.trim(),
          city: city.trim(),
          channel,
          status,
          jdText: jdText.trim(),
          autoGenerateIcebreaker: true,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || '创建失败');
      setApps((prev) => [data.application, ...prev]);
      if (status !== 'planned') setTodayAppliedCount((c) => c + 1);
      setCompany('');
      setRole('');
      setCity('');
      setJdText('');
      setShowAddForm(false);
      flash('ok', `已添加「${data.application.company}」并为你生成 Boss 前 17 字破冰句！`);
    } catch (err) {
      flash('err', err instanceof Error ? err.message : '添加投递失败');
    } finally {
      setCreating(false);
    }
  };

  const handleUpdateStatus = async (app: ApplicationItem, nextStatus: ApplicationItem['status']) => {
    const wasPlanned = app.status === 'planned';
    setApps((prev) => prev.map((a) => (a.id === app.id ? { ...a, status: nextStatus } : a)));
    try {
      const res = await fetch('/api/applications', {
        method: 'PATCH',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ id: app.id, status: nextStatus }),
      });
      if (res.ok && wasPlanned && nextStatus !== 'planned') {
        setTodayAppliedCount((c) => c + 1);
      }
    } catch {
      loadApps();
    }
  };

  const handleDelete = async (id: string) => {
    setApps((prev) => prev.filter((a) => a.id !== id));
    await fetch(`/api/applications?id=${encodeURIComponent(id)}`, { method: 'DELETE' });
  };

  const handleStartMockForApp = async (app: ApplicationItem) => {
    setLaunchingId(app.id);
    try {
      const res = await fetch('/api/interview/create', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          applicationId: app.id,
          variantId: app.variantId || undefined,
          companyName: app.company,
          targetRole: app.role,
          targetJd: app.jdText || undefined,
          interviewStyle: 'auto',
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || '启动失败');
      await refreshRecentSessions();
      router.push(`/interview/${data.sessionId}`);
    } catch (err) {
      flash('err', err instanceof Error ? err.message : '启动模拟面失败');
      setLaunchingId(null);
    }
  };

  const handleImportRealFail = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!realFailApp || failQuestion.trim().length < 4) return;
    setImportingFail(true);
    try {
      const res = await fetch('/api/defense/claims', {
        method: 'POST',
        headers: { 'content-type': 'application/json', ...getByokHeaders(byok) },
        body: JSON.stringify({
          action: 'import_real_interview',
          company: realFailApp.company,
          role: realFailApp.role,
          question: failQuestion.trim(),
          myAnswer: failMyAnswer.trim() || '当时卡壳没答上来',
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || '复盘失败');
      setFailResult({
        diagnosis: data.diagnosis || '已生成复盘诊断与下次 3 句大白话答法',
        resumeWarning: data.resumeWarning || '',
      });
    } catch (err) {
      flash('err', err instanceof Error ? err.message : '导入真题失败');
    } finally {
      setImportingFail(false);
    }
  };

  const filteredApps = useMemo(
    () => (filterStatus === 'all' ? apps : apps.filter((a) => a.status === filterStatus)),
    [apps, filterStatus]
  );

  const funnelStats = useMemo(() => {
    const counts: Record<string, number> = { all: apps.length };
    for (const a of apps) counts[a.status] = (counts[a.status] || 0) + 1;
    return counts;
  }, [apps]);

  const dailyPct = Math.min(100, Math.round((todayAppliedCount / 3) * 100));

  return (
    <div className="space-y-5">
      {notice && (
        <div
          className={`flex items-center justify-between rounded-xl border px-4 py-3 text-sm font-medium ${
            notice.type === 'ok'
              ? 'border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-500/35 dark:bg-emerald-500/15 dark:text-emerald-200'
              : 'border-rose-200 bg-rose-50 text-rose-800 dark:border-rose-500/35 dark:bg-rose-500/15 dark:text-rose-200'
          }`}
        >
          <span>{notice.text}</span>
          <button type="button" onClick={() => setNotice(null)}>
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {/* 顶部防拖延每日保底投递打卡 + 操作按钮 */}
      <div className="minimal-card rounded-3xl p-6">
        <div className="mb-3">
          <Link
            href="/"
            className="inline-flex items-center gap-1 text-xs font-semibold text-[#0F3D2E] hover:underline dark:text-[#9DE0C3]"
          >
            ← 返回 6 步求职闭环工作台
          </Link>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <Briefcase className="h-5 w-5 text-[#0F3D2E] dark:text-[#9DE0C3]" />
              <h1 className="text-xl font-bold text-[#14261E] dark:text-white">
                投递作战台（Boss 前 17 字破冰 + 面试全链路）
              </h1>
            </div>
            <p className="text-sm text-[#65786E] dark:text-[#889E94]">
              别陷入「天天改简历却一份没投」的局部最优！每加一家公司自动生成高回复破冰句，一键直连模拟面与真题复盘。
            </p>
          </div>

          <button
            type="button"
            onClick={() => setShowAddForm((v) => !v)}
            className="minimal-btn-primary flex items-center gap-1.5 rounded-xl px-4 py-2.5 text-sm font-semibold"
          >
            <Plus className="h-4.5 w-4.5" />
            新增目标公司 & 生成 Boss 破冰句
          </button>
        </div>

        {/* 今日保底投递 3 家打卡条 */}
        <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-emerald-200 bg-emerald-50/80 px-4 py-3 dark:border-emerald-500/30 dark:bg-emerald-500/10">
          <div className="flex flex-wrap items-center gap-2 text-sm">
            <Flame className="h-4.5 w-4.5 text-amber-500" />
            <span className="font-bold text-slate-900 dark:text-white">
              今日保底行动打卡：已投出{' '}
              <span className="font-mono text-emerald-700 dark:text-emerald-300">{todayAppliedCount} / 3</span> 家
            </span>
            <span className="text-xs text-slate-600 dark:text-slate-400">
              {todayAppliedCount >= 3
                ? '—— 今日保底已达标，干得漂亮！'
                : '—— 把下面任意一条状态从「待投递」切到「已投递」即自动打卡'}
            </span>
          </div>
          <div className="h-2.5 w-40 overflow-hidden rounded-full bg-emerald-200/80 dark:bg-slate-800">
            <div
              className="h-full rounded-full bg-emerald-600 transition-all dark:bg-emerald-400"
              style={{ width: `${dailyPct}%` }}
            />
          </div>
        </div>
      </div>

      {/* 2026 计算机靠谱渠道与防坑指南（可折叠） */}
      <div className="minimal-card rounded-2xl">
        <button
          type="button"
          onClick={() => setShowGuide((v) => !v)}
          className="flex w-full items-center justify-between px-5 py-4 text-left text-sm font-bold text-slate-800 dark:text-slate-100"
        >
          <span className="flex items-center gap-2">
            <Compass className="h-4.5 w-4.5 text-emerald-600 dark:text-emerald-400" />
            2026 计算机应届生靠谱投递渠道 & Boss 直聘防已读不回铁律（零基础必看）
          </span>
          {showGuide ? (
            <ChevronUp className="h-4.5 w-4.5 text-slate-400" />
          ) : (
            <ChevronDown className="h-4.5 w-4.5 text-slate-400" />
          )}
        </button>

        {showGuide && (
          <div className="grid grid-cols-1 gap-4 border-t border-slate-200 p-5 text-sm leading-relaxed md:grid-cols-3 dark:border-slate-800">
            <div className="space-y-2 rounded-xl border border-slate-200 bg-slate-50 p-4 dark:border-slate-800 dark:bg-slate-900/60">
              <div className="font-bold text-emerald-700 dark:text-emerald-300">
                1. Boss 直聘怎么筛才不白费力气？
              </div>
              <ul className="space-y-1.5 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                <li>• 必须勾选「今日活跃 / 3 日内活跃」，否则 90% 是僵尸岗。</li>
                <li>• 优先找头衔是「研发负责人 / 技术主管 / CTO」的直招岗位，比纯 HR 更看重动手项目。</li>
                <li>• 看到「先交钱实训 / 岗前付费培训 / 零基础包就业」直接拉黑！</li>
              </ul>
            </div>

            <div className="space-y-2 rounded-xl border border-slate-200 bg-slate-50 p-4 dark:border-slate-800 dark:bg-slate-900/60">
              <div className="font-bold text-amber-800 dark:text-amber-300">
                2. 为什么 Boss 总是「已读不回」？
              </div>
              <ul className="space-y-1.5 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                <li>• HR 手机列表只露出你打招呼的<strong>前 17 个字</strong>！</li>
                <li>• 绝不要发默认的「您好，我对贵司很感兴趣」，立刻被淹没。</li>
                <li>• 前 17 字必须亮底牌：「27届计科+Kotlin/Android一年实习」或「27届软工+Agent全栈有上线作品」，已读 24h 没回就温和补发。</li>
              </ul>
            </div>

            <div className="space-y-2 rounded-xl border border-slate-200 bg-slate-50 p-4 dark:border-slate-800 dark:bg-slate-900/60">
              <div className="font-bold text-blue-700 dark:text-blue-300">
                3. 除了 Boss，中小厂 & AI / 客户端去哪找？
              </div>
              <ul className="space-y-1.5 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                <li>• <strong>牛客网实习区 / 掘金招聘 / V2EX 酷工作</strong>：大量几十人的靠谱技术团队直招，很少卡 985 学历。</li>
                <li>• <strong>无实习破冰策略</strong>：先拿 15–20 家中小厂练手拿到第一段实习，每次真实面试挂了立刻点下方「导入真题复盘」，3 场之后就会质变。</li>
              </ul>
            </div>
          </div>
        )}
      </div>

      {/* 新增目标公司表单 */}
      {showAddForm && (
        <form onSubmit={handleCreate} className="minimal-card space-y-4 rounded-2xl p-5">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-bold text-slate-900 dark:text-white">
              添加一条投递目标（自动生成 Boss 前 17 字破冰句）
            </h2>
            <button
              type="button"
              onClick={() => setShowAddForm(false)}
              className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-white"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-4">
            <input
              required
              value={company}
              onChange={(e) => setCompany(e.target.value)}
              placeholder="公司/团队名（必填）"
              className="minimal-input rounded-xl px-3.5 py-2.5 text-sm"
            />
            <input
              required
              value={role}
              onChange={(e) => setRole(e.target.value)}
              placeholder="岗位名称（如 AI 应用实习生 / Android 开发）"
              className="minimal-input rounded-xl px-3.5 py-2.5 text-sm"
            />
            <input
              value={city}
              onChange={(e) => setCity(e.target.value)}
              placeholder="城市（如 杭州 / 上海 / 远程）"
              className="minimal-input rounded-xl px-3.5 py-2.5 text-sm"
            />
            <div className="grid grid-cols-2 gap-2">
              <select
                value={channel}
                onChange={(e) => setChannel(e.target.value)}
                className="minimal-input rounded-xl px-2.5 py-2.5 text-xs font-medium"
              >
                {CHANNELS.map((ch) => (
                  <option key={ch} value={ch}>
                    {ch}
                  </option>
                ))}
              </select>
              <select
                value={status}
                onChange={(e) => setStatus(e.target.value as ApplicationItem['status'])}
                className="minimal-input rounded-xl px-2.5 py-2.5 text-xs font-medium"
              >
                {Object.entries(STATUS_META).map(([k, v]) => (
                  <option key={k} value={k}>
                    {v.label}
                  </option>
                ))}
              </select>
            </div>
          </div>
          <textarea
            rows={4}
            value={jdText}
            onChange={(e) => setJdText(e.target.value)}
            placeholder="可选：贴入该岗位的 JD，生成更贴合的 Boss 前 17 字破冰句，后续一键开模拟面也会按这份 JD 出题！"
            className="minimal-input w-full rounded-xl p-3.5 text-sm leading-relaxed"
          />
          <div className="flex justify-end gap-2.5">
            <button
              type="button"
              onClick={() => setShowAddForm(false)}
              className="minimal-btn-secondary rounded-xl px-4 py-2 text-sm font-medium"
            >
              取消
            </button>
            <button
              type="submit"
              disabled={creating}
              className="minimal-btn-primary flex items-center gap-1.5 rounded-xl px-5 py-2 text-sm font-semibold disabled:opacity-50"
            >
              {creating ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />}
              {creating ? '正在生成专属 Boss 破冰句...' : '保存并生成 Boss 破冰句'}
            </button>
          </div>
        </form>
      )}

      {/* 漏斗状态筛选栏 */}
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          onClick={() => setFilterStatus('all')}
          className={`rounded-xl px-3.5 py-2 text-xs font-semibold transition ${
            filterStatus === 'all'
              ? 'bg-slate-900 text-white shadow-sm dark:bg-white dark:text-slate-900'
              : 'border border-slate-200 bg-white text-slate-600 hover:border-slate-300 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300'
          }`}
        >
          全部 ({funnelStats.all || 0})
        </button>
        {(Object.keys(STATUS_META) as ApplicationItem['status'][]).map((st) => (
          <button
            key={st}
            type="button"
            onClick={() => setFilterStatus(st)}
            className={`rounded-xl px-3.5 py-2 text-xs font-semibold transition ${
              filterStatus === st
                ? 'bg-slate-900 text-white shadow-sm dark:bg-white dark:text-slate-900'
                : 'border border-slate-200 bg-white text-slate-600 hover:border-slate-300 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300'
            }`}
          >
            {STATUS_META[st].label} ({funnelStats[st] || 0})
          </button>
        ))}
      </div>

      {/* 投递卡片列表 */}
      {loading ? (
        <div className="flex justify-center py-14 text-slate-400">
          <Loader2 className="h-6 w-6 animate-spin text-blue-600" />
        </div>
      ) : filteredApps.length === 0 ? (
        <div className="minimal-card space-y-3 rounded-2xl p-10 text-center">
          <p className="text-base font-bold text-slate-900 dark:text-white">当前还没有投递记录</p>
          <p className="text-sm text-slate-600 dark:text-slate-400">
            点右上角「新增目标公司」，或者在「简历工坊 → 按 JD 定制」生成定制简历后一键同步进来。
          </p>
          <div className="flex justify-center gap-2.5 pt-2">
            <button
              type="button"
              onClick={() => setShowAddForm(true)}
              className="minimal-btn-primary rounded-xl px-5 py-2.5 text-sm font-semibold"
            >
              + 录入今天第 1 家目标公司
            </button>
            <Link href="/" className="minimal-btn-secondary rounded-xl px-5 py-2.5 text-sm font-semibold">
              先去简历工坊按 JD 派生
            </Link>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          {filteredApps.map((app) => (
            <div key={app.id} className="minimal-card space-y-3.5 rounded-2xl p-5 text-sm">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="text-base font-bold text-slate-900 dark:text-white">{app.company}</h3>
                    <span className="font-medium text-slate-600 dark:text-slate-300">{app.role}</span>
                  </div>
                  <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                    <span>渠道：{app.channel}</span>
                    {app.city && <span>· {app.city}</span>}
                    {app.appliedAt && <span>· 投递于 {app.appliedAt.slice(5, 10)}</span>}
                  </div>
                </div>

                <div className="flex items-center gap-1.5">
                  <select
                    value={app.status}
                    onChange={(e) =>
                      handleUpdateStatus(app, e.target.value as ApplicationItem['status'])
                    }
                    className={`rounded-xl border px-2.5 py-1.5 text-xs font-bold outline-none ${STATUS_META[app.status].color}`}
                  >
                    {Object.entries(STATUS_META).map(([k, v]) => (
                      <option key={k} value={k} className="bg-white text-slate-900 dark:bg-slate-900 dark:text-white">
                        {v.label}
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    onClick={() => handleDelete(app.id)}
                    className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-500/10"
                    title="删除记录"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </div>

              {/* Boss 前 17 字高亮破冰句 */}
              {app.hrGreeting && (
                <div className="space-y-2.5 rounded-xl border border-slate-200 bg-slate-50 p-3.5 dark:border-slate-800 dark:bg-slate-900/60">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-emerald-700 dark:text-emerald-300">
                      Boss 破冰句（绿底 = HR 第一眼看到的前 17 字）
                    </span>
                    <button
                      type="button"
                      onClick={() => copyText(`g-${app.id}`, app.hrGreeting)}
                      className="minimal-btn-secondary flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-semibold"
                    >
                      {copiedId === `g-${app.id}` ? (
                        <Check className="h-3.5 w-3.5 text-emerald-600" />
                      ) : (
                        <Copy className="h-3.5 w-3.5" />
                      )}
                      复制发 Boss
                    </button>
                  </div>
                  <p className="text-sm leading-relaxed text-slate-800 dark:text-slate-200">
                    <span className="rounded bg-emerald-100 px-1 font-bold text-emerald-900 dark:bg-emerald-500/25 dark:text-emerald-200">
                      {app.hrGreeting.slice(0, 17)}
                    </span>
                    {app.hrGreeting.slice(17)}
                  </p>

                  {app.followUpMessage && (
                    <div className="border-t border-slate-200 pt-2.5 dark:border-slate-800">
                      <div className="mb-1 flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
                        <span>24h 已读不回温和跟进：</span>
                        <button
                          type="button"
                          onClick={() => copyText(`f-${app.id}`, app.followUpMessage)}
                          className="font-semibold text-blue-600 hover:underline dark:text-blue-400"
                        >
                          {copiedId === `f-${app.id}` ? '已复制' : '复制跟进'}
                        </button>
                      </div>
                      <p className="text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                        {app.followUpMessage}
                      </p>
                    </div>
                  )}
                </div>
              )}

              {/* 全链路行动按钮 */}
              <div className="flex flex-wrap items-center gap-2 pt-1">
                <button
                  type="button"
                  disabled={launchingId === app.id}
                  onClick={() => handleStartMockForApp(app)}
                  className="flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 py-2 text-xs font-semibold text-white shadow-xs transition hover:bg-emerald-700 disabled:opacity-50"
                >
                  {launchingId === app.id ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Play className="h-3.5 w-3.5" />
                  )}
                  按「{resolveCompanyOrSmallStartup(app.company, app.role).tierLabel}」开模拟面
                </button>

                <button
                  type="button"
                  onClick={() =>
                    generateTargetIntel({
                      company: app.company,
                      role: app.role,
                      jd: app.jdText,
                      openPanel: true,
                    })
                  }
                  className={`flex items-center gap-1 rounded-xl border px-3 py-2 text-xs font-semibold transition ${
                    activeTarget?.company === app.company && activeTarget?.role === app.role
                      ? 'border-blue-400 bg-blue-50 text-blue-700 dark:border-blue-400 dark:bg-blue-500/20 dark:text-blue-200'
                      : 'border-slate-200 bg-white text-blue-700 hover:border-blue-400 dark:border-slate-700 dark:bg-slate-900 dark:text-blue-300'
                  }`}
                >
                  <Target className="h-3.5 w-3.5" />
                  {activeTarget?.company === app.company && activeTarget?.role === app.role
                    ? '当前备战目标 · 看攻略'
                    : '设为全站备战目标'}
                </button>

                {app.sessionId && (
                  <Link
                    href={`/interview/${app.sessionId}`}
                    className="minimal-btn-secondary rounded-xl px-3 py-2 text-xs font-medium"
                  >
                    回看上次模拟面
                  </Link>
                )}

                <button
                  type="button"
                  onClick={() => {
                    setRealFailApp(app);
                    setFailQuestion('');
                    setFailMyAnswer('');
                    setFailResult(null);
                  }}
                  className="minimal-btn-secondary flex items-center gap-1 rounded-xl px-3 py-2 text-xs font-semibold text-amber-700 dark:text-amber-300"
                >
                  <ShieldAlert className="h-3.5 w-3.5" />
                  导入真实面试挂题复盘
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* 真实面试挂题反哺防穿帮账本弹窗 */}
      {realFailApp && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-sm"
          onClick={() => setRealFailApp(null)}
        >
          <div
            className="minimal-card w-full max-w-lg space-y-4 rounded-2xl p-6 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between border-b border-slate-200 pb-3 dark:border-slate-800">
              <div>
                <span className="rounded-full bg-amber-100 px-2.5 py-0.5 text-xs font-bold text-amber-900 dark:bg-amber-500/20 dark:text-amber-300">
                  真实面试越战越勇闭环
                </span>
                <h3 className="mt-2 text-base font-bold text-slate-900 dark:text-white">
                  把「{realFailApp.company}」问倒你的真题存入防穿帮账本
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setRealFailApp(null)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-white"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {!failResult ? (
              <form onSubmit={handleImportRealFail} className="space-y-3">
                <div>
                  <label className="mb-1.5 block text-xs font-bold text-slate-700 dark:text-slate-300">
                    面试官原题（必填）
                  </label>
                  <textarea
                    required
                    rows={3}
                    value={failQuestion}
                    onChange={(e) => setFailQuestion(e.target.value)}
                    placeholder="如：Android Handler 为什么不会导致主线程卡死？或者 SSE 断开后后端怎么立刻停扣 Token？"
                    className="minimal-input w-full rounded-xl p-3 text-sm"
                  />
                </div>
                <div>
                  <label className="mb-1.5 block text-xs font-bold text-slate-700 dark:text-slate-300">
                    你当时怎么答的 / 哪里卡壳了（选填）
                  </label>
                  <textarea
                    rows={2}
                    value={failMyAnswer}
                    onChange={(e) => setFailMyAnswer(e.target.value)}
                    placeholder="如：我只说了 Looper 循环取消息，忘记说 Linux epoll 休眠唤醒机制了..."
                    className="minimal-input w-full rounded-xl p-3 text-sm"
                  />
                </div>
                <button
                  type="submit"
                  disabled={importingFail}
                  className="minimal-btn-primary flex w-full items-center justify-center gap-1.5 rounded-xl py-3 text-sm font-semibold disabled:opacity-50"
                >
                  {importingFail ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />}
                  {importingFail ? '正在诊断失分点并生成 3 句大白话答法...' : '生成复盘诊断 & 存入防穿帮账本'}
                </button>
              </form>
            ) : (
              <div className="space-y-3 text-sm">
                <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-slate-800 dark:border-emerald-500/30 dark:bg-emerald-500/10 dark:text-slate-100">
                  <div className="mb-1 font-bold text-emerald-800 dark:text-emerald-300">
                    ✓ 已存入防穿帮账本（标记 🟡 待巩固）：
                  </div>
                  <p className="leading-relaxed">{failResult.diagnosis}</p>
                </div>
                {failResult.resumeWarning && (
                  <div className="rounded-xl border border-amber-200 bg-amber-50 p-3.5 text-xs leading-relaxed text-amber-950 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-200">
                    <strong>简历避雷提醒：</strong>
                    {failResult.resumeWarning}
                  </div>
                )}
                <div className="flex justify-end gap-2.5">
                  <button
                    type="button"
                    onClick={() => setRealFailApp(null)}
                    className="minimal-btn-secondary rounded-xl px-4 py-2 text-sm font-medium"
                  >
                    关闭
                  </button>
                  <Link
                    href="/defense"
                    className="minimal-btn-primary rounded-xl px-4 py-2 text-sm font-semibold"
                  >
                    去防穿帮账本立刻 5 分钟单点攻克 →
                  </Link>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
