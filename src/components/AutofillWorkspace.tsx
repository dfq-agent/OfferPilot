'use client';

import React, { useEffect, useState } from 'react';
import {
  Bookmark,
  Check,
  Copy,
  Download,
  Loader2,
  Lock,
  Plus,
  RefreshCw,
  Sparkles,
  Trash2,
} from 'lucide-react';
import type { StructuredResume } from '@/lib/resume-schema';
import {
  buildAutofillProfileFromResume,
  createBlankAutofillProfile,
  loadAutofillProfiles,
  saveAutofillProfiles,
  type AutofillProfile,
} from '@/lib/autofill/schema';
import {
  buildAutofillBookmarklet,
  buildAutofillExtensionZip,
} from '@/lib/autofill/extension-bundle';

function CopyInputRow({
  label,
  value,
  onChange,
  placeholder,
  copiedKey,
  fieldKey,
  onCopy,
  multiline = false,
}: {
  label: string;
  value: string;
  onChange: (val: string) => void;
  placeholder?: string;
  copiedKey: string;
  fieldKey: string;
  onCopy: (key: string, val: string) => void;
  multiline?: boolean;
}) {
  return (
    <div className="space-y-1">
      <div className="flex items-center justify-between">
        <label className="text-xs font-semibold text-[#3D5248] dark:text-[#C5D4CD]">{label}</label>
        <button
          type="button"
          disabled={!value.trim()}
          onClick={() => onCopy(fieldKey, value)}
          className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#0F3D2E] hover:underline disabled:opacity-35 dark:text-[#9DE0C3]"
        >
          {copiedKey === fieldKey ? (
            <>
              <Check className="h-3 w-3" /> 已复制
            </>
          ) : (
            <>
              <Copy className="h-3 w-3" /> 秒复制
            </>
          )}
        </button>
      </div>
      {multiline ? (
        <textarea
          rows={3}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder={placeholder}
          className="minimal-input w-full rounded-xl px-3 py-2 text-xs leading-relaxed"
        />
      ) : (
        <input
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder={placeholder}
          className="minimal-input w-full rounded-xl px-3 py-2 text-xs"
        />
      )}
    </div>
  );
}

