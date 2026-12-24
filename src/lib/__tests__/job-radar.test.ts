import { describe, expect, it } from 'vitest';
import snapshotData from '@/data/live-jobs-snapshot.json';
import { classifyRawJob, isValidDirectUrl } from '@/lib/job-radar/classifier';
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

describe('Job Radar Direct-Apply URLs & Classifier', () => {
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
    expect(buildBeisenDirectUrl('https://jssoft.zhiye.com/', '65aa9ad7-c136-4b57-a32b-2596f8390b2d')).toBe(
      'https://jssoft.zhiye.com/campus/detail?jobAdId=65aa9ad7-c136-4b57-a32b-2596f8390b2d'
    );
    // 防御 Offerbiu 实测中出现的重复拼接 URL Bug
    expect(
      isValidDirectUrl(
        'https://campus-talent.alibaba.com/campus/positionhttps://campus-talent.alibaba.com/campus/position?x=1'
      )
    ).toBe(false);
    expect(isValidDirectUrl('javascript:alert(1)')).toBe(false);
  });

  it('classifies practical AI Agent intern as beginnerFriendly and filters research-heavy RL roles', () => {
    const practical = classifyRawJob(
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

    expect(practical).not.toBeNull();
    expect(practical?.recruitType).toBe('intern');
    expect(practical?.tracks).toContain('ai-agent');
    expect(practical?.beginnerFriendly).toBe(true);
    expect(practical?.isResearchHeavy).toBe(false);
    expect(practical?.isNewToday).toBe(true);
    expect(practical?.cities).toEqual(['北京']);

    const research = classifyRawJob(
      {
        id: 'feishu:nio:rl',
        company: '蔚来',
        companyCategory: '车企与智驾',
        title: '蔚来AGI超星计划-面向座舱长程复杂任务执行的Agentic强化学习研究',
        directApplyUrl: 'https://nio.jobs.feishu.cn/campus/position/2/detail',
        linkKind: 'direct_job',
        recruitTypeHint: 'intern',
        cities: ['上海'],
        description: '博士或顶会论文优先，负责强化学习与大模型预训练研究。',
        sourceLabel: '蔚来官网',
      },
      '2026-12-24',
      new Map([['feishu:nio:rl', '2026-12-20']])
    );

    expect(research).not.toBeNull();
    expect(research?.isResearchHeavy).toBe(true);
    expect(research?.beginnerFriendly).toBe(false);
    expect(research?.tracks).not.toContain('android');
    expect(research?.isNewToday).toBe(false);
    expect(research?.firstSeenDate).toBe('2026-12-20');
  });

  it('matches Android 27th-cohort roles accurately and rejects non-tech / PC-client noise', () => {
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
    expect(androidJob?.androidExpMatch).toBe(true);
    expect(androidJob?.beginnerFriendly).toBe(false);
    expect(androidJob?.techTags).toEqual(
      expect.arrayContaining(['Android', 'Kotlin', 'Jetpack / Compose', 'Framework', '性能优化'])
    );

    // 过滤非研发岗位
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

    // PC 客户端不应混入 Android 赛道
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

  it('verifies generated live-jobs-snapshot.json contains high-signal direct-apply jobs with 0 broken URLs', () => {
    const snap = snapshotData as unknown as RadarSnapshot;
    expect(snap.totalJobs).toBeGreaterThanOrEqual(500);
    expect(snap.directJobCount).toBeGreaterThanOrEqual(450);
    expect(snap.beginnerFriendlyCount).toBeGreaterThanOrEqual(200);
    expect(snap.androidCount).toBeGreaterThanOrEqual(120);
    const invalid = snap.jobs.filter((j) => !isValidDirectUrl(j.directApplyUrl));
    expect(invalid).toHaveLength(0);
    // 严防旧版北森 /zpdetail/ 500 链接回归
    const legacyBeisen = snap.jobs.filter((j) => j.directApplyUrl.includes('/zpdetail/'));
    expect(legacyBeisen).toHaveLength(0);
  });

  it('supports multi-tag filtering in both OR (ranked by hits) and AND modes for AI Agent & Android personas', () => {
    const snap = snapshotData as unknown as RadarSnapshot;
    const orResults = filterAndSortRadarJobs(snap.jobs, {
      persona: 'ai-agent-beginner',
      recruitType: 'intern',
      linkKind: 'all',
      onlyNewToday: false,
      beginnerOnly: false,
      hideResearch: true,
      noWrittenTestOnly: false,
      techTags: ['AI Agent', 'Python', 'Workflow'],
      tagMode: 'any',
      city: '',
      company: '',
      q: '',
    });
    expect(orResults.length).toBeGreaterThan(10);
    // 命中数高的必须排在前面
    const hits = orResults.map(
      (j) => ['AI Agent', 'Python', 'Workflow'].filter((t) => j.techTags.includes(t)).length
    );
    expect(hits[0]).toBeGreaterThanOrEqual(hits[hits.length - 1]);

    const andResults = filterAndSortRadarJobs(snap.jobs, {
      persona: 'android-exp',
      recruitType: 'all',
      linkKind: 'all',
      onlyNewToday: false,
      beginnerOnly: false,
      hideResearch: false,
      noWrittenTestOnly: false,
      techTags: ['Kotlin', '性能优化'],
      tagMode: 'all',
      city: '',
      company: '',
      q: '',
    });
    expect(andResults.length).toBeGreaterThan(0);
    for (const j of andResults) {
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
    // Standard ZIP local file header magic: PK\x03\x04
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
