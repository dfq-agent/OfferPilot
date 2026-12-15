import { describe, expect, it } from 'vitest';
import { CODING_PROBLEMS } from '@/data/problems';
import { parseGitHubRepoUrl } from '@/lib/mcp/github-mcp';
import { extractJsonString } from '@/lib/llm';
import { checkIpRateLimit } from '@/lib/rate-limit';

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