export function AutofillWorkspace() {
  const [profiles, setProfiles] = useState<AutofillProfile[]>([]);
  const [activeId, setActiveId] = useState<string>('');
  const [syncingResume, setSyncingResume] = useState(false);
  const [copiedKey, setCopiedKey] = useState('');
  const [notice, setNotice] = useState('');

  useEffect(() => {
    const loaded = loadAutofillProfiles();
    setProfiles(loaded);
    setActiveId(loaded[0]?.id || '');
  }, []);

  const activeProfile = profiles.find((p) => p.id === activeId) || profiles[0] || null;

  const flash = (msg: string) => {
    setNotice(msg);
    setTimeout(() => setNotice((p) => (p === msg ? '' : p)), 4800);
  };

  const updateProfiles = (next: AutofillProfile[]) => {
    setProfiles(next);
    saveAutofillProfiles(next);
  };

  const patchActive = (updater: (p: AutofillProfile) => AutofillProfile) => {
    if (!activeProfile) return;
    const next = profiles.map((p) =>
      p.id === activeProfile.id
        ? { ...updater(p), updatedAt: new Date().toISOString() }
        : p
    );
    updateProfiles(next);
  };

  const copyText = async (key: string, val: string) => {
    if (!val.trim()) return;
    try {
      await navigator.clipboard.writeText(val);
      setCopiedKey(key);
      setTimeout(() => setCopiedKey(''), 1600);
    } catch {
      flash('复制失败，请手动选中复制');
    }
  };

  const handleCreateProfile = (presetName: string) => {
    const created = createBlankAutofillProfile(presetName);
    const next = [created, ...profiles];
    updateProfiles(next);
    setActiveId(created.id);
    flash(`已新建免费网申档案「${presetName}」（不限份数）`);
  };

  const handleDuplicateProfile = () => {
    if (!activeProfile) return;
    const dup: AutofillProfile = {
      ...structuredClone(activeProfile),
      id: `af-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      profileName: `${activeProfile.profileName}（副本）`,
      updatedAt: new Date().toISOString(),
    };
    const next = [dup, ...profiles];
    updateProfiles(next);
    setActiveId(dup.id);
    flash('已复制当前档案，可按不同岗位赛道微调偏好与自我介绍');
  };

  const handleDeleteProfile = () => {
    if (!activeProfile || profiles.length <= 1) {
      flash('至少保留 1 份网申档案');
      return;
    }
    const next = profiles.filter((p) => p.id !== activeProfile.id);
    updateProfiles(next);
    setActiveId(next[0].id);
    flash('已删除该份网申档案');
  };

  const handleSyncFromMasterResume = async () => {
    if (!activeProfile) return;
    setSyncingResume(true);
    try {
      const res = await fetch('/api/resume/documents');
      if (!res.ok) throw new Error('读取失败');
      const data = await res.json();
      const doc = data?.documents?.[0];
      if (!doc?.data) {
        flash('你还没有创建母版简历，请先去第 1 步「写改简历」填好基本信息与项目经历！');
        return;
      }
      const synced = buildAutofillProfileFromResume(
        doc.data as StructuredResume,
        activeProfile
      );
      const next = profiles.map((p) => (p.id === activeProfile.id ? synced : p));
      updateProfiles(next);
      flash('✓ 已从你的 OfferPilot 母版简历一键同步教育、实习、项目、技能与作品链接！');
    } catch {
      flash('同步母版简历失败，请稍后重试');
    } finally {
      setSyncingResume(false);
    }
  };

  const handleDownloadExtensionZip = () => {
    if (!activeProfile) return;
    const zipBytes = buildAutofillExtensionZip(activeProfile);
    const blob = new Blob([zipBytes as unknown as BlobPart], { type: 'application/zip' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'OfferPilot-网申免费自动填表插件.zip';
    a.click();
    URL.revokeObjectURL(url);
    flash(
      '✓ 已下载 Chrome/Edge 通用插件包！解压后在浏览器扩展管理打开「开发者模式 → 加载已解压的扩展」，永久免费无限次填表！'
    );
  };

  const handleCopyBookmarklet = () => {
    if (!activeProfile) return;
    const bm = buildAutofillBookmarklet(activeProfile);
    copyText('bookmarklet', bm);
    flash('✓ 已复制免安装书签脚本！在浏览器新建书签把网址粘贴进去，网申页点一下即可自动填表');
  };

  if (!activeProfile) return null;

  return (
    <div className="space-y-5">
      {/* 顶部优势横幅 + 隐私声明 + 免费插件下载 */}
      <div className="minimal-card space-y-4 rounded-2xl border-[#CBE0D5] bg-[#F4F9F6] p-5 dark:border-[#1F7A5C]/40 dark:bg-[#132620]">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-1">
            <div className="inline-flex items-center gap-1.5 rounded-full bg-[#0F3D2E] px-2.5 py-0.5 text-[11px] font-bold text-[#E8F7B4] dark:bg-[#1F7A5C]">
              <Lock className="h-3 w-3" />
              永久免费 · 不限份数 · 不限填表次数 · 100% 本地隐私存储
            </div>
            <h2 className="text-lg font-bold text-[#14261E] dark:text-white">
              网申极速填表档案 & 免费浏览器自动填表插件
            </h2>
            <p className="text-xs leading-relaxed text-[#3D5248] dark:text-[#B9CFC5]">
              针对飞书招聘（字节/小米/蔚来/小鹏）、Moka、北森、腾讯、美团网申表单设计。身份证号、家庭/紧急联系人等敏感信息<strong>仅存你本机浏览器，绝不上传云端</strong>。
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={syncingResume}
              onClick={handleSyncFromMasterResume}
              className="minimal-btn-primary inline-flex items-center gap-1.5 rounded-xl px-4 py-2.5 text-xs font-bold disabled:opacity-50"
            >
              {syncingResume ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <RefreshCw className="h-3.5 w-3.5" />
              )}
              从母版简历一键同步
            </button>
            <button
              type="button"
              onClick={handleDownloadExtensionZip}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#0F3D2E] bg-white px-4 py-2.5 text-xs font-bold text-[#0F3D2E] transition hover:bg-[#EBF4F0] dark:border-[#26916D] dark:bg-[#121E1A] dark:text-[#9DE0C3]"
            >
              <Download className="h-3.5 w-3.5" />
              下载免费 Chrome/Edge 填表插件 (.zip)
            </button>
            <button
              type="button"
              onClick={() => copyText('full-json', JSON.stringify(activeProfile, null, 2))}
              className="minimal-btn-secondary inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2.5 text-xs font-semibold"
            >
              {copiedKey === 'full-json' ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
              复制档案 JSON（更新插件用）
            </button>
            <button
              type="button"
              onClick={handleCopyBookmarklet}
              className="minimal-btn-secondary inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2.5 text-xs font-semibold"
            >
              <Bookmark className="h-3.5 w-3.5" />
              {copiedKey === 'bookmarklet' ? '已复制书签脚本' : '复制免安装书签脚本'}
            </button>
          </div>
        </div>

        {/* 多套档案切换条（打破 Offerbiu 仅 1 份限制） */}
        <div className="flex flex-wrap items-center gap-2 border-t border-[#CBE0D5]/70 pt-3 text-xs dark:border-[#1F7A5C]/30">
          <span className="font-bold text-[#3D5248] dark:text-[#C5D4CD]">我的多套档案：</span>
          {profiles.map((p) => (
            <button
              key={p.id}
              type="button"
              onClick={() => setActiveId(p.id)}
              className={`rounded-lg border px-3 py-1.5 font-semibold transition ${
                p.id === activeProfile.id
                  ? 'border-[#0F3D2E] bg-[#0F3D2E] text-[#E8F7B4] dark:border-[#26916D] dark:bg-[#1F7A5C]'
                  : 'border-[#D9D6CA] bg-white text-[#3D5248] hover:border-[#0F3D2E]/50 dark:border-[#20362F] dark:bg-[#121E1A] dark:text-[#C5D4CD]'
              }`}
            >
              {p.profileName}
            </button>
          ))}
          <button
            type="button"
            onClick={() => handleCreateProfile('AI Agent 实习专属档案')}
            className="inline-flex items-center gap-1 rounded-lg border border-dashed border-[#0F3D2E]/45 px-2.5 py-1.5 font-semibold text-[#0F3D2E] hover:bg-white dark:border-[#26916D]/50 dark:text-[#9DE0C3]"
          >
            <Plus className="h-3.5 w-3.5" /> 新建 AI 版
          </button>
          <button
            type="button"
            onClick={() => handleCreateProfile('Android 27 届校招专属档案')}
            className="inline-flex items-center gap-1 rounded-lg border border-dashed border-[#0F3D2E]/45 px-2.5 py-1.5 font-semibold text-[#0F3D2E] hover:bg-white dark:border-[#26916D]/50 dark:text-[#9DE0C3]"
          >
            <Plus className="h-3.5 w-3.5" /> 新建 Android 版
          </button>
          <button
            type="button"
            onClick={handleDuplicateProfile}
            className="minimal-btn-secondary rounded-lg px-2.5 py-1.5 font-semibold"
          >
            复制当前
          </button>
          {profiles.length > 1 && (
            <button
              type="button"
              onClick={handleDeleteProfile}
              className="rounded-lg p-1.5 text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-500/10"
              title="删除当前档案"
            >
              <Trash2 className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
      </div>

      {notice && (
        <div className="rounded-xl border border-[#CBE0D5] bg-[#EBF4F0] px-4 py-3 text-xs font-semibold text-[#0F3D2E] dark:border-[#1F7A5C]/40 dark:bg-[#1F7A5C]/20 dark:text-[#9DE0C3]">
          {notice}
        </div>
      )}

      {/* 区块 1：档案名称 + 基础信息 */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        <div className="minimal-card space-y-3 rounded-2xl p-5">
          <div className="flex items-center justify-between border-b border-[#ECEAE0] pb-2.5 dark:border-[#20362F]">
            <h3 className="text-sm font-bold text-[#14261E] dark:text-white">
              1. 基础身份与联系信息（中式网申高频项）
            </h3>
            <input
              value={activeProfile.profileName}
              onChange={(e) =>
                patchActive((p) => ({ ...p, profileName: e.target.value }))
              }
              className="minimal-input w-44 rounded-lg px-2.5 py-1 text-xs font-semibold"
              placeholder="档案名称"
            />
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <CopyInputRow label="姓名" value={activeProfile.basic.name} onChange={(v) => patchActive((p) => ({ ...p, basic: { ...p.basic, name: v } }))} fieldKey="b-name" copiedKey={copiedKey} onCopy={copyText} />
            <CopyInputRow label="性别" value={activeProfile.basic.gender} onChange={(v) => patchActive((p) => ({ ...p, basic: { ...p.basic, gender: v } }))} placeholder="男 / 女" fieldKey="b-gender" copiedKey={copiedKey} onCopy={copyText} />
            <CopyInputRow label="手机号" value={activeProfile.basic.phone} onChange={(v) => patchActive((p) => ({ ...p, basic: { ...p.basic, phone: v } }))} fieldKey="b-phone" copiedKey={copiedKey} onCopy={copyText} />
            <CopyInputRow label="邮箱" value={activeProfile.basic.email} onChange={(v) => patchActive((p) => ({ ...p, basic: { ...p.basic, email: v } }))} fieldKey="b-email" copiedKey={copiedKey} onCopy={copyText} />
            <CopyInputRow label="微信号" value={activeProfile.basic.wechat} onChange={(v) => patchActive((p) => ({ ...p, basic: { ...p.basic, wechat: v } }))} fieldKey="b-wx" copiedKey={copiedKey} onCopy={copyText} />
            <CopyInputRow label="现居城市" value={activeProfile.basic.currentCity} onChange={(v) => patchActive((p) => ({ ...p, basic: { ...p.basic, currentCity: v } }))} fieldKey="b-city" copiedKey={copiedKey} onCopy={copyText} />
            <CopyInputRow label="籍贯 / 户籍所在地" value={activeProfile.basic.hometown} onChange={(v) => patchActive((p) => ({ ...p, basic: { ...p.basic, hometown: v } }))} fieldKey="b-home" copiedKey={copiedKey} onCopy={copyText} />
            <CopyInputRow label="政治面貌" value={activeProfile.basic.politicalStatus} onChange={(v) => patchActive((p) => ({ ...p, basic: { ...p.basic, politicalStatus: v } }))} fieldKey="b-pol" copiedKey={copiedKey} onCopy={copyText} />
            <CopyInputRow label="GitHub / Gitee" value={activeProfile.basic.github} onChange={(v) => patchActive((p) => ({ ...p, basic: { ...p.basic, github: v } }))} placeholder="https://github.com/..." fieldKey="b-gh" copiedKey={copiedKey} onCopy={copyText} />
            <CopyInputRow label="在线作品集 / 博客" value={activeProfile.basic.website} onChange={(v) => patchActive((p) => ({ ...p, basic: { ...p.basic, website: v } }))} placeholder="https://..." fieldKey="b-web" copiedKey={copiedKey} onCopy={copyText} />
            <CopyInputRow label="证件号（仅存本机，选填）" value={activeProfile.basic.idNumber} onChange={(v) => patchActive((p) => ({ ...p, basic: { ...p.basic, idNumber: v } }))} placeholder="国企/大厂网申需要时填写" fieldKey="b-id" copiedKey={copiedKey} onCopy={copyText} />
            <CopyInputRow label="紧急联系人与电话" value={activeProfile.basic.emergencyContact} onChange={(v) => patchActive((p) => ({ ...p, basic: { ...p.basic, emergencyContact: v } }))} placeholder="例：张某某（父亲）138xxxx" fieldKey="b-em" copiedKey={copiedKey} onCopy={copyText} />
          </div>
        </div>

        {/* 区块 2：投递偏好 + 教育背景 */}
        <div className="space-y-5">
          <div className="minimal-card space-y-3 rounded-2xl p-5">
            <h3 className="border-b border-[#ECEAE0] pb-2.5 text-sm font-bold text-[#14261E] dark:border-[#20362F] dark:text-white">
              2. 投递与调剂偏好（含内推码）
            </h3>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <CopyInputRow label="期望职位" value={activeProfile.preferences.targetRole} onChange={(v) => patchActive((p) => ({ ...p, preferences: { ...p.preferences, targetRole: v } }))} fieldKey="p-role" copiedKey={copiedKey} onCopy={copyText} />
              <CopyInputRow label="期望城市" value={activeProfile.preferences.expectedCities} onChange={(v) => patchActive((p) => ({ ...p, preferences: { ...p.preferences, expectedCities: v } }))} fieldKey="p-city" copiedKey={copiedKey} onCopy={copyText} />
              <CopyInputRow label="最快到岗时间" value={activeProfile.preferences.availableDate} onChange={(v) => patchActive((p) => ({ ...p, preferences: { ...p.preferences, availableDate: v } }))} fieldKey="p-date" copiedKey={copiedKey} onCopy={copyText} />
              <CopyInputRow label="实习周期 / 每周天数" value={activeProfile.preferences.internshipDuration} onChange={(v) => patchActive((p) => ({ ...p, preferences: { ...p.preferences, internshipDuration: v } }))} fieldKey="p-dur" copiedKey={copiedKey} onCopy={copyText} />
              <CopyInputRow label="是否接受地点/部门调剂" value={activeProfile.preferences.acceptRelocation} onChange={(v) => patchActive((p) => ({ ...p, preferences: { ...p.preferences, acceptRelocation: v } }))} fieldKey="p-rel" copiedKey={copiedKey} onCopy={copyText} />
              <CopyInputRow label="常用内推码（选填）" value={activeProfile.preferences.referralCode} onChange={(v) => patchActive((p) => ({ ...p, preferences: { ...p.preferences, referralCode: v } }))} placeholder="填写后插件可自动填入内推码框" fieldKey="p-ref" copiedKey={copiedKey} onCopy={copyText} />
            </div>
          </div>

          <div className="minimal-card space-y-3 rounded-2xl p-5">
            <h3 className="border-b border-[#ECEAE0] pb-2.5 text-sm font-bold text-[#14261E] dark:border-[#20362F] dark:text-white">
              3. 教育背景与英语成绩
            </h3>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <CopyInputRow label="学校" value={activeProfile.education.school} onChange={(v) => patchActive((p) => ({ ...p, education: { ...p.education, school: v } }))} fieldKey="e-sch" copiedKey={copiedKey} onCopy={copyText} />
              <CopyInputRow label="学院" value={activeProfile.education.college} onChange={(v) => patchActive((p) => ({ ...p, education: { ...p.education, college: v } }))} fieldKey="e-col" copiedKey={copiedKey} onCopy={copyText} />
              <CopyInputRow label="专业" value={activeProfile.education.major} onChange={(v) => patchActive((p) => ({ ...p, education: { ...p.education, major: v } }))} fieldKey="e-maj" copiedKey={copiedKey} onCopy={copyText} />
              <CopyInputRow label="起止时间" value={activeProfile.education.period} onChange={(v) => patchActive((p) => ({ ...p, education: { ...p.education, period: v } }))} fieldKey="e-per" copiedKey={copiedKey} onCopy={copyText} />
              <CopyInputRow label="成绩排名 / GPA" value={activeProfile.education.gpaOrRank} onChange={(v) => patchActive((p) => ({ ...p, education: { ...p.education, gpaOrRank: v } }))} placeholder="例：3.6/4.0（前 15%）" fieldKey="e-gpa" copiedKey={copiedKey} onCopy={copyText} />
              <CopyInputRow label="英语水平（CET-4/6）" value={activeProfile.education.englishLevel} onChange={(v) => patchActive((p) => ({ ...p, education: { ...p.education, englishLevel: v } }))} fieldKey="e-eng" copiedKey={copiedKey} onCopy={copyText} />
            </div>
          </div>
        </div>
      </div>

      {/* 区块 3：专业技能 + 自我介绍 + 项目/实习一键秒复制 */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        <div className="minimal-card space-y-3 rounded-2xl p-5">
          <h3 className="border-b border-[#ECEAE0] pb-2.5 text-sm font-bold text-[#14261E] dark:border-[#20362F] dark:text-white">
            4. 专业技能 & 个人简介（网申大文本框高频粘贴）
          </h3>
          <CopyInputRow
            label="专业技能清单"
            value={activeProfile.skillsSummary}
            onChange={(v) => patchActive((p) => ({ ...p, skillsSummary: v }))}
            multiline
            placeholder="点上方「从母版简历一键同步」可自动填满"
            fieldKey="skills"
            copiedKey={copiedKey}
            onCopy={copyText}
          />
          <CopyInputRow
            label="自我介绍 / 个人优势"
            value={activeProfile.selfIntro}
            onChange={(v) => patchActive((p) => ({ ...p, selfIntro: v }))}
            multiline
            placeholder="3-4 句务实的个人亮点介绍"
            fieldKey="intro"
            copiedKey={copiedKey}
            onCopy={copyText}
          />

          {activeProfile.projects.length > 0 && (
            <div className="space-y-2 border-t border-[#ECEAE0] pt-3 dark:border-[#20362F]">
              <div className="text-xs font-bold text-[#3D5248] dark:text-[#C5D4CD]">
                已同步项目经历（点右侧秒复制粘贴进网申框）：
              </div>
              {activeProfile.projects.map((proj, idx) => (
                <div
                  key={`${proj.name}-${idx}`}
                  className="rounded-xl border border-[#E5E3DA] bg-[#F7F6F1] p-3 text-xs dark:border-[#20362F] dark:bg-[#14221D]"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-bold text-[#14261E] dark:text-white">
                      {proj.name} · {proj.role}
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        copyText(
                          `proj-${idx}`,
                          `${proj.name}（${proj.period}）\n技术栈：${proj.techStack}\n${proj.highlights}${proj.link ? `\n链接：${proj.link}` : ''}`
                        )
                      }
                      className="font-semibold text-[#0F3D2E] hover:underline dark:text-[#9DE0C3]"
                    >
                      {copiedKey === `proj-${idx}` ? '✓ 已复制' : '复制整段'}
                    </button>
                  </div>
                  <p className="mt-1 line-clamp-2 text-[#5A6B62] dark:text-[#9DB2A7]">
                    {proj.highlights}
                  </p>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* 区块 4：大厂网申高频问答题库 (Q&A) */}
        <div className="minimal-card space-y-3 rounded-2xl p-5">
          <div className="flex items-center justify-between border-b border-[#ECEAE0] pb-2.5 dark:border-[#20362F]">
            <h3 className="flex items-center gap-1.5 text-sm font-bold text-[#14261E] dark:text-white">
              <Sparkles className="h-4 w-4 text-[#0F3D2E] dark:text-[#9DE0C3]" />
              5. 网申高频开放问答题库（秒复制回答）
            </h3>
            <button
              type="button"
              onClick={() =>
                patchActive((p) => ({
                  ...p,
                  qaBank: [...p.qaBank, { question: '新增常见网申问题', answer: '' }],
                }))
              }
              className="minimal-btn-secondary inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-semibold"
            >
              <Plus className="h-3.5 w-3.5" /> 加一题
            </button>
          </div>
          <div className="space-y-3">
            {activeProfile.qaBank.map((qa, idx) => (
              <div
                key={idx}
                className="space-y-1.5 rounded-xl border border-[#E5E3DA] bg-[#F7F6F1] p-3 dark:border-[#20362F] dark:bg-[#14221D]"
              >
                <div className="flex items-center justify-between gap-2">
                  <input
                    value={qa.question}
                    onChange={(e) =>
                      patchActive((p) => ({
                        ...p,
                        qaBank: p.qaBank.map((item, i) =>
                          i === idx ? { ...item, question: e.target.value } : item
                        ),
                      }))
                    }
                    className="w-full bg-transparent text-xs font-bold text-[#14261E] outline-none dark:text-white"
                  />
                  <button
                    type="button"
                    onClick={() => copyText(`qa-${idx}`, qa.answer)}
                    className="shrink-0 text-[11px] font-semibold text-[#0F3D2E] hover:underline dark:text-[#9DE0C3]"
                  >
                    {copiedKey === `qa-${idx}` ? '✓ 已复制' : '复制答复'}
                  </button>
                </div>
                <textarea
                  rows={2}
                  value={qa.answer}
                  onChange={(e) =>
                    patchActive((p) => ({
                      ...p,
                      qaBank: p.qaBank.map((item, i) =>
                        i === idx ? { ...item, answer: e.target.value } : item
                      ),
                    }))
                  }
                  className="minimal-input w-full rounded-lg px-2.5 py-1.5 text-xs leading-relaxed"
                />
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
