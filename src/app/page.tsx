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
  Lightbulb,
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
  cleanResumeBloat,
  DEFAULT_SECTION_ORDER,
  STRUCTURED_PRESETS,
  structuredResumeToPlainText,
  type ResumeSectionKey,
  type ResumeTemplateId,
  type StructuredResume,
} from '@/lib/resume-schema';
import { A4ResumeCanvas, buildA4ResumeHtml } from '@/components/A4ResumeCanvas';
import {
  ImportCalibrationModal,
  type PendingResumeImport,
} from '@/components/ImportCalibrationModal';
import { TermChipsBar } from '@/components/TermChipsBar';
import { buildLatexResumeSource } from '@/lib/latex-export';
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

interface BulletExplainResult {
  plainTranslation: string;
  verdict: 'keep' | 'simplify' | 'remove';
  verdictLabel: string;
  verdictReason: string;
  saferRewrite: string;
  top2Questions: string[];
  plain3Sentences: string;
  keyTerms: Array<{ term: string; plainMeaning: string }>;
}

const TEMPLATES: Array<{ id: ResumeTemplateId; label: string; desc: string; photoFriendly?: boolean }> = [
  { id: 'latex-minimal', label: 'LaTeX 黑宋', desc: '对标 XeLaTeX 工程简历：黑体粗标 + 清秀宋体两段条目' },
  { id: 'tech-clean', label: '经典蓝线', desc: '互联网校招高辨识度款' },
  { id: 'photo-modern', label: '清爽证件照', desc: '专为带一寸证件照打造的清爽现代版式', photoFriendly: true },
  { id: 'forest-editorial', label: '墨绿编辑风', desc: '深森林绿细线 + 宋体正文，有无证件照均高级', photoFriendly: true },
  { id: 'compact-geek', label: '紧凑单页', desc: '内容较多时首选高密度单页' },
];

