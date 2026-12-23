import { describe, expect, it } from 'vitest';
import { reconstructPageLinesFromItems, type PositionedTextItem } from '../pdf-parser';
import {
  applyBulletPatchesToResume,
  parseRawTextToStructuredResume,
  STRUCTURED_PRESETS,
  structuredResumeToPlainText,
} from '../resume-schema';
import { validateSafeHttpsBaseUrl } from '../llm';
import { KNOWLEDGE_CARDS, matchKnowledgeTermsInText } from '../../data/knowledge-cards';
import {
  buildAcmStarterCode,
  buildSampleAcmStdin,
  CODING_LANGUAGE_OPTIONS,
  type CodingLanguage,
} from '../coding-languages';
import {
  buildExternalAlgoLinks,
  buildExternalBaguLinks,
  CHINA_COMPANIES,
  detectRoleTrack,
  matchChinaCompany,
  resolveCompanyOrSmallStartup,
} from '../../data/china-companies';
import {
  evaluateAndFilterInterviewPosts,
  type RawJuejinArticleItem,
} from '../company-intel';
import {
  buildDynamicAlgoChecklist,
  CURATED_ALGO_PROBLEMS,
} from '../../data/algo-checklists';
import {
  applyWritebackSuggestions,
  buildDebriefHtmlReport,
  computeResumeBulletDiffs,
  type InterviewReviewReport,
} from '../review-types';
import fs from 'node:fs';
import path from 'node:path';

