import { describe, expect, it } from 'vitest';
import {
  buildResumeFromCalibratedBlocks,
  detectLooseSectionHeading,
  extractImportBlocks,
} from '@/lib/resume-import';
import { cleanResumeBloat, STRUCTURED_PRESETS } from '@/lib/resume-schema';

describe('resume-import: messy PDF fragment cleaning & manual block calibration', () => {
  it('detects decorated and bilingual section headings', () => {
    expect(detectLooseSectionHeading('▎ 教育经历 Education')).toBe('education');
    expect(detectLooseSectionHeading('★ 专业技能：')).toBe('skills');
    expect(detectLooseSectionHeading('【实习经历】')).toBe('internship');
    expect(detectLooseSectionHeading('项目与开源经历')).toBe('project');
  });

  it('prevents stray email, colon-prefixed tech stacks and slash fragments from polluting projects', () => {
    const messyPdfText = [
      '林同学',
      'candidate.demo@example.com',
      '13800138000',
      '某理工大学 软件工程 本科 2023.09 - 2027.06',
      ': Jetpack Compose, Retrofit, Room, Hilt, Coil, WorkManager',
      '某科技公司 Android 研发实习生 2025.07 - 2026.06',
      '- 负责车载多屏交互模块开发，适配多款硬件机型',
      '/ MS1 / MS10 / MX1',
      '- 优化列表滑动丢帧与冷启动耗时，使用 Perfetto 定位主线程耗时点',
    ].join('\n');

    const blocks = extractImportBlocks(messyPdfText);

    // 邮箱行必须归到 profile，绝不能落进 project
    const emailBlock = blocks.find((b) => b.text.includes('candidate.demo@example.com'));
    expect(emailBlock?.section).toBe('profile');

    // 冒号开头的框架列表必须归到 skills
    const skillBlock = blocks.find((b) => b.text.includes('Jetpack Compose'));
    expect(skillBlock?.section).toBe('skills');
    expect(skillBlock?.text.startsWith(':')).toBe(false);

    // "/ MS1 / MS10 / MX1" 应被自动拼接回上一条描述，不再作为孤立碎片
    const orphanSlash = blocks.find((b) => b.text.trim() === '/ MS1 / MS10 / MX1');
    expect(orphanSlash).toBeUndefined();
    const stitchedExp = blocks.find((b) => b.text.includes('MS10'));
    expect(stitchedExp?.text).toContain('适配多款硬件机型');

    const resume = buildResumeFromCalibratedBlocks(blocks);
    expect(resume.profile.email).toBe('candidate.demo@example.com');
    expect(resume.education.length).toBeGreaterThanOrEqual(1);
    expect(resume.skills.length).toBeGreaterThanOrEqual(1);
    expect(
      resume.experiences.some((e) =>
        e.bullets.some((b) => b.includes('candidate.demo@example.com'))
      )
    ).toBe(false);
  });

  it('respects manual user reassignment and ignored blocks', () => {
    const blocks = [
      { id: 'b1', text: '张同学 | AI Agent 实习生 | 13900001111', section: 'profile' as const },
      { id: 'b2', text: '页眉装饰水印 1/1', section: 'ignore' as const },
      { id: 'b3', text: 'Python / FastAPI / LangGraph / RAG / MCP', section: 'skills' as const },
      { id: 'b4', text: '智能工单助手 2026.03 - 至今', section: 'project' as const },
      { id: 'b5', text: '实现工单分类与检索问答，降低人工分派耗时', section: 'project' as const },
    ];

    const resume = buildResumeFromCalibratedBlocks(blocks);
    expect(resume.profile.name).toBe('张同学');
    expect(resume.skills.some((s) => s.items.includes('LangGraph'))).toBe(true);
    expect(resume.experiences.length).toBe(1);
    expect(JSON.stringify(resume)).not.toContain('页眉装饰水印');
  });

  it('strips verbose project background, placeholder metrics and duplicate profile lines', () => {
    const dirty = JSON.parse(JSON.stringify(STRUCTURED_PRESETS[0].resume));
    dirty.experiences[0].summary = '冗长的项目背景描述';
    dirty.experiences[0].bullets.unshift(
      '项目背景：针对计算机应届生简历空泛，通用大模型聊天框无法读取完整项目源码等痛点。',
      'OfferPilot 项目；并围绕核心瓶颈完成了异常边界兜底，关键链路响应延迟控制在 [待实测：如 120ms] 以内。'
    );
    dirty.other = [
      `${dirty.profile.name} 求职意向：AI 全栈开发 意向城市：上海/杭州 手机：${dirty.profile.phone} 邮箱：${dirty.profile.email}`,
      '英语水平：CET-4（已通过）',
    ];

    const { cleaned, removedCount } = cleanResumeBloat(dirty);
    expect(removedCount).toBeGreaterThanOrEqual(4);
    expect(cleaned.experiences[0].summary).toBe('');
    expect(cleaned.experiences[0].bullets.some((b) => b.startsWith('项目背景：'))).toBe(false);
    expect(JSON.stringify(cleaned)).not.toContain('[待实测');
    expect(cleaned.other).toHaveLength(0);
  });

  it('stitches standalone LaTeX bullet headings with following body paragraphs', () => {
    const latexStyleText = [
      '陈同学',
      '(+86) 138-0013-8000 · demo.user@example.com',
      'CSDN 主页: https://blog.csdn.net/demo_user',
      '教育背景',
      '某大学 软件工程 (本科) 2023.09 – 2027.06',
      '实习经历',
      '某科技公司 Android 开发工程师',
      '• 模块化分层架构：',
      '以 common 为共享框架，各产品线独立成模块，新增机型不改主流程。',
      '• 后端配置驱动测试：',
      '测试项由云端配置驱动，支持多协议扩展。',
    ].join('\n');

    const blocks = extractImportBlocks(latexStyleText);
    const contactBlock = blocks.find((b) => b.text.includes('blog.csdn.net'));
    expect(contactBlock?.section).toBe('profile');

    const stitchedBullet = blocks.find((b) => b.text.includes('模块化分层架构'));
    expect(stitchedBullet?.section).toBe('internship');
    expect(stitchedBullet?.text).toContain('新增机型不改主流程');
  });
});
