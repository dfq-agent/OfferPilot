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
import type { RadarJobItem, RadarPersona } from '@/lib/job-radar/types';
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
  beginnerFriendlyCount: number;
  androidCount: number;
  companyCount: number;
  refreshedLive?: boolean;
  liveNotice?: string;
}

const PERSONA_STORAGE_KEY = 'offerpilot_radar_persona_v1';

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
  const [onlyDirectJob, setOnlyDirectJob] = useState(false);
  const [onlyNewToday, setOnlyNewToday] = useState(false);
  const [beginnerOnly, setBeginnerOnly] = useState(false);
  const [hideResearch, setHideResearch] = useState(true);
  const [noWrittenTestOnly, setNoWrittenTestOnly] = useState(false);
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

  // 读取用户上次选择的视角
  useEffect(() => {
    try {
      const saved = window.localStorage.getItem(PERSONA_STORAGE_KEY);
      if (saved === 'android-exp') {
        setPersona('android-exp');
        setRecruitType('all');
      } else if (saved === 'cs-all') {
        setPersona('cs-all');
        setRecruitType('all');
      }
    } catch {
      // ignore
    }
  }, []);

  const switchPersona = (next: RadarPersona) => {
    setPersona(next);
    setSelectedTags([]);
    setBeginnerOnly(false);
    setTopMobileOnly(false);
    if (next === 'ai-agent-beginner') {
      setRecruitType('intern');
      setHideResearch(true);
    } else if (next === 'android-exp') {
      setRecruitType('all');
      setHideResearch(false);
    } else {
      setRecruitType('all');
      setHideResearch(false);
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
        if (onlyDirectJob) params.set('linkKind', 'direct_job');
        if (onlyNewToday) params.set('onlyNewToday', '1');
        if (beginnerOnly) params.set('beginnerOnly', '1');
        params.set('hideResearch', hideResearch ? '1' : '0');
        if (noWrittenTestOnly) params.set('noWrittenTest', '1');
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
      onlyDirectJob,
      onlyNewToday,
      beginnerOnly,
      hideResearch,
      noWrittenTestOnly,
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
        noWrittenTest: job.noWrittenTest,
        deadline: '',
        referralCode: '',
        applyUrl: job.directApplyUrl,
        memo: `${job.sourceLabel} · ${job.writtenTestHint}`,
      });

      const res = await fetch('/api/applications', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          company: job.company,
          role: job.title,
          city: job.cities.slice(0, 2).join('/'),
          channel: job.linkKind === 'direct_job' ? '官网直投' : '官网定向直达',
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
            每日 07:30 自动巡检官方 ATS · 拒绝空白首页与收费墙
          </div>
          <h1 className="text-2xl font-bold tracking-tight text-[#14261E] sm:text-3xl dark:text-white">
            每日精准单岗直投库
          </h1>
          <p className="text-sm leading-relaxed text-[#5A6B62] dark:text-[#9DB2A7]">
            直连字节、小米、腾讯、美团、快手、蔚来、小鹏、理想、影石、拓竹、德赛西威、北森科技厂等官方招聘接口，点击直达<strong>单个岗位投递页</strong>，且内置完整 JD 原文，永久免费无限次联动改简历与练面试。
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

      {/* 每日巡检透明指标条 */}
      {meta && (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
          <div className="minimal-card rounded-2xl p-4">
            <div className="text-xs font-medium text-[#65786E] dark:text-[#889E94]">最近自动巡检</div>
            <div className="mt-1 text-lg font-black text-[#14261E] dark:text-white">{meta.syncDate}</div>
            <div className="mt-0.5 text-[11px] text-[#65786E] dark:text-[#889E94]">
              已覆盖 {meta.companyCount} 家科技官网
            </div>
          </div>
          <div className="minimal-card rounded-2xl p-4">
            <div className="text-xs font-medium text-[#65786E] dark:text-[#889E94]">🎯 单岗直投官网</div>
            <div className="mt-1 text-lg font-black text-[#0F3D2E] dark:text-[#9DE0C3]">
              {meta.directJobCount} 岗
            </div>
            <div className="mt-0.5 text-[11px] text-[#65786E] dark:text-[#889E94]">
              另含 {meta.filteredPortalCount} 个大厂定向直达
            </div>
          </div>
          <div className="minimal-card rounded-2xl p-4">
            <div className="text-xs font-medium text-[#65786E] dark:text-[#889E94]">🤖 AI 新手友好实习</div>
            <div className="mt-1 text-lg font-black text-[#0F3D2E] dark:text-[#9DE0C3]">
              {meta.beginnerFriendlyCount} 岗
            </div>
            <div className="mt-0.5 text-[11px] text-[#65786E] dark:text-[#889E94]">
              已自动剔除纯论文/PhD 岗
            </div>
          </div>
          <div className="minimal-card rounded-2xl p-4">
            <div className="text-xs font-medium text-[#65786E] dark:text-[#889E94]">📱 Android 27届/实习</div>
            <div className="mt-1 text-lg font-black text-[#14261E] dark:text-white">
              {meta.androidCount} 岗
            </div>
            <div className="mt-0.5 text-[11px] text-[#65786E] dark:text-[#889E94]">
              手机厂 + 大厂 + 智能座舱
            </div>
          </div>
          <div className="minimal-card col-span-2 rounded-2xl p-4 sm:col-span-1">
            <div className="text-xs font-medium text-[#65786E] dark:text-[#889E94]">🆕 当日入库新岗</div>
            <div className="mt-1 text-lg font-black text-emerald-700 dark:text-emerald-300">
              {meta.newTodayCount} 岗
            </div>
            <div className="mt-0.5 text-[11px] text-[#65786E] dark:text-[#889E94]">
              官网下架后自动清理死链
            </div>
          </div>
        </div>
      )}

      {/* 双核心画像 + 全研发 三视角一键切换 */}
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
              AI Agent 入门实习视角
            </span>
            <span
              className={`rounded-full px-2 py-0.5 text-[11px] font-bold ${
                persona === 'ai-agent-beginner'
                  ? 'bg-[#E8F7B4] text-[#0F3D2E]'
                  : 'bg-[#EBF4F0] text-[#0F3D2E] dark:bg-[#1F7A5C]/25 dark:text-[#9DE0C3]'
              }`}
            >
              零实习优先
            </span>
          </div>
          <p
            className={`mt-1.5 text-xs leading-relaxed ${
              persona === 'ai-agent-beginner' ? 'text-[#D6E8DF]' : 'text-[#5A6B62] dark:text-[#9DB2A7]'
            }`}
          >
            主抓日常 AI 应用、Workflow、Python 自动化、Agent 评测与落地实习，自动折叠顶会/博士算法岗，避开无效海投。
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
              Android 客户端 27 届视角
            </span>
            <span
              className={`rounded-full px-2 py-0.5 text-[11px] font-bold ${
                persona === 'android-exp'
                  ? 'bg-[#E8F7B4] text-[#0F3D2E]'
                  : 'bg-[#EBF4F0] text-[#0F3D2E] dark:bg-[#1F7A5C]/25 dark:text-[#9DE0C3]'
              }`}
            >
              有 1–2 段实习跳槽/校招
            </span>
          </div>
          <p
            className={`mt-1.5 text-xs leading-relaxed ${
              persona === 'android-exp' ? 'text-[#D6E8DF]' : 'text-[#5A6B62] dark:text-[#9DB2A7]'
            }`}
          >
            聚焦手机厂（小米/OPPO/vivo/华为/荣耀）、一线大厂（字节/腾讯/美团/快手）与智能座舱车企，支持多选 Kotlin/Framework/性能优化/车机等栈。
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
            包含后端、前端、全栈、测开、大模型算法、Android 与客户端全部已过滤非研发噪音的计算机直投岗。
          </p>
        </button>
      </div>

      {notice && (
        <div className="rounded-xl border border-[#CBE0D5] bg-[#EBF4F0] px-4 py-3 text-sm font-medium text-[#0F3D2E] dark:border-[#1F7A5C]/40 dark:bg-[#1F7A5C]/15 dark:text-[#9DE0C3]">
          {notice}
        </div>
      )}

      {/* 精准筛选栏 */}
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

        {/* 快捷开关胶囊 */}
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <span className="inline-flex items-center gap-1 font-semibold text-[#65786E] dark:text-[#889E94]">
            <Filter className="h-3.5 w-3.5" />
            快捷筛：
          </span>

          <button
            type="button"
            onClick={() => setOnlyDirectJob((v) => !v)}
            className={`rounded-full border px-3 py-1 font-semibold transition ${
              onlyDirectJob
                ? 'border-[#0F3D2E] bg-[#0F3D2E] text-[#E8F7B4]'
                : 'border-[#D9D6CA] bg-white text-[#3D5248] hover:border-[#0F3D2E]/50 dark:border-[#20362F] dark:bg-[#121E1A] dark:text-[#C5D4CD]'
            }`}
          >
            🎯 仅看单岗直投官网
          </button>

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

          <button
            type="button"
            onClick={() => setNoWrittenTestOnly((v) => !v)}
            className={`rounded-full border px-3 py-1 font-semibold transition ${
              noWrittenTestOnly
                ? 'border-[#0F3D2E] bg-[#0F3D2E] text-[#E8F7B4]'
                : 'border-[#D9D6CA] bg-white text-[#3D5248] hover:border-[#0F3D2E]/50 dark:border-[#20362F] dark:bg-[#121E1A] dark:text-[#C5D4CD]'
            }`}
          >
            ✓ 优先免笔试/简历直推
          </button>

          {persona === 'ai-agent-beginner' && (
            <>
              <button
                type="button"
                onClick={() => setBeginnerOnly((v) => !v)}
                className={`rounded-full border px-3 py-1 font-semibold transition ${
                  beginnerOnly
                    ? 'border-[#0F3D2E] bg-[#0F3D2E] text-[#E8F7B4]'
                    : 'border-[#CBE0D5] bg-[#EBF4F0] text-[#0F3D2E] dark:border-[#1F7A5C]/40 dark:bg-[#1F7A5C]/20 dark:text-[#9DE0C3]'
                }`}
              >
                ✨ 仅看零实习新手友好
              </button>
              <button
                type="button"
                onClick={() => setHideResearch((v) => !v)}
                className={`rounded-full border px-3 py-1 font-semibold transition ${
                  hideResearch
                    ? 'border-[#0F3D2E] bg-[#0F3D2E] text-[#E8F7B4]'
                    : 'border-[#D9D6CA] bg-white text-[#3D5248] dark:border-[#20362F] dark:bg-[#121E1A] dark:text-[#C5D4CD]'
                }`}
              >
                {hideResearch ? '✓ 已隐藏博士/顶会纯科研岗' : '显示纯科研/博士岗'}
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
                    title="岗位命中任意一个所选标签即展示，命中越多的排越靠前"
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
                    title="岗位必须同时包含所有已选标签"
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
            可以放宽城市、技术栈或批次筛选（比如切到「全部批次」或清空关键词）。
          </p>
          <button
            type="button"
            onClick={() => {
              setRecruitType('all');
              setOnlyDirectJob(false);
              setOnlyNewToday(false);
              setBeginnerOnly(false);
              setNoWrittenTestOnly(false);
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
            const fitNote =
              persona === 'android-exp'
                ? job.androidReason || job.beginnerReason
                : job.beginnerReason || job.androidReason;

            return (
              <div
                key={job.id}
                className="minimal-card space-y-3 rounded-2xl p-5 transition hover:border-[#0F3D2E]/35"
              >
                {/* 第一行：公司 + 标题 + 关键标签 */}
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
                        className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                          job.linkKind === 'direct_job'
                            ? 'border border-[#CBE0D5] bg-[#EBF4F0] text-[#0F3D2E] dark:border-[#1F7A5C]/40 dark:bg-[#1F7A5C]/25 dark:text-[#9DE0C3]'
                            : 'border border-amber-200 bg-amber-50 text-amber-800 dark:border-amber-500/30 dark:bg-amber-500/15 dark:text-amber-300'
                        }`}
                      >
                        {job.linkKind === 'direct_job' ? '🎯 单岗直投官网' : '🔎 官网定向筛选直达'}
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
                      {job.beginnerFriendly && (
                        <span className="rounded-full bg-emerald-100 px-2.5 py-0.5 text-[11px] font-bold text-emerald-900 dark:bg-emerald-500/20 dark:text-emerald-300">
                          ✨ 零实习新手友好
                        </span>
                      )}
                      {job.noWrittenTest && (
                        <span className="rounded-full bg-teal-50 px-2 py-0.5 text-[11px] font-bold text-teal-800 dark:bg-teal-500/15 dark:text-teal-300">
                          ✓ 大概率免统一笔试
                        </span>
                      )}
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

                  {/* 主行动按钮：直接跳到该岗位官方投递页 */}
                  <a
                    href={job.directApplyUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="minimal-btn-primary inline-flex shrink-0 items-center gap-1.5 rounded-xl px-4 py-2.5 text-sm font-bold shadow-xs"
                  >
                    去官网直投
                    <ExternalLink className="h-4 w-4" />
                  </a>
                </div>

                {/* 双画像匹配大白话提示 */}
                {fitNote && (
                  <div className="rounded-xl border border-[#CBE0D5]/80 bg-[#F4F9F6] px-3.5 py-2 text-xs leading-relaxed text-[#0F3D2E] dark:border-[#1F7A5C]/35 dark:bg-[#132922] dark:text-[#9DE0C3]">
                    <strong>适配建议：</strong>
                    {fitNote}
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

                {/* 可展开完整 JD 原文 + 笔试参考 */}
                {expanded && (
                  <div className="space-y-2.5 rounded-xl border border-[#E5E3DA] bg-[#F7F6F1] p-4 text-xs leading-relaxed text-[#2D4036] dark:border-[#20362F] dark:bg-[#14221D] dark:text-[#D1DDD7]">
                    <div className="font-bold text-[#0F3D2E] dark:text-[#9DE0C3]">
                      📝 笔试与流程参考：{job.writtenTestHint}
                    </div>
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
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
