'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  Briefcase,
  Check,
  ChevronDown,
  ChevronUp,
  Cpu,
  ExternalLink,
  Filter,
  Loader2,
  MapPin,
  RefreshCw,
  Search,
  SlidersHorizontal,
  Smartphone,
  Sparkles,
  Target,
  Zap,
} from 'lucide-react';
import type { RadarJobItem, RadarPersona, RadarRoleFocus } from '@/lib/job-radar/types';
import { useWorkspace } from '@/components/WorkspaceProvider';
import { saveStudioUiState } from '@/lib/client-settings';

interface RadarApiMeta {
  syncDate: string;
  generatedAt: string;
  totalJobs: number;
  directJobCount: number;
  filteredPortalCount: number;
  newTodayCount: number;
  aiAgentInternCount: number;
  appWorkflowInternCount: number;
  androidCount: number;
  companyCount: number;
  refreshedLive?: boolean;
  liveNotice?: string;
}

const PERSONA_STORAGE_KEY = 'offerpilot_radar_persona_v1';

const ROLE_FOCUS_LABEL: Record<RadarRoleFocus, { text: string; cls: string }> = {
  app_workflow: {
    text: '应用 / 工作流',
    cls: 'border-[#CBE0D5] bg-[#EBF4F0] text-[#0F3D2E] dark:border-[#1F7A5C]/40 dark:bg-[#1F7A5C]/25 dark:text-[#9DE0C3]',
  },
  eval_data: {
    text: '评测 / 数据工程',
    cls: 'border-teal-200 bg-teal-50 text-teal-800 dark:border-teal-500/35 dark:bg-teal-500/15 dark:text-teal-300',
  },
  model_research: {
    text: '模型训练 / 科研算法',
    cls: 'border-amber-200 bg-amber-50 text-amber-800 dark:border-amber-500/35 dark:bg-amber-500/15 dark:text-amber-300',
  },
  mobile_client: {
    text: '移动端 / 客户端',
    cls: 'border-indigo-200 bg-indigo-50 text-indigo-800 dark:border-indigo-500/35 dark:bg-indigo-500/15 dark:text-indigo-300',
  },
  general_eng: {
    text: '通用研发',
    cls: 'border-[#E5E3DA] bg-[#F7F6F1] text-[#3D5248] dark:border-[#20362F] dark:bg-[#182823] dark:text-[#C5D4CD]',
  },
};

const ANDROID_STACK_CHIPS = [
  'Kotlin',
  'Java',
  'Jetpack / Compose',
  'Framework',
  '性能优化',
  'NDK / C++',
  '智能座舱',
  '音视频/SDK',
  '跨端/鸿蒙',
  'AI Agent',
];

const AI_STACK_CHIPS = [
  'AI Agent',
  'Python',
  'Prompt工程',
  'Workflow',
  'RAG',
  'MCP / Tool Use',
  'Agent评测',
  '大模型',
  '前端/全栈',
];

const CS_ALL_STACK_CHIPS = [
  'AI Agent',
  'Python',
  'Workflow',
  'RAG',
  'Prompt工程',
  'Android',
  'Kotlin',
  'Java',
  'Framework',
  '性能优化',
  '前端/全栈',
  'Go',
  'NDK / C++',
];

const POPULAR_CITIES = ['北京', '上海', '深圳', '杭州', '广州', '成都', '南京', '武汉'];