const SECTION_LABELS: Record<ResumeSectionKey, string> = {
  education: '教育',
  experiences: '实习与项目',
  skills: '专业技术',
  summary: '个人总结',
};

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

  // 文件上传 / 导入与导入前分块校准
  const [uploading, setUploading] = useState(false);
  const [pendingImport, setPendingImport] = useState<PendingResumeImport | null>(null);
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

  // 「💡 帮我讲透这句」零基础简历大白话吃透器弹窗
  const [explainTarget, setExplainTarget] = useState<{
    expId: string;
    projectTitle: string;
    bulletIndex: number;
    bulletText: string;
  } | null>(null);
  const [explainLoading, setExplainLoading] = useState(false);
  const [explainResult, setExplainResult] = useState<BulletExplainResult | null>(null);
  const [savingExplainClaim, setSavingExplainClaim] = useState(false);
  const [savedExplainClaim, setSavedExplainClaim] = useState(false);

  const saveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const flash = useCallback((type: 'ok' | 'err', text: string) => {
    setBannerMsg({ type, text });
    setTimeout(() => {
      setBannerMsg((prev) => (prev?.text === text ? null : prev));
    }, 5200);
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

  // 实时记忆当前 Tab、选中定制版和 JD 草稿，切走再退回原位不丢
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
  const scheduleSave = useCallback((nextDoc: ResumeDocumentRecord) => {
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
  }, []);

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

  // 上传 PDF / Word / TXT / MD（AI 零编造清洗 + 双栏还原 + 导入前分块归属校准）
  const handleFileUpload = async (file: File) => {
    setUploading(true);
    try {
      const fd = new FormData();
      fd.append('file', file);
      const parseRes = await fetch('/api/resume/parse-file', {
        method: 'POST',
        headers: { ...getByokHeaders(byok) },
        body: fd,
      });
      const parsed = await parseRes.json();
      if (!parseRes.ok) throw new Error(parsed.error || '文件解析失败');

      setPendingImport({
        fileName: file.name,
        rawText: String(parsed.text || ''),
        aiStructured: parsed.structured as StructuredResume,
        initialBlocks: Array.isArray(parsed.blocks) ? parsed.blocks : [],
        usedAiStructuring: Boolean(parsed.usedAiStructuring),
        detectedTwoColumn: Boolean(parsed.detectedTwoColumn),
        pageCount: Number(parsed.pageCount || 1),
      });
    } catch (err) {
      flash('err', err instanceof Error ? err.message : '简历上传失败');
    } finally {
      setUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleConfirmCalibratedImport = async (
    finalResume: StructuredResume,
    modeLabel: string
  ) => {
    if (!pendingImport) return;
    const fileName = pendingImport.fileName;
    const charCount = pendingImport.rawText.length;
    const twoColNote = pendingImport.detectedTwoColumn ? ' · 已还原双栏顺序' : '';
    await createDocumentFromPayload(
      {
        title: fileName.replace(/\.[^.]+$/, '').slice(0, 60),
        data: finalResume,
        githubUrl: finalResume.profile?.github || '',
      },
      `已导入「${fileName}」（${modeLabel} · 提取 ${charCount} 字${twoColNote}）`
    );
    setPendingImport(null);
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
        if (photoInputRef.current) photoInputRef.current.value = '';
        flash('ok', '证件照已嵌入简历右上角（随时可点击「删证件照」移除）');
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  };

  const handleRemovePhoto = () => {
    updateMasterData((prev) => ({
      ...prev,
      profile: { ...prev.profile, photoDataUrl: '' },
    }));
    if (photoInputRef.current) photoInputRef.current.value = '';
    flash('ok', '已删除证件照，右侧简历已恢复无照片排版');
  };

  // 导出 1 页 A4 PDF / 可编辑 HTML
  const handlePrintPdf = () => {
    if (!doc || !displayedResume) return;
    const html = buildA4ResumeHtml(displayedResume, doc.templateId, doc.density, {
      autoPrint: true,
    });
    const win = window.open('', '_blank');
    if (!win) {
      flash('err', '浏览器拦截了打印窗口，请允许弹出窗口或点击「可编辑 HTML」后打开打印');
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

  const handleDownloadLatex = () => {
    if (!doc || !displayedResume) return;
    const tex = buildLatexResumeSource(displayedResume);
    const blob = new Blob([tex], { type: 'application/x-tex;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    const suffix = activeVariant ? `-${activeVariant.companyName}` : '';
    a.download = `${displayedResume.profile.name || '简历'}${suffix}.tex`;
    a.click();
    URL.revokeObjectURL(url);
    flash('ok', '已导出 LaTeX (.tex) 源码！可直接上传 Overleaf 并选 XeLaTeX 编译器编译');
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

  // 打开「💡 帮我讲透这句」简历逐句大白话吃透器
  const openExplainModal = async (
    expId: string,
    projectTitle: string,
    bulletIndex: number,
    bulletText: string
  ) => {
    if (!doc) return;
    setExplainTarget({ expId, projectTitle, bulletIndex, bulletText });
    setExplainResult(null);
    setSavedExplainClaim(false);
    setExplainLoading(true);
    try {
      const res = await fetch(`/api/resume/documents/${doc.id}/explain`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', ...getByokHeaders(byok) },
        body: JSON.stringify({
          projectTitle: projectTitle || '我的项目',
          bulletText,
          targetRole: activeTarget?.role || doc.data.profile.targetRole || '软件开发实习生',
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || '逐句拆解失败');
      setExplainResult(data.explanation as BulletExplainResult);
    } catch (err) {
      flash('err', err instanceof Error ? err.message : '逐句讲透失败，请稍后重试');
      setExplainTarget(null);
    } finally {
      setExplainLoading(false);
    }
  };

  // 把讲透后的 3 句大白话一键存入防穿帮账本
  const saveExplainToDefense = async () => {
    if (!explainTarget || !explainResult) return;
    setSavingExplainClaim(true);
    try {
      const res = await fetch('/api/defense/claims', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          action: 'create_manual',
          section: (explainTarget.projectTitle || '项目经历').slice(0, 40),
          claimText: explainTarget.bulletText.slice(0, 800),
          plainAnswer: `【大白话理解】${explainResult.plainTranslation}\n\n【面试 3 句大白话答法】${explainResult.plain3Sentences}\n\n【面试官最爱问】\n1. ${explainResult.top2Questions[0] || ''}\n2. ${explainResult.top2Questions[1] || ''}`.slice(
            0,
            1500
          ),
        }),
      });
      if (!res.ok) throw new Error('存入失败');
      setSavedExplainClaim(true);
      flash('ok', '已存入「防穿帮账本」，考前 5 分钟打开即可直接速览！');
    } catch (err) {
      flash('err', err instanceof Error ? err.message : '存入防穿帮账本失败');
    } finally {
      setSavingExplainClaim(false);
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
          targetRole: activeTarget?.role || doc.data.profile.targetRole || '软件开发实习生',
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
          targetRole: activeTarget?.role || doc.data.profile.targetRole || '软件开发实习生',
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
      // 自动同步为全站「当前备战目标」
      generateTargetIntel({
        company: jdCompany.trim() || data.variant.companyName,
        role: jdRole.trim(),
        jd: jdText.trim(),
        openPanel: false,
      });
      flash(
        'ok',
        `已为「${data.variant.companyName}」生成专属定制版（匹配度 ${data.variant.matchScore} 分），并同步联动全站备考清单！`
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
  const currentInterviewCompany = activeVariant?.companyName || activeTarget?.company || '';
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
      <div className="flex min-h-[60vh] flex-col items-center justify-center gap-3 text-slate-500 dark:text-slate-400">
        <Loader2 className="h-7 w-7 animate-spin text-blue-600 dark:text-blue-400" />
        <p className="text-sm font-medium">正在加载你的专属简历工坊...</p>
      </div>
    );
  }

  // 首次访问引导界面（尚无简历文档时）
  if (!doc || !displayedResume) {
    return (
      <div className="mx-auto max-w-4xl space-y-6 py-4">
        {bannerMsg && (
          <div
            className={`rounded-xl border px-4 py-3 text-sm font-medium ${
              bannerMsg.type === 'ok'
                ? 'border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-500/35 dark:bg-emerald-500/15 dark:text-emerald-200'
                : 'border-rose-200 bg-rose-50 text-rose-800 dark:border-rose-500/35 dark:bg-rose-500/15 dark:text-rose-200'
            }`}
          >
            {bannerMsg.text}
          </div>
        )}

        <div className="minimal-card rounded-3xl p-8 sm:p-10">
          <div className="mb-3 inline-flex items-center gap-1.5 rounded-full bg-[#EBF4F0] px-3.5 py-1 text-xs font-bold text-[#0F3D2E] dark:bg-[#1F7A5C]/25 dark:text-[#9DE0C3]">
            <Sparkles className="h-3.5 w-3.5" />
            STEP 01 · 写改简历（1:1 A4 实时排版 · 逐句大白话吃透）
          </div>

          <h1 className="text-2xl font-bold tracking-tight text-[#14261E] sm:text-3xl dark:text-white">
            把简历改到「能过筛选、面试不穿帮」
          </h1>
          <p className="mt-3 max-w-2xl text-sm leading-relaxed text-[#65786E] sm:text-[15px] dark:text-[#889E94]">
            直接上传你现有的 PDF / Word 简历（自动处理双栏排版、0 丢字），或者选一份起步模板。哪怕简历是 AI 写的自己看不懂，点一句「帮我讲透这句」30 秒彻底听懂、敢上场！
          </p>

          {/* 拖拽上传区 + 模板选择 */}
          <div className="mt-7 grid grid-cols-1 gap-5 md:grid-cols-2">
            <div
              onClick={() => fileInputRef.current?.click()}
              onDragOver={(e) => e.preventDefault()}
              onDrop={(e) => {
                e.preventDefault();
                const f = e.dataTransfer.files?.[0];
                if (f) handleFileUpload(f);
              }}
              className="group flex cursor-pointer flex-col items-center justify-center rounded-2xl border-2 border-dashed border-[#CFCDC2] bg-[#F7F6F1] p-7 text-center transition hover:border-[#0F3D2E] hover:bg-[#EBF4F0]/50 dark:border-[#2D4A40] dark:bg-[#182823] dark:hover:border-[#26916D]"
            >
              {uploading ? (
                <Loader2 className="h-9 w-9 animate-spin text-[#0F3D2E] dark:text-[#9DE0C3]" />
              ) : (
                <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-[#0F3D2E] text-[#E8F7B4] transition group-hover:scale-105 dark:bg-[#1F7A5C]">
                  <FileUp className="h-7 w-7" />
                </div>
              )}
              <div className="mt-4 text-base font-bold text-[#14261E] dark:text-white">
                {uploading ? '正在 0 丢字解析你的简历...' : '上传现有简历（PDF / Word / TXT）'}
              </div>
              <p className="mt-1.5 text-sm text-[#65786E] dark:text-[#889E94]">
                自动还原双栏排版 · 绝不丢字、绝不篡改姓名学历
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

            <div className="flex flex-col justify-between rounded-2xl border border-[#E5E3DA] bg-[#F7F6F1] p-5 dark:border-[#20362F] dark:bg-[#182823]">
              <div>
                <div className="text-sm font-bold text-[#14261E] dark:text-white">
                  还没写简历？选一个同专业起步模板（1 秒进入）
                </div>
                <div className="mt-3 space-y-2.5">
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
                      className="flex w-full items-center justify-between rounded-xl border border-[#E5E3DA] bg-white px-4 py-3 text-left transition hover:border-[#0F3D2E] hover:shadow-xs dark:border-[#20362F] dark:bg-[#121E1A] dark:hover:border-[#26916D]"
                    >
                      <div>
                        <div className="text-sm font-bold text-[#14261E] dark:text-white">
                          {preset.label}
                        </div>
                        <div className="mt-0.5 text-xs text-[#65786E] dark:text-[#889E94]">
                          {preset.targetRole}
                        </div>
                      </div>
                      <ArrowRight className="h-4 w-4 text-[#65786E]" />
                    </button>
                  ))}
                </div>
              </div>
              <button
                type="button"
                onClick={() => setPasteMode((v) => !v)}
                className="mt-4 text-left text-xs font-semibold text-[#0F3D2E] underline-offset-4 hover:underline dark:text-[#9DE0C3]"
              >
                或者直接粘贴一段纯文本简历 →
              </button>
            </div>
          </div>

          {pasteMode && (
            <div className="mt-5 space-y-3 rounded-2xl border border-slate-200 bg-slate-50 p-4 dark:border-slate-800 dark:bg-slate-900/60">
              <textarea
                rows={6}
                value={pasteRawText}
                onChange={(e) => setPasteRawText(e.target.value)}
                placeholder="把你现有的简历文字粘贴到这里，点击下方按钮立刻自动分节并生成 1:1 A4 简历..."
                className="minimal-input w-full rounded-xl p-3 text-sm leading-relaxed"
              />
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setPasteMode(false)}
                  className="minimal-btn-secondary rounded-xl px-4 py-2 text-sm"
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
                  className="minimal-btn-primary rounded-xl px-5 py-2 text-sm font-semibold disabled:opacity-40"
                >
                  导入并进入简历工坊
                </button>
              </div>
            </div>
          )}
        </div>

        <ImportCalibrationModal
          pending={pendingImport}
          confirming={uploading}
          onCancel={() => setPendingImport(null)}
          onConfirm={handleConfirmCalibratedImport}
        />
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {/* 全局反馈条 */}
      {bannerMsg && (
        <div
          className={`flex items-center justify-between rounded-xl border px-4 py-3 text-sm font-medium ${
            bannerMsg.type === 'ok'
              ? 'border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-500/35 dark:bg-emerald-500/15 dark:text-emerald-200'
              : 'border-rose-200 bg-rose-50 text-rose-800 dark:border-rose-500/35 dark:bg-rose-500/15 dark:text-rose-200'
          }`}
        >
          <span>{bannerMsg.text}</span>
          <button type="button" onClick={() => setBannerMsg(null)} className="ml-3 opacity-70 hover:opacity-100">
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {/* 顶部工作台工具栏 */}
      <div className="minimal-card flex flex-wrap items-center justify-between gap-3 rounded-2xl px-4 py-3.5">
        <div className="flex min-w-0 flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setActiveVariantId(null)}
            className={`rounded-xl px-3.5 py-2 text-sm font-semibold transition ${
              !activeVariantId
                ? 'bg-slate-900 text-white shadow-sm dark:bg-white dark:text-slate-900'
                : 'bg-slate-100 text-slate-700 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700'
            }`}
          >
            母版简历
          </button>

          {doc.variants.map((v) => (
            <button
              key={v.id}
              type="button"
              onClick={() => setActiveVariantId(v.id)}
              className={`flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-semibold transition ${
                activeVariantId === v.id
                  ? 'border-blue-500 bg-blue-50 text-blue-700 dark:border-blue-400 dark:bg-blue-500/20 dark:text-blue-200'
                  : 'border-slate-200 bg-white text-slate-700 hover:border-slate-300 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300'
              }`}
            >
              <Target className="h-3.5 w-3.5" />
              <span className="max-w-[120px] truncate">{v.companyName}</span>
              <span className="rounded bg-blue-100 px-1.5 py-0.5 text-[11px] text-blue-800 dark:bg-blue-900/60 dark:text-blue-200">
                {v.matchScore}分
              </span>
            </button>
          ))}

          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            disabled={uploading}
            className="flex items-center gap-1.5 rounded-xl border border-dashed border-slate-300 px-3 py-2 text-xs font-medium text-slate-600 transition hover:border-blue-400 hover:text-blue-700 dark:border-slate-700 dark:text-slate-400 dark:hover:text-slate-200"
          >
            {uploading ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <FileUp className="h-3.5 w-3.5" />}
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
            className="minimal-btn-secondary flex items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-medium"
            title="复制整份简历纯文本（方便贴进 Word / Overleaf / Boss 在线简历）"
          >
            {copiedKey === 'full-md' ? (
              <Check className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
            ) : (
              <Copy className="h-4 w-4 text-slate-500 dark:text-slate-400" />
            )}
            <span className="hidden sm:inline">{copiedKey === 'full-md' ? '已复制' : '复制全文'}</span>
          </button>

          <button
            type="button"
            onClick={handleDownloadHtml}
            className="minimal-btn-secondary flex items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-medium"
            title="下载单文件可编辑 HTML，断网也能在本地微调"
          >
            <Download className="h-4 w-4 text-slate-500 dark:text-slate-400" />
            <span className="hidden sm:inline">可编辑 HTML</span>
          </button>

          <button
            type="button"
            onClick={handleDownloadLatex}
            className="minimal-btn-secondary flex items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-medium"
            title="导出标准中文 LaTeX (.tex) 源码，支持直接上传 Overleaf 用 XeLaTeX 编译"
          >
            <FileCode2 className="h-4 w-4 text-slate-500 dark:text-slate-400" />
            <span className="hidden md:inline">LaTeX (.tex)</span>
          </button>

          <button
            type="button"
            onClick={handlePrintPdf}
            className="minimal-btn-primary flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold"
          >
            <Printer className="h-4 w-4" />
            导出 1 页 PDF
          </button>

          <Link
            href="/tailor"
            className="minimal-btn-secondary flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold text-[#0F3D2E] dark:text-[#9DE0C3]"
          >
            下一步：按 JD 定制
            <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </div>
      </div>

      {/* 主分栏：桌面端左右完全独立上下滚动（悬停哪侧只滑哪侧，不联动外层页面） */}
      <div className="grid grid-cols-1 items-start gap-6 lg:h-[calc(100vh-164px)] lg:min-h-[540px] lg:grid-cols-12 lg:items-stretch">
        {/* 左栏（6/12）：独立上下滚动编辑区 */}
        <div className="split-pane-scroll space-y-4 lg:col-span-6 lg:h-full lg:overflow-y-auto lg:overscroll-contain lg:pr-2 lg:pb-6">
          {/* 2 个核心模式标签（随左栏吸顶，随时可切防穿帮安检） */}
          <div className="grid grid-cols-2 gap-1.5 rounded-2xl border border-[#E5E3DA] bg-[#EFECE3] p-1.5 lg:sticky lg:top-0 lg:z-10 dark:border-[#20362F] dark:bg-[#14221D]">
            <button
              type="button"
              onClick={() => setLeftTab('edit')}
              className={`flex items-center justify-center gap-1.5 rounded-xl py-2.5 text-sm font-semibold transition ${
                leftTab === 'edit'
                  ? 'bg-[#0F3D2E] text-[#E8F7B4] shadow-xs dark:bg-[#1F7A5C] dark:text-white'
                  : 'text-[#3D5248] hover:text-[#14261E] dark:text-[#C5D4CD] dark:hover:text-white'
              }`}
            >
              <FileText className="h-4 w-4" />
              编辑简历
            </button>
            <button
              type="button"
              onClick={() => setLeftTab('audit')}
              className={`flex items-center justify-center gap-1.5 rounded-xl py-2.5 text-sm font-semibold transition ${
                leftTab === 'audit'
                  ? 'bg-[#0F3D2E] text-[#E8F7B4] shadow-xs dark:bg-[#1F7A5C] dark:text-white'
                  : 'text-[#3D5248] hover:text-[#14261E] dark:text-[#C5D4CD] dark:hover:text-white'
              }`}
            >
              <ShieldCheck className="h-4 w-4" />
              防穿帮安检
              {doc.healthCheck?.flags?.length ? (
                <span className="rounded-full bg-amber-100 px-1.5 py-0.5 text-xs font-bold text-amber-800 dark:bg-amber-500/25 dark:text-amber-300">
                  {doc.healthCheck.flags.length}
                </span>
              ) : null}
            </button>
          </div>

          {/* 正在预览 JD 定制版时的提示面板 */}
          {activeVariant && (
            <div className="space-y-3 rounded-2xl border border-blue-200 bg-blue-50/80 p-4 text-sm dark:border-blue-500/35 dark:bg-blue-500/10">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <div className="font-bold text-blue-900 dark:text-blue-200">
                    正在查看「{activeVariant.companyName} · {activeVariant.targetRole}」定制版（匹配度 {activeVariant.matchScore} 分）
                  </div>
                  <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-400">
                    母版简历原封不动；右上角「导出 1 页 PDF」或「模拟面」将直接采用这份定制版。
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setActiveVariantId(null)}
                  className="minimal-btn-secondary rounded-lg px-3 py-1.5 text-xs font-medium"
                >
                  切回母版编辑
                </button>
              </div>

              {(activeVariant.matchedKeywords.length > 0 || activeVariant.missingKeywords.length > 0) && (
                <div className="flex flex-wrap gap-1.5">
                  {activeVariant.matchedKeywords.map((kw, i) => (
                    <span
                      key={`m-${i}`}
                      className="rounded-lg border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-xs font-medium text-emerald-800 dark:border-emerald-500/30 dark:bg-emerald-500/15 dark:text-emerald-300"
                    >
                      ✓ {kw}
                    </span>
                  ))}
                  {activeVariant.missingKeywords.map((kw, i) => (
                    <span
                      key={`x-${i}`}
                      className="rounded-lg border border-amber-200 bg-amber-50 px-2.5 py-0.5 text-xs font-medium text-amber-800 dark:border-amber-500/30 dark:bg-amber-500/15 dark:text-amber-300"
                    >
                      缺：{kw}
                    </span>
                  ))}
                </div>
              )}

              {activeVariant.hrGreeting && (
                <div className="space-y-2 rounded-xl border border-slate-200 bg-white p-3.5 dark:border-slate-800 dark:bg-slate-900">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-emerald-700 dark:text-emerald-300">
                      Boss 直聘破冰句（绿底为 HR 第一眼看到的前 17 字）
                    </span>
                    <button
                      type="button"
                      onClick={() => copyText('var-greet', activeVariant.hrGreeting)}
                      className="minimal-btn-secondary flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs"
                    >
                      {copiedKey === 'var-greet' ? (
                        <Check className="h-3.5 w-3.5 text-emerald-600" />
                      ) : (
                        <Copy className="h-3.5 w-3.5" />
                      )}
                      复制
                    </button>
                  </div>
                  <p className="text-sm leading-relaxed text-slate-800 dark:text-slate-200">
                    <span className="rounded bg-emerald-100 px-1 font-bold text-emerald-900 dark:bg-emerald-500/25 dark:text-emerald-200">
                      {activeVariant.hrGreeting.slice(0, 17)}
                    </span>
                    {activeVariant.hrGreeting.slice(17)}
                  </p>
                  {activeVariant.followUpMessage && (
                    <div className="border-t border-slate-200 pt-2.5 dark:border-slate-800">
                      <div className="mb-1 flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
                        <span>24h 已读不回温和跟进句：</span>
                        <button
                          type="button"
                          onClick={() => copyText('var-follow', activeVariant.followUpMessage)}
                          className="font-semibold text-blue-600 hover:underline dark:text-blue-400"
                        >
                          {copiedKey === 'var-follow' ? '已复制' : '复制'}
                        </button>
                      </div>
                      <p className="text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                        {activeVariant.followUpMessage}
                      </p>
                    </div>
                  )}
                </div>
              )}

              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  disabled={addingApp}
                  onClick={() => handleAddVariantToApplications(activeVariant)}
                  className="minimal-btn-primary flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold"
                >
                  {addingApp ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Briefcase className="h-3.5 w-3.5" />}
                  同步加入投递作战台
                </button>
                <Link
                  href="/apply"
                  className="minimal-btn-secondary flex items-center gap-1 rounded-xl px-3.5 py-2 text-xs font-medium"
                >
                  去投递作战台查看 →
                </Link>
              </div>
            </div>
          )}

          {/* TAB 1：结构化编辑简历 */}
          {leftTab === 'edit' && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2 px-1 text-xs text-slate-500 dark:text-slate-400">
                <span>
                  {activeVariant
                    ? '当前编辑区修改的是「母版简历」，切回「母版简历」即可实时看改字效果'
                    : '按「1.基本信息 → 2.实习与项目 → 3.技术 → 4.个人总结」排布，没填的板块自动隐藏'}
                </span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      if (!doc) return;
                      const { cleaned, removedCount } = cleanResumeBloat(doc.data);
                      updateMasterData(() => cleaned);
                      flash(
                        'ok',
                        removedCount > 0
                          ? `已一键清理 ${removedCount} 处冗余内容（项目背景/占位符/重复个人信息）`
                          : '当前简历已经很干净，没有重复个人信息或项目背景长段'
                      );
                    }}
                    className="rounded-lg border border-[#CBE0D5] bg-[#EBF4F0] px-2.5 py-1 text-[11px] font-bold text-[#0F3D2E] transition hover:bg-[#DCECE5] dark:border-[#1F7A5C]/40 dark:bg-[#1F7A5C]/20 dark:text-[#9DE0C3]"
                    title="一键删掉「项目背景：」长段、[待实测]占位符和重复个人信息，绝不编造新内容"
                  >
                    一键删项目背景与重复项
                  </button>
                  <span className="shrink-0 font-semibold text-emerald-600 dark:text-emerald-400">
                    {saveState === 'saving' ? '正在自动保存...' : saveState === 'saved' ? '✓ 已自动保存' : ''}
                  </span>
                </div>
              </div>

              {/* 1. 基本信息与教育背景 */}
              <div className="minimal-card space-y-3 rounded-2xl p-5">
                <div className="flex items-center justify-between">
                  <h2 className="text-sm font-bold text-slate-900 dark:text-white">1. 基本信息</h2>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => photoInputRef.current?.click()}
                      className="minimal-btn-secondary flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-medium"
                    >
                      <ImagePlus className="h-3.5 w-3.5" />
                      {doc.data.profile.photoDataUrl ? '更换证件照' : '加证件照（可选）'}
                    </button>
                    {doc.data.profile.photoDataUrl && (
                      <button
                        type="button"
                        onClick={handleRemovePhoto}
                        className="inline-flex items-center gap-1 rounded-lg border border-rose-200 bg-rose-50 px-2 py-1.5 text-xs font-semibold text-rose-700 transition hover:bg-rose-100 dark:border-rose-500/35 dark:bg-rose-500/15 dark:text-rose-300"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        删证件照
                      </button>
                    )}
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <input
                    value={doc.data.profile.name}
                    onChange={(e) =>
                      updateMasterData((p) => ({ ...p, profile: { ...p.profile, name: e.target.value } }))
                    }
                    placeholder="姓名"
                    className="minimal-input rounded-xl px-3 py-2 text-sm"
                  />
                  <input
                    value={doc.data.profile.targetRole}
                    onChange={(e) =>
                      updateMasterData((p) => ({ ...p, profile: { ...p.profile, targetRole: e.target.value } }))
                    }
                    placeholder="求职意向（如：AI Agent 实习生 / Android 开发）"
                    className="minimal-input rounded-xl px-3 py-2 text-sm"
                  />
                  <input
                    value={doc.data.profile.phone}
                    onChange={(e) =>
                      updateMasterData((p) => ({ ...p, profile: { ...p.profile, phone: e.target.value } }))
                    }
                    placeholder="手机号"
                    className="minimal-input rounded-xl px-3 py-2 text-sm"
                  />
                  <input
                    value={doc.data.profile.email}
                    onChange={(e) =>
                      updateMasterData((p) => ({ ...p, profile: { ...p.profile, email: e.target.value } }))
                    }
                    placeholder="邮箱"
                    className="minimal-input rounded-xl px-3 py-2 text-sm"
                  />
                  <input
                    value={doc.data.profile.city}
                    onChange={(e) =>
                      updateMasterData((p) => ({ ...p, profile: { ...p.profile, city: e.target.value } }))
                    }
                    placeholder="意向城市（选填）"
                    className="minimal-input rounded-xl px-3 py-2 text-sm"
                  />
                  <input
                    value={doc.data.profile.github}
                    onChange={(e) =>
                      updateMasterData((p) => ({ ...p, profile: { ...p.profile, github: e.target.value } }))
                    }
                    placeholder="GitHub 链接（选填）"
                    className="minimal-input rounded-xl px-3 py-2 text-sm"
                  />
                </div>
                <input
                  value={doc.data.profile.website}
                  onChange={(e) =>
                    updateMasterData((p) => ({ ...p, profile: { ...p.profile, website: e.target.value } }))
                  }
                  placeholder="在线演示 / 博客链接（选填）"
                  className="minimal-input w-full rounded-xl px-3 py-2 text-sm"
                />

                {/* 精简教育背景内嵌在基本信息下方（不填就不占版面） */}
                <div className="space-y-2.5 border-t border-[#ECEAE2] pt-3 dark:border-[#20362F]">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-[#3D5248] dark:text-[#C5D4CD]">
                      教育背景（精简 1 行即可）
                    </span>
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
                      className="flex items-center gap-1 text-xs font-semibold text-[#0F3D2E] hover:underline dark:text-[#9DE0C3]"
                    >
                      <Plus className="h-3.5 w-3.5" />
                      添加学历
                    </button>
                  </div>
                  {doc.data.education.map((edu, idx) => (
                    <div
                      key={edu.id}
                      className="space-y-2 rounded-xl border border-slate-200 bg-slate-50/70 p-3 dark:border-slate-800 dark:bg-slate-900/50"
                    >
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
                          className="minimal-input rounded-xl px-3 py-1.5 text-sm"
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
                          className="minimal-input rounded-xl px-3 py-1.5 text-sm"
                        />
                        <input
                          value={edu.major}
                          onChange={(e) =>
                            updateMasterData((p) => ({
                              ...p,
                              education: p.education.map((x, i) => (i === idx ? { ...x, major: e.target.value } : x)),
                            }))
                          }
                          placeholder="专业"
                          className="minimal-input rounded-xl px-3 py-1.5 text-sm"
                        />
                        <div className="flex gap-2">
                          <input
                            value={edu.degree}
                            onChange={(e) =>
                              updateMasterData((p) => ({
                                ...p,
                                education: p.education.map((x, i) => (i === idx ? { ...x, degree: e.target.value } : x)),
                              }))
                            }
                            placeholder="本科/硕士"
                            className="minimal-input w-full rounded-xl px-3 py-1.5 text-sm"
                          />
                          <button
                            type="button"
                            onClick={() =>
                              updateMasterData((p) => ({
                                ...p,
                                education: p.education.filter((_, i) => i !== idx),
                              }))
                            }
                            className="rounded-xl border border-slate-200 px-2 text-slate-400 hover:border-rose-300 hover:text-rose-600 dark:border-slate-700"
                            title="删除此条学历"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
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
                        placeholder="选填：英语四六级等（没有可留空）"
                        className="minimal-input w-full rounded-xl px-3 py-1.5 text-sm"
                      />
                    </div>
                  ))}
                </div>
              </div>

              {/* 2. 实习与项目 */}
              <div className="minimal-card space-y-4 rounded-2xl p-5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                      2. 实习与项目
                    </h2>
                    <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                      直奔主题写你做了什么、用什么实现、结果怎样，不写废话「项目背景」；暂时没有就先留空
                    </p>
                  </div>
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
                      className="minimal-btn-secondary flex items-center gap-1 rounded-xl px-3 py-1.5 text-xs font-semibold"
                    >
                      <Plus className="h-3.5 w-3.5" />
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
                      className="minimal-btn-secondary flex items-center gap-1 rounded-xl px-3 py-1.5 text-xs font-semibold"
                    >
                      <Plus className="h-3.5 w-3.5" />
                      加项目
                    </button>
                  </div>
                </div>

                {doc.data.experiences.length === 0 && (
                  <div className="rounded-xl border border-dashed border-[#D8D6CB] bg-[#FAF9F5] px-4 py-3 text-xs text-[#65786E] dark:border-[#243D35] dark:bg-[#14221D]">
                    暂时没有实习或项目就先空着，绝不硬凑；做好一个能讲明白的项目再点右上角「+ 加项目」。
                  </div>
                )}

                {doc.data.experiences.map((exp, eIdx) => (
                  <div
                    key={exp.id}
                    className="space-y-3 rounded-2xl border border-slate-200 bg-slate-50/70 p-4 dark:border-slate-800 dark:bg-slate-900/50"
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
                        className="minimal-input rounded-xl px-2.5 py-2 text-xs font-semibold"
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
                        className="minimal-input flex-1 rounded-xl px-3 py-2 text-sm font-bold"
                      />
                      <button
                        type="button"
                        onClick={() =>
                          updateMasterData((p) => ({
                            ...p,
                            experiences: p.experiences.filter((_, i) => i !== eIdx),
                          }))
                        }
                        className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-500/10"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>

                    <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                      <input
                        value={exp.role}
                        onChange={(e) =>
                          updateMasterData((p) => ({
                            ...p,
                            experiences: p.experiences.map((x, i) => (i === eIdx ? { ...x, role: e.target.value } : x)),
                          }))
                        }
                        placeholder="角色（选填）"
                        className="minimal-input rounded-xl px-3 py-1.5 text-sm"
                      />
                      <input
                        value={exp.period}
                        onChange={(e) =>
                          updateMasterData((p) => ({
                            ...p,
                            experiences: p.experiences.map((x, i) => (i === eIdx ? { ...x, period: e.target.value } : x)),
                          }))
                        }
                        placeholder="2026.03 – 至今"
                        className="minimal-input rounded-xl px-3 py-1.5 text-sm"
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
                        className="minimal-input rounded-xl px-3 py-1.5 text-sm"
                      />
                    </div>

                    {exp.summary && (
                      <div className="flex items-center gap-2 rounded-xl border border-amber-200 bg-amber-50/70 px-3 py-2 text-xs dark:border-amber-500/30 dark:bg-amber-500/10">
                        <span className="flex-1 truncate text-amber-900 dark:text-amber-200">
                          旧简介：{exp.summary}
                        </span>
                        <button
                          type="button"
                          onClick={() =>
                            updateMasterData((p) => ({
                              ...p,
                              experiences: p.experiences.map((x, i) =>
                                i === eIdx ? { ...x, summary: '' } : x
                              ),
                            }))
                          }
                          className="shrink-0 font-bold text-rose-600 hover:underline"
                        >
                          删掉简介
                        </button>
                      </div>
                    )}

                    <div className="space-y-2.5 pt-1">
                      {exp.bullets.map((bullet, bIdx) => (
                        <div
                          key={bIdx}
                          className="space-y-2 rounded-xl border border-slate-200 bg-white p-3 dark:border-slate-800 dark:bg-slate-900"
                        >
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
                            placeholder="简短写清做了什么、怎么实现、效果如何（1-2 行即可）"
                            className="minimal-input w-full rounded-xl p-2.5 text-sm leading-relaxed"
                          />
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => openExplainModal(exp.id, exp.title, bIdx, bullet)}
                                disabled={bullet.trim().length < 4}
                                className="flex items-center gap-1 rounded-lg border border-[#CBE0D5] bg-[#EBF4F0] px-2.5 py-1.5 text-xs font-semibold text-[#0F3D2E] transition hover:bg-[#DCECE5] disabled:opacity-40 dark:border-[#1F7A5C]/40 dark:bg-[#1F7A5C]/20 dark:text-[#9DE0C3]"
                              >
                                <Lightbulb className="h-3.5 w-3.5" />
                                帮我讲透这句
                              </button>
                              <button
                                type="button"
                                onClick={() => openDigModal(exp.id, exp.title, bIdx, bullet)}
                                disabled={bullet.trim().length < 5}
                                className="flex items-center gap-1 rounded-lg border border-emerald-200 bg-emerald-50 px-2.5 py-1.5 text-xs font-semibold text-emerald-700 transition hover:bg-emerald-100 disabled:opacity-40 dark:border-emerald-500/35 dark:bg-emerald-500/15 dark:text-emerald-200 dark:hover:bg-emerald-500/25"
                              >
                                <Search className="h-3.5 w-3.5" />
                                师兄 3 问挖细节
                              </button>
                              <button
                                type="button"
                                onClick={() => copyText(`b-${eIdx}-${bIdx}`, bullet)}
                                className="minimal-btn-secondary flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs"
                              >
                                {copiedKey === `b-${eIdx}-${bIdx}` ? (
                                  <Check className="h-3.5 w-3.5 text-emerald-600" />
                                ) : (
                                  <Copy className="h-3.5 w-3.5" />
                                )}
                                复制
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
                              className="text-xs font-medium text-slate-400 hover:text-rose-600"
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
                        className="flex items-center gap-1 text-xs font-semibold text-[#0F3D2E] hover:underline dark:text-[#9DE0C3]"
                      >
                        <Plus className="h-3.5 w-3.5" />
                        新增一条要点
                      </button>
                    </div>
                  </div>
                ))}
              </div>

              {/* 3. 技术 */}
              <div className="minimal-card space-y-3 rounded-2xl p-5">
                <div className="flex items-center justify-between">
                  <h2 className="text-sm font-bold text-slate-900 dark:text-white">3. 技术</h2>
                  <button
                    type="button"
                    onClick={() =>
                      updateMasterData((p) => ({
                        ...p,
                        skills: [...p.skills, { id: `skill-${Date.now()}`, category: '技术方向', items: '' }],
                      }))
                    }
                    className="flex items-center gap-1 text-xs font-semibold text-[#0F3D2E] hover:underline dark:text-[#9DE0C3]"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    添加分组
                  </button>
                </div>
                {doc.data.skills.length === 0 && (
                  <p className="text-xs text-[#65786E]">暂时没填就不显示；写自己真用过、能答上来的技术即可。</p>
                )}
                {doc.data.skills.map((skill, idx) => (
                  <div
                    key={skill.id}
                    className="space-y-2 rounded-xl border border-slate-200 bg-slate-50/70 p-3 dark:border-slate-800 dark:bg-slate-900/50"
                  >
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
                        className="minimal-input w-32 shrink-0 rounded-xl px-3 py-1.5 text-sm font-semibold"
                      />
                      <input
                        value={skill.items}
                        onChange={(e) =>
                          updateMasterData((p) => ({
                            ...p,
                            skills: p.skills.map((x, i) => (i === idx ? { ...x, items: e.target.value } : x)),
                          }))
                        }
                        placeholder="只写用过的技术（用「熟悉 / 了解」，不写废话）"
                        className="minimal-input w-full rounded-xl px-3 py-1.5 text-sm"
                      />
                      <button
                        type="button"
                        onClick={() =>
                          updateMasterData((p) => ({
                            ...p,
                            skills: p.skills.filter((_, i) => i !== idx),
                          }))
                        }
                        className="rounded-lg px-2 text-slate-400 hover:text-rose-600"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                    <TermChipsBar text={skill.items} limit={4} />
                  </div>
                ))}
              </div>

              {/* 4. 个人总结 */}
              <div className="minimal-card space-y-2.5 rounded-2xl p-5">
                <div className="flex items-center justify-between">
                  <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                    4. 个人总结（选填，暂时没有可留空）
                  </h2>
                  <button
                    type="button"
                    onClick={() => updateMasterData((p) => ({ ...p, summary: [...p.summary, ''] }))}
                    className="flex items-center gap-1 text-xs font-semibold text-[#0F3D2E] hover:underline dark:text-[#9DE0C3]"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    添加一句
                  </button>
                </div>
                {doc.data.summary.length === 0 && (
                  <p className="text-xs text-[#65786E]">空着就不会在简历上占地方，不写套话更清爽。</p>
                )}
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
                      className="minimal-input w-full rounded-xl px-3 py-2 text-sm"
                    />
                    <button
                      type="button"
                      onClick={() =>
                        updateMasterData((p) => ({
                          ...p,
                          summary: p.summary.filter((_, idx) => idx !== i),
                        }))
                      }
                      className="px-2 text-slate-400 hover:text-rose-600"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                ))}
              </div>

              {/* 仅当旧导入数据残留 other 时显示，方便用户一键彻底清空 */}
              {doc.data.other.length > 0 && (
                <div className="minimal-card space-y-2.5 rounded-2xl border-amber-200 bg-amber-50/40 p-4 dark:border-amber-500/30 dark:bg-amber-500/10">
                  <div className="flex items-center justify-between">
                    <h2 className="text-xs font-bold text-amber-900 dark:text-amber-300">
                      旧导入残留条目（{doc.data.other.length} 条，重复个人信息已自动屏蔽）
                    </h2>
                    <button
                      type="button"
                      onClick={() => updateMasterData((p) => ({ ...p, other: [] }))}
                      className="text-xs font-bold text-rose-600 hover:underline"
                    >
                      一键全部清空
                    </button>
                  </div>
                  {doc.data.other.map((o, idx) => (
                    <div key={idx} className="flex items-center gap-2 text-xs">
                      <span className="flex-1 truncate text-slate-700 dark:text-slate-300">{o}</span>
                      <button
                        type="button"
                        onClick={() =>
                          updateMasterData((p) => ({
                            ...p,
                            other: p.other.filter((_, i) => i !== idx),
                          }))
                        }
                        className="text-rose-600 hover:underline"
                      >
                        删除
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* TAB 2：防穿帮安检 + GitHub 真实源码挖宝 */}
          {leftTab === 'audit' && (
            <div className="space-y-4">
              <div className="minimal-card space-y-4 rounded-2xl p-5">
                <div>
                  <h2 className="text-base font-bold text-slate-900 dark:text-white">
                    反 AI 味防穿帮安检 & GitHub 源码挖宝
                  </h2>
                  <p className="mt-1 text-sm leading-relaxed text-slate-600 dark:text-slate-400">
                    专查「HR 一眼识破的 AI 空话」「课设烂大街表述」「无依据假数据」，如果贴上你的 GitHub 仓库，还会直接读真实源码帮你挖出「代码里写了但简历漏写的硬亮点」。
                  </p>
                </div>

                <div className="flex flex-col gap-2.5 sm:flex-row">
                  <div className="relative flex-1">
                    <Github className="pointer-events-none absolute top-3 left-3.5 h-4 w-4 text-slate-400" />
                    <input
                      value={doc.githubUrl}
                      onChange={(e) => {
                        const next = { ...doc, githubUrl: e.target.value };
                        setDoc(next);
                        scheduleSave(next);
                      }}
                      placeholder="可选：贴入你的 GitHub 仓库链接（如 https://github.com/user/repo）"
                      className="minimal-input w-full rounded-xl py-2.5 pr-3 pl-10 text-sm"
                    />
                  </div>
                  <button
                    type="button"
                    disabled={auditing}
                    onClick={handleRunAudit}
                    className="minimal-btn-primary flex shrink-0 items-center justify-center gap-1.5 rounded-xl px-5 py-2.5 text-sm font-semibold disabled:opacity-50"
                  >
                    {auditing ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />}
                    {auditing ? '正在安检与读码...' : '开始防穿帮安检'}
                  </button>
                </div>

                {/* 一键同步进防穿帮账本 */}
                <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-200 bg-amber-50/90 px-4 py-3 text-sm dark:border-amber-500/30 dark:bg-amber-500/10">
                  <span className="font-medium text-amber-900 dark:text-amber-200">
                    怕面试被连环追问？把简历每条高危亮点拆进「防穿帮账本」逐条练熟！
                  </span>
                  <div className="flex items-center gap-2.5">
                    <button
                      type="button"
                      disabled={syncingDefense}
                      onClick={handleSyncToDefenseLedger}
                      className="flex items-center gap-1.5 rounded-xl bg-amber-500 px-3.5 py-2 text-xs font-bold text-white transition hover:bg-amber-600 disabled:opacity-50"
                    >
                      {syncingDefense ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <ShieldAlert className="h-4 w-4" />}
                      同步进防穿帮账本
                    </button>
                    {defenseSyncedCount !== null && (
                      <Link href="/defense" className="text-xs font-bold text-blue-700 underline dark:text-blue-300">
                        去账本消灭红灯 →
                      </Link>
                    )}
                  </div>
                </div>
              </div>

              {doc.healthCheck && (
                <div className="space-y-3.5">
                  {/* 总览分数 */}
                  <div className="minimal-card rounded-2xl p-5">
                    <div className="flex flex-wrap items-center gap-2.5">
                      <span className="text-xl font-bold text-slate-900 dark:text-white">
                        健康度 {doc.healthCheck.overallScore} / 100
                      </span>
                      <span
                        className={`rounded-full px-3 py-1 text-xs font-semibold ${
                          doc.healthCheck.aiFlavorLevel === 'low'
                            ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-500/20 dark:text-emerald-300'
                            : doc.healthCheck.aiFlavorLevel === 'medium'
                            ? 'bg-amber-100 text-amber-800 dark:bg-amber-500/20 dark:text-amber-300'
                            : 'bg-rose-100 text-rose-800 dark:bg-rose-500/20 dark:text-rose-300'
                        }`}
                      >
                        AI 味浓度：
                        {doc.healthCheck.aiFlavorLevel === 'low'
                          ? '低（自然真实）'
                          : doc.healthCheck.aiFlavorLevel === 'medium'
                          ? '中（有套话）'
                          : '偏高（建议去味）'}
                      </span>
                    </div>
                    <p className="mt-2 text-sm leading-relaxed text-slate-700 dark:text-slate-300">
                      {doc.healthCheck.summaryVerdict}
                    </p>
                    {doc.healthCheck.repoChecked && (
                      <p className="mt-2 text-xs font-medium text-emerald-700 dark:text-emerald-400">
                        ✓ 已实时读取仓库 {doc.healthCheck.repoChecked}（核验文件：
                        {doc.healthCheck.checkedFiles?.slice(0, 4).join('、')}）
                      </p>
                    )}
                  </div>

                  {/* 值得保留的亮点 */}
                  {doc.healthCheck.keepAsIs?.length > 0 && (
                    <div className="rounded-2xl border border-emerald-200 bg-emerald-50/70 p-4 dark:border-emerald-500/30 dark:bg-emerald-500/10">
                      <div className="mb-2 flex items-center gap-1.5 text-sm font-bold text-emerald-800 dark:text-emerald-300">
                        <CheckCircle2 className="h-4 w-4" />
                        写得扎实 · 建议原样保留
                      </div>
                      <ul className="space-y-1.5 text-sm text-slate-700 dark:text-slate-200">
                        {doc.healthCheck.keepAsIs.map((k, i) => (
                          <li key={i}>• {k}</li>
                        ))}
                      </ul>
                    </div>
                  )}

                  {/* 标红风险条目 */}
                  {doc.healthCheck.flags?.map((flag, idx) => (
                    <div key={idx} className="minimal-card space-y-3 rounded-2xl p-5 text-sm">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="inline-flex items-center gap-1.5 rounded-lg bg-rose-100 px-2.5 py-1 text-xs font-bold text-rose-800 dark:bg-rose-500/20 dark:text-rose-300">
                          <AlertTriangle className="h-3.5 w-3.5" />
                          {flag.flagLabel}
                        </span>
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => copyText(`flag-${idx}`, flag.honestRewrite)}
                            className="minimal-btn-secondary rounded-lg px-2.5 py-1.5 text-xs font-medium"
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
                            className="rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700"
                          >
                            一键替换原句
                          </button>
                        </div>
                      </div>

                      <div className="rounded-xl bg-slate-100 p-3 text-slate-500 line-through dark:bg-slate-800/80 dark:text-slate-400">
                        {flag.originalText}
                      </div>
                      <p className="font-medium text-amber-800 dark:text-amber-300">
                        面试官心理吐槽：{flag.whyRisky}
                      </p>
                      <div className="rounded-xl border border-emerald-200 bg-emerald-50/80 p-3 text-slate-800 dark:border-emerald-500/30 dark:bg-emerald-500/10 dark:text-slate-100">
                        <span className="font-bold text-emerald-800 dark:text-emerald-300">务实零造假改写：</span>
                        {flag.honestRewrite}
                      </div>
                      <p className="text-xs text-slate-600 dark:text-slate-400">
                        ⚠ 写完后必防追问：{flag.interviewTrap}
                      </p>
                      <TermChipsBar text={flag.honestRewrite} limit={3} />
                    </div>
                  ))}

                  {/* GitHub 真实源码挖宝 */}
                  {doc.healthCheck.githubDiscoveries?.length > 0 && (
                    <div className="space-y-3">
                      <div className="flex items-center gap-1.5 text-sm font-bold text-blue-700 dark:text-blue-300">
                        <FileCode2 className="h-4.5 w-4.5" />
                        从你真实 GitHub 源码里挖出的隐藏亮点（简历里没写，强烈建议补上！）
                      </div>
                      {doc.healthCheck.githubDiscoveries.map((g, idx) => (
                        <div
                          key={idx}
                          className="space-y-2.5 rounded-2xl border border-blue-200 bg-blue-50/60 p-4 text-sm dark:border-blue-500/30 dark:bg-blue-500/10"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <code className="rounded-lg bg-white px-2.5 py-1 text-xs font-semibold text-blue-700 shadow-xs dark:bg-slate-900 dark:text-blue-300">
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
                              className="minimal-btn-primary rounded-lg px-3 py-1.5 text-xs font-semibold"
                            >
                              + 一键塞进简历
                            </button>
                          </div>
                          <p className="font-semibold text-slate-900 dark:text-white">{g.suggestedBullet}</p>
                          <p className="rounded-xl bg-white p-3 text-xs leading-relaxed text-slate-700 dark:bg-slate-900 dark:text-slate-300">
                            <strong className="text-emerald-700 dark:text-emerald-300">面试大白话怎么讲：</strong>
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
            <div className="minimal-card space-y-4 rounded-2xl p-5">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h2 className="text-base font-bold text-slate-900 dark:text-white">
                    按公司 JD 派生 1 份专属定制版（母版零污染）
                  </h2>
                  <p className="mt-1 text-sm leading-relaxed text-slate-600 dark:text-slate-400">
                    绝不改你的姓名、学校、时间，也不造假技术栈：只自动把匹配技能排前、微调 2–4 条最相关项目措辞，并顺手写好 Boss 直聘前 17 字破冰句。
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
                  className="minimal-btn-secondary shrink-0 rounded-xl px-3 py-1.5 text-xs font-medium"
                >
                  填入示例 JD
                </button>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <input
                  value={jdCompany}
                  onChange={(e) => setJdCompany(e.target.value)}
                  placeholder="目标公司名（如：字节跳动 / 小米 / 华为）"
                  className="minimal-input rounded-xl px-3.5 py-2.5 text-sm"
                />
                <input
                  value={jdRole}
                  onChange={(e) => setJdRole(e.target.value)}
                  placeholder="目标岗位名（如：AI Agent 实习生 / Android 开发）"
                  className="minimal-input rounded-xl px-3.5 py-2.5 text-sm"
                />
              </div>

              {activeTarget?.intel && activeTarget.intel.resumeFocus.length > 0 && (
                <div className="space-y-1.5 rounded-xl border border-blue-200 bg-blue-50/70 p-3.5 text-xs dark:border-blue-500/30 dark:bg-blue-500/10">
                  <div className="font-bold text-blue-900 dark:text-blue-200">
                    🎯 「{activeTarget.intel.canonicalCompany}」简历筛选重点参考：
                  </div>
                  {activeTarget.intel.resumeFocus.slice(0, 3).map((tip, i) => (
                    <div key={i} className="leading-relaxed text-slate-700 dark:text-slate-300">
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
                className="minimal-input w-full rounded-xl p-3.5 text-sm leading-relaxed"
              />

              <button
                type="button"
                disabled={tailoring}
                onClick={handleTailorByJd}
                className="minimal-btn-primary flex w-full items-center justify-center gap-2 rounded-xl py-3 text-sm font-semibold disabled:opacity-50"
              >
                {tailoring ? (
                  <Loader2 className="h-4.5 w-4.5 animate-spin" />
                ) : (
                  <Flame className="h-4.5 w-4.5" />
                )}
                {tailoring ? '正在精准微调并生成 Boss 破冰句...' : '生成该公司专属定制简历 + Boss 前 17 字破冰句'}
              </button>
            </div>
          )}
        </div>

        {/* 右栏（6/12）：独立上下滚动的模板控制条 + 1:1 真实 A4 预览画布 */}
        <div className="split-pane-scroll space-y-3 lg:col-span-6 lg:h-full lg:overflow-y-auto lg:overscroll-contain lg:pr-2 lg:pb-6">
          {/* 模板切换 + 单页进度条 + 一键压回 1 页 */}
          <div className="minimal-card space-y-3 rounded-2xl p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-1.5">
                {TEMPLATES.map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => {
                      const next = { ...doc, templateId: t.id };
                      setDoc(next);
                      scheduleSave(next);
                    }}
                    className={`rounded-xl border px-2.5 py-1.5 text-xs font-semibold transition ${
                      doc.templateId === t.id
                        ? 'border-[#0F3D2E] bg-[#0F3D2E] text-[#E8F7B4] dark:border-[#26916D] dark:bg-[#1F7A5C] dark:text-white'
                        : 'border-slate-200 bg-white text-slate-600 hover:border-slate-300 hover:text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300'
                    }`}
                    title={t.desc}
                  >
                    {t.label}
                  </button>
                ))}
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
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
                <button
                  type="button"
                  onClick={() => photoInputRef.current?.click()}
                  className="inline-flex items-center gap-1 rounded-xl border border-[#CBE0D5] bg-[#EBF4F0] px-2.5 py-1.5 text-xs font-semibold text-[#0F3D2E] transition hover:bg-[#DCECE5] dark:border-[#1F7A5C]/40 dark:bg-[#1F7A5C]/20 dark:text-[#9DE0C3]"
                  title="支持一寸证件照自动压缩嵌入，推荐搭配「清爽证件照」或「墨绿编辑风」模板"
                >
                  <ImagePlus className="h-3.5 w-3.5" />
                  {doc.data.profile.photoDataUrl ? '换证件照' : '加证件照'}
                </button>
                {doc.data.profile.photoDataUrl && (
                  <button
                    type="button"
                    onClick={handleRemovePhoto}
                    className="inline-flex items-center gap-1 rounded-xl border border-rose-200 bg-rose-50 px-2.5 py-1.5 text-xs font-semibold text-rose-700 transition hover:bg-rose-100 dark:border-rose-500/35 dark:bg-rose-500/15 dark:text-rose-300"
                    title="移除当前简历中的证件照"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    删证件照
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    const nextDensity = doc.density === 'normal' ? 'compact' : 'normal';
                    const next = { ...doc, density: nextDensity as 'normal' | 'compact' };
                    setDoc(next);
                    scheduleSave(next);
                  }}
                  className="minimal-btn-secondary rounded-xl px-2.5 py-1.5 text-xs font-medium"
                >
                  间距：{doc.density === 'compact' ? '紧凑' : '舒适'}
                </button>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#65786E] dark:text-[#889E94]">
              <span>1:1 A4 实时画布（支持 PDF / HTML / Overleaf .tex）</span>
              <div className="flex flex-wrap items-center gap-1">
                <span className="font-semibold text-[#3D5248] dark:text-[#C5D4CD]">版块顺序：</span>
                {(doc.data.sectionOrder && doc.data.sectionOrder.length > 0
                  ? doc.data.sectionOrder
                  : DEFAULT_SECTION_ORDER
                ).map((secKey, idx, arr) => (
                  <span
                    key={secKey}
                    className="inline-flex items-center gap-0.5 rounded-lg border border-[#E5E3DA] bg-[#FAF9F5] px-1.5 py-0.5 text-[11px] font-medium text-[#14261E] dark:border-[#243D35] dark:bg-[#14221D] dark:text-[#E9F1ED]"
                  >
                    {idx > 0 && (
                      <button
                        type="button"
                        onClick={() => {
                          const nextOrder = [...arr];
                          [nextOrder[idx - 1], nextOrder[idx]] = [nextOrder[idx], nextOrder[idx - 1]];
                          updateMasterData((p) => ({ ...p, sectionOrder: nextOrder }));
                        }}
                        className="px-0.5 text-[#65786E] hover:text-[#0F3D2E] dark:hover:text-[#9DE0C3]"
                        title={`把「${SECTION_LABELS[secKey]}」往前移`}
                      >
                        ←
                      </button>
                    )}
                    <span>{SECTION_LABELS[secKey]}</span>
                    {idx < arr.length - 1 && (
                      <button
                        type="button"
                        onClick={() => {
                          const nextOrder = [...arr];
                          [nextOrder[idx], nextOrder[idx + 1]] = [nextOrder[idx + 1], nextOrder[idx]];
                          updateMasterData((p) => ({ ...p, sectionOrder: nextOrder }));
                        }}
                        className="px-0.5 text-[#65786E] hover:text-[#0F3D2E] dark:hover:text-[#9DE0C3]"
                        title={`把「${SECTION_LABELS[secKey]}」往后移`}
                      >
                        →
                      </button>
                    )}
                  </span>
                ))}
              </div>
            </div>

            {/* 1 页 A4 占用百分比预警条 */}
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex min-w-[200px] flex-1 items-center gap-3">
                <div className="h-2.5 flex-1 overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800">
                  <div
                    className={`h-full rounded-full transition-all ${
                      pageUsagePct > 96
                        ? 'bg-rose-500'
                        : pageUsagePct > 86
                        ? 'bg-emerald-500'
                        : 'bg-blue-500'
                    }`}
                    style={{ width: `${Math.min(100, pageUsagePct)}%` }}
                  />
                </div>
                <span
                  className={`shrink-0 font-mono text-xs font-bold ${
                    pageUsagePct > 96
                      ? 'text-rose-600 dark:text-rose-400'
                      : 'text-emerald-700 dark:text-emerald-400'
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
                  className="flex shrink-0 items-center gap-1.5 rounded-xl bg-rose-600 px-3.5 py-1.5 text-xs font-semibold text-white shadow-sm transition hover:bg-rose-700 disabled:opacity-50"
                >
                  {compacting ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Minimize2 className="h-3.5 w-3.5" />
                  )}
                  一键无损压回 1 页
                </button>
              ) : (
                <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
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
            onRequestPhotoUpload={() => photoInputRef.current?.click()}
          />
        </div>
      </div>

      {/* 「💡 帮我讲透这句」零基础简历大白话吃透器弹窗 */}
      {explainTarget && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-sm"
          onClick={() => setExplainTarget(null)}
        >
          <div
            className="minimal-card max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-2xl p-6 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-4 flex items-start justify-between gap-3 border-b border-slate-200 pb-4 dark:border-slate-800">
              <div>
                <span className="inline-flex items-center gap-1 rounded-full bg-blue-50 px-3 py-1 text-xs font-semibold text-blue-700 dark:bg-blue-500/20 dark:text-blue-200">
                  <Lightbulb className="h-3.5 w-3.5" />
                  简历逐句大白话吃透器 · 专治 AI 写的简历看不懂怕穿帮
                </span>
                <h3 className="mt-2 text-lg font-bold text-slate-900 dark:text-white">
                  30 秒彻底听懂这句话 + 面试怎么接得住
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setExplainTarget(null)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-white"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="mb-4 rounded-xl border border-slate-200 bg-slate-50 p-3.5 text-sm text-slate-700 dark:border-slate-800 dark:bg-slate-900/70 dark:text-slate-300">
              <span className="font-bold text-slate-900 dark:text-white">简历原句：</span>
              {explainTarget.bulletText}
            </div>

            {explainLoading && (
              <div className="flex flex-col items-center justify-center gap-3 py-12 text-sm text-slate-600 dark:text-slate-400">
                <Loader2 className="h-7 w-7 animate-spin text-blue-600 dark:text-blue-400" />
                <span>师兄正在把这句话翻译成 30 秒听懂的生活大白话...</span>
              </div>
            )}

            {!explainLoading && explainResult && (
              <div className="space-y-4 text-sm leading-relaxed">
                {/* ① 大白话翻译 */}
                <div className="rounded-xl border border-emerald-200 bg-emerald-50/80 p-4 dark:border-emerald-500/30 dark:bg-emerald-500/10">
                  <div className="mb-1.5 font-bold text-emerald-800 dark:text-emerald-300">
                    ① 用人话翻译：这句话到底在吹什么？
                  </div>
                  <p className="text-slate-800 dark:text-slate-100">{explainResult.plainTranslation}</p>
                </div>

                {/* ② 该留还是该删 */}
                <div
                  className={`space-y-2.5 rounded-xl border p-4 ${
                    explainResult.verdict === 'keep'
                      ? 'border-emerald-200 bg-white dark:border-emerald-500/30 dark:bg-slate-900'
                      : explainResult.verdict === 'simplify'
                      ? 'border-amber-300 bg-amber-50/70 dark:border-amber-500/35 dark:bg-amber-500/10'
                      : 'border-rose-300 bg-rose-50/70 dark:border-rose-500/35 dark:bg-rose-500/10'
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span
                      className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-bold ${
                        explainResult.verdict === 'keep'
                          ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-500/20 dark:text-emerald-200'
                          : explainResult.verdict === 'simplify'
                          ? 'bg-amber-100 text-amber-900 dark:bg-amber-500/25 dark:text-amber-200'
                          : 'bg-rose-100 text-rose-800 dark:bg-rose-500/25 dark:text-rose-200'
                      }`}
                    >
                      ② 建议：{explainResult.verdictLabel}
                    </span>
                    <div className="flex items-center gap-2">
                      {explainResult.saferRewrite &&
                        explainResult.saferRewrite !== explainTarget.bulletText && (
                          <button
                            type="button"
                            onClick={() => {
                              updateMasterData((prev) => ({
                                ...prev,
                                experiences: prev.experiences.map((e) =>
                                  e.id === explainTarget.expId
                                    ? {
                                        ...e,
                                        bullets: e.bullets.map((b, bi) =>
                                          bi === explainTarget.bulletIndex ? explainResult.saferRewrite : b
                                        ),
                                      }
                                    : e
                                ),
                              }));
                              setActiveVariantId(null);
                              setExplainTarget(null);
                              flash('ok', '已一键替换为更稳妥、不容易穿帮的白话版！');
                            }}
                            className="minimal-btn-primary rounded-lg px-3 py-1.5 text-xs font-semibold"
                          >
                            一键换稳妥版
                          </button>
                        )}
                      {explainResult.verdict === 'remove' && (
                        <button
                          type="button"
                          onClick={() => {
                            updateMasterData((prev) => ({
                              ...prev,
                              experiences: prev.experiences.map((e) =>
                                e.id === explainTarget.expId
                                  ? {
                                      ...e,
                                      bullets: e.bullets.filter((_, bi) => bi !== explainTarget.bulletIndex),
                                    }
                                  : e
                              ),
                            }));
                            setActiveVariantId(null);
                            setExplainTarget(null);
                            flash('ok', '已删掉这条高危踩雷句，简历更踏实了！');
                          }}
                          className="rounded-lg bg-rose-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-rose-700"
                        >
                          删掉防踩雷
                        </button>
                      )}
                    </div>
                  </div>
                  <p className="text-slate-700 dark:text-slate-200">{explainResult.verdictReason}</p>
                  {explainResult.saferRewrite && explainResult.saferRewrite !== explainTarget.bulletText && (
                    <div className="rounded-lg border border-slate-200 bg-white p-3 text-xs text-slate-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200">
                      <span className="font-bold text-blue-700 dark:text-blue-300">更稳妥的替代表述：</span>
                      {explainResult.saferRewrite}
                    </div>
                  )}
                </div>

                {/* ③ 生词 1 句话秒懂 */}
                {explainResult.keyTerms?.length > 0 && (
                  <div className="space-y-2 rounded-xl border border-slate-200 bg-slate-50 p-4 dark:border-slate-800 dark:bg-slate-900/60">
                    <div className="font-bold text-slate-900 dark:text-white">
                      ③ 句里这几个专业词，1 句话秒懂：
                    </div>
                    <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                      {explainResult.keyTerms.map((kt, idx) => (
                        <div
                          key={idx}
                          className="rounded-lg border border-slate-200 bg-white p-3 dark:border-slate-800 dark:bg-slate-900"
                        >
                          <div className="text-xs font-bold text-blue-700 dark:text-blue-300">{kt.term}</div>
                          <div className="mt-1 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                            {kt.plainMeaning}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* ④ 面试官最爱问 2 句 */}
                <div className="space-y-2 rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900/60">
                  <div className="font-bold text-slate-900 dark:text-white">
                    ④ 面试官看到这句，最爱脱口而出问这 2 句：
                  </div>
                  <ol className="space-y-1.5 text-slate-700 dark:text-slate-200">
                    {explainResult.top2Questions.map((q, i) => (
                      <li key={i} className="flex items-start gap-2">
                        <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-rose-100 text-xs font-bold text-rose-700 dark:bg-rose-500/20 dark:text-rose-300">
                          {i + 1}
                        </span>
                        <span>{q}</span>
                      </li>
                    ))}
                  </ol>
                </div>

                {/* ⑤ 3 句大白话答法 */}
                <div className="space-y-2.5 rounded-xl border border-blue-200 bg-blue-50/70 p-4 dark:border-blue-500/30 dark:bg-blue-500/10">
                  <div className="flex items-center justify-between gap-2">
                    <div className="font-bold text-blue-900 dark:text-blue-200">
                      ⑤ 直接背顺这 3 句大白话（上场稳接得住）
                    </div>
                    <button
                      type="button"
                      onClick={() => copyText('explain-script', explainResult.plain3Sentences)}
                      className="minimal-btn-secondary rounded-lg px-2.5 py-1 text-xs"
                    >
                      {copiedKey === 'explain-script' ? '已复制' : '复制话术'}
                    </button>
                  </div>
                  <p className="text-slate-800 dark:text-slate-100">{explainResult.plain3Sentences}</p>
                </div>

                <div className="flex flex-wrap items-center justify-end gap-2.5 pt-2">
                  <button
                    type="button"
                    disabled={savingExplainClaim || savedExplainClaim}
                    onClick={saveExplainToDefense}
                    className="minimal-btn-secondary flex items-center gap-1.5 rounded-xl px-4 py-2 text-sm font-semibold disabled:opacity-60"
                  >
                    {savingExplainClaim ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : savedExplainClaim ? (
                      <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                    ) : (
                      <ShieldAlert className="h-4 w-4 text-amber-600" />
                    )}
                    {savedExplainClaim ? '已存入防穿帮账本' : '一键存入防穿帮账本'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setExplainTarget(null)}
                    className="minimal-btn-primary rounded-xl px-5 py-2 text-sm font-semibold"
                  >
                    懂了，继续改简历
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* 「师兄 3 问挖细节」交互弹窗 */}
      {digTarget && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-sm"
          onClick={() => setDigTarget(null)}
        >
          <div
            className="minimal-card max-h-[88vh] w-full max-w-xl overflow-y-auto rounded-2xl p-6 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-4 flex items-start justify-between gap-2 border-b border-slate-200 pb-3 dark:border-slate-800">
              <div>
                <span className="rounded-full bg-emerald-50 px-3 py-1 text-xs font-semibold text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-300">
                  零造假细节挖掘 · 师兄 3 问
                </span>
                <h3 className="mt-2 text-base font-bold text-slate-900 dark:text-white">
                  把平淡原句改写成「真实能讲顺」的硬核要点
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setDigTarget(null)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-white"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="mb-4 rounded-xl border border-slate-200 bg-slate-50 p-3.5 text-sm text-slate-700 dark:border-slate-800 dark:bg-slate-900/70 dark:text-slate-300">
              <strong className="text-slate-900 dark:text-white">原句：</strong>
              {digTarget.bulletText}
            </div>

            {digLoading && !digResult && (
              <div className="flex flex-col items-center justify-center gap-3 py-10 text-sm text-slate-600 dark:text-slate-400">
                <Loader2 className="h-7 w-7 animate-spin text-emerald-600 dark:text-emerald-400" />
                <span>
                  {digQuestions.length === 0
                    ? '师兄正在看你这句话准备 3 个接地气问题...'
                    : '正在基于你的真实回答零造假改写...'}
                </span>
              </div>
            )}

            {!digLoading && digQuestions.length > 0 && !digResult && (
              <div className="space-y-4">
                {digQuestions.map((q, idx) => (
                  <div
                    key={q.id}
                    className="space-y-2.5 rounded-xl border border-slate-200 bg-slate-50/70 p-4 dark:border-slate-800 dark:bg-slate-900/50"
                  >
                    <div className="text-sm font-bold text-slate-900 dark:text-white">
                      {idx + 1}. {q.question}
                    </div>
                    {q.plainHint && (
                      <div className="text-xs text-slate-500 dark:text-slate-400">{q.plainHint}</div>
                    )}
                    <div className="flex flex-wrap gap-2">
                      {q.quickOptions.map((opt, oi) => (
                        <button
                          key={oi}
                          type="button"
                          onClick={() => setDigAnswers((prev) => ({ ...prev, [q.id]: opt }))}
                          className={`rounded-xl border px-3 py-1.5 text-left text-xs font-medium transition ${
                            digAnswers[q.id] === opt
                              ? 'border-emerald-500 bg-emerald-50 text-emerald-900 dark:border-emerald-400 dark:bg-emerald-500/20 dark:text-emerald-200'
                              : 'border-slate-200 bg-white text-slate-700 hover:border-blue-400 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300'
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
                      className="minimal-input w-full rounded-xl px-3 py-2 text-sm"
                    />
                  </div>
                ))}

                <button
                  type="button"
                  onClick={submitDigAnswers}
                  className="minimal-btn-primary w-full rounded-xl py-3 text-sm font-semibold"
                >
                  生成零造假改写版 + 面试 3 句大白话讲法
                </button>
              </div>
            )}

            {digResult && (
              <div className="space-y-4 text-sm">
                <div className="rounded-xl border border-emerald-200 bg-emerald-50/80 p-4 dark:border-emerald-500/35 dark:bg-emerald-500/10">
                  <div className="mb-1.5 font-bold text-emerald-800 dark:text-emerald-300">
                    改写后的简历要点（零造假）：
                  </div>
                  <p className="leading-relaxed text-slate-900 dark:text-white">{digResult.honestBullet}</p>
                </div>

                <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 dark:border-slate-800 dark:bg-slate-900/60">
                  <div className="mb-1.5 font-bold text-slate-900 dark:text-white">
                    面试官问到这一条，直接说这 3 句大白话：
                  </div>
                  <p className="leading-relaxed text-slate-700 dark:text-slate-200">
                    {digResult.plainTalkScript}
                  </p>
                </div>

                {digResult.evidenceLab30Min?.needed && digResult.evidenceLab30Min.steps?.length > 0 && (
                  <div className="space-y-2 rounded-xl border border-amber-200 bg-amber-50/80 p-4 dark:border-amber-500/30 dark:bg-amber-500/10">
                    <div className="font-bold text-amber-900 dark:text-amber-300">
                      🧪 30 分钟本地补齐真实证据（绝不造假）：{digResult.evidenceLab30Min.title}
                    </div>
                    <ol className="list-decimal space-y-1.5 pl-5 text-slate-700 dark:text-slate-200">
                      {digResult.evidenceLab30Min.steps.map((s, i) => (
                        <li key={i}>{s}</li>
                      ))}
                    </ol>
                    {digResult.evidenceLab30Min.expectedMetricPlaceholder && (
                      <div className="text-xs font-medium text-amber-800 dark:text-amber-200">
                        实测后可替换写入：{digResult.evidenceLab30Min.expectedMetricPlaceholder}
                      </div>
                    )}
                  </div>
                )}

                <div className="flex justify-end gap-2.5 pt-2">
                  <button
                    type="button"
                    onClick={() => copyText('dig-bullet', digResult.honestBullet)}
                    className="minimal-btn-secondary rounded-xl px-4 py-2 text-sm font-medium"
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
                    className="minimal-btn-primary rounded-xl px-5 py-2 text-sm font-semibold"
                  >
                    一键替换到简历
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
      {/* 导入前分块归属校准弹窗 */}
      <ImportCalibrationModal
        pending={pendingImport}
        confirming={uploading}
        onCancel={() => setPendingImport(null)}
        onConfirm={handleConfirmCalibratedImport}
      />
    </div>
  );
}