describe('OfferPilot 2.0 核心引擎单元测试', () => {
  it('双栏 PDF 坐标解析器：应自动识别左右分栏并按“顶部→左栏从上到下→右栏从上到下”还原，绝不跨栏串行', () => {
    const items: PositionedTextItem[] = [
      // 跨栏页眉
      { str: '林同学 - 软件工程应届生', x: 180, y: 780, width: 220, height: 14 },
      // 左栏 (x ~ 40..170) — 7 行
      { str: '个人信息', x: 40, y: 720, width: 80, height: 11 },
      { str: '手机：13900001111', x: 40, y: 700, width: 110, height: 10 },
      { str: '邮箱：lin@example.com', x: 40, y: 680, width: 120, height: 10 },
      { str: '专业技能', x: 40, y: 650, width: 80, height: 11 },
      { str: 'Java / Kotlin', x: 40, y: 630, width: 90, height: 10 },
      { str: 'Android / WebView', x: 40, y: 610, width: 100, height: 10 },
      { str: 'Node.js / SQLite', x: 40, y: 590, width: 100, height: 10 },
      // 右栏 (x ~ 250..540) — 11 行
      { str: '教育背景', x: 260, y: 720, width: 80, height: 11 },
      { str: '某某大学 软件工程 2023.09-2027.06', x: 260, y: 700, width: 220, height: 10 },
      { str: '项目经历', x: 260, y: 670, width: 80, height: 11 },
      { str: '校园自习室双端预约系统 2026.06-2026.10', x: 260, y: 650, width: 240, height: 10 },
      { str: '- 负责 Android 原生端网络封装', x: 260, y: 630, width: 220, height: 10 },
      { str: '- 解决弱网重复提交导致占座冲突', x: 260, y: 610, width: 230, height: 10 },
      { str: '- 使用 SQLite 缓存提升弱网首屏', x: 260, y: 590, width: 230, height: 10 },
      { str: '- 排查 Handler 内存泄漏问题', x: 260, y: 570, width: 210, height: 10 },
      { str: '实习经历', x: 260, y: 540, width: 80, height: 11 },
      { str: '某科技公司 客户端实习生 2026.01-2026.05', x: 260, y: 520, width: 250, height: 10 },
      { str: '- 参与基础组件迭代与回归测试', x: 260, y: 500, width: 210, height: 10 },
    ];

    const res = reconstructPageLinesFromItems(items, 595);
    expect(res.detectedTwoColumn).toBe(true);
    // 页眉在最前
    expect(res.lines[0]).toContain('林同学');
    // 左栏最后一项应出现在右栏第一项“教育背景”之前（彻底无串行！）
    const leftEndIdx = res.lines.findIndex((l) => l.includes('Node.js / SQLite'));
    const rightStartIdx = res.lines.findIndex((l) => l.includes('教育背景'));
    expect(leftEndIdx).toBeGreaterThan(0);
    expect(rightStartIdx).toBeGreaterThan(leftEndIdx);
  });

  it('0 丢字结构化解析器与补丁合入器：绝不篡改姓名、学校与时间线', () => {
    const raw = `张同学
求职意向：AI 应用开发实习生
138-1234-5678 | zhang@example.com | https://github.com/demo-user/demo-repo
教育背景
河北师范大学 软件工程 2023.09-2027.06
专业技能
- AI 工程：熟悉 Prompt、Zod 校验与流式 SSE
- 前端开发：熟悉 TypeScript、React、Next.js
项目经历
1. 智能面试助手 2026.09-至今
- 实现了基础流式对话与历史记录持久化
- 完成了 15 道编程题浏览器沙箱判题`;

    const parsed = parseRawTextToStructuredResume(raw);
    expect(parsed.profile.name).toBe('张同学');
    expect(parsed.profile.phone).toBe('138-1234-5678');
    expect(parsed.education[0]?.school).toContain('河北师范大学');
    expect(parsed.skills.length).toBe(2);
    expect(parsed.experiences.length).toBe(1);

    const patched = applyBulletPatchesToResume(
      parsed,
      [
        {
          expId: parsed.experiences[0].id,
          bulletIndex: 0,
          newText: '落地 SSE 流式打字机对话并支持随时中断上游扣费',
        },
      ],
      [parsed.skills[1].id, parsed.skills[0].id]
    );

    // 姓名、学校、时间线严丝合缝保留
    expect(patched.profile.name).toBe('张同学');
    expect(patched.education[0].school).toBe(parsed.education[0].school);
    expect(patched.experiences[0].period).toBe(parsed.experiences[0].period);
    // 技能按 JD 补丁重排成功
    expect(patched.skills[0].category).toBe('前端开发');
    // 仅替换第 0 条，第 1 条原封不动
    expect(patched.experiences[0].bullets[0]).toContain('SSE 流式打字机');
    expect(patched.experiences[0].bullets[1]).toContain('15 道编程题');

    const plain = structuredResumeToPlainText(patched);
    expect(plain).toContain('河北师范大学');
    expect(plain).toContain('SSE 流式打字机');
  });

  it('BYOK 反 SSRF 网关校验：拦截内网/本机/明文 HTTP，放行合规 HTTPS', () => {
    expect(validateSafeHttpsBaseUrl('https://api.deepseek.com/v1/')).toBe(
      'https://api.deepseek.com/v1'
    );
    expect(validateSafeHttpsBaseUrl('https://api.anthropic.com')).toBe(
      'https://api.anthropic.com'
    );

    const dangerousUrls = [
      'http://api.deepseek.com/v1',
      'https://localhost:3000/v1',
      'https://127.0.0.1/v1',
      'https://169.254.169.254/latest/meta-data',
      'https://10.0.0.1/v1',
      'https://192.168.1.10/v1',
      'https://172.16.0.5/v1',
      'https://internal.service.local/v1',
    ];

    for (const bad of dangerousUrls) {
      expect(() => validateSafeHttpsBaseUrl(bad)).toThrow();
    }
  });

  it('小白认知扫盲词库（30 张卡）完整性与全站术语自动匹配', () => {
    expect(KNOWLEDGE_CARDS.length).toBeGreaterThanOrEqual(30);
    for (const card of KNOWLEDGE_CARDS) {
      expect(card.beginnerAnalogy.length).toBeGreaterThan(15);
      expect(card.threeStepFlow.length).toBe(3);
      expect(card.miniQuiz.options.length).toBe(3);
      expect([0, 1, 2]).toContain(card.miniQuiz.answerIndex);
      expect(card.advancedProbe.keyPoints.length).toBeGreaterThanOrEqual(2);
    }

    const matched = matchKnowledgeTermsInText(
      '基于 Next.js 实现 SSE 流式输出，使用 Zod 校验 JSON 并通过 HttpOnly Cookie 隔离访客会话',
      4
    );
    const ids = matched.map((m) => m.id);
    expect(ids.length).toBeGreaterThanOrEqual(3);
    expect(ids).toContain('sse-abort');
    expect(ids).toContain('structured-zod');
  });

  it('多语言 + Python 浏览器 WASM 沙箱与 5 语言 ACM 模板完整可用', () => {
    const pyOpt = CODING_LANGUAGE_OPTIONS.find((o) => o.id === 'python');
    const jsOpt = CODING_LANGUAGE_OPTIONS.find((o) => o.id === 'javascript');
    expect(pyOpt?.supportsSandbox).toBe(true);
    expect(jsOpt?.supportsSandbox).toBe(true);

    const langs: CodingLanguage[] = ['javascript', 'python', 'java', 'cpp', 'go'];
    for (const lang of langs) {
      const tpl = buildAcmStarterCode(lang, '两数之和');
      expect(tpl.length).toBeGreaterThan(60);
    }

    const sampleIn = buildSampleAcmStdin({
      publicTests: [{ args: [[2, 7, 11, 15], 9] }],
    });
    expect(sampleIn).toBe('2 7 11 15\n9');
  });

  it('公开预设简历不含任何敏感私有信息且结构合法', () => {
    expect(STRUCTURED_PRESETS.length).toBe(3);
    for (const preset of STRUCTURED_PRESETS) {
      const plain = structuredResumeToPlainText(preset.resume);
      expect(plain).not.toContain('诗擂');
      expect(preset.resume.experiences.length).toBeGreaterThan(0);
    }
  });

  it('100+ 中国热门计算机企业考情库：精准识别字节/小米/华为/DeepSeek，未知小厂诚实归为中小厂务实', () => {
    expect(CHINA_COMPANIES.length).toBeGreaterThanOrEqual(100);

    const bytedance = matchChinaCompany('字节跳动 · 抖音电商');
    expect(bytedance?.canonicalName).toBe('字节跳动');
    expect(bytedance?.tier).toBe('big_tech');
    expect(bytedance?.interviewStyle).toBe('strict');

    const xiaomi = matchChinaCompany('小米科技');
    expect(xiaomi?.canonicalName).toBe('小米');
    expect(xiaomi?.tier).toBe('device_mobile');

    const kimi = matchChinaCompany('Kimi 研发');
    expect(kimi?.canonicalName).toBe('月之暗面 (Kimi)');
    expect(kimi?.tier).toBe('ai_unicorn');

    const huawei = matchChinaCompany('华为终端');
    expect(huawei?.canonicalName).toBe('华为');
    expect(huawei?.codingFormat).toBe('acm');

    const tiny = matchChinaCompany('石家庄三人极客小作坊');
    expect(tiny).toBeNull();

    const tinyResolved = resolveCompanyOrSmallStartup('石家庄三人极客小作坊');
    expect(tinyResolved.isKnownCompany).toBe(false);
    expect(tinyResolved.interviewStyle).toBe('pragmatic');
  });

  it('动态外链生成器：按企业体量与岗位赛道精准推荐力扣 Hot 100 / CodeTop / 牛客 ACM / 小林 coding', () => {
    const bd = resolveCompanyOrSmallStartup('字节跳动');
    const aiTrack = detectRoleTrack('大模型 Agent 工程师', 'LangGraph RAG SSE');
    const bdAlgo = buildExternalAlgoLinks(bd, aiTrack);
    expect(bdAlgo.some((l) => l.url.includes('codetop.cc'))).toBe(true);
    expect(bdAlgo.some((l) => l.url.includes('top-100-liked'))).toBe(true);

    const bdBagu = buildExternalBaguLinks(bd, aiTrack, '大模型 Agent 工程师');
    expect(bdBagu.some((l) => l.url.includes('nowcoder.com'))).toBe(true);
    expect(bdBagu.some((l) => l.url.includes('xiaolincoding.com'))).toBe(true);

    const xm = resolveCompanyOrSmallStartup('小米');
    const androidTrack = detectRoleTrack('Android 客户端开发工程师', 'Kotlin Handler WebView');
    expect(androidTrack.id).toBe('android-mobile');
    expect(androidTrack.coreCardIds).toContain('android-handler-looper');
    const xmAlgo = buildExternalAlgoLinks(xm, androidTrack);
    expect(xmAlgo.some((l) => l.url.includes('ac.nowcoder.com/acm/contest/5657'))).toBe(true);

    // 36 张知识卡完整性（含新增 Android 端侧与实习未转正卡）
    expect(KNOWLEDGE_CARDS.length).toBeGreaterThanOrEqual(36);
    expect(KNOWLEDGE_CARDS.some((c) => c.id === 'internship-jump-story')).toBe(true);
    expect(KNOWLEDGE_CARDS.some((c) => c.id === 'android-binder-ipc')).toBe(true);
  });

  it('面经时效与真实度四重清洗引擎：彻底拦截 2019 旧帖、搬运旧年份、引流集锦与竞品串台帖', () => {
    const nowMs = Date.parse('2026-12-23T08:00:00Z');
    const sec = (iso: string) => Math.floor(Date.parse(iso) / 1000);
    const bd = resolveCompanyOrSmallStartup('字节跳动');
    const aiTrack = detectRoleTrack('大模型 Agent 开发实习生', 'RAG MCP Tool Calling');

    const rawMock: RawJuejinArticleItem[] = [
      // 1. 2019 年老古董 -> 必须拦截
      {
        articleId: 'old-2019',
        title: '字节跳动、腾讯后台开发面经分享(2019.5)',
        brief: '1. 字节跳动头条技术面共三面',
        ctimeSec: sec('2019-06-05T00:00:00Z'),
        views: 24470,
        diggs: 253,
        author: 'old',
      },
      // 2. 2026 年搬运的 2021 旧年份标题 -> 必须拦截
      {
        articleId: 'repost-2021',
        title: '2021字节跳动AI面经完整版',
        brief: '一面二面三面',
        ctimeSec: sec('2026-10-01T00:00:00Z'),
        views: 500,
        diggs: 2,
        author: 'bot',
      },
      // 3. 100篇集锦/扫码引流广告 -> 必须拦截
      {
        articleId: 'spam-100',
        title: '纯干货！字节跳动 100 篇精选面经集锦（建议收藏分享）',
        brief: '扫码领资料加微信获取字节内推码',
        ctimeSec: sec('2026-11-10T00:00:00Z'),
        views: 11367,
        diggs: 26,
        author: 'ad',
      },
      // 4. 竞品公司串台（搜字节却标题主打拼多多）-> 必须拦截
      {
        articleId: 'rival-pdd',
        title: '拼多多AI Agent面经分享（纯干货）',
        brief: '最近去面了拼多多和字节的AI Agent岗位',
        ctimeSec: sec('2026-11-15T00:00:00Z'),
        views: 138,
        diggs: 1,
        author: 'other',
      },
      // 5. 真正高质量 2026 字节 AI Agent 一手真题 -> 必须保留且标对日期与类型
      {
        articleId: 'fresh-2026-agent',
        title: '分享一道字节AI硬核真题：Agent调了三个工具就死循环了，异常处理在哪写的？',
        brief: '字节跳动AI Agent一面复盘：面试官连续追问工具调用死循环与MCP超时兜底',
        ctimeSec: sec('2026-11-20T00:00:00Z'),
        views: 890,
        diggs: 18,
        author: 'real_dev',
      },
      // 6. 2026-11 字节近期面经周度整理 -> 保留但诚实标为「近期面经整理」
      {
        articleId: 'fresh-2026-weekly',
        title: '字节面经收集-26.11.23-11.29',
        brief: '收录本周字节跳动秋招与实习面试真题汇总',
        ctimeSec: sec('2026-11-29T00:00:00Z'),
        views: 200,
        diggs: 3,
        author: 'collector',
      },
    ];

    const res = evaluateAndFilterInterviewPosts(rawMock, {
      companyProfile: bd,
      track: aiTrack,
      nowMs,
    });

    expect(res.maxAgeMonths).toBe(12);
    expect(res.filteredOutCount).toBe(4);
    expect(res.posts.length).toBe(2);
    expect(res.posts[0].publishedAt).toBe('2026-11-20');
    expect(res.posts[0].freshnessLevel).toBe('fresh_3m');
    expect(res.posts[0].postTypeLabel).toBe('一手面经复盘');
    expect(res.posts[1].postTypeLabel).toBe('近期面经整理');
  });

  it('OfferPilot 3.0：42 张知识卡（12+ Android 2026 核心卡）、动态刷题打卡清单与 AGENTS.md 工作区规则完整可用', () => {
    // 1. Android 2026 深度扩展验证（>= 42 张知识卡）
    expect(KNOWLEDGE_CARDS.length).toBeGreaterThanOrEqual(42);
    const androidNewIds = [
      'android-view-dispatch',
      'android-recyclerview-cache',
      'android-launch-mode',
      'android-cold-start',
      'android-compose-recompose',
      'android-gradle-crossplatform',
    ];
    for (const id of androidNewIds) {
      expect(KNOWLEDGE_CARDS.some((c) => c.id === id)).toBe(true);
    }

    const androidTrack = detectRoleTrack('Android 客户端开发工程师', 'Kotlin Jetpack Compose');
    expect(androidTrack.coreCardIds).toContain('android-view-dispatch');
    expect(androidTrack.coreCardIds).toContain('android-cold-start');
    expect(androidTrack.coreCardIds).toContain('android-compose-recompose');

    // 2. 动态力扣 / 牛客刷题打卡清单验证（全量真题 URL 合法且按公司差异化排序）
    expect(CURATED_ALGO_PROBLEMS.length).toBeGreaterThanOrEqual(36);
    for (const p of CURATED_ALGO_PROBLEMS) {
      expect(p.url.startsWith('https://')).toBe(true);
      expect(p.whyAsk.length).toBeGreaterThan(10);
      expect(p.keyPattern.length).toBeGreaterThan(5);
    }

    const bdProfile = resolveCompanyOrSmallStartup('字节跳动');
    const aiTrack = detectRoleTrack('大模型 Agent 实习生', 'RAG Tool Calling');
    const bdList = buildDynamicAlgoChecklist(bdProfile, aiTrack);
    expect(bdList.problems.length).toBe(20);
    expect(bdList.problems.some((p) => p.id === 'lc-146')).toBe(true);
    expect(bdList.problems.some((p) => p.id === 'lc-207')).toBe(true);

    const hwProfile = resolveCompanyOrSmallStartup('华为');
    const hwList = buildDynamicAlgoChecklist(hwProfile, androidTrack);
    expect(hwList.problems.some((p) => p.id === 'nc-acm-io')).toBe(true);
    expect(hwList.problems.some((p) => p.id === 'nc-hj1')).toBe(true);

    const startupList = buildDynamicAlgoChecklist(null, null);
    expect(startupList.problems.length).toBe(14);
    expect(startupList.problems.every((p) => p.difficulty !== '困难')).toBe(true);

    // 3. /learn 持久化规则 AGENTS.md 存在且体量规范 (< 24 KB)
    const agentsPath = path.resolve(process.cwd(), 'AGENTS.md');
    expect(fs.existsSync(agentsPath)).toBe(true);
    const stat = fs.statSync(agentsPath);
    expect(stat.size).toBeGreaterThan(500);
    expect(stat.size).toBeLessThan(24 * 1024);
  });

  it('OfferPilot 4.0：JD 红绿改动 Diff、左右对照复盘 HTML 导出与第 6 步面试反哺回写引擎完整可用', () => {
    const master = STRUCTURED_PRESETS[0].resume;
    const variant = JSON.parse(JSON.stringify(master));
    variant.experiences[0].bullets[0] = '针对高并发流式输出场景，落地 SSE 打字机推送与断连自动中止扣费机制';
    const diff = computeResumeBulletDiffs(master, variant);
    expect(diff.changedBullets.length).toBe(1);
    expect(diff.changedBullets[0].after).toContain('SSE 打字机');

    const mockReport: InterviewReviewReport = {
      id: 'rev-test-1',
      sourceType: 'transcript',
      company: 'Momenta',
      role: 'AI Agent 实习生',
      roundLabel: '业务一面',
      analyzedAt: '2026-12-23T16:00:00Z',
      overallVerdict: '整体踏实，需加强数据脱敏边界表述。',
      goodCount: 1,
      improveCount: 1,
      criticalCount: 0,
      topStrengths: ['真实跑通流程'],
      topIssues: ['缺少权限拦截具体步骤'],
      nextRoundPriorities: ['补齐权限校验口径'],
      questionReviews: [
        {
          id: 'Q01',
          topic: '敏感数据脱敏与防越权',
          interviewerIntent: '考察企业级 AI 应用保密意识',
          rating: 'improve',
          originalAnswer: '我只在提示词里写了不许胡说，没做代码拦截。',
          highlightedPhrases: [
            { phrase: '没做代码拦截', reason: '纯靠 Prompt 不可控，必须加代码层字段脱敏', severity: 'critical' },
          ],
          whatsGood: ['回答诚实不编造'],
          whatsWrong: ['缺少前置脱敏和角色鉴权机制'],
          improvedScript: '第一，所有敏感字段在进入大模型前先做规则脱敏；第二，查知识库前按用户角色过滤可见文档范围。',
          whatChanged: ['把模糊口述改成了清晰的两层防线'],
        },
      ],
      writebackSuggestions: [
        {
          id: 'wb-1',
          sourceQuestionId: 'Q01',
          section: master.experiences[0].title,
          expId: master.experiences[0].id,
          bulletIndex: 0,
          changeType: 'calibrate',
          changeLabel: '口径校准',
          reason: '对齐面试中真实可验证的边界兜底表述',
          beforeText: master.experiences[0].bullets[0],
          afterText: '实现基于角色隔离的政策知识库问答流程，并对敏感字段增加前置脱敏拦截与异常兜底。',
        },
      ],
    };

    const html = buildDebriefHtmlReport(mockReport);
    expect(html).toContain('<!doctype html>');
    expect(html).toContain('#F7F6F1');
    expect(html).toContain('#0F3D2E');
    expect(html).toContain('<mark class="hl-crit"');
    expect(html).toContain('没做代码拦截');

    const wb = applyWritebackSuggestions(master, mockReport.writebackSuggestions, ['wb-1']);
    expect(wb.appliedCount).toBe(1);
    expect(wb.updatedResume.experiences[0].bullets[0]).toContain('前置脱敏拦截');
  });
});
