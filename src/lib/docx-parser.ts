import zlib from 'node:zlib';

const EOCD_SIG = 0x06054b50;
const CD_FILE_HEADER_SIG = 0x02014b50;
const LOCAL_FILE_HEADER_SIG = 0x04034b50;

interface ZipEntryMeta {
  fileName: string;
  compressionMethod: number;
  compressedSize: number;
  localHeaderOffset: number;
}

function findEocdOffset(buf: Buffer): number {
  const minOffset = Math.max(0, buf.length - 65557);
  for (let i = buf.length - 22; i >= minOffset; i--) {
    if (buf.readUInt32LE(i) === EOCD_SIG) {
      return i;
    }
  }
  return -1;
}

function readZipCentralDirectory(buf: Buffer): ZipEntryMeta[] {
  const eocdOffset = findEocdOffset(buf);
  if (eocdOffset === -1) {
    throw new Error('无效的 .docx 文件（未找到压缩目录结构）');
  }

  const totalEntries = buf.readUInt16LE(eocdOffset + 10);
  const cdSize = buf.readUInt32LE(eocdOffset + 12);
  const cdOffset = buf.readUInt32LE(eocdOffset + 16);

  if (cdOffset + cdSize > buf.length) {
    throw new Error('无效的 .docx 文件（压缩目录损坏）');
  }

  const entries: ZipEntryMeta[] = [];
  let cursor = cdOffset;
  const cdEnd = cdOffset + cdSize;

  for (let idx = 0; idx < totalEntries && cursor + 46 <= cdEnd; idx++) {
    if (buf.readUInt32LE(cursor) !== CD_FILE_HEADER_SIG) break;
    const compressionMethod = buf.readUInt16LE(cursor + 10);
    const compressedSize = buf.readUInt32LE(cursor + 20);
    const nameLen = buf.readUInt16LE(cursor + 28);
    const extraLen = buf.readUInt16LE(cursor + 30);
    const commentLen = buf.readUInt16LE(cursor + 32);
    const localHeaderOffset = buf.readUInt32LE(cursor + 42);

    const fileName = buf.subarray(cursor + 46, cursor + 46 + nameLen).toString('utf8');
    entries.push({
      fileName,
      compressionMethod,
      compressedSize,
      localHeaderOffset,
    });

    cursor += 46 + nameLen + extraLen + commentLen;
  }

  return entries;
}

function extractZipEntryText(buf: Buffer, entry: ZipEntryMeta): string {
  const lh = entry.localHeaderOffset;
  if (lh + 30 > buf.length || buf.readUInt32LE(lh) !== LOCAL_FILE_HEADER_SIG) {
    throw new Error(`无法读取压缩条目：${entry.fileName}`);
  }
  const nameLen = buf.readUInt16LE(lh + 26);
  const extraLen = buf.readUInt16LE(lh + 28);
  const dataStart = lh + 30 + nameLen + extraLen;
  const dataEnd = dataStart + entry.compressedSize;
  if (dataEnd > buf.length) {
    throw new Error(`压缩条目越界：${entry.fileName}`);
  }

  const slice = buf.subarray(dataStart, dataEnd);
  if (entry.compressionMethod === 0) {
    return slice.toString('utf8');
  }
  if (entry.compressionMethod === 8) {
    return zlib.inflateRawSync(slice).toString('utf8');
  }
  throw new Error(`暂不支持该 .docx 压缩方式（method=${entry.compressionMethod}）`);
}

function decodeXmlEntities(text: string): string {
  return text
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&#x([0-9a-fA-F]+);/g, (_, hex) => {
      const code = parseInt(hex, 16);
      return Number.isFinite(code) ? String.fromCodePoint(code) : '';
    })
    .replace(/&#(\d+);/g, (_, dec) => {
      const code = parseInt(dec, 10);
      return Number.isFinite(code) ? String.fromCodePoint(code) : '';
    });
}

function xmlToPlainLines(xml: string): string[] {
  const lines: string[] = [];
  const paragraphs = xml.match(/<w:p\b[^>]*>[\s\S]*?<\/w:p>/g) || [];

  for (const para of paragraphs) {
    const withMarkers = para
      .replace(/<w:tab\b[^>]*\/>/g, '  ')
      .replace(/<w:br\b[^>]*\/>/g, '\n')
      .replace(/<w:cr\b[^>]*\/>/g, '\n');

    const textParts: string[] = [];
    const tokenRe = /<w:t\b[^>]*>([\s\S]*?)<\/w:t>|(\n)/g;
    let m: RegExpExecArray | null;
    while ((m = tokenRe.exec(withMarkers)) !== null) {
      if (m[2]) {
        textParts.push('\n');
      } else if (m[1] !== undefined) {
        textParts.push(decodeXmlEntities(m[1]));
      }
    }

    const joined = textParts
      .join('')
      .split('\n')
      .map((s) => s.replace(/[ \t]+/g, ' ').trim())
      .filter(Boolean);

    lines.push(...joined);
  }

  return lines;
}

/**
 * 零依赖解析 Word (.docx) 简历文件，支持微软 Word / WPS 生成的常规与表格排版简历
 */
export function extractTextFromDocxBuffer(input: Buffer | Uint8Array): string {
  const buf = Buffer.isBuffer(input) ? input : Buffer.from(input);
  const entries = readZipCentralDirectory(buf);

  const docEntry = entries.find((e) => e.fileName === 'word/document.xml');
  if (!docEntry) {
    throw new Error('该 .docx 文件缺少正文内容（word/document.xml）');
  }

  const headerEntries = entries
    .filter((e) => /^word\/header\d+\.xml$/i.test(e.fileName))
    .sort((a, b) => a.fileName.localeCompare(b.fileName));

  const allLines: string[] = [];
  for (const hdr of headerEntries) {
    try {
      allLines.push(...xmlToPlainLines(extractZipEntryText(buf, hdr)));
    } catch {
      // 忽略异常页眉
    }
  }

  const docXml = extractZipEntryText(buf, docEntry);
  allLines.push(...xmlToPlainLines(docXml));

  // 合并连续重复空行并整理常见分节标题间距
  return allLines
    .join('\n')
    .replace(
      /\n(教育背景|教育经历|专业技能|技术能力|核心课程|项目经历|核心项目经历|实习经历|工作经历|开源经历|校园经历|获奖情况|荣誉奖项|自我评价|个人总结)/g,
      '\n\n$1'
    )
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}