export default function DailyDirectJobsPage() {
  const router = useRouter();
  const { generateTargetIntel } = useWorkspace();

  const [persona, setPersona] = useState<RadarPersona>('ai-agent-beginner');
  const [recruitType, setRecruitType] = useState<'all' | 'intern' | 'campus_2027'>('intern');
  const [onlyNewToday, setOnlyNewToday] = useState(false);
  const [appFocusOnly, setAppFocusOnly] = useState(false);
  const [excludeResearch, setExcludeResearch] = useState(true);
  const [excludeMasterPhd, setExcludeMasterPhd] = useState(false);
  const [excludeInternExp, setExcludeInternExp] = useState(false);
  const [topMobileOnly, setTopMobileOnly] = useState(false);
  const [selectedTags, setSelectedTags] = useState<string[]>([]);
  const [tagMode, setTagMode] = useState<'any' | 'all'>('any');
  const [city, setCity] = useState('');
  const [q, setQ] = useState('');

  const [meta, setMeta] = useState<RadarApiMeta | null>(null);
  const [jobs, setJobs] = useState<RadarJobItem[]>([]);
  const [matchedTotal, setMatchedTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [refreshingLive, setRefreshingLive] = useState(false);

  const [expandedIds, setExpandedIds] = useState<Record<string, boolean>>({});
  const [addedIds, setAddedIds] = useState<Record<string, boolean>>({});
  const [addingId, setAddingId] = useState<string | null>(null);
  const [notice, setNotice] = useState<string>('');

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem(PERSONA_STORAGE_KEY);
      if (saved === 'android-exp') {
        setPersona('android-exp');
        setRecruitType('all');
        setExcludeResearch(false);
      } else if (saved === 'cs-all') {
        setPersona('cs-all');
        setRecruitType('all');
        setExcludeResearch(false);
      }
    } catch {
      // ignore
    }
  }, []);

  const switchPersona = (next: RadarPersona) => {
    setPersona(next);
    setSelectedTags([]);
    setAppFocusOnly(false);
    setExcludeMasterPhd(false);
    setExcludeInternExp(false);
    setTopMobileOnly(false);
    if (next === 'ai-agent-beginner') {
      setRecruitType('intern');
      setExcludeResearch(true);
    } else if (next === 'android-exp') {
      setRecruitType('all');
      setExcludeResearch(false);
    } else {
      setRecruitType('all');
      setExcludeResearch(false);
    }
    try {
      window.localStorage.setItem(PERSONA_STORAGE_KEY, next);
    } catch {
      // ignore
    }
  };

  const toggleTag = (chip: string) => {
    setSelectedTags((prev) =>
      prev.includes(chip) ? prev.filter((item) => item !== chip) : [...prev, chip]
    );
  };

  const flashNotice = (text: string) => {
    setNotice(text);
    setTimeout(() => setNotice((prev) => (prev === text ? '' : prev)), 5000);
  };

  const fetchJobs = useCallback(
    async (live = false) => {
      if (live) setRefreshingLive(true);
      else setLoading(true);
      try {
        const params = new URLSearchParams();
        params.set('persona', persona);
        params.set('recruitType', recruitType);
        if (onlyNewToday) params.set('onlyNewToday', '1');
        if (appFocusOnly) params.set('appFocusOnly', '1');
        params.set('excludeResearch', excludeResearch ? '1' : '0');
        if (excludeMasterPhd) params.set('excludeMasterPhd', '1');
        if (excludeInternExp) params.set('excludeInternExp', '1');
        if (topMobileOnly) params.set('topMobileOnly', '1');
        if (selectedTags.length > 0) {
          params.set('techTags', selectedTags.join(','));
          params.set('tagMode', tagMode);
        }
        if (city) params.set('city', city);
        if (q.trim()) params.set('q', q.trim());
        params.set('limit', '90');
        if (live) params.set('live', '1');

        const res = await fetch(`/api/radar/jobs?${params.toString()}`);
        if (!res.ok) throw new Error('拉取失败');
        const data = await res.json();
        setMeta(data.meta || null);
        setJobs(Array.isArray(data.jobs) ? data.jobs : []);
        setMatchedTotal(typeof data.matchedTotal === 'number' ? data.matchedTotal : 0);
        if (live && data.meta?.liveNotice) {
          flashNotice(data.meta.liveNotice);
        }
      } catch {
        flashNotice('岗位列表加载失败，请稍后重试');
      } finally {
        setLoading(false);
        setRefreshingLive(false);
      }
    },
    [
      persona,
      recruitType,
      onlyNewToday,
      appFocusOnly,
      excludeResearch,
      excludeMasterPhd,
      excludeInternExp,
      topMobileOnly,
      selectedTags,
      tagMode,
      city,
      q,
    ]
  );

  useEffect(() => {
    const timer = setTimeout(() => {
      fetchJobs(false);
    }, 150);
    return () => clearTimeout(timer);
  }, [fetchJobs]);

  const handleTailorForJob = (job: RadarJobItem) => {
    saveStudioUiState({
      jdCompany: job.company,
      jdRole: job.title,
      jdText: job.jdFull || job.jdSummary,
    });
    try {
      window.sessionStorage.setItem(
        'offerpilot_tailor_handoff',
        JSON.stringify({
          company: job.company,
          role: job.title,
          applyUrl: job.directApplyUrl,
        })
      );
    } catch {
      // ignore
    }
    router.push('/tailor');
  };

  const handleAddToTracker = async (job: RadarJobItem) => {
    if (addedIds[job.id]) {
      router.push('/apply');
      return;
    }
    setAddingId(job.id);
    try {
      const notesEnvelope = JSON.stringify({
        __opAppMeta: 1,
        deadline: '',
        referralCode: '',
        applyUrl: job.directApplyUrl,
        memo: job.sourceLabel,
      });

      const res = await fetch('/api/applications', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          company: job.company,
          role: job.title,
          city: job.cities.slice(0, 2).join('/'),
          channel: job.linkKind === 'direct_job' ? '官网直投' : '官网职位列',
          jdText: job.jdFull || job.jdSummary,
          status: 'planned',
          notes: notesEnvelope,
          autoGenerateIcebreaker: true,
        }),
      });
      if (!res.ok) throw new Error('加入失败');
      setAddedIds((prev) => ({ ...prev, [job.id]: true }));
      flashNotice(`已将「${job.company} · ${job.title}」加入投递作战台，并生成 Boss 前 17 字破冰句！`);
    } catch {
      flashNotice('加入投递台失败，请稍后重试');
    } finally {
      setAddingId(null);
    }
  };

  const handlePrepForJob = async (job: RadarJobItem) => {
    await generateTargetIntel({
      company: job.company,
      role: job.title,
      jd: job.jdFull || job.jdSummary,
      openPanel: true,
    });
  };

  const activeStackChips = useMemo(() => {
    if (persona === 'android-exp') return ANDROID_STACK_CHIPS;
    if (persona === 'ai-agent-beginner') return AI_STACK_CHIPS;
    return CS_ALL_STACK_CHIPS;
  }, [persona]);

  return (
    <div className="space-y-6 pb-4">
      {/* 顶部标题 + 自动同步状态 */}
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="space-y-1.5">
          <div className="inline-flex items-center gap-2 rounded-full border border-[#CBE0D5] bg-[#EBF4F0] px-3 py-1 text-xs font-bold text-[#0F3D2E] dark:border-[#1F7A5C]/40 dark:bg-[#1F7A5C]/20 dark:text-[#9DE0C3]">
            <Zap className="h-3.5 w-3.5" />
            每日 07:30 自动同步官方招聘接口 · 所有标签源自 JD 原文可核验事实
          </div>
          <h1 className="text-2xl font-bold tracking-tight text-[#14261E] sm:text-3xl dark:text-white">
            每日精准直投岗位库
          </h1>
          <p className="text-sm leading-relaxed text-[#5A6B62] dark:text-[#9DB2A7]">
            直连字节、小米、腾讯、美团、快手、Momenta、面壁智能、得物、蔚来、小鹏、传音、360 等官网招聘系统，点「去官网直投」直达官方岗位页，并从原文客观摘录技术栈与门槛提示，不做虚假担保。
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            disabled={refreshingLive}
            onClick={() => fetchJobs(true)}
            className="minimal-btn-secondary flex items-center gap-1.5 rounded-xl px-4 py-2.5 text-sm font-semibold disabled:opacity-50"
          >
            <RefreshCw className={`h-4 w-4 ${refreshingLive ? 'animate-spin' : ''}`} />
            {refreshingLive ? '正在直连官网巡检...' : '立即拉取最新官网数据'}
          </button>
          <Link
            href="/apply"
            className="minimal-btn-primary flex items-center gap-1.5 rounded-xl px-4 py-2.5 text-sm font-semibold"
          >
            <Briefcase className="h-4 w-4" />
            去投递台 & 免费自动填表
          </Link>
        </div>
      </div>

      {/* 精简 4 卡客观事实指标条 */}
      {meta && (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <div className="minimal-card rounded-2xl p-4">
            <div className="text-xs font-medium text-[#65786E] dark:text-[#889E94]">最近自动巡检</div>
            <div className="mt-1 text-lg font-black text-[#14261E] dark:text-white">{meta.syncDate}</div>
            <div className="mt-0.5 text-[11px] text-[#65786E] dark:text-[#889E94]">
              覆盖 {meta.companyCount} 家科技官网
            </div>
          </div>
          <div className="minimal-card rounded-2xl p-4">
            <div className="text-xs font-medium text-[#65786E] dark:text-[#889E94]">有效在招研发岗</div>
            <div className="mt-1 text-lg font-black text-[#0F3D2E] dark:text-[#9DE0C3]">
              {meta.totalJobs} 岗
            </div>
            <div className="mt-0.5 text-[11px] text-[#65786E] dark:text-[#889E94]">
              已自动体检清理失效死链
            </div>
          </div>
          <div className="minimal-card rounded-2xl p-4">
            <div className="text-xs font-medium text-[#65786E] dark:text-[#889E94]">AI / Agent 实习</div>
            <div className="mt-1 text-lg font-black text-[#0F3D2E] dark:text-[#9DE0C3]">
              {meta.aiAgentInternCount} 岗
            </div>
            <div className="mt-0.5 text-[11px] text-[#65786E] dark:text-[#889E94]">
              应用/工作流/评测类 {meta.appWorkflowInternCount} 岗
            </div>
          </div>
          <div className="minimal-card rounded-2xl p-4">
            <div className="text-xs font-medium text-[#65786E] dark:text-[#889E94]">Android / 客户端</div>
            <div className="mt-1 text-lg font-black text-[#14261E] dark:text-white">
              {meta.androidCount} 岗
            </div>
            <div className="mt-0.5 text-[11px] text-[#65786E] dark:text-[#889E94]">
              手机厂 + 大厂 + 智能座舱
            </div>
          </div>
        </div>
      )}

      {/* 三赛道客观视角切换 */}
      <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
        <button
          type="button"
          onClick={() => switchPersona('ai-agent-beginner')}
          className={`flex flex-col items-start rounded-2xl border p-4 text-left transition ${
            persona === 'ai-agent-beginner'
              ? 'border-[#0F3D2E] bg-[#0F3D2E] text-[#F7F6F1] shadow-md dark:border-[#26916D] dark:bg-[#144333]'
              : 'border-[#E5E3DA] bg-white text-[#14261E] hover:border-[#0F3D2E]/45 dark:border-[#20362F] dark:bg-[#121E1A] dark:text-white'
          }`}
        >
          <div className="flex w-full items-center justify-between">
            <span className="inline-flex items-center gap-1.5 text-sm font-bold">
              <Sparkles
                className={`h-4 w-4 ${persona === 'ai-agent-beginner' ? 'text-[#E8F7B4]' : 'text-[#0F3D2E] dark:text-[#9DE0C3]'}`}
              />
              AI / Agent 开发与实习
            </span>
            <span
              className={`rounded-full px-2 py-0.5 text-[11px] font-bold ${
                persona === 'ai-agent-beginner'
                  ? 'bg-[#E8F7B4] text-[#0F3D2E]'
                  : 'bg-[#EBF4F0] text-[#0F3D2E] dark:bg-[#1F7A5C]/25 dark:text-[#9DE0C3]'
              }`}
            >
              应用 / 工作流 / 评测
            </span>
          </div>
          <p
            className={`mt-1.5 text-xs leading-relaxed ${
              persona === 'ai-agent-beginner' ? 'text-[#D6E8DF]' : 'text-[#5A6B62] dark:text-[#9DB2A7]'
            }`}
          >
            聚焦 AI 应用、Agent 工作流、Prompt/RAG、Python 自动化与评测岗位；支持按 JD 原文客观排除硕博/论文/实习经验要求。
          </p>
        </button>

        <button
          type="button"
          onClick={() => switchPersona('android-exp')}
          className={`flex flex-col items-start rounded-2xl border p-4 text-left transition ${
            persona === 'android-exp'
              ? 'border-[#0F3D2E] bg-[#0F3D2E] text-[#F7F6F1] shadow-md dark:border-[#26916D] dark:bg-[#144333]'
              : 'border-[#E5E3DA] bg-white text-[#14261E] hover:border-[#0F3D2E]/45 dark:border-[#20362F] dark:bg-[#121E1A] dark:text-white'
          }`}
        >
          <div className="flex w-full items-center justify-between">
            <span className="inline-flex items-center gap-1.5 text-sm font-bold">
              <Smartphone
                className={`h-4 w-4 ${persona === 'android-exp' ? 'text-[#E8F7B4]' : 'text-[#0F3D2E] dark:text-[#9DE0C3]'}`}
              />
              Android / 移动端研发
            </span>
            <span
              className={`rounded-full px-2 py-0.5 text-[11px] font-bold ${
                persona === 'android-exp'
                  ? 'bg-[#E8F7B4] text-[#0F3D2E]'
                  : 'bg-[#EBF4F0] text-[#0F3D2E] dark:bg-[#1F7A5C]/25 dark:text-[#9DE0C3]'
              }`}
            >
              实习 & 27 届校招
            </span>
          </div>
          <p
            className={`mt-1.5 text-xs leading-relaxed ${
              persona === 'android-exp' ? 'text-[#D6E8DF]' : 'text-[#5A6B62] dark:text-[#9DB2A7]'
            }`}
          >
            聚焦手机厂（小米/传音/OPPO/vivo/华为/荣耀）、互联网大厂与智能座舱车企，支持多选 Kotlin/Framework/性能优化/车机等栈。
          </p>
        </button>

        <button
          type="button"
          onClick={() => switchPersona('cs-all')}
          className={`flex flex-col items-start rounded-2xl border p-4 text-left transition ${
            persona === 'cs-all'
              ? 'border-[#0F3D2E] bg-[#0F3D2E] text-[#F7F6F1] shadow-md dark:border-[#26916D] dark:bg-[#144333]'
              : 'border-[#E5E3DA] bg-white text-[#14261E] hover:border-[#0F3D2E]/45 dark:border-[#20362F] dark:bg-[#121E1A] dark:text-white'
          }`}
        >
          <div className="flex w-full items-center justify-between">
            <span className="inline-flex items-center gap-1.5 text-sm font-bold">
              <Cpu
                className={`h-4 w-4 ${persona === 'cs-all' ? 'text-[#E8F7B4]' : 'text-[#0F3D2E] dark:text-[#9DE0C3]'}`}
              />
              计算机全部研发岗
            </span>
            <span
              className={`rounded-full px-2 py-0.5 text-[11px] font-bold ${
                persona === 'cs-all'
                  ? 'bg-[#E8F7B4] text-[#0F3D2E]'
                  : 'bg-[#F1EFE8] text-[#5A6B62] dark:bg-[#182823] dark:text-[#9DB2A7]'
              }`}
            >
              全方向共享
            </span>
          </div>
          <p
            className={`mt-1.5 text-xs leading-relaxed ${
              persona === 'cs-all' ? 'text-[#D6E8DF]' : 'text-[#5A6B62] dark:text-[#9DB2A7]'
            }`}
          >
            包含后端、前端、全栈、测开、大模型、Android 与客户端全部已剔除非研发岗噪音的计算机直投职位。
          </p>
        </button>
      </div>

      {notice && (
        <div className="rounded-xl border border-[#CBE0D5] bg-[#EBF4F0] px-4 py-3 text-sm font-medium text-[#0F3D2E] dark:border-[#1F7A5C]/40 dark:bg-[#1F7A5C]/15 dark:text-[#9DE0C3]">
          {notice}
        </div>
      )}

      {/* 客观筛选栏 */}
      <div className="minimal-card space-y-3.5 rounded-2xl p-4 sm:p-5">
        <div className="flex flex-wrap items-center gap-2.5">
          <div className="relative min-w-[220px] flex-1">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#65786E]" />
            <input
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="搜公司（字节/小米/美团/Momenta）、岗位或技术栈..."
              className="minimal-input w-full rounded-xl py-2.5 pl-10 pr-3.5 text-sm"
            />
          </div>

          <div className="flex items-center rounded-xl border border-[#E5E3DA] bg-[#F7F6F1] p-1 text-xs font-semibold dark:border-[#20362F] dark:bg-[#182823]">
            {(
              [
                ['all', '全部批次'],
                ['intern', '日常/暑期实习'],
                ['campus_2027', '27 届正式校招'],
              ] as const
            ).map(([val, label]) => (
              <button
                key={val}
                type="button"
                onClick={() => setRecruitType(val)}
                className={`rounded-lg px-3 py-1.5 transition ${
                  recruitType === val
                    ? 'bg-[#0F3D2E] text-[#E8F7B4] dark:bg-[#1F7A5C]'
                    : 'text-[#5A6B62] hover:text-[#14261E] dark:text-[#9DB2A7] dark:hover:text-white'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          <select
            value={city}
            onChange={(e) => setCity(e.target.value)}
            className="minimal-input rounded-xl px-3 py-2.5 text-xs font-semibold"
          >
            <option value="">全部城市</option>
            {POPULAR_CITIES.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
        </div>

        {/* 客观原文条件筛选 */}
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <span className="inline-flex items-center gap-1 font-semibold text-[#65786E] dark:text-[#889E94]">
            <Filter className="h-3.5 w-3.5" />
            原文条件筛：
          </span>

          <button
            type="button"
            onClick={() => setOnlyNewToday((v) => !v)}
            className={`rounded-full border px-3 py-1 font-semibold transition ${
              onlyNewToday
                ? 'border-[#0F3D2E] bg-[#0F3D2E] text-[#E8F7B4]'
                : 'border-[#D9D6CA] bg-white text-[#3D5248] hover:border-[#0F3D2E]/50 dark:border-[#20362F] dark:bg-[#121E1A] dark:text-[#C5D4CD]'
            }`}
          >
            🆕 今日新增
          </button>

          {persona === 'ai-agent-beginner' && (
            <>
              <button
                type="button"
                onClick={() => setAppFocusOnly((v) => !v)}
                className={`rounded-full border px-3 py-1 font-semibold transition ${
                  appFocusOnly
                    ? 'border-[#0F3D2E] bg-[#0F3D2E] text-[#E8F7B4]'
                    : 'border-[#D9D6CA] bg-white text-[#3D5248] hover:border-[#0F3D2E]/50 dark:border-[#20362F] dark:bg-[#121E1A] dark:text-[#C5D4CD]'
                }`}
              >
                只看应用 / 工作流 / 评测方向
              </button>
              <button
                type="button"
                onClick={() => setExcludeResearch((v) => !v)}
                className={`rounded-full border px-3 py-1 font-semibold transition ${
                  excludeResearch
                    ? 'border-[#0F3D2E] bg-[#0F3D2E] text-[#E8F7B4]'
                    : 'border-[#D9D6CA] bg-white text-[#3D5248] dark:border-[#20362F] dark:bg-[#121E1A] dark:text-[#C5D4CD]'
                }`}
                title="按 JD 原文关键词排除提及论文、顶会、预训练、LoRA、微调、CUDA 算子的岗位"
              >
                {excludeResearch ? '✓ 已排除 JD 提论文/训练' : '排除 JD 提论文/训练'}
              </button>
              <button
                type="button"
                onClick={() => setExcludeMasterPhd((v) => !v)}
                className={`rounded-full border px-3 py-1 font-semibold transition ${
                  excludeMasterPhd
                    ? 'border-[#0F3D2E] bg-[#0F3D2E] text-[#E8F7B4]'
                    : 'border-[#D9D6CA] bg-white text-[#3D5248] hover:border-[#0F3D2E]/50 dark:border-[#20362F] dark:bg-[#121E1A] dark:text-[#C5D4CD]'
                }`}
                title="按 JD 原文排除提及硕士/研究生/博士的岗位"
              >
                {excludeMasterPhd ? '✓ 已排除 JD 提硕博' : '排除 JD 提硕博'}
              </button>
              <button
                type="button"
                onClick={() => setExcludeInternExp((v) => !v)}
                className={`rounded-full border px-3 py-1 font-semibold transition ${
                  excludeInternExp
                    ? 'border-[#0F3D2E] bg-[#0F3D2E] text-[#E8F7B4]'
                    : 'border-[#D9D6CA] bg-white text-[#3D5248] hover:border-[#0F3D2E]/50 dark:border-[#20362F] dark:bg-[#121E1A] dark:text-[#C5D4CD]'
                }`}
                title="按 JD 原文排除明确写着要求实习/相关工作经验的岗位（注：未提及不代表一定好过筛，请以实际为准）"
              >
                {excludeInternExp ? '✓ 已排除 JD 提实习经验' : '排除 JD 提实习经验'}
              </button>
            </>
          )}

          {persona === 'android-exp' && (
            <button
              type="button"
              onClick={() => setTopMobileOnly((v) => !v)}
              className={`rounded-full border px-3 py-1 font-semibold transition ${
                topMobileOnly
                  ? 'border-[#0F3D2E] bg-[#0F3D2E] text-[#E8F7B4]'
                  : 'border-[#CBE0D5] bg-[#EBF4F0] text-[#0F3D2E] dark:border-[#1F7A5C]/40 dark:bg-[#1F7A5C]/20 dark:text-[#9DE0C3]'
              }`}
            >
              📱 仅看手机厂 / 大厂 / 车机座舱
            </button>
          )}
        </div>

        {/* 多选技术栈标签（支持同时多选 + 任一命中/同时满足切换） */}
        <div className="space-y-2 border-t border-[#E5E3DA] pt-3 text-xs dark:border-[#20362F]">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-semibold text-[#65786E] dark:text-[#889E94]">
                多标签组合筛选（可同时多选）：
              </span>
              {selectedTags.length > 1 && (
                <div className="inline-flex items-center rounded-lg border border-[#D9D6CA] bg-[#F7F6F1] p-0.5 text-[11px] font-semibold dark:border-[#20362F] dark:bg-[#182823]">
                  <button
                    type="button"
                    onClick={() => setTagMode('any')}
                    className={`rounded-md px-2 py-0.5 transition ${
                      tagMode === 'any'
                        ? 'bg-[#0F3D2E] text-[#E8F7B4] dark:bg-[#1F7A5C]'
                        : 'text-[#5A6B62] hover:text-[#14261E] dark:text-[#9DB2A7]'
                    }`}
                  >
                    任一命中（命中越多越靠前）
                  </button>
                  <button
                    type="button"
                    onClick={() => setTagMode('all')}
                    className={`rounded-md px-2 py-0.5 transition ${
                      tagMode === 'all'
                        ? 'bg-[#0F3D2E] text-[#E8F7B4] dark:bg-[#1F7A5C]'
                        : 'text-[#5A6B62] hover:text-[#14261E] dark:text-[#9DB2A7]'
                    }`}
                  >
                    同时满足全部
                  </button>
                </div>
              )}
            </div>
            <span className="text-xs font-semibold text-[#65786E] dark:text-[#889E94]">
              {selectedTags.length > 0 && (
                <span className="mr-2 text-[#0F3D2E] dark:text-[#9DE0C3]">
                  已选 {selectedTags.length} 个标签 ·
                </span>
              )}
              当前匹配 <strong className="text-[#0F3D2E] dark:text-[#9DE0C3]">{matchedTotal}</strong> 个岗位
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => setSelectedTags([])}
              className={`rounded-lg px-2.5 py-1 font-semibold transition ${
                selectedTags.length === 0
                  ? 'bg-[#0F3D2E] text-[#E8F7B4]'
                  : 'bg-[#F1EFE8] text-[#3D5248] hover:bg-[#E5E3DA] dark:bg-[#182823] dark:text-[#C5D4CD]'
              }`}
            >
              不限{selectedTags.length > 0 ? '（清空）' : ''}
            </button>
            {activeStackChips.map((chip) => {
              const active = selectedTags.includes(chip);
              return (
                <button
                  key={chip}
                  type="button"
                  onClick={() => toggleTag(chip)}
                  className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 font-semibold transition ${
                    active
                      ? 'bg-[#0F3D2E] text-[#E8F7B4] shadow-xs dark:bg-[#1F7A5C]'
                      : 'bg-[#F1EFE8] text-[#3D5248] hover:bg-[#E5E3DA] dark:bg-[#182823] dark:text-[#C5D4CD]'
                  }`}
                >
                  {active && <Check className="h-3 w-3" />}
                  {chip}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* 岗位卡片列表 */}
      {loading ? (
        <div className="minimal-card flex items-center justify-center gap-2 rounded-2xl py-20 text-sm text-[#65786E]">
          <Loader2 className="h-5 w-5 animate-spin text-[#0F3D2E]" />
          正在筛选今日直投岗位...
        </div>
      ) : jobs.length === 0 ? (
        <div className="minimal-card space-y-3 rounded-2xl py-16 text-center">
          <p className="text-base font-bold text-[#14261E] dark:text-white">
            当前筛选条件下暂无匹配岗位
          </p>
          <p className="text-sm text-[#65786E] dark:text-[#889E94]">
            可以放宽原文排除条件、城市或技术栈筛选后重试。
          </p>
          <button
            type="button"
            onClick={() => {
              setRecruitType('all');
              setOnlyNewToday(false);
              setAppFocusOnly(false);
              setExcludeResearch(false);
              setExcludeMasterPhd(false);
              setExcludeInternExp(false);
              setTopMobileOnly(false);
              setSelectedTags([]);
              setCity('');
              setQ('');
            }}
            className="minimal-btn-secondary rounded-xl px-4 py-2 text-sm font-semibold"
          >
            重置全部筛选项
          </button>
        </div>
      ) : (
        <div className="space-y-3.5">
          {jobs.map((job) => {
            const expanded = Boolean(expandedIds[job.id]);
            const isAdded = Boolean(addedIds[job.id]);
            const focusMeta = ROLE_FOCUS_LABEL[job.roleFocus] || ROLE_FOCUS_LABEL.general_eng;

            return (
              <div
                key={job.id}
                className="minimal-card space-y-3 rounded-2xl p-5 transition hover:border-[#0F3D2E]/35"
              >
                {/* 第一行：公司 + 客观分类标签 + 直投按钮 */}
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0 flex-1 space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="rounded-lg bg-[#0F3D2E] px-2.5 py-0.5 text-xs font-bold text-[#E8F7B4] dark:bg-[#1F7A5C]">
                        {job.company}
                      </span>
                      <span className="rounded-full bg-[#F1EFE8] px-2 py-0.5 text-[11px] font-semibold text-[#5A6B62] dark:bg-[#182823] dark:text-[#9DB2A7]">
                        {job.companyCategory}
                      </span>
                      <span
                        className={`rounded-full px-2 py-0.5 text-[11px] font-bold ${
                          job.recruitType === 'intern'
                            ? 'bg-sky-50 text-sky-800 dark:bg-sky-500/15 dark:text-sky-300'
                            : 'bg-purple-50 text-purple-800 dark:bg-purple-500/15 dark:text-purple-300'
                        }`}
                      >
                        {job.recruitType === 'intern' ? '实习岗' : '27 届正式校招'}
                      </span>
                      <span className={`rounded-full border px-2 py-0.5 text-[11px] font-bold ${focusMeta.cls}`}>
                        {focusMeta.text}
                      </span>
                      {job.isNewToday && (
                        <span className="rounded-full bg-rose-50 px-2 py-0.5 text-[11px] font-bold text-rose-700 dark:bg-rose-500/15 dark:text-rose-300">
                          🆕 今日新入库
                        </span>
                      )}
                    </div>

                    <h2 className="text-lg font-bold text-[#14261E] dark:text-white">
                      {job.title}
                    </h2>

                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[#65786E] dark:text-[#889E94]">
                      <span className="inline-flex items-center gap-1">
                        <MapPin className="h-3.5 w-3.5" />
                        {job.cities.join(' / ')}
                      </span>
                      {job.department && <span>· {job.department}</span>}
                      <span>· 来源：{job.sourceLabel}</span>
                      <span>· 更新：{job.publishedAt}</span>
                    </div>
                  </div>

                  {/* 主行动按钮：自然区分单岗直投 vs 官网职位列表 */}
                  <a
                    href={job.directApplyUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="minimal-btn-primary inline-flex shrink-0 items-center gap-1.5 rounded-xl px-4 py-2.5 text-sm font-bold shadow-xs"
                  >
                    {job.linkKind === 'direct_job' ? '去官网直投' : '去官网职位列'}
                    <ExternalLink className="h-4 w-4" />
                  </a>
                </div>

                {/* 100% 源自 JD 原文的门槛事实摘录（原文提及才显示，绝不主观担保） */}
                {job.jdSignals && job.jdSignals.length > 0 && (
                  <div className="flex flex-wrap items-center gap-1.5 rounded-xl border border-amber-200/80 bg-amber-50/70 px-3 py-2 text-[11px] font-semibold text-amber-900 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-200">
                    <span>原文门槛摘录（可在完整 JD 核验）：</span>
                    {job.jdSignals.map((sig) => (
                      <span
                        key={sig}
                        className="rounded-md bg-white/90 px-2 py-0.5 text-amber-950 shadow-2xs dark:bg-amber-950/50 dark:text-amber-200"
                      >
                        {sig}
                      </span>
                    ))}
                  </div>
                )}

                {/* 技术栈标签 + JD 摘要 */}
                {job.techTags.length > 0 && (
                  <div className="flex flex-wrap items-center gap-1.5">
                    {selectedTags.length > 1 && (
                      <span className="rounded-md bg-[#EBF4F0] px-2 py-0.5 text-[11px] font-bold text-[#0F3D2E] dark:bg-[#1F7A5C]/25 dark:text-[#9DE0C3]">
                        命中 {selectedTags.filter((st) => job.techTags.includes(st)).length}/{selectedTags.length} 个所选标签
                      </span>
                    )}
                    {job.techTags.map((t) => {
                      const isHit = selectedTags.includes(t);
                      return (
                        <span
                          key={t}
                          className={`rounded-md border px-2 py-0.5 text-[11px] font-semibold ${
                            isHit
                              ? 'border-[#0F3D2E] bg-[#0F3D2E] text-[#E8F7B4] dark:border-[#26916D] dark:bg-[#1F7A5C]'
                              : 'border-[#E5E3DA] bg-[#F7F6F1] text-[#3D5248] dark:border-[#20362F] dark:bg-[#182823] dark:text-[#C5D4CD]'
                          }`}
                        >
                          {t}
                        </span>
                      );
                    })}
                  </div>
                )}

                <p className="text-sm leading-relaxed text-[#3D5248] dark:text-[#C5D4CD]">
                  {job.jdSummary}
                </p>

                {/* 可展开完整 JD 原文 */}
                {expanded && (
                  <div className="space-y-2.5 rounded-xl border border-[#E5E3DA] bg-[#F7F6F1] p-4 text-xs leading-relaxed text-[#2D4036] dark:border-[#20362F] dark:bg-[#14221D] dark:text-[#D1DDD7]">
                    {job.publicBatchNote && (
                      <div className="font-semibold text-[#5A6B62] dark:text-[#9DB2A7]">
                        公开批次参考：{job.publicBatchNote}
                      </div>
                    )}
                    <pre className="whitespace-pre-wrap font-sans text-[13px] leading-6">
                      {job.jdFull}
                    </pre>
                  </div>
                )}

                {/* 底部 4 个全链路闭环操作 */}
                <div className="flex flex-wrap items-center gap-2 border-t border-[#ECEAE0] pt-3 text-xs dark:border-[#20362F]">
                  <button
                    type="button"
                    onClick={() =>
                      setExpandedIds((prev) => ({ ...prev, [job.id]: !prev[job.id] }))
                    }
                    className="minimal-btn-secondary inline-flex items-center gap-1 rounded-xl px-3 py-2 font-semibold"
                  >
                    {expanded ? (
                      <>
                        收起完整 JD <ChevronUp className="h-3.5 w-3.5" />
                      </>
                    ) : (
                      <>
                        展开完整 JD 原文 <ChevronDown className="h-3.5 w-3.5" />
                      </>
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={() => handleTailorForJob(job)}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-[#0F3D2E]/30 bg-[#EBF4F0] px-3.5 py-2 font-bold text-[#0F3D2E] transition hover:bg-[#DCECE5] dark:border-[#1F7A5C]/45 dark:bg-[#1F7A5C]/20 dark:text-[#9DE0C3]"
                  >
                    <SlidersHorizontal className="h-3.5 w-3.5" />
                    按此 JD 定制简历
                  </button>

                  <button
                    type="button"
                    disabled={addingId === job.id}
                    onClick={() => handleAddToTracker(job)}
                    className={`inline-flex items-center gap-1.5 rounded-xl border px-3.5 py-2 font-semibold transition ${
                      isAdded
                        ? 'border-emerald-300 bg-emerald-50 text-emerald-800 dark:border-emerald-500/40 dark:bg-emerald-500/20 dark:text-emerald-300'
                        : 'border-[#D9D6CA] bg-white text-[#3D5248] hover:border-[#0F3D2E]/50 dark:border-[#20362F] dark:bg-[#121E1A] dark:text-[#C5D4CD]'
                    }`}
                  >
                    {addingId === job.id ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : isAdded ? (
                      <Check className="h-3.5 w-3.5" />
                    ) : (
                      <Briefcase className="h-3.5 w-3.5" />
                    )}
                    {isAdded ? '已入投递台 · 去查看' : '加入投递台'}
                  </button>

                  <button
                    type="button"
                    onClick={() => handlePrepForJob(job)}
                    className="minimal-btn-secondary inline-flex items-center gap-1.5 rounded-xl px-3 py-2 font-semibold"
                  >
                    <Target className="h-3.5 w-3.5" />
                    设目标查面经 & 练面试
                  </button>

                  <div className="ml-auto flex flex-wrap items-center gap-1.5">
                    <a
                      href={`https://www.nowcoder.com/search/all?query=${encodeURIComponent(
                        `${job.company.split('/')[0].trim()} ${job.recruitType === 'intern' ? '实习' : '27届'} 内推`
                      )}&type=post`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 rounded-xl border border-[#E5E3DA] bg-[#F7F6F1] px-2.5 py-2 font-semibold text-[#3D5248] transition hover:border-[#0F3D2E]/40 hover:text-[#0F3D2E] dark:border-[#20362F] dark:bg-[#182823] dark:text-[#C5D4CD] dark:hover:text-[#9DE0C3]"
                      title="跳转牛客网搜索该司最新在职员工内推帖（建议按最新发布排序找 7 天内新帖）"
                    >
                      牛客找最新内推
                      <ExternalLink className="h-3 w-3" />
                    </a>
                    <a
                      href={`https://www.xiaohongshu.com/search_result?keyword=${encodeURIComponent(
                        `${job.company.split('/')[0].trim()} ${job.tracks.includes('android') ? 'Android' : job.tracks.includes('ai-agent') ? 'AI' : ''} ${job.recruitType === 'intern' ? '实习内推' : '27届内推'}`
                      )}&source=web_search_result_notes`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 rounded-xl border border-[#E5E3DA] bg-[#F7F6F1] px-2.5 py-2 font-semibold text-[#3D5248] transition hover:border-[#0F3D2E]/40 hover:text-[#0F3D2E] dark:border-[#20362F] dark:bg-[#182823] dark:text-[#C5D4CD] dark:hover:text-[#9DE0C3]"
                      title="跳转小红书搜索该司业务组直招与在职员工内推帖"
                    >
                      小红书找直招内推
                      <ExternalLink className="h-3 w-3" />
                    </a>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
