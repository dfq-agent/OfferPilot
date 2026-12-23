'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  AlertTriangle,
  ArrowRight,
  BookOpen,
  Briefcase,
  Check,
  CheckCircle2,
  Copy,
  Download,
  FileCode2,
  FileText,
  FileUp,
  Flame,
  Github,
  ImagePlus,
  Loader2,
  Minimize2,
  Play,
  Plus,
  Printer,
  Search,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Target,
  Trash2,
  X,
} from 'lucide-react';
import {
  STRUCTURED_PRESETS,
  structuredResumeToPlainText,
  type ResumeTemplateId,
  type StructuredResume,
} from '@/lib/resume-schema';
import { A4ResumeCanvas, buildA4ResumeHtml } from '@/components/A4ResumeCanvas';
import { TermChipsBar } from '@/components/TermChipsBar';
import { useWorkspace } from '@/components/WorkspaceProvider';
import {
  getByokHeaders,
  loadStudioUiState,
  saveStudioUiState,
} from '@/lib/client-settings';
import { resolveCompanyOrSmallStartup } from '@/data/china-companies';

interface AuditFlag {
  expId: string;
  bulletIndex: number;
  originalText: string;
  flagType: string;
  flagLabel: string;
  whyRisky: string;
  honestRewrite: string;
  interviewTrap: string;
}

interface GithubDiscovery {
  filePath: string;
  suggestedBullet: string;
  plainExplanation: string;
}

interface HealthCheckData {
  overallScore: number;
  aiFlavorLevel: 'low' | 'medium' | 'high';
  summaryVerdict: string;
  keepAsIs: string[];
  flags: AuditFlag[];
  githubDiscoveries: GithubDiscovery[];
  repoChecked?: string;
  checkedFiles?: string[];
  usedFallback?: boolean;
  auditedAt?: string;
}

interface VariantRecord {
  id: string;
  companyName: string;
  targetRole: string;
  targetJd: string;
  data: StructuredResume;
  matchedKeywords: string[];
  missingKeywords: string[];
  hrGreeting: string;
  followUpMessage: string;
  matchScore: number;
  createdAt: string;
}

interface ResumeDocumentRecord {
  id: string;
  title: string;
  templateId: ResumeTemplateId;
  density: 'normal' | 'compact';
  data: StructuredResume;
  githubUrl: string;
  healthCheck: HealthCheckData | null;
  variants: VariantRecord[];
}

interface DigQuestion {
  id: string;
  question: string;
  plainHint: string;
  quickOptions: string[];
}

interface DigRewriteResult {
  honestBullet: string;
  plainTalkScript: string;
  evidenceLab30Min: {
    needed: boolean;
    title: string;
    steps: string[];
    expectedMetricPlaceholder: string;
  };
}

const TEMPLATES: Array<{ id: ResumeTemplateId; label: string; desc: string }> = [
  { id: 'latex-minimal', label: '极简黑白', desc: 'LaTeX 学术工程师感' },
  { id: 'tech-clean', label: '经典蓝线', desc: '互联网校招高辨识度' },
  { id: 'compact-geek', label: '紧凑极客', desc: '内容较多时首选单页' },
];

