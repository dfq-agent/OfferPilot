import zlib from 'node:zlib';
import { describe, expect, it } from 'vitest';
import { extractTextFromDocxBuffer } from '@/lib/docx-parser';
import {
  buildStarterCodeForLanguage,
  inferDefaultCodingLanguage,
} from '@/lib/coding-languages';
import { detectTrackHeuristic } from '@/lib/agents/interview-graph';
import { isGuestEmail, LEGACY_SHARED_DEMO_EMAIL } from '@/lib/auth';
import { CODING_PROBLEMS } from '@/data/problems';

/** 构造一个标准 Deflate 压缩的最小可用 .docx ZIP Buffer 用于测试 */
function buildMiniDocxZip(entries: Array<{ name: string; content: string }>): Buffer {
  const localParts: Buffer[] = [];
  const centralParts: Buffer[] = [];
  let offset = 0;

  for (const item of entries) {
    const nameBuf = Buffer.from(item.name, 'utf8');
    const rawBuf = Buffer.from(item.content, 'utf8');
    const compressed = zlib.deflateRawSync(rawBuf);

    // Local file header (30 bytes + name)
    const lh = Buffer.alloc(30);
    lh.writeUInt32LE(0x04034b50, 0);
    lh.writeUInt16LE(20, 4);
    lh.writeUInt16LE(0, 6);
    lh.writeUInt16LE(8, 8); // deflate
    lh.writeUInt32LE(compressed.length, 18);
    lh.writeUInt32LE(rawBuf.length, 22);
    lh.writeUInt16LE(nameBuf.length, 26);
    lh.writeUInt16LE(0, 28);

    localParts.push(lh, nameBuf, compressed);

    // Central directory header (46 bytes + name)
    const ch = Buffer.alloc(46);
    ch.writeUInt32LE(0x02014b50, 0);
    ch.writeUInt16LE(20, 4);
    ch.writeUInt16LE(20, 6);
    ch.writeUInt16LE(0, 8);
    ch.writeUInt16LE(8, 10); // deflate
    ch.writeUInt32LE(compressed.length, 20);
    ch.writeUInt32LE(rawBuf.length, 24);
    ch.writeUInt16LE(nameBuf.length, 28);
    ch.writeUInt16LE(0, 30);
    ch.writeUInt16LE(0, 32);
    ch.writeUInt32LE(offset, 42);

    centralParts.push(ch, nameBuf);
    offset += lh.length + nameBuf.length + compressed.length;
  }

  const cdBuf = Buffer.concat(centralParts);
  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50, 0);
  eocd.writeUInt16LE(entries.length, 8);
  eocd.writeUInt16LE(entries.length, 10);
  eocd.writeUInt32LE(cdBuf.length, 12);
  eocd.writeUInt32LE(offset, 16);

  return Buffer.concat([...localParts, cdBuf, eocd]);
}

describe('Production Readiness for CS Classmates', () => {
  it('extracts Chinese and English paragraphs cleanly from compressed .docx files', () => {
    const docXml = `<?xml version="1.0" encoding="UTF-8"?>
      <w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
        <w:body>
          <w:p><w:r><w:t>林同学 | 软件工程 本科</w:t></w:r></w:p>
          <w:p><w:r><w:t>项目经历</w:t></w:r></w:p>
          <w:p><w:r><w:t>使用 Java &amp; Android 开发跨端对战平台，响应耗时 &lt; 100ms</w:t></w:r></w:p>
        </w:body>
      </w:document>`;

    const zipBuf = buildMiniDocxZip([{ name: 'word/document.xml', content: docXml }]);
    const extracted = extractTextFromDocxBuffer(zipBuf);

    expect(extracted).toContain('林同学 | 软件工程 本科');
    expect(extracted).toContain('项目经历');
    expect(extracted).toContain('Java & Android');
    expect(extracted).toContain('< 100ms');
  });

  it('routes every major CS track to its accurate market JD & coding language', () => {
    expect(detectTrackHeuristic('Android Kotlin Activity WebView').track).toContain('Android');
    expect(detectTrackHeuristic('Spring Boot MyBatis JVM MySQL').track).toContain('Java');
    expect(detectTrackHeuristic('C++17 epoll Linux GDB').track).toContain('C++');
    expect(detectTrackHeuristic('Golang Gin gRPC').track).toContain('Go');
    expect(detectTrackHeuristic('PyTorch Pandas FastAPI 机器学习').track).toContain('Python');
    expect(detectTrackHeuristic('Pytest Playwright JMeter 测试开发').track).toContain('测试开发');

    expect(inferDefaultCodingLanguage('Android 客户端开发实习生')).toBe('java');
    expect(inferDefaultCodingLanguage('Java 后端开发工程师')).toBe('java');
    expect(inferDefaultCodingLanguage('C++ 后台系统开发')).toBe('cpp');
    expect(inferDefaultCodingLanguage('Go 后端开发工程师')).toBe('go');
    expect(inferDefaultCodingLanguage('Python AI 算法实习生')).toBe('python');
    expect(inferDefaultCodingLanguage('AI 全栈 / 前端开发')).toBe('javascript');
  });

  it('builds starter templates cleanly for all 5 supported languages', () => {
    const lru = CODING_PROBLEMS.find((p) => p.slug === 'lru-cache')!;
    expect(buildStarterCodeForLanguage(lru, 'java')).toContain('class LRUCache');
    expect(buildStarterCodeForLanguage(lru, 'python')).toContain('class LRUCache');
    expect(buildStarterCodeForLanguage(lru, 'cpp')).toContain('class LRUCache');
    expect(buildStarterCodeForLanguage(lru, 'go')).toContain('type LRUCache struct');
    expect(buildStarterCodeForLanguage(lru, 'javascript')).toBe(lru.starterCode);
  });

  it('identifies isolated guest emails and legacy shared demo email accurately', () => {
    expect(isGuestEmail('guest_a1b2c3d4e5f6@guest.offerpilot.local')).toBe(true);
    expect(isGuestEmail('student@qq.com')).toBe(false);
    expect(LEGACY_SHARED_DEMO_EMAIL).toBe('demo@offerpilot.dev');
  });
});
