import { describe, expect, it } from 'vitest';
import snapshotData from '@/data/live-jobs-snapshot.json';
import {
  classifyRawJob,
  extractJdSignals,
  isValidDirectUrl,
} from '@/lib/job-radar/classifier';
import { filterAndSortRadarJobs } from '@/lib/job-radar/filter';
import { buildFeishuDirectJobUrl } from '@/lib/job-radar/adapters/feishu';
import {
  buildBeisenDirectUrl,
  buildKuaishouDirectUrl,
  buildMeituanDirectUrl,
  buildTencentDirectUrl,
} from '@/lib/job-radar/adapters/bigtech';
import type { RadarSnapshot } from '@/lib/job-radar/types';
import { STRUCTURED_PRESETS } from '@/lib/resume-schema';
import { buildAutofillProfileFromResume } from '@/lib/autofill/schema';
import {
  buildAutofillBookmarklet,
  buildAutofillExtensionZip,
} from '@/lib/autofill/extension-bundle';

describe('Job Radar Direct-Apply URLs, Objective JD Facts & Multi-Tag Filter', () => {
  it('validates clean direct-apply URLs and rejects malformed duplicated URLs', () => {
    expect(
      isValidDirectUrl(buildFeishuDirectJobUrl('https://jobs.bytedance.com/', '/campus/', '12345'))
    ).toBe(true);
    expect(buildFeishuDirectJobUrl('https://jobs.bytedance.com/', '/campus/', '12345')).toBe(
      'https://jobs.bytedance.com/campus/position/12345/detail'
    );
    expect(buildTencentDirectUrl('999')).toBe('https://join.qq.com/post_detail.html?postid=999');
    expect(buildMeituanDirectUrl('888')).toBe(
      'https://zhaopin.meituan.com/web/position/detail?jobUnionId=888&highlightType=campus'
    );
    expect(buildKuaishouDirectUrl('777')).toBe(
      'https://campus.kuaishou.cn/recruit/campus/e/#/campus/job-info/777'
    );
    expect(
      buildBeisenDirectUrl('https://jssoft.zhiye.com/', '65aa9ad7-c136-4b57-a32b-2596f8390b2d')
    ).toBe('https://jssoft.zhiye.com/campus/detail?jobAdId=65aa9ad7-c136-4b57-a32b-2596f8390b2d');

    expect(
      isValidDirectUrl(
        'https://campus-talent.alibaba.com/campus/positionhttps://campus-talent.alibaba.com/campus/position?x=1'
      )
    ).toBe(false);
    expect(isValidDirectUrl('javascript:alert(1)')).toBe(false);
  });

  it('extracts 100% verifiable JD text signals without subjective promises', () => {
    const appJob = classifyRawJob(
      {
        id: 'feishu:test:1',
        company: 'Momenta',
        companyCategory: '车企与智驾',
        title: 'AI Agent 应用开发实习生',
        directApplyUrl: 'https://momenta.jobs.feishu.cn/campus/position/1/detail',
        linkKind: 'direct_job',
        recruitTypeHint: 'intern',
        cities: ['北京市'],
        description: '基于业务场景设计 Agent 工作流与 RAG 知识库，使用 Python/FastAPI 完成自动化脚本开发。',
        sourceLabel: 'Momenta 官网',
      },
      '2026-12-24',
      new Map()
    );

    expect(appJob).not.toBeNull();
    expect(appJob?.recruitType).toBe('intern');
    expect(appJob?.tracks).toContain('ai-agent');
    expect(appJob?.roleFocus).toBe('app_workflow');
    expect(appJob?.mentionsMasterOrPhd).toBe(false);
    expect(appJob?.mentionsPaperOrTraining).toBe(false);
    expect(appJob?.mentionsInternExp).toBe(false);
    expect(appJob?.jdSignals).toEqual([]);
    expect(appJob?.cities).toEqual(['北京']);

    const researchJob = classifyRawJob(
      {
        id: 'feishu:nio:rl',
        company: '蔚来',
        companyCategory: '车企与智驾',
        title: '蔚来AGI超星计划-面向座舱长程复杂任务执行的Agentic强化学习研究',
        directApplyUrl: 'https://nio.jobs.feishu.cn/campus/position/2/detail',
        linkKind: 'direct_job',
        recruitTypeHint: 'intern',
        cities: ['上海'],
        description: '硕士或博士优先，有顶会论文与相关实习经验优先，负责强化学习与大模型微调研究。',
        sourceLabel: '蔚来官网',
      },
      '2026-12-24',
      new Map([['feishu:nio:rl', '2026-12-20']])
    );

    expect(researchJob).not.toBeNull();
    expect(researchJob?.roleFocus).toBe('model_research');
    expect(researchJob?.mentionsMasterOrPhd).toBe(true);
    expect(researchJob?.mentionsPaperOrTraining).toBe(true);
    expect(researchJob?.mentionsInternExp).toBe(true);
    expect(researchJob?.jdSignals).toEqual(
      expect.arrayContaining([
        'JD提及：硕博/研究生',
        'JD提及：论文/模型训练',
        'JD提及：实习/项目经验',
      ])
    );
    expect(researchJob?.tracks).not.toContain('android');
    expect(researchJob?.isNewToday).toBe(false);

    const sysSig = extractJdSignals('后端开发实习生', '熟悉高并发与分布式系统，有 ACM 竞赛获奖经历优先');
    expect(sysSig.mentionsHighBarSys).toBe(true);
    expect(sysSig.jdSignals).toContain('JD提及：高并发/分布式/竞赛');
  });

  it('matches Android roles accurately and rejects non-tech / PC-client noise', () => {
    const androidJob = classifyRawJob(
      {
        id: 'feishu:xiaomi:3',
        company: '小米',
        companyCategory: '手机与端侧',
        title: 'Android开发工程师-云服务',
        directApplyUrl: 'https://xiaomi.jobs.f.mioffice.cn/campus/position/3/detail',
        linkKind: 'direct_job',
        recruitTypeHint: 'campus_2027',
        cities: ['北京', '南京'],
        description: '负责 Kotlin 与 Jetpack Compose 架构演进、Framework 底层与冷启动性能优化。',
        sourceLabel: '小米校招官网',
      },
      '2026-12-24',
      new Map()
    );

    expect(androidJob).not.toBeNull();
    expect(androidJob?.tracks).toContain('android');
    expect(androidJob?.roleFocus).toBe('mobile_client');
    expect(androidJob?.techTags).toEqual(
      expect.arrayContaining(['Android', 'Kotlin', 'Jetpack / Compose', 'Framework', '性能优化'])
    );

    const nonTech = classifyRawJob(
      {
        id: 'feishu:noise:1',
        company: '某厂',
        companyCategory: '一线大厂',
        title: '注册运营专员-汽车国际业务',
        directApplyUrl: 'https://example.com/1',
        linkKind: 'direct_job',
        recruitTypeHint: 'campus_2027',
        cities: ['北京'],
        description: '负责海外业务运营与注册流程管理。',
        sourceLabel: '测试',
      },
      '2026-12-24',
      new Map()
    );
    expect(nonTech).toBeNull();

    const pcClient = classifyRawJob(
      {
        id: 'tencent:pc:1',
        company: '腾讯',
        companyCategory: '一线大厂',
        title: 'PC客户端开发',
        directApplyUrl: 'https://join.qq.com/post_detail.html?postid=1',
        linkKind: 'direct_job',
        recruitTypeHint: 'campus_2027',
        cities: ['深圳'],
        description: '负责 Windows 桌面端软件开发。',
        sourceLabel: '腾讯校招官网',
      },
      '2026-12-24',
      new Map()
    );
    expect(pcClient?.tracks || []).not.toContain('android');
  });

  it('verifies live-jobs-snapshot.json has 0 broken URLs, 0 legacy Beisen URLs, and 0 subjective promises', () => {
    const snap = snapshotData as unknown as RadarSnapshot;
    expect(snap.totalJobs).toBeGreaterThanOrEqual(500);
    expect(snap.directJobCount).toBeGreaterThanOrEqual(450);
    expect(snap.aiAgentInternCount).toBeGreaterThanOrEqual(200);
    expect(snap.androidCount).toBeGreaterThanOrEqual(120);

    const invalid = snap.jobs.filter((j) => !isValidDirectUrl(j.directApplyUrl));
    expect(invalid).toHaveLength(0);

    const legacyBeisen = snap.jobs.filter((j) => j.directApplyUrl.includes('/zpdetail/'));
    expect(legacyBeisen).toHaveLength(0);

    const rawStr = JSON.stringify(snap);
    expect(rawStr).not.toContain('零实习极易破冰');
    expect(rawStr).not.toContain('27 届 HC 充足');
    expect(rawStr).not.toContain('大概率免统一笔试');
  });

  it('supports multi-tag OR/AND filtering and objective JD exclusion toggles', () => {
    const snap = snapshotData as unknown as RadarSnapshot;

    const cleanAppInterns = filterAndSortRadarJobs(snap.jobs, {
      persona: 'ai-agent-beginner',
      recruitType: 'intern',
      linkKind: 'all',
      onlyNewToday: false,
      appFocusOnly: true,
      excludeResearch: true,
      excludeMasterPhd: true,
      excludeInternExp: true,
      techTags: ['AI Agent', 'Python', 'Workflow'],
      tagMode: 'any',
      city: '',
      company: '',
      q: '',
    });
    expect(cleanAppInterns.length).toBeGreaterThan(10);
    for (const j of cleanAppInterns) {
      expect(j.mentionsMasterOrPhd).toBe(false);
      expect(j.mentionsPaperOrTraining).toBe(false);
      expect(j.mentionsInternExp).toBe(false);
    }

    const andAndroid = filterAndSortRadarJobs(snap.jobs, {
      persona: 'android-exp',
      recruitType: 'all',
      linkKind: 'all',
      onlyNewToday: false,
      appFocusOnly: false,
      excludeResearch: false,
      excludeMasterPhd: false,
      excludeInternExp: false,
      techTags: ['Kotlin', '性能优化'],
      tagMode: 'all',
      city: '',
      company: '',
      q: '',
    });
    expect(andAndroid.length).toBeGreaterThan(0);
    for (const j of andAndroid) {
      expect(j.techTags).toContain('Kotlin');
      expect(j.techTags).toContain('性能优化');
    }
  });
});

