import { describe, expect, it } from 'vitest';
import { CODING_PROBLEMS } from '@/data/problems';
import { parseGitHubRepoUrl } from '@/lib/mcp/github-mcp';
import { extractJsonString } from '@/lib/llm';
import { checkIpRateLimit } from '@/lib/rate-limit';
import {
  applyAcceptedSuggestions,
  estimateUpgradedScore,
  extractPlaceholders,
} from '@/lib/resume-merge';

describe('OfferPilot Core Utilities', () => {
  it('parses public GitHub repository URLs accurately', () => {
    expect(parseGitHubRepoUrl('https://github.com/vercel/next.js')).toEqual({
      owner: 'vercel',
      repo: 'next.js',
    });
    expect(parseGitHubRepoUrl('https://github.com/foo/bar.git/')).toEqual({
      owner: 'foo',
      repo: 'bar',
    });
    expect(parseGitHubRepoUrl('not-a-github-url')).toBeNull();
  });

  it('extracts JSON cleanly from fenced markdown blocks', () => {
    const raw = '这里是你要求的结果：\n```json\n{"overallScore": 85, "ok": true}\n```';
    expect(JSON.parse(extractJsonString(raw))).toEqual({ overallScore: 85, ok: true });
  });

  it('enforces sliding-window IP rate limit', () => {
    const ip = `test-ip-${Date.now()}`;
    expect(checkIpRateLimit(ip, 2, 10_000).allowed).toBe(true);
    expect(checkIpRateLimit(ip, 2, 10_000).allowed).toBe(true);
    expect(checkIpRateLimit(ip, 2, 10_000).allowed).toBe(false);
  });

  it('merges accepted resume suggestions even across PDF line breaks and quote styles', () => {
    const raw =
      '【项目经历】\n实现了“秒杀防超卖”\n和热门商品缓存优化，系统运行正常。\n另有课程设计项目。';
    const res = applyAcceptedSuggestions(raw, [
      {
        id: 's1',
        section: '项目经历',
        originalText: '实现了「秒杀防超卖」 和热门商品缓存优化，系统运行正常。',
        improvedText: '基于 Redis Lua 原子扣减实现秒杀防超卖，压测 QPS 达 [待实测：如 1200] 且零超卖。',
        accepted: true,
      },
      {
        id: 's2',
        section: '未采纳项',
        originalText: '另有课程设计项目。',
        improvedText: '不应该被替换',
        accepted: false,
      },
      {
        id: 's3',
        section: '找不到的段',
        originalText: '这段完全不在原简历里出现过的文字内容',
        improvedText: '改写版',
        accepted: true,
      },
    ]);
    expect(res.appliedCount).toBe(1);
    expect(res.unappliedSections).toEqual(['找不到的段']);
    expect(res.mergedText).toContain('Redis Lua 原子扣减');
    expect(res.mergedText).toContain('另有课程设计项目。');
  });

  it('extracts unique placeholders and estimates upgraded score safely', () => {
    const text =
      '手机：[请填写手机号]，邮箱：[请填写邮箱]，延迟 [待实测：P95]，重复：[请填写手机号]';
    expect(extractPlaceholders(text)).toEqual([
      '[请填写手机号]',
      '[请填写邮箱]',
      '[待实测：P95]',
    ]);
    expect(
      estimateUpgradedScore(74, [
        { accepted: true, expectedScoreGain: '+5 分' },
        { accepted: true, expectedScoreGain: '+4 分' },
        { accepted: false, expectedScoreGain: '+6 分' },
      ])
    ).toBe(83);
    expect(
      estimateUpgradedScore(95, [{ accepted: true, expectedScoreGain: '+10 分' }])
    ).toBe(98);
  });
});

describe('15 Seeded Coding Problems Reference Solutions', () => {
  for (const problem of CODING_PROBLEMS) {
    it(`passes all public & hidden tests for [${problem.slug}] ${problem.title}`, async () => {
      const allTests = [...problem.publicTests, ...problem.hiddenTests];
      for (const tc of allTests) {
        let actual: unknown;
        if (tc.customExpression) {
          const runner = new Function(
            `${problem.referenceSolution}\nreturn (${tc.customExpression});`
          );
          actual = await runner();
        } else {
          const factory = new Function(
            `${problem.referenceSolution}\nreturn ${problem.functionName};`
          );
          const fn = factory();
          const clonedArgs = JSON.parse(JSON.stringify(tc.args));
          actual = await fn(...clonedArgs);
        }
        expect(actual).toEqual(tc.expected);
      }
    });
  }
});