export default function ResumeStudioPage() {
  const router = useRouter();
  const { byok, activeTarget, generateTargetIntel, refreshRecentSessions } = useWorkspace();

  const [loadingInit, setLoadingInit] = useState(true);
  const [doc, setDoc] = useState<ResumeDocumentRecord | null>(null);
  const [activeVariantId, setActiveVariantId] = useState<string | null>(null);
  const [leftTab, setLeftTab] = useState<'edit' | 'audit' | 'tailor'>('edit');
  const [pageUsagePct, setPageUsagePct] = useState(80);
  const [saveState, setSaveState] = useState<'idle' | 'saving' | 'saved'>('idle');
  const [bannerMsg, setBannerMsg] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [copiedKey, setCopiedKey] = useState('');

  // 文件上传 / 导入
  const [uploading, setUploading] = useState(false);
  const [pasteMode, setPasteMode] = useState(false);
  const [pasteRawText, setPasteRawText] = useState('');
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const photoInputRef = useRef<HTMLInputElement | null>(null);

  // 防穿帮安检状态
  const [auditing, setAuditing] = useState(false);
  const [syncingDefense, setSyncingDefense] = useState(false);
  const [defenseSyncedCount, setDefenseSyncedCount] = useState<number | null>(null);

  // 一键压回 1 页
  const [compacting, setCompacting] = useState(false);

  // 按 JD 派生定制状态（跨页自动记忆草稿）
  const [jdCompany, setJdCompany] = useState('');
  const [jdRole, setJdRole] = useState('');
  const [jdText, setJdText] = useState('');
  const [tailoring, setTailoring] = useState(false);
  const [addingApp, setAddingApp] = useState(false);

  // 启动模拟面试
  const [launchingStyle, setLaunchingStyle] = useState<'auto' | 'pragmatic' | null>(null);

  // 「师兄 3 问挖细节」弹窗状态
  const [digTarget, setDigTarget] = useState<{
    expId: string;
    projectTitle: string;
    bulletIndex: number;
    bulletText: string;
  } | null>(null);
  const [digLoading, setDigLoading] = useState(false);
  const [digQuestions, setDigQuestions] = useState<DigQuestion[]>([]);
  const [digAnswers, setDigAnswers] = useState<Record<string, string>>({});
  const [digResult, setDigResult] = useState<DigRewriteResult | null>(null);

  const saveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const flash = useCallback((type: 'ok' | 'err', text: string) => {
    setBannerMsg({ type, text });
    setTimeout(() => {
      setBannerMsg((prev) => (prev?.text === text ? null : prev));
    }, 5000);
  }, []);

  const copyText = async (key: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      setTimeout(() => setCopiedKey(''), 1800);
    } catch {
      flash('err', '浏览器限制剪贴板写入，请手动选中复制');
    }
  };

  // 初始化加载用户的最新简历文档，并自动恢复上次停留的 Tab、定制版与 JD 草稿
  useEffect(() => {
    const savedUi = loadStudioUiState();
    if (savedUi.leftTab) setLeftTab(savedUi.leftTab);
    if (savedUi.jdCompany) setJdCompany(savedUi.jdCompany);
    if (savedUi.jdRole) setJdRole(savedUi.jdRole);
    if (savedUi.jdText) setJdText(savedUi.jdText);

    const loadDocs = async () => {
      try {
        const res = await fetch('/api/resume/documents');
        if (res.ok) {
          const data = await res.json();
          if (Array.isArray(data.documents) && data.documents.length > 0) {
            const firstDoc = data.documents[0] as ResumeDocumentRecord;
            setDoc(firstDoc);
            if (
              savedUi.activeVariantId &&
              firstDoc.variants.some((v) => v.id === savedUi.activeVariantId)
            ) {
              setActiveVariantId(savedUi.activeVariantId);
            }
          }
        }
      } catch {
        // ignore
      } finally {
        setLoadingInit(false);
      }
    };
    loadDocs();
  }, []);

  // 实时记忆当前 Tab、选中定制版和 JD 草稿，切走再退回原位不丢！
  useEffect(() => {
    if (loadingInit) return;
    saveStudioUiState({
      leftTab,
      activeVariantId,
      jdCompany,
      jdRole,
      jdText,
    });
  }, [loadingInit, leftTab, activeVariantId, jdCompany, jdRole, jdText]);

  // 自动防抖保存母版简历
  const scheduleSave = useCallback(
    (nextDoc: ResumeDocumentRecord) => {
      if (saveTimerRef.current) clearTimeout(saveTimerRef.current);
      setSaveState('saving');
      saveTimerRef.current = setTimeout(async () => {
        try {
          const res = await fetch(`/api/resume/documents/${nextDoc.id}`, {
            method: 'PATCH',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify({
              title: nextDoc.title,
              templateId: nextDoc.templateId,
              density: nextDoc.density,
              githubUrl: nextDoc.githubUrl,
              data: nextDoc.data,
            }),
          });
          setSaveState(res.ok ? 'saved' : 'idle');
        } catch {
          setSaveState('idle');
        }
      }, 850);
    },
    []
  );

  const updateMasterData = (updater: (prev: StructuredResume) => StructuredResume) => {
    if (!doc) return;
    const nextData = updater(doc.data);
    const nextDoc = { ...doc, data: nextData };
    setDoc(nextDoc);
    scheduleSave(nextDoc);
  };

  const activeVariant = useMemo(
    () => (doc && activeVariantId ? doc.variants.find((v) => v.id === activeVariantId) || null : null),
    [doc, activeVariantId]
  );

  const displayedResume: StructuredResume | null = activeVariant
    ? activeVariant.data
    : doc?.data || null;

  // 创建新简历（预设或粘贴文本）
  const createDocumentFromPayload = async (payload: Record<string, unknown>, okMsg: string) => {
    setUploading(true);
    try {
      const res = await fetch('/api/resume/documents', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || '创建失败');
      setDoc(data.document);
      setActiveVariantId(null);
      setLeftTab('edit');
      setPasteMode(false);
      setPasteRawText('');
      flash('ok', okMsg);
    } catch (err) {
      flash('err', err instanceof Error ? err.message : '导入失败');
    } finally {
      setUploading(false);
    }
  };

  // 上传 PDF / Word / TXT / MD（含双栏坐标防错位解析）
  const handleFileUpload = async (file: File) => {
    setUploading(true);
    try {
      const fd = new FormData();
      fd.append('file', file);
      const parseRes = await fetch('/api/resume/parse-file', {
        method: 'POST',
        body: fd,
      });
      const parsed = await parseRes.json();
      if (!parseRes.ok) throw new Error(parsed.error || '文件解析失败');

      const charCount = (parsed.text || '').length;
      const twoColNote = parsed.detectedTwoColumn ? '（已自动识别双栏排版并还原左右阅读顺序）' : '';
      await createDocumentFromPayload(
        {
          title: file.name.replace(/\.[^.]+$/, '').slice(0, 60),
          data: parsed.structured,
          githubUrl: parsed.structured?.profile?.github || '',
        },
        `已 0 丢字导入「${file.name}」（提取 ${charCount} 字）${twoColNote}`
      );
    } catch (err) {
      flash('err', err instanceof Error ? err.message : '简历上传失败');
      setUploading(false);
    }
  };

  // 上传证件照（本地 Canvas 压缩至 240x320，绝不撑爆数据库）
  const handlePhotoUpload = (file: File) => {
    if (!doc) return;
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const canvas = document.createElement('canvas');
        const targetW = 240;
        const targetH = Math.round((img.height / img.width) * targetW);
        canvas.width = targetW;
        canvas.height = Math.min(360, targetH);
        const ctx = canvas.getContext('2d');
        if (!ctx) return;
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        const dataUrl = canvas.toDataURL('image/jpeg', 0.82);
        updateMasterData((prev) => ({
          ...prev,
          profile: { ...prev.profile, photoDataUrl: dataUrl },
        }));
        flash('ok', '证件照已嵌入简历右上角（随时可点击移除）');
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  };

  // 导出 1 页 A4 PDF / 可编辑 HTML / Markdown
  const handlePrintPdf = () => {
    if (!doc || !displayedResume) return;
    const html = buildA4ResumeHtml(displayedResume, doc.templateId, doc.density, {
      autoPrint: true,
    });
    const win = window.open('', '_blank');
    if (!win) {
      flash('err', '浏览器拦截了打印窗口，请允许弹出窗口或点击「下载可编辑 HTML」后打开打印');
      return;
    }
    win.document.open();
    win.document.write(html);
    win.document.close();
  };

  const handleDownloadHtml = () => {
    if (!doc || !displayedResume) return;
    const html = buildA4ResumeHtml(displayedResume, doc.templateId, doc.density, {
      editable: true,
    });
    const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    const suffix = activeVariant ? `-${activeVariant.companyName}` : '';
    a.download = `${displayedResume.profile.name || '简历'}${suffix}-1页A4.html`;
    a.click();
    URL.revokeObjectURL(url);
    flash('ok', '已下载可编辑 HTML（双击用浏览器打开即可直接改字并 Ctrl+P 另存无水印 PDF）');
  };

  // 一键无损压回 1 页 A4
  const handleCompactToOnePage = async () => {
    if (!doc) return;
    setCompacting(true);
    try {
      const res = await fetch(`/api/resume/documents/${doc.id}/compact`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', ...getByokHeaders(byok) },
        body: JSON.stringify({ data: doc.data, overflowPct: Math.max(100, pageUsagePct) }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || '精简失败');
      setDoc({
        ...doc,
        density: 'compact',
        data: data.compactedData,
      });
      setActiveVariantId(null);
      flash('ok', data.note || '已无损精简冗余口水词并切至紧凑排版，保留全部技术栈与真实数据');
    } catch (err) {
      flash('err', err instanceof Error ? err.message : '压回 1 页失败');
    } finally {
      setCompacting(false);
    }
  };

  // 反 AI 味防穿帮安检 + GitHub 真实源码挖宝
  const handleRunAudit = async () => {
    if (!doc) return;
    setAuditing(true);
    try {
      const res = await fetch(`/api/resume/documents/${doc.id}/audit`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', ...getByokHeaders(byok) },
        body: JSON.stringify({
          data: doc.data,
          githubUrl: doc.githubUrl || doc.data.profile.github,
          userLevel: 'beginner',
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || '安检失败');
      setDoc({ ...doc, healthCheck: data.healthCheck });
      flash(
        'ok',
        data.healthCheck.repoChecked
          ? `安检完成！已真实读取仓库 ${data.healthCheck.repoChecked} 的核心源码`
          : '防穿帮安检完成，标红条目均可一键替换或进入「师兄 3 问」补真实细节'
      );
    } catch (err) {
      flash('err', err instanceof Error ? err.message : '安检请求失败');
    } finally {
      setAuditing(false);
    }
  };

  // 一键同步进「防穿帮红绿灯账本」
  const handleSyncToDefenseLedger = async () => {
    if (!doc) return;
    setSyncingDefense(true);
    try {
      const res = await fetch('/api/defense/claims', {
        method: 'POST',
        headers: { 'content-type': 'application/json', ...getByokHeaders(byok) },
        body: JSON.stringify({
          action: 'extract_from_document',
          documentId: doc.id,
          userLevel: 'beginner',
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || '同步失败');
      setDefenseSyncedCount(data.createdCount);
      flash(
        'ok',
        data.createdCount > 0
          ? `已从简历拆出 ${data.createdCount} 张防穿帮红绿灯防守卡，随时可在「防穿帮账本」逐条消灭！`
          : '这份简历的要点已全部在你的「防穿帮账本」中了'
      );
    } catch (err) {
      flash('err', err instanceof Error ? err.message : '同步账本失败');
    } finally {
      setSyncingDefense(false);
    }
  };

  // 打开「师兄 3 问挖细节」
  const openDigModal = async (expId: string, projectTitle: string, bulletIndex: number, bulletText: string) => {
    if (!doc) return;
    setDigTarget({ expId, projectTitle, bulletIndex, bulletText });
    setDigQuestions([]);
    setDigAnswers({});
    setDigResult(null);
    setDigLoading(true);
    try {
      const res = await fetch(`/api/resume/documents/${doc.id}/dig`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', ...getByokHeaders(byok) },
        body: JSON.stringify({
          stage: 'questions',
          projectTitle: projectTitle || '个人项目',
          bulletText,
          targetRole: doc.data.profile.targetRole || '软件开发实习生',
          userLevel: 'beginner',
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || '获取提问失败');
      setDigQuestions(data.questions || []);
    } catch (err) {
      flash('err', err instanceof Error ? err.message : '师兄提问生成失败');
      setDigTarget(null);
    } finally {
      setDigLoading(false);
    }
  };

  const submitDigAnswers = async () => {
    if (!doc || !digTarget) return;
    setDigLoading(true);
    try {
      const answers = digQuestions.map((q) => ({
        question: q.question,
        answer: digAnswers[q.id] || q.quickOptions[0] || '目前主要跑通基础流程',
      }));
      const res = await fetch(`/api/resume/documents/${doc.id}/dig`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', ...getByokHeaders(byok) },
        body: JSON.stringify({
          stage: 'rewrite',
          projectTitle: digTarget.projectTitle,
          bulletText: digTarget.bulletText,
          targetRole: doc.data.profile.targetRole || '软件开发实习生',
          userLevel: 'beginner',
          answers,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || '改写失败');
      setDigResult(data);
    } catch (err) {
      flash('err', err instanceof Error ? err.message : '改写生成失败');
    } finally {
      setDigLoading(false);
    }
  };

  // 按 JD 派生定制简历 + Boss 前 17 字破冰
  const handleTailorByJd = async () => {
    if (!doc) return;
    if (!jdRole.trim() || jdText.trim().length < 15) {
      flash('err', '请填写目标岗位名称，并粘贴至少 15 字的岗位 JD');
      return;
    }
    setTailoring(true);
    try {
      const res = await fetch(`/api/resume/documents/${doc.id}/tailor`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', ...getByokHeaders(byok) },
        body: JSON.stringify({
          companyName: jdCompany.trim() || '目标公司',
          targetRole: jdRole.trim(),
          targetJd: jdText.trim(),
          data: doc.data,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || '派生定制简历失败');
      const nextVariants = [data.variant, ...doc.variants];
      setDoc({ ...doc, variants: nextVariants });
      setActiveVariantId(data.variant.id);
      // 自动同步为全站「当前备战目标」，让面试/八股/刷题立刻围绕该公司活起来！
      generateTargetIntel({
        company: jdCompany.trim() || data.variant.companyName,
        role: jdRole.trim(),
        jd: jdText.trim(),
        openPanel: false,
      });
      flash(
        'ok',
        `已为「${data.variant.companyName}」生成专属定制版（匹配度 ${data.variant.matchScore} 分），并已同步激活全站备战目标！`
      );
    } catch (err) {
      flash('err', err instanceof Error ? err.message : '按 JD 派生定制失败');
    } finally {
      setTailoring(false);
    }
  };

  // 将当前 JD 定制版一键加入「投递作战台」
  const handleAddVariantToApplications = async (v: VariantRecord) => {
    setAddingApp(true);
    try {
      const res = await fetch('/api/applications', {
        method: 'POST',
        headers: { 'content-type': 'application/json', ...getByokHeaders(byok) },
        body: JSON.stringify({
          company: v.companyName || '目标公司',
          role: v.targetRole,
          channel: 'Boss直聘',
          jdText: v.targetJd,
          status: 'planned',
          variantId: v.id,
          hrGreeting: v.hrGreeting,
          followUpMessage: v.followUpMessage,
          autoGenerateIcebreaker: false,
        }),
      });
      if (!res.ok) throw new Error('加入投递台失败');
      flash('ok', `已将「${v.companyName} · ${v.targetRole}」同步进投递作战台！`);
    } catch (err) {
      flash('err', err instanceof Error ? err.message : '同步投递作战台失败');
    } finally {
      setAddingApp(false);
    }
  };

  // 一键带当前简历 + 目标公司真实面风进入模拟面试
  const currentInterviewCompany =
    activeVariant?.companyName || activeTarget?.company || '';
  const currentCompanyProfile = useMemo(
    () =>
      resolveCompanyOrSmallStartup(
        currentInterviewCompany,
        activeVariant?.targetRole || activeTarget?.role || ''
      ),
    [currentInterviewCompany, activeVariant?.targetRole, activeTarget?.role]
  );

  const handleStartInterview = async (style: 'auto' | 'pragmatic') => {
    if (!doc) return;
    setLaunchingStyle(style);
    try {
      const res = await fetch('/api/interview/create', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          documentId: activeVariant ? undefined : doc.id,
          variantId: activeVariant ? activeVariant.id : undefined,
          companyName: currentInterviewCompany || undefined,
          targetRole: activeVariant?.targetRole || activeTarget?.role || doc.data.profile.targetRole,
          targetJd: activeVariant?.targetJd || activeTarget?.jd || undefined,
          companyIntelBrief: activeTarget?.intel?.companyProfileSummary || undefined,
          interviewStyle: style,
          recommendedProblemSlug: activeTarget?.intel?.recommendedProblemSlugs?.[0],
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || '创建模拟面试失败');
      await refreshRecentSessions();
      router.push(`/interview/${data.sessionId}`);
    } catch (err) {
      flash('err', err instanceof Error ? err.message : '启动模拟面试失败');
      setLaunchingStyle(null);
    }
  };

  if (loadingInit) {
    return (
      <div className="flex min-h-[60vh] flex-col items-center justify-center gap-3 text-zinc-400">
        <Loader2 className="h-6 w-6 animate-spin text-zinc-200" />
        <p className="text-xs">正在加载你的专属简历工坊...</p>
      </div>
    );
  }

  // 首次访问引导界面（尚无简历文档时）
  if (!doc || !displayedResume) {
    return (
      <div className="mx-auto max-w-4xl space-y-6 py-4">
        {bannerMsg && (
          <div
            className={`rounded-xl border px-4 py-3 text-xs ${
              bannerMsg.type === 'ok'
                ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-200'
                : 'border-rose-500/30 bg-rose-500/10 text-rose-200'
            }`}
          >
            {bannerMsg.text}
          </div>
        )}

        <div className="minimal-card rounded-3xl p-7 sm:p-9">
          <div className="mb-3 inline-flex items-center gap-1.5 rounded-full border border-zinc-800 bg-zinc-900/90 px-3 py-1 text-[11px] text-zinc-300">
            <Sparkles className="h-3.5 w-3.5 text-emerald-400" />
            1:1 A4 实时简历工坊 · 100+ 热门企业考情联动 · 零基础到冲大厂一套全搞定
          </div>

          <h1 className="text-2xl font-bold tracking-tight text-white sm:text-3xl">
            把简历改到「真能过筛选、面试不穿帮」
          </h1>
          <p className="mt-2.5 max-w-2xl text-sm leading-relaxed text-zinc-400">
            直接上传你现有的 PDF / Word 简历（自动处理双栏排版、0 丢字），或者选一份计算机专业起步模板，左边改字、右边 1:1 实时看 A4 单页效果，随时导出无水印 PDF。
          </p>

          {/* 拖拽上传区 */}
          <div className="mt-6 grid grid-cols-1 gap-4 md:grid-cols-2">
            <div
              onClick={() => fileInputRef.current?.click()}
              onDragOver={(e) => e.preventDefault()}
              onDrop={(e) => {
                e.preventDefault();
                const f = e.dataTransfer.files?.[0];
                if (f) handleFileUpload(f);
              }}
              className="group flex cursor-pointer flex-col items-center justify-center rounded-2xl border border-dashed border-zinc-700 bg-zinc-950/70 p-6 text-center transition hover:border-emerald-500/60 hover:bg-emerald-500/[0.04]"
            >
              {uploading ? (
                <Loader2 className="h-8 w-8 animate-spin text-emerald-400" />
              ) : (
                <FileUp className="h-8 w-8 text-zinc-400 transition group-hover:text-emerald-400" />
              )}
              <div className="mt-3 text-sm font-semibold text-white">
                {uploading ? '正在 0 丢字解析你的简历...' : '上传现有简历（PDF / Word .docx / TXT）'}
              </div>
              <p className="mt-1 text-xs text-zinc-500">
                支持双栏 PDF 坐标还原 · 绝不丢字、绝不篡改姓名学历
              </p>
              <input
                ref={fileInputRef}
                type="file"
                accept=".pdf,.docx,.txt,.md"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) handleFileUpload(f);
                }}
                className="hidden"
              />
            </div>

            <div className="flex flex-col justify-between rounded-2xl border border-zinc-800 bg-zinc-950/60 p-5">
              <div>
                <div className="text-xs font-semibold text-zinc-200">
                  还没有简历？先选一个同专业起步模板（1 秒进入工坊）
                </div>
                <div className="mt-3 space-y-2">
                  {STRUCTURED_PRESETS.map((preset) => (
                    <button
                      key={preset.id}
                      type="button"
                      disabled={uploading}
                      onClick={() =>
                        createDocumentFromPayload(
                          { presetId: preset.id },
                          `已加载「${preset.label}」起步模板，可直接点击左侧改成你的真实信息`
                        )
                      }
                      className="flex w-full items-center justify-between rounded-xl border border-zinc-800 bg-zinc-900/70 px-3.5 py-2.5 text-left text-xs text-zinc-200 transition hover:border-zinc-600 hover:bg-zinc-900"
                    >
                      <div>
                        <div className="font-semibold text-white">{preset.label}</div>
                        <div className="text-[11px] text-zinc-400">{preset.targetRole}</div>
                      </div>
                      <ArrowRight className="h-3.5 w-3.5 text-zinc-400" />
                    </button>
                  ))}
                </div>
              </div>
              <button
                type="button"
                onClick={() => setPasteMode((v) => !v)}
                className="mt-3 text-left text-[11px] text-zinc-400 underline-offset-4 hover:text-zinc-200 hover:underline"
              >
                或者直接粘贴一段纯文本简历 →
              </button>
            </div>
          </div>

          {pasteMode && (
            <div className="mt-4 space-y-2.5 rounded-2xl border border-zinc-800 bg-zinc-950/80 p-4">
              <textarea
                rows={6}
                value={pasteRawText}
                onChange={(e) => setPasteRawText(e.target.value)}
                placeholder="把你现有的简历文字粘贴到这里，点击下方按钮立刻自动分节并生成 1:1 A4 简历..."
                className="minimal-input w-full rounded-xl p-3 text-xs leading-relaxed"
              />
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setPasteMode(false)}
                  className="minimal-btn-secondary rounded-lg px-3 py-1.5 text-xs"
                >
                  取消
                </button>
                <button
                  type="button"
                  disabled={uploading || pasteRawText.trim().length < 20}
                  onClick={() =>
                    createDocumentFromPayload(
                      { rawText: pasteRawText },
                      '已将粘贴的简历文字自动转成结构化 1:1 A4 简历'
                    )
                  }
                  className="minimal-btn-primary rounded-lg px-4 py-1.5 text-xs font-semibold disabled:opacity-40"
                >
                  导入并进入 1:1 简历工坊
                </button>
              </div>
            </div>
          )}
        </div>

        {/* 全链路 3 步不迷路导航卡 */}
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <Link
              href="/learn"
              className="minimal-card group rounded-2xl p-4 transition hover:border-emerald-500/40"
            >
              <div className="flex items-center gap-2 text-xs font-semibold text-emerald-300">
                <BookOpen className="h-4 w-4" />
                第 1 站：零基础名词扫盲营
              </div>
              <p className="mt-1.5 text-[11.5px] leading-relaxed text-zinc-400">
                不懂什么是 API、Cookie、RAG、状态机？先花 5 分钟用生活类比听懂，告别硬背。
              </p>
            </Link>
            <Link
              href="/defense"
              className="minimal-card group rounded-2xl p-4 transition hover:border-amber-500/40"
            >
              <div className="flex items-center gap-2 text-xs font-semibold text-amber-300">
                <ShieldAlert className="h-4 w-4" />
                第 2 站：防穿帮红绿灯账本
              </div>
              <p className="mt-1.5 text-[11.5px] leading-relaxed text-zinc-400">
                把简历上每句话拆成红绿灯卡片，附 3 句大白话答法，考前 5 分钟手机直接速览。
              </p>
            </Link>
            <Link
              href="/apply"
              className="minimal-card group rounded-2xl p-4 transition hover:border-indigo-500/40"
            >
              <div className="flex items-center gap-2 text-xs font-semibold text-indigo-300">
                <Briefcase className="h-4 w-4" />
                第 3 站：投递作战台（防拖延）
              </div>
              <p className="mt-1.5 text-[11.5px] leading-relaxed text-zinc-400">
                告别「天天改简历却一份没投」，自带 Boss 前 17 字高回复破冰句与每日投 3 家打卡。
              </p>
            </Link>
          </div>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {/* 全局反馈条 */}
      {bannerMsg && (
        <div
          className={`flex items-center justify-between rounded-xl border px-4 py-2.5 text-xs ${
            bannerMsg.type === 'ok'
              ? 'border-emerald-500/35 bg-emerald-500/10 text-emerald-200'
              : 'border-rose-500/35 bg-rose-500/10 text-rose-200'
          }`}
        >
          <span>{bannerMsg.text}</span>
          <button type="button" onClick={() => setBannerMsg(null)}>
            <X className="h-3.5 w-3.5 opacity-70 hover:opacity-100" />
          </button>
        </div>
      )}

      {/* 顶部工作台工具栏 */}
      <div className="minimal-card flex flex-wrap items-center justify-between gap-3 rounded-2xl px-4 py-3">
        <div className="flex min-w-0 flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setActiveVariantId(null)}
            className={`rounded-lg px-2.5 py-1.5 text-xs font-semibold transition ${
              !activeVariantId
                ? 'bg-zinc-100 text-zinc-950'
                : 'bg-zinc-900 text-zinc-300 hover:bg-zinc-800'
            }`}
          >
            母版简历
          </button>

          {doc.variants.map((v) => (
            <button
              key={v.id}
              type="button"
              onClick={() => setActiveVariantId(v.id)}
              className={`flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition ${
                activeVariantId === v.id
                  ? 'border-indigo-400/60 bg-indigo-500/20 text-indigo-200'
                  : 'border-zinc-800 bg-zinc-900/70 text-zinc-300 hover:border-zinc-700'
              }`}
            >
              <Target className="h-3 w-3" />
              <span className="max-w-[120px] truncate">{v.companyName}</span>
              <span className="rounded bg-black/30 px-1 text-[10px]">{v.matchScore}分</span>
            </button>
          ))}

          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            disabled={uploading}
            className="flex items-center gap-1 rounded-lg border border-dashed border-zinc-700 px-2.5 py-1.5 text-[11px] text-zinc-400 transition hover:border-zinc-500 hover:text-zinc-200"
          >
            {uploading ? <Loader2 className="h-3 w-3 animate-spin" /> : <FileUp className="h-3 w-3" />}
            重新导入 PDF/Word
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept=".pdf,.docx,.txt,.md"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) handleFileUpload(f);
            }}
            className="hidden"
          />
        </div>

        {/* 导出 & 一键模拟面 */}
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => copyText('full-md', structuredResumeToPlainText(displayedResume))}
            className="minimal-btn-secondary flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs"
            title="复制整份简历纯文本（方便贴进 Word / Overleaf / Boss 在线简历）"
          >
            {copiedKey === 'full-md' ? (
              <Check className="h-3.5 w-3.5 text-emerald-400" />
            ) : (
              <Copy className="h-3.5 w-3.5 text-zinc-400" />
            )}
            <span className="hidden sm:inline">{copiedKey === 'full-md' ? '已复制' : '复制全文'}</span>
          </button>

          <button
            type="button"
            onClick={handleDownloadHtml}
            className="minimal-btn-secondary flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs"
            title="下载单文件可编辑 HTML，断网也能在本地微调"
          >
            <Download className="h-3.5 w-3.5 text-zinc-400" />
            <span className="hidden sm:inline">可编辑 HTML</span>
          </button>

          <button
            type="button"
            onClick={handlePrintPdf}
            className="minimal-btn-primary flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold"
          >
            <Printer className="h-3.5 w-3.5" />
            导出 1 页 PDF
          </button>

          <div className="h-4 w-px bg-zinc-800" />

          <button
            type="button"
            disabled={launchingStyle !== null}
            onClick={() => handleStartInterview('auto')}
            className="flex items-center gap-1.5 rounded-lg bg-emerald-500 px-3 py-1.5 text-xs font-semibold text-zinc-950 transition hover:bg-emerald-400 disabled:opacity-50"
            title={`自动按「${currentCompanyProfile.canonicalName}」真实面风开面（${currentCompanyProfile.interviewStyleLabel}）`}
          >
            {launchingStyle === 'auto' ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Play className="h-3.5 w-3.5" />
            )}
            {currentCompanyProfile.isKnownCompany
              ? `${currentCompanyProfile.canonicalName}模拟面`
              : '一键开模拟面'}
          </button>
          <button
            type="button"
            disabled={launchingStyle !== null}
            onClick={() => handleStartInterview('pragmatic')}
            className="minimal-btn-secondary hidden items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs xl:flex"
          >
            友好热身面
          </button>
        </div>
      </div>

      {/* 主分栏：左侧编辑/安检/JD定制，右侧 1:1 真实 A4 实时预览 */}
      <div className="grid grid-cols-1 items-start gap-5 lg:grid-cols-12">
        {/* 左栏（5/12） */}
        <div className="space-y-4 lg:col-span-6">
          {/* 3 个极简核心标签 */}
          <div className="grid grid-cols-3 gap-1.5 rounded-xl border border-zinc-800/90 bg-zinc-950/70 p-1">
            <button
              type="button"
              onClick={() => setLeftTab('edit')}
              className={`flex items-center justify-center gap-1.5 rounded-lg py-2 text-xs font-semibold transition ${
                leftTab === 'edit' ? 'bg-zinc-800 text-white' : 'text-zinc-400 hover:text-zinc-200'
              }`}
            >
              <FileText className="h-3.5 w-3.5" />
              编辑简历
            </button>
            <button
              type="button"
              onClick={() => setLeftTab('audit')}
              className={`flex items-center justify-center gap-1.5 rounded-lg py-2 text-xs font-semibold transition ${
                leftTab === 'audit' ? 'bg-zinc-800 text-white' : 'text-zinc-400 hover:text-zinc-200'
              }`}
            >
              <ShieldCheck className="h-3.5 w-3.5" />
              防穿帮安检
              {doc.healthCheck?.flags?.length ? (
                <span className="rounded-full bg-amber-500/20 px-1.5 text-[10px] text-amber-300">
                  {doc.healthCheck.flags.length}
                </span>
              ) : null}
            </button>
            <button
              type="button"
              onClick={() => setLeftTab('tailor')}
              className={`flex items-center justify-center gap-1.5 rounded-lg py-2 text-xs font-semibold transition ${
                leftTab === 'tailor' ? 'bg-zinc-800 text-white' : 'text-zinc-400 hover:text-zinc-200'
              }`}
            >
              <Target className="h-3.5 w-3.5" />
              按 JD 定制
            </button>
          </div>

          {/* 正在预览 JD 定制版时的专属提示面板 */}
          {activeVariant && (
            <div className="rounded-2xl border border-indigo-500/35 bg-indigo-500/[0.08] p-4 text-xs space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <div className="font-semibold text-indigo-200">
                    正在查看「{activeVariant.companyName} · {activeVariant.targetRole}」专属定制版（匹配度 {activeVariant.matchScore} 分）
                  </div>
                  <p className="mt-0.5 text-[11px] text-zinc-400">
                    母版简历原封不动；右上角「导出 1 页 PDF」或「模拟面」将直接采用这份定制版。
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setActiveVariantId(null)}
                  className="minimal-btn-secondary rounded-lg px-2.5 py-1 text-[11px]"
                >
                  切回母版编辑
                </button>
              </div>

              {(activeVariant.matchedKeywords.length > 0 || activeVariant.missingKeywords.length > 0) && (
                <div className="flex flex-wrap gap-1.5">
                  {activeVariant.matchedKeywords.map((kw, i) => (
                    <span
                      key={`m-${i}`}
                      className="rounded-md border border-emerald-500/30 bg-emerald-500/10 px-2 py-0.5 text-[10.5px] text-emerald-300"
                    >
                      ✓ {kw}
                    </span>
                  ))}
                  {activeVariant.missingKeywords.map((kw, i) => (
                    <span
                      key={`x-${i}`}
                      className="rounded-md border border-amber-500/30 bg-amber-500/10 px-2 py-0.5 text-[10.5px] text-amber-300"
                    >
                      缺：{kw}
                    </span>
                  ))}
                </div>
              )}

              {activeVariant.hrGreeting && (
                <div className="rounded-xl border border-zinc-800 bg-zinc-950/80 p-3 space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="font-semibold text-emerald-300">
                      Boss 直聘破冰句（绿色高亮为 HR 列表第一眼看到的前 17 字）
                    </span>
                    <button
                      type="button"
                      onClick={() => copyText('var-greet', activeVariant.hrGreeting)}
                      className="flex items-center gap-1 rounded bg-zinc-800 px-2 py-0.5 text-[11px] text-zinc-200 hover:bg-zinc-700"
                    >
                      {copiedKey === 'var-greet' ? <Check className="h-3 w-3 text-emerald-400" /> : <Copy className="h-3 w-3" />}
                      复制
                    </button>
                  </div>
                  <p className="leading-relaxed text-zinc-300">
                    <span className="rounded bg-emerald-500/20 px-1 font-semibold text-emerald-200">
                      {activeVariant.hrGreeting.slice(0, 17)}
                    </span>
                    {activeVariant.hrGreeting.slice(17)}
                  </p>
                  {activeVariant.followUpMessage && (
                    <div className="border-t border-zinc-800 pt-2">
                      <div className="mb-1 flex items-center justify-between text-[11px] text-zinc-400">
                        <span>24h 已读不回温和跟进句：</span>
                        <button
                          type="button"
                          onClick={() => copyText('var-follow', activeVariant.followUpMessage)}
                          className="text-zinc-300 hover:text-white"
                        >
                          {copiedKey === 'var-follow' ? '已复制' : '复制'}
                        </button>
                      </div>
                      <p className="text-zinc-400">{activeVariant.followUpMessage}</p>
                    </div>
                  )}
                </div>
              )}

              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  disabled={addingApp}
                  onClick={() => handleAddVariantToApplications(activeVariant)}
                  className="minimal-btn-primary flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold"
                >
                  {addingApp ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Briefcase className="h-3.5 w-3.5" />}
                  同步加入投递作战台
                </button>
                <Link
                  href="/apply"
                  className="minimal-btn-secondary flex items-center gap-1 rounded-lg px-3 py-1.5 text-xs"
                >
                  去投递作战台查看 →
                </Link>
              </div>
            </div>
          )}

          {/* TAB 1：结构化编辑简历 */}
          {leftTab === 'edit' && (
            <div className="space-y-4">
              <div className="flex items-center justify-between px-1 text-[11px] text-zinc-500">
                <span>
                  {activeVariant
                    ? '当前编辑区始终修改「母版简历」（如需实时看修改效果请切回「母版简历」预览）'
                    : '左侧改完右侧 1:1 A4 实时生效，支持单句复制贴回你自己的 Word / Overleaf'}
                </span>
                <span className="shrink-0 text-emerald-400">
                  {saveState === 'saving' ? '正在自动保存...' : saveState === 'saved' ? '✓ 已自动保存' : ''}
                </span>
              </div>

              {/* 基本信息 + 证件照 */}
              <div className="minimal-card rounded-2xl p-4 space-y-3">
                <div className="flex items-center justify-between">
                  <h2 className="text-xs font-semibold text-white">1. 基本信息</h2>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => photoInputRef.current?.click()}
                      className="minimal-btn-secondary flex items-center gap-1 rounded-lg px-2 py-1 text-[11px]"
                    >
                      <ImagePlus className="h-3 w-3" />
                      {doc.data.profile.photoDataUrl ? '更换证件照' : '可选：加证件照'}
                    </button>
                    {doc.data.profile.photoDataUrl && (
                      <button
                        type="button"
                        onClick={() =>
                          updateMasterData((p) => ({ ...p, profile: { ...p.profile, photoDataUrl: '' } }))
                        }
                        className="text-[11px] text-rose-400 hover:underline"
                      >
                        移除
                      </button>
                    )}
                    <input
                      ref={photoInputRef}
                      type="file"
                      accept="image/*"
                      onChange={(e) => {
                        const f = e.target.files?.[0];
                        if (f) handlePhotoUpload(f);
                      }}
                      className="hidden"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2.5">
                  <input
                    value={doc.data.profile.name}
                    onChange={(e) =>
                      updateMasterData((p) => ({ ...p, profile: { ...p.profile, name: e.target.value } }))
                    }
                    placeholder="姓名"
                    className="minimal-input rounded-lg px-3 py-1.5 text-xs"
                  />
                  <input
                    value={doc.data.profile.targetRole}
                    onChange={(e) =>
                      updateMasterData((p) => ({ ...p, profile: { ...p.profile, targetRole: e.target.value } }))
                    }
                    placeholder="求职意向（如：AI 应用开发实习生）"
                    className="minimal-input rounded-lg px-3 py-1.5 text-xs"
                  />
                  <input
                    value={doc.data.profile.phone}
                    onChange={(e) =>
                      updateMasterData((p) => ({ ...p, profile: { ...p.profile, phone: e.target.value } }))
                    }
                    placeholder="手机号"
                    className="minimal-input rounded-lg px-3 py-1.5 text-xs"
                  />
                  <input
                    value={doc.data.profile.email}
                    onChange={(e) =>
                      updateMasterData((p) => ({ ...p, profile: { ...p.profile, email: e.target.value } }))
                    }
                    placeholder="邮箱"
                    className="minimal-input rounded-lg px-3 py-1.5 text-xs"
                  />
                  <input
                    value={doc.data.profile.city}
                    onChange={(e) =>
                      updateMasterData((p) => ({ ...p, profile: { ...p.profile, city: e.target.value } }))
                    }
                    placeholder="意向城市（如：杭州 / 上海）"
                    className="minimal-input rounded-lg px-3 py-1.5 text-xs"
                  />
                  <input
                    value={doc.data.profile.github}
                    onChange={(e) =>
                      updateMasterData((p) => ({ ...p, profile: { ...p.profile, github: e.target.value } }))
                    }
                    placeholder="GitHub 主页或项目链接（选填）"
                    className="minimal-input rounded-lg px-3 py-1.5 text-xs"
                  />
                </div>
                <input
                  value={doc.data.profile.website}
                  onChange={(e) =>
                    updateMasterData((p) => ({ ...p, profile: { ...p.profile, website: e.target.value } }))
                  }
                  placeholder="在线作品 / 博客链接（选填，有公网演示链接对无实习同学极度加分）"
                  className="minimal-input w-full rounded-lg px-3 py-1.5 text-xs"
                />
              </div>

              {/* 教育背景 */}
              <div className="minimal-card rounded-2xl p-4 space-y-3">
                <div className="flex items-center justify-between">
                  <h2 className="text-xs font-semibold text-white">2. 教育背景</h2>
                  <button
                    type="button"
                    onClick={() =>
                      updateMasterData((p) => ({
                        ...p,
                        education: [
                          ...p.education,
                          {
                            id: `edu-${Date.now()}`,
                            school: '',
                            major: '',
                            degree: '本科',
                            period: '',
                            details: '',
                          },
                        ],
                      }))
                    }
                    className="flex items-center gap-1 text-[11px] text-zinc-400 hover:text-white"
                  >
                    <Plus className="h-3 w-3" />
                    添加学历
                  </button>
                </div>
                {doc.data.education.map((edu, idx) => (
                  <div key={edu.id} className="space-y-2 rounded-xl border border-zinc-800/80 bg-zinc-950/60 p-3">
                    <div className="grid grid-cols-2 gap-2">
                      <input
                        value={edu.school}
                        onChange={(e) =>
                          updateMasterData((p) => ({
                            ...p,
                            education: p.education.map((x, i) => (i === idx ? { ...x, school: e.target.value } : x)),
                          }))
                        }
                        placeholder="学校名称"
                        className="minimal-input rounded-lg px-2.5 py-1.5 text-xs"
                      />
                      <input
                        value={edu.period}
                        onChange={(e) =>
                          updateMasterData((p) => ({
                            ...p,
                            education: p.education.map((x, i) => (i === idx ? { ...x, period: e.target.value } : x)),
                          }))
                        }
                        placeholder="2023.09 – 2027.06"
                        className="minimal-input rounded-lg px-2.5 py-1.5 text-xs"
                      />
                      <input
                        value={edu.major}
                        onChange={(e) =>
                          updateMasterData((p) => ({
                            ...p,
                            education: p.education.map((x, i) => (i === idx ? { ...x, major: e.target.value } : x)),
                          }))
                        }
                        placeholder="专业（如：软件工程）"
                        className="minimal-input rounded-lg px-2.5 py-1.5 text-xs"
                      />
                      <div className="flex gap-1.5">
                        <input
                          value={edu.degree}
                          onChange={(e) =>
                            updateMasterData((p) => ({
                              ...p,
                              education: p.education.map((x, i) => (i === idx ? { ...x, degree: e.target.value } : x)),
                            }))
                          }
                          placeholder="本科/硕士"
                          className="minimal-input w-full rounded-lg px-2.5 py-1.5 text-xs"
                        />
                        {doc.data.education.length > 1 && (
                          <button
                            type="button"
                            onClick={() =>
                              updateMasterData((p) => ({
                                ...p,
                                education: p.education.filter((_, i) => i !== idx),
                              }))
                            }
                            className="rounded-lg border border-zinc-800 px-2 text-zinc-500 hover:text-rose-400"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </div>
                    </div>
                    <input
                      value={edu.details}
                      onChange={(e) =>
                        updateMasterData((p) => ({
                          ...p,
                          education: p.education.map((x, i) => (i === idx ? { ...x, details: e.target.value } : x)),
                        }))
                      }
                      placeholder="英语等级、绩点（高再写）、主修课程"
                      className="minimal-input w-full rounded-lg px-2.5 py-1.5 text-xs"
                    />
                  </div>
                ))}
              </div>

              {/* 技术能力 */}
              <div className="minimal-card rounded-2xl p-4 space-y-2.5">
                <div className="flex items-center justify-between">
                  <h2 className="text-xs font-semibold text-white">3. 技术能力</h2>
                  <button
                    type="button"
                    onClick={() =>
                      updateMasterData((p) => ({
                        ...p,
                        skills: [...p.skills, { id: `skill-${Date.now()}`, category: '新方向', items: '' }],
                      }))
                    }
                    className="flex items-center gap-1 text-[11px] text-zinc-400 hover:text-white"
                  >
                    <Plus className="h-3 w-3" />
                    添加分组
                  </button>
                </div>
                {doc.data.skills.map((skill, idx) => (
                  <div key={skill.id} className="space-y-1.5 rounded-xl border border-zinc-800/80 bg-zinc-950/60 p-2.5">
                    <div className="flex gap-2">
                      <input
                        value={skill.category}
                        onChange={(e) =>
                          updateMasterData((p) => ({
                            ...p,
                            skills: p.skills.map((x, i) => (i === idx ? { ...x, category: e.target.value } : x)),
                          }))
                        }
                        placeholder="分类名"
                        className="minimal-input w-36 shrink-0 rounded-lg px-2.5 py-1 text-xs font-medium"
                      />
                      <input
                        value={skill.items}
                        onChange={(e) =>
                          updateMasterData((p) => ({
                            ...p,
                            skills: p.skills.map((x, i) => (i === idx ? { ...x, items: e.target.value } : x)),
                          }))
                        }
                        placeholder="具体技能描述（用「熟悉 / 了解」，慎用「精通」）"
                        className="minimal-input w-full rounded-lg px-2.5 py-1 text-xs"
                      />
                      <button
                        type="button"
                        onClick={() =>
                          updateMasterData((p) => ({
                            ...p,
                            skills: p.skills.filter((_, i) => i !== idx),
                          }))
                        }
                        className="rounded-lg px-1.5 text-zinc-500 hover:text-rose-400"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                    <TermChipsBar text={skill.items} limit={3} />
                  </div>
                ))}
              </div>

              {/* 实习与项目经历 */}
              <div className="minimal-card rounded-2xl p-4 space-y-3">
                <div className="flex items-center justify-between">
                  <h2 className="text-xs font-semibold text-white">4. 实习与项目经历（核心防穿帮区）</h2>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        updateMasterData((p) => ({
                          ...p,
                          experiences: [
                            ...p.experiences,
                            {
                              id: `exp-${Date.now()}`,
                              type: 'internship',
                              title: '',
                              role: '实习生',
                              period: '',
                              link: '',
                              summary: '',
                              bullets: [''],
                            },
                          ],
                        }))
                      }
                      className="flex items-center gap-1 rounded-md border border-zinc-800 px-2 py-1 text-[11px] text-zinc-300 hover:border-zinc-600"
                    >
                      <Plus className="h-3 w-3" />
                      加实习
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        updateMasterData((p) => ({
                          ...p,
                          experiences: [
                            ...p.experiences,
                            {
                              id: `proj-${Date.now()}`,
                              type: 'project',
                              title: '',
                              role: '独立开发',
                              period: '',
                              link: '',
                              summary: '',
                              bullets: [''],
                            },
                          ],
                        }))
                      }
                      className="flex items-center gap-1 rounded-md border border-zinc-800 px-2 py-1 text-[11px] text-zinc-300 hover:border-zinc-600"
                    >
                      <Plus className="h-3 w-3" />
                      加项目
                    </button>
                  </div>
                </div>

                {doc.data.experiences.map((exp, eIdx) => (
                  <div
                    key={exp.id}
                    className="space-y-2.5 rounded-xl border border-zinc-800/90 bg-zinc-950/70 p-3.5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <select
                        value={exp.type}
                        onChange={(e) =>
                          updateMasterData((p) => ({
                            ...p,
                            experiences: p.experiences.map((x, i) =>
                              i === eIdx
                                ? { ...x, type: e.target.value as 'project' | 'internship' | 'opensource' }
                                : x
                            ),
                          }))
                        }
                        className="minimal-input rounded-md px-2 py-1 text-[11px]"
                      >
                        <option value="project">项目经历</option>
                        <option value="internship">实习经历</option>
                        <option value="opensource">开源经历</option>
                      </select>
                      <input
                        value={exp.title}
                        onChange={(e) =>
                          updateMasterData((p) => ({
                            ...p,
                            experiences: p.experiences.map((x, i) => (i === eIdx ? { ...x, title: e.target.value } : x)),
                          }))
                        }
                        placeholder="项目名或公司名"
                        className="minimal-input flex-1 rounded-lg px-2.5 py-1 text-xs font-semibold"
                      />
                      <button
                        type="button"
                        onClick={() =>
                          updateMasterData((p) => ({
                            ...p,
                            experiences: p.experiences.filter((_, i) => i !== eIdx),
                          }))
                        }
                        className="rounded-lg p-1 text-zinc-500 hover:text-rose-400"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>

                    <div className="grid grid-cols-3 gap-2">
                      <input
                        value={exp.role}
                        onChange={(e) =>
                          updateMasterData((p) => ({
                            ...p,
                            experiences: p.experiences.map((x, i) => (i === eIdx ? { ...x, role: e.target.value } : x)),
                          }))
                        }
                        placeholder="角色（如：独立开发）"
                        className="minimal-input rounded-lg px-2.5 py-1 text-xs"
                      />
                      <input
                        value={exp.period}
                        onChange={(e) =>
                          updateMasterData((p) => ({
                            ...p,
                            experiences: p.experiences.map((x, i) => (i === eIdx ? { ...x, period: e.target.value } : x)),
                          }))
                        }
                        placeholder="2026.06 – 至今"
                        className="minimal-input rounded-lg px-2.5 py-1 text-xs"
                      />
                      <input
                        value={exp.link}
                        onChange={(e) =>
                          updateMasterData((p) => ({
                            ...p,
                            experiences: p.experiences.map((x, i) => (i === eIdx ? { ...x, link: e.target.value } : x)),
                          }))
                        }
                        placeholder="演示/代码链接（选填）"
                        className="minimal-input rounded-lg px-2.5 py-1 text-xs"
                      />
                    </div>

                    <input
                      value={exp.summary}
                      onChange={(e) =>
                        updateMasterData((p) => ({
                          ...p,
                          experiences: p.experiences.map((x, i) => (i === eIdx ? { ...x, summary: e.target.value } : x)),
                        }))
                      }
                      placeholder="一句话简介：解决什么问题、面向什么人（选填）"
                      className="minimal-input w-full rounded-lg px-2.5 py-1 text-xs"
                    />

                    <div className="space-y-2 pt-1">
                      {exp.bullets.map((bullet, bIdx) => (
                        <div key={bIdx} className="space-y-1.5 rounded-lg border border-zinc-800/70 bg-zinc-900/40 p-2.5">
                          <textarea
                            rows={2}
                            value={bullet}
                            onChange={(e) =>
                              updateMasterData((p) => ({
                                ...p,
                                experiences: p.experiences.map((x, i) =>
                                  i === eIdx
                                    ? {
                                        ...x,
                                        bullets: x.bullets.map((b, bi) => (bi === bIdx ? e.target.value : b)),
                                      }
                                    : x
                                ),
                              }))
                            }
                            placeholder="写一句具体做过的事（如：针对 XX 问题，用 XX 实现了 XX，实测结果如何）"
                            className="minimal-input w-full rounded-lg p-2 text-xs leading-relaxed"
                          />
                          <div className="flex flex-wrap items-center justify-between gap-1.5">
                            <div className="flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => openDigModal(exp.id, exp.title, bIdx, bullet)}
                                disabled={bullet.trim().length < 5}
                                className="flex items-center gap-1 rounded-md border border-emerald-500/35 bg-emerald-500/10 px-2 py-1 text-[11px] font-medium text-emerald-300 transition hover:bg-emerald-500/20 disabled:opacity-40"
                              >
                                <Search className="h-3 w-3" />
                                师兄 3 问挖细节（防 AI 空话）
                              </button>
                              <button
                                type="button"
                                onClick={() => copyText(`b-${eIdx}-${bIdx}`, bullet)}
                                className="flex items-center gap-1 rounded-md border border-zinc-800 px-2 py-1 text-[11px] text-zinc-400 hover:text-zinc-200"
                              >
                                {copiedKey === `b-${eIdx}-${bIdx}` ? (
                                  <Check className="h-3 w-3 text-emerald-400" />
                                ) : (
                                  <Copy className="h-3 w-3" />
                                )}
                                单句复制
                              </button>
                            </div>
                            <button
                              type="button"
                              onClick={() =>
                                updateMasterData((p) => ({
                                  ...p,
                                  experiences: p.experiences.map((x, i) =>
                                    i === eIdx
                                      ? { ...x, bullets: x.bullets.filter((_, bi) => bi !== bIdx) }
                                      : x
                                  ),
                                }))
                              }
                              className="text-[11px] text-zinc-500 hover:text-rose-400"
                            >
                              删这句
                            </button>
                          </div>
                          <TermChipsBar text={bullet} limit={3} />
                        </div>
                      ))}

                      <button
                        type="button"
                        onClick={() =>
                          updateMasterData((p) => ({
                            ...p,
                            experiences: p.experiences.map((x, i) =>
                              i === eIdx ? { ...x, bullets: [...x.bullets, ''] } : x
                            ),
                          }))
                        }
                        className="flex items-center gap-1 text-[11px] text-zinc-400 hover:text-white"
                      >
                        <Plus className="h-3 w-3" />
                        新增一条项目要点
                      </button>
                    </div>
                  </div>
                ))}
              </div>

              {/* 个人总结 */}
              <div className="minimal-card rounded-2xl p-4 space-y-2">
                <div className="flex items-center justify-between">
                  <h2 className="text-xs font-semibold text-white">5. 个人总结（选填，1-2 句即可）</h2>
                  <button
                    type="button"
                    onClick={() =>
                      updateMasterData((p) => ({ ...p, summary: [...p.summary, ''] }))
                    }
                    className="flex items-center gap-1 text-[11px] text-zinc-400 hover:text-white"
                  >
                    <Plus className="h-3 w-3" />
                    添加一句
                  </button>
                </div>
                {doc.data.summary.map((line, i) => (
                  <div key={i} className="flex gap-2">
                    <input
                      value={line}
                      onChange={(e) =>
                        updateMasterData((p) => ({
                          ...p,
                          summary: p.summary.map((s, idx) => (idx === i ? e.target.value : s)),
                        }))
                      }
                      className="minimal-input w-full rounded-lg px-2.5 py-1.5 text-xs"
                    />
                    <button
                      type="button"
                      onClick={() =>
                        updateMasterData((p) => ({
                          ...p,
                          summary: p.summary.filter((_, idx) => idx !== i),
                        }))
                      }
                      className="px-1.5 text-zinc-500 hover:text-rose-400"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* TAB 2：防穿帮安检 + GitHub 真实源码挖宝 */}
          {leftTab === 'audit' && (
            <div className="space-y-4">
              <div className="minimal-card rounded-2xl p-4 space-y-3">
                <div>
                  <h2 className="text-sm font-semibold text-white">反 AI 味防穿帮安检 & GitHub 源码挖宝</h2>
                  <p className="mt-1 text-xs leading-relaxed text-zinc-400">
                    专查「HR 一眼识破的 AI 空话」「课设烂大街表述」「无依据假数据」，如果贴上你的 GitHub 仓库，还会直接读真实源码帮你挖出「代码里写了但简历漏写的硬亮点」。
                  </p>
                </div>

                <div className="flex flex-col gap-2 sm:flex-row">
                  <div className="relative flex-1">
                    <Github className="pointer-events-none absolute top-2.5 left-3 h-3.5 w-3.5 text-zinc-500" />
                    <input
                      value={doc.githubUrl}
                      onChange={(e) => {
                        const next = { ...doc, githubUrl: e.target.value };
                        setDoc(next);
                        scheduleSave(next);
                      }}
                      placeholder="可选：贴入你的 GitHub 项目仓库链接（如 https://github.com/user/repo）"
                      className="minimal-input w-full rounded-xl py-2 pr-3 pl-8 text-xs"
                    />
                  </div>
                  <button
                    type="button"
                    disabled={auditing}
                    onClick={handleRunAudit}
                    className="minimal-btn-primary flex shrink-0 items-center justify-center gap-1.5 rounded-xl px-4 py-2 text-xs font-semibold disabled:opacity-50"
                  >
                    {auditing ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Sparkles className="h-3.5 w-3.5" />}
                    {auditing ? '正在安检与读码...' : '开始防穿帮安检'}
                  </button>
                </div>

                {/* 一键同步进防穿帮账本 */}
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-500/25 bg-amber-500/[0.06] px-3.5 py-2.5 text-xs">
                  <span className="text-amber-200">
                    改完简历怕面试被连环追问？把每条高危亮点拆进「防穿帮红绿灯账本」逐条练熟！
                  </span>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      disabled={syncingDefense}
                      onClick={handleSyncToDefenseLedger}
                      className="flex items-center gap-1 rounded-lg bg-amber-400 px-3 py-1.5 text-xs font-semibold text-zinc-950 transition hover:bg-amber-300 disabled:opacity-50"
                    >
                      {syncingDefense ? <Loader2 className="h-3 w-3 animate-spin" /> : <ShieldAlert className="h-3.5 w-3.5" />}
                      同步进防穿帮账本
                    </button>
                    {defenseSyncedCount !== null && (
                      <Link href="/defense" className="text-xs font-semibold text-emerald-300 underline">
                        去账本消灭红灯 →
                      </Link>
                    )}
                  </div>
                </div>
              </div>

              {doc.healthCheck && (
                <div className="space-y-3">
                  {/* 总览分数 */}
                  <div className="minimal-card flex flex-wrap items-center justify-between gap-3 rounded-2xl p-4">
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="text-lg font-bold text-white">
                          健康度 {doc.healthCheck.overallScore} / 100
                        </span>
                        <span
                          className={`rounded-full px-2 py-0.5 text-[10.5px] font-semibold ${
                            doc.healthCheck.aiFlavorLevel === 'low'
                              ? 'bg-emerald-500/15 text-emerald-300'
                              : doc.healthCheck.aiFlavorLevel === 'medium'
                              ? 'bg-amber-500/15 text-amber-300'
                              : 'bg-rose-500/15 text-rose-300'
                          }`}
                        >
                          AI 味浓度：{doc.healthCheck.aiFlavorLevel === 'low' ? '低（自然真实）' : doc.healthCheck.aiFlavorLevel === 'medium' ? '中（有套话）' : '偏高（建议去味）'}
                        </span>
                      </div>
                      <p className="mt-1 text-xs leading-relaxed text-zinc-300">
                        {doc.healthCheck.summaryVerdict}
                      </p>
                      {doc.healthCheck.repoChecked && (
                        <p className="mt-1 text-[11px] text-emerald-400">
                          ✓ 已实时读取仓库 {doc.healthCheck.repoChecked}（核验文件：{doc.healthCheck.checkedFiles?.slice(0, 4).join('、')}）
                        </p>
                      )}
                    </div>
                  </div>

                  {/* 值得保留的亮点 */}
                  {doc.healthCheck.keepAsIs?.length > 0 && (
                    <div className="rounded-2xl border border-emerald-500/25 bg-emerald-500/[0.05] p-4">
                      <div className="mb-2 flex items-center gap-1.5 text-xs font-semibold text-emerald-300">
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        写得扎实 · 建议原样保留
                      </div>
                      <ul className="space-y-1 text-xs text-zinc-300">
                        {doc.healthCheck.keepAsIs.map((k, i) => (
                          <li key={i}>• {k}</li>
                        ))}
                      </ul>
                    </div>
                  )}

                  {/* 标红风险条目 */}
                  {doc.healthCheck.flags?.map((flag, idx) => (
                    <div key={idx} className="minimal-card rounded-2xl p-4 space-y-2.5 text-xs">
                      <div className="flex items-center justify-between gap-2">
                        <span className="inline-flex items-center gap-1 rounded-md bg-rose-500/15 px-2 py-0.5 font-semibold text-rose-300">
                          <AlertTriangle className="h-3 w-3" />
                          {flag.flagLabel}
                        </span>
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => copyText(`flag-${idx}`, flag.honestRewrite)}
                            className="minimal-btn-secondary rounded-md px-2 py-1 text-[11px]"
                          >
                            {copiedKey === `flag-${idx}` ? '已复制' : '复制改写'}
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              updateMasterData((prev) => ({
                                ...prev,
                                experiences: prev.experiences.map((e) =>
                                  e.id === flag.expId
                                    ? {
                                        ...e,
                                        bullets: e.bullets.map((b, bi) =>
                                          bi === flag.bulletIndex ? flag.honestRewrite : b
                                        ),
                                      }
                                    : e
                                ),
                              }));
                              setActiveVariantId(null);
                              flash('ok', '已将去 AI 味后的务实改写版直接替换到母版简历！');
                            }}
                            className="rounded-md bg-emerald-500 px-2.5 py-1 text-[11px] font-semibold text-zinc-950 hover:bg-emerald-400"
                          >
                            一键替换原句
                          </button>
                        </div>
                      </div>

                      <div className="rounded-lg bg-zinc-950/70 p-2.5 text-zinc-400 line-through">
                        {flag.originalText}
                      </div>
                      <p className="text-amber-300/90">面试官心理吐槽：{flag.whyRisky}</p>
                      <div className="rounded-lg border border-emerald-500/25 bg-emerald-500/[0.06] p-2.5 text-emerald-100">
                        <span className="font-semibold text-emerald-300">务实零造假改写：</span>
                        {flag.honestRewrite}
                      </div>
                      <p className="text-[11px] text-zinc-400">
                        ⚠ 写完后必防追问：{flag.interviewTrap}
                      </p>
                      <TermChipsBar text={flag.honestRewrite} limit={3} />
                    </div>
                  ))}

                  {/* GitHub 真实源码挖宝 */}
                  {doc.healthCheck.githubDiscoveries?.length > 0 && (
                    <div className="space-y-2.5">
                      <div className="flex items-center gap-1.5 text-xs font-semibold text-indigo-300">
                        <FileCode2 className="h-4 w-4" />
                        从你真实 GitHub 源码里挖出的隐藏亮点（简历里没写，强烈建议补上！）
                      </div>
                      {doc.healthCheck.githubDiscoveries.map((g, idx) => (
                        <div
                          key={idx}
                          className="rounded-2xl border border-indigo-500/30 bg-indigo-500/[0.06] p-4 space-y-2 text-xs"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <code className="rounded bg-zinc-950 px-2 py-0.5 text-[11px] text-indigo-300">
                              {g.filePath}
                            </code>
                            <button
                              type="button"
                              onClick={() => {
                                updateMasterData((prev) => {
                                  if (prev.experiences.length === 0) return prev;
                                  return {
                                    ...prev,
                                    experiences: prev.experiences.map((e, ei) =>
                                      ei === 0 ? { ...e, bullets: [...e.bullets, g.suggestedBullet] } : e
                                    ),
                                  };
                                });
                                setActiveVariantId(null);
                                flash('ok', '已把这条源码真实亮点追加进第一段项目经历！');
                              }}
                              className="rounded-md bg-indigo-500 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-indigo-400"
                            >
                              + 一键塞进简历
                            </button>
                          </div>
                          <p className="font-medium text-white">{g.suggestedBullet}</p>
                          <p className="rounded-lg bg-zinc-950/70 p-2.5 text-[11.5px] leading-relaxed text-zinc-300">
                            <strong className="text-emerald-300">面试大白话怎么讲：</strong>
                            {g.plainExplanation}
                          </p>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          {/* TAB 3：按 JD 补丁式派生定制 & Boss 破冰 */}
          {leftTab === 'tailor' && (
            <div className="minimal-card rounded-2xl p-4 space-y-3.5">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <h2 className="text-sm font-semibold text-white">按公司 JD 派生 1 份专属定制版（母版零污染）</h2>
                  <p className="mt-1 text-xs text-zinc-400">
                    绝不改你的姓名、学校、时间，也不造假技术栈：只自动把匹配技能排前、微调 2–4 条最相关项目措辞，并顺手写好 Boss 直聘前 17 字高回复破冰句。
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    const preset = STRUCTURED_PRESETS[0];
                    setJdCompany('某 AI 应用初创团队');
                    setJdRole(preset.targetRole);
                    setJdText(preset.sampleJd);
                  }}
                  className="shrink-0 rounded-lg border border-zinc-800 px-2.5 py-1 text-[11px] text-zinc-400 hover:text-zinc-200"
                >
                  填入示例 JD
                </button>
              </div>

              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                <input
                  value={jdCompany}
                  onChange={(e) => setJdCompany(e.target.value)}
                  placeholder="目标公司名（如：字节跳动 / 小米 / 华为 / 某 AI 团队）"
                  className="minimal-input rounded-xl px-3 py-2 text-xs"
                />
                <input
                  value={jdRole}
                  onChange={(e) => setJdRole(e.target.value)}
                  placeholder="目标岗位名（如：AI 应用开发实习生 / Android 开发）"
                  className="minimal-input rounded-xl px-3 py-2 text-xs"
                />
              </div>

              {activeTarget?.intel && activeTarget.intel.resumeFocus.length > 0 && (
                <div className="rounded-xl border border-indigo-500/25 bg-indigo-500/[0.06] p-3 text-xs space-y-1">
                  <div className="font-semibold text-indigo-200">
                    🎯 「{activeTarget.intel.canonicalCompany}」简历筛选重点参考：
                  </div>
                  {activeTarget.intel.resumeFocus.slice(0, 3).map((tip, i) => (
                    <div key={i} className="text-[11px] text-zinc-300">
                      • {tip}
                    </div>
                  ))}
                </div>
              )}

              <textarea
                rows={7}
                value={jdText}
                onChange={(e) => setJdText(e.target.value)}
                placeholder="把 Boss 直聘 / 牛客 / 官网上看到的岗位职责与任职要求直接复制粘贴到这里..."
                className="minimal-input w-full rounded-xl p-3 text-xs leading-relaxed"
              />

              <button
                type="button"
                disabled={tailoring}
                onClick={handleTailorByJd}
                className="minimal-btn-primary flex w-full items-center justify-center gap-1.5 rounded-xl py-2.5 text-xs font-semibold disabled:opacity-50"
              >
                {tailoring ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Flame className="h-4 w-4 text-amber-500" />
                )}
                {tailoring ? '正在 8 秒精准微调并生成 Boss 破冰句...' : '生成该公司专属定制简历 + Boss 前 17 字破冰句'}
              </button>
            </div>
          )}
        </div>

        {/* 右栏（6/12）：1:1 真实 A4 纸张预览画布 */}
        <div className="space-y-3 lg:sticky lg:top-20 lg:col-span-6">
          {/* 模板切换 + 单页进度条 + 一键压回 1 页 */}
          <div className="minimal-card rounded-2xl p-3.5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-1.5">
                {TEMPLATES.map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => {
                      const next = { ...doc, templateId: t.id };
                      setDoc(next);
                      scheduleSave(next);
                    }}
                    className={`rounded-lg border px-2.5 py-1 text-[11.5px] font-medium transition ${
                      doc.templateId === t.id
                        ? 'border-zinc-200 bg-zinc-100 text-zinc-950'
                        : 'border-zinc-800 bg-zinc-900/70 text-zinc-400 hover:text-zinc-200'
                    }`}
                    title={t.desc}
                  >
                    {t.label}
                  </button>
                ))}
              </div>

              <div className="flex items-center gap-1.5 text-[11px]">
                <button
                  type="button"
                  onClick={() => {
                    const nextDensity = doc.density === 'normal' ? 'compact' : 'normal';
                    const next = { ...doc, density: nextDensity as 'normal' | 'compact' };
                    setDoc(next);
                    scheduleSave(next);
                  }}
                  className="minimal-btn-secondary rounded-lg px-2.5 py-1 text-[11px]"
                >
                  间距：{doc.density === 'compact' ? '紧凑单页' : '标准舒适'}
                </button>
              </div>
            </div>

            {/* 1 页 A4 占用百分比预警条 */}
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex min-w-[200px] flex-1 items-center gap-2.5">
                <div className="h-2 flex-1 overflow-hidden rounded-full bg-zinc-800">
                  <div
                    className={`h-full rounded-full transition-all ${
                      pageUsagePct > 96
                        ? 'bg-rose-500'
                        : pageUsagePct > 86
                        ? 'bg-emerald-400'
                        : 'bg-sky-400'
                    }`}
                    style={{ width: `${Math.min(100, pageUsagePct)}%` }}
                  />
                </div>
                <span
                  className={`shrink-0 font-mono text-[11px] font-semibold ${
                    pageUsagePct > 96 ? 'text-rose-400' : 'text-emerald-300'
                  }`}
                >
                  单页 A4：{pageUsagePct}%
                </span>
              </div>

              {pageUsagePct > 96 ? (
                <button
                  type="button"
                  disabled={compacting}
                  onClick={handleCompactToOnePage}
                  className="flex shrink-0 items-center gap-1 rounded-lg bg-rose-500 px-3 py-1.5 text-xs font-semibold text-white shadow transition hover:bg-rose-400 disabled:opacity-50"
                >
                  {compacting ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Minimize2 className="h-3.5 w-3.5" />
                  )}
                  一键无损压回 1 页
                </button>
              ) : (
                <span className="text-[11px] text-zinc-400">
                  ✓ 严格控制在 1 页内，导出 PDF 绝不分页
                </span>
              )}
            </div>
          </div>

          <A4ResumeCanvas
            resume={displayedResume}
            templateId={doc.templateId}
            density={doc.density}
            onPageUsageChange={setPageUsagePct}
          />
        </div>
      </div>

      {/* 「师兄 3 问挖细节」交互弹窗 */}
      {digTarget && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
          onClick={() => setDigTarget(null)}
        >
          <div
            className="minimal-card max-h-[88vh] w-full max-w-xl overflow-y-auto rounded-2xl p-6 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-3 flex items-start justify-between gap-2">
              <div>
                <span className="rounded bg-emerald-500/15 px-2 py-0.5 text-[10.5px] font-semibold text-emerald-300">
                  零造假细节挖掘 · 师兄 3 问
                </span>
                <h3 className="mt-1.5 text-sm font-semibold text-white">
                  把平淡原句改写成「真实能讲顺」的硬核要点
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setDigTarget(null)}
                className="rounded-lg p-1 text-zinc-400 hover:bg-zinc-800 hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mb-4 rounded-xl border border-zinc-800 bg-zinc-950/70 p-3 text-xs text-zinc-400">
              原句：{digTarget.bulletText}
            </div>

            {digLoading && !digResult && (
              <div className="flex flex-col items-center justify-center gap-2 py-10 text-xs text-zinc-400">
                <Loader2 className="h-6 w-6 animate-spin text-emerald-400" />
                <span>{digQuestions.length === 0 ? '师兄正在看你这句话准备 3 个接地气问题...' : '正在基于你的真实回答零造假改写...'}</span>
              </div>
            )}

            {!digLoading && digQuestions.length > 0 && !digResult && (
              <div className="space-y-4">
                {digQuestions.map((q, idx) => (
                  <div key={q.id} className="space-y-2 rounded-xl border border-zinc-800 bg-zinc-950/60 p-3.5">
                    <div className="text-xs font-semibold text-white">
                      {idx + 1}. {q.question}
                    </div>
                    {q.plainHint && <div className="text-[11px] text-zinc-400">{q.plainHint}</div>}
                    <div className="flex flex-wrap gap-1.5">
                      {q.quickOptions.map((opt, oi) => (
                        <button
                          key={oi}
                          type="button"
                          onClick={() => setDigAnswers((prev) => ({ ...prev, [q.id]: opt }))}
                          className={`rounded-lg border px-2.5 py-1.5 text-left text-[11px] transition ${
                            digAnswers[q.id] === opt
                              ? 'border-emerald-500/60 bg-emerald-500/15 text-emerald-200'
                              : 'border-zinc-800 bg-zinc-900/70 text-zinc-300 hover:border-zinc-600'
                          }`}
                        >
                          {opt}
                        </button>
                      ))}
                    </div>
                    <input
                      value={digAnswers[q.id] || ''}
                      onChange={(e) => setDigAnswers((prev) => ({ ...prev, [q.id]: e.target.value }))}
                      placeholder="或者直接用大白话补充你实际做过的情况..."
                      className="minimal-input w-full rounded-lg px-2.5 py-1.5 text-xs"
                    />
                  </div>
                ))}

                <button
                  type="button"
                  onClick={submitDigAnswers}
                  className="minimal-btn-primary w-full rounded-xl py-2.5 text-xs font-semibold"
                >
                  生成零造假改写版 + 面试 3 句大白话讲法
                </button>
              </div>
            )}

            {digResult && (
              <div className="space-y-3.5 text-xs">
                <div className="rounded-xl border border-emerald-500/35 bg-emerald-500/[0.08] p-3.5">
                  <div className="mb-1 font-semibold text-emerald-300">改写后的简历要点（零造假）：</div>
                  <p className="leading-relaxed text-white">{digResult.honestBullet}</p>
                </div>

                <div className="rounded-xl border border-zinc-800 bg-zinc-950/70 p-3.5">
                  <div className="mb-1 font-semibold text-zinc-200">面试官问到这一条，直接说这 3 句大白话：</div>
                  <p className="leading-relaxed text-zinc-300">{digResult.plainTalkScript}</p>
                </div>

                {digResult.evidenceLab30Min?.needed && digResult.evidenceLab30Min.steps?.length > 0 && (
                  <div className="rounded-xl border border-amber-500/30 bg-amber-500/[0.06] p-3.5 space-y-1.5">
                    <div className="font-semibold text-amber-300">
                      🧪 30 分钟本地补齐真实证据（绝不造假）：{digResult.evidenceLab30Min.title}
                    </div>
                    <ol className="list-decimal space-y-1 pl-4 text-zinc-300">
                      {digResult.evidenceLab30Min.steps.map((s, i) => (
                        <li key={i}>{s}</li>
                      ))}
                    </ol>
                    {digResult.evidenceLab30Min.expectedMetricPlaceholder && (
                      <div className="text-[11px] text-amber-200/90">
                        实测后可替换写入：{digResult.evidenceLab30Min.expectedMetricPlaceholder}
                      </div>
                    )}
                  </div>
                )}

                <div className="flex justify-end gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => copyText('dig-bullet', digResult.honestBullet)}
                    className="minimal-btn-secondary rounded-xl px-3.5 py-2 text-xs"
                  >
                    {copiedKey === 'dig-bullet' ? '已复制' : '仅复制改写句'}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      updateMasterData((prev) => ({
                        ...prev,
                        experiences: prev.experiences.map((e) =>
                          e.id === digTarget.expId
                            ? {
                                ...e,
                                bullets: e.bullets.map((b, bi) =>
                                  bi === digTarget.bulletIndex ? digResult.honestBullet : b
                                ),
                              }
                            : e
                        ),
                      }));
                      setActiveVariantId(null);
                      setDigTarget(null);
                      flash('ok', '已替换为真实改写版，右侧 1:1 A4 简历已同步更新！');
                    }}
                    className="minimal-btn-primary rounded-xl px-4 py-2 text-xs font-semibold"
                  >
                    一键替换到简历
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