describe('Free Unlimited Autofill Profile & Extension Bundler', () => {
  it('syncs master resume into autofill profile and packages a valid Manifest V3 ZIP + bookmarklet', () => {
    const preset =
      STRUCTURED_PRESETS.find((p) => p.resume.experiences.length > 0) || STRUCTURED_PRESETS[0];
    const profile = buildAutofillProfileFromResume(preset.resume);

    expect(profile.basic.name).toBe(preset.resume.profile.name);
    expect(profile.education.school).toBe(preset.resume.education[0]?.school || '');
    expect(profile.projects.length + profile.internships.length).toBe(
      preset.resume.experiences.length
    );
    expect(profile.projects.length + profile.internships.length).toBeGreaterThan(0);

    const zip = buildAutofillExtensionZip(profile);
    expect(zip[0]).toBe(0x50);
    expect(zip[1]).toBe(0x4b);
    expect(zip[2]).toBe(0x03);
    expect(zip[3]).toBe(0x04);
    const decoded = new TextDecoder().decode(zip);
    expect(decoded).toContain('offerpilot-autofill/manifest.json');
    expect(decoded).toContain('offerpilot-autofill/popup.js');
    expect(decoded).toContain('offerpilot-autofill/README.txt');

    const bm = buildAutofillBookmarklet(profile);
    expect(bm.startsWith('javascript:')).toBe(true);
  });
});
