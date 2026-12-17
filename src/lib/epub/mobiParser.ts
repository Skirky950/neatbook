import type { BookMetadata, CoverImage } from './types';

export interface RawMobiExtract {
  metadata: Partial<BookMetadata>;
  /** Either multiple spine HTML documents (KF8 / explicit pagebreak sections) or one full HTML flow */
  htmlSections: Array<{ title?: string; html: string }>;
  warnings: string[];
}

function arrayBufferToBase64(bytes: Uint8Array): string {
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const chunk = bytes.subarray(i, i + chunkSize);
    binary += String.fromCharCode(...chunk);
  }
  return btoa(binary);
}

function detectImageMime(bytes: Uint8Array): string | null {
  if (bytes.length < 12) return null;
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return 'image/jpeg';
  if (bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47) {
    return 'image/png';
  }
  if (bytes[0] === 0x47 && bytes[1] === 0x49 && bytes[2] === 0x46) return 'image/gif';
  if (
    bytes[0] === 0x52 &&
    bytes[1] === 0x49 &&
    bytes[2] === 0x46 &&
    bytes[3] === 0x46 &&
    bytes[8] === 0x57 &&
    bytes[9] === 0x45 &&
    bytes[10] === 0x42 &&
    bytes[11] === 0x50
  ) {
    return 'image/webp';
  }
  return null;
}

function readAscii(bytes: Uint8Array, start: number, len: number): string {
  const end = Math.min(bytes.length, start + len);
  let out = '';
  for (let i = start; i < end; i += 1) {
    const c = bytes[i];
    if (c === 0) break;
    out += String.fromCharCode(c);
  }
  return out;
}

// Explicit Windows-1252 mapping for bytes 0x80..0x9F (guarantees proper Unicode
// curly quotes/apostrophes/dashes regardless of runtime TextDecoder/ICU support)
const CP1252_HIGH: Record<number, string> = {
  0x80: '€', 0x82: '‚', 0x83: 'ƒ', 0x84: '„', 0x85: '…', 0x86: '†', 0x87: '‡',
  0x88: 'ˆ', 0x89: '‰', 0x8a: 'Š', 0x8b: '‹', 0x8c: 'Œ', 0x8e: 'Ž',
  0x91: '‘', 0x92: '’', 0x93: '“', 0x94: '”', 0x95: '•', 0x96: '–', 0x97: '—',
  0x98: '˜', 0x99: '™', 0x9a: 'š', 0x9b: '›', 0x9c: 'œ', 0x9e: 'ž', 0x9f: 'Ÿ',
};

function decodeWindows1252(bytes: Uint8Array): string {
  const chunks: string[] = [];
  const step = 0x4000;
  for (let start = 0; start < bytes.length; start += step) {
    const end = Math.min(bytes.length, start + step);
    let part = '';
    for (let i = start; i < end; i += 1) {
      const b = bytes[i];
      if (b >= 0x80 && b <= 0x9f) {
        part += CP1252_HIGH[b] ?? '';
      } else {
        part += String.fromCharCode(b);
      }
    }
    chunks.push(part);
  }
  return chunks.join('');
}

/**
 * Byte-level hybrid UTF-8 + Windows-1252 decoder:
 *  - Decodes every valid 1/2/3/4-byte UTF-8 sequence as UTF-8 (zero mojibake).
 *  - Decodes any lone/invalid non-UTF-8 byte via Windows-1252 (0x80..0x9F -> smart quotes/dashes,
 *    0xA0..0xFF -> Latin-1), eliminating U+FFFD replacement diamonds even in mixed-encoding files.
 */
function decodeUtf8WithCp1252Fallback(bytes: Uint8Array): string {
  const utf8Decoder = new TextDecoder('utf-8', { fatal: true });
  try {
    return utf8Decoder.decode(bytes);
  } catch {
    // Walk byte-by-byte, emitting valid UTF-8 runs and falling back to CP1252 only for invalid bytes
    const parts: string[] = [];
    const len = bytes.length;
    let i = 0;

    while (i < len) {
      const b0 = bytes[i];
      if (b0 < 0x80) {
        // Fast-path ASCII chunk
        const start = i;
        i += 1;
        while (i < len && bytes[i] < 0x80) i += 1;
        parts.push(new TextDecoder('ascii').decode(bytes.subarray(start, i)));
        continue;
      }

      // Check valid 2-byte UTF-8 (C2..DF, 80..BF)
      if (b0 >= 0xc2 && b0 <= 0xdf && i + 1 < len && (bytes[i + 1] & 0xc0) === 0x80) {
        parts.push(utf8Decoder.decode(bytes.subarray(i, i + 2)));
        i += 2;
        continue;
      }

      // Check valid 3-byte UTF-8 (E0..EF, 80..BF, 80..BF)
      if (
        b0 >= 0xe0 &&
        b0 <= 0xef &&
        i + 2 < len &&
        (bytes[i + 1] & 0xc0) === 0x80 &&
        (bytes[i + 2] & 0xc0) === 0x80
      ) {
        const b1 = bytes[i + 1];
        const valid3 =
          !(b0 === 0xe0 && b1 < 0xa0) &&
          !(b0 === 0xed && b1 >= 0xa0);
        if (valid3) {
          parts.push(utf8Decoder.decode(bytes.subarray(i, i + 3)));
          i += 3;
          continue;
        }
      }

      // Check valid 4-byte UTF-8 (F0..F4, 80..BF, 80..BF, 80..BF)
      if (
        b0 >= 0xf0 &&
        b0 <= 0xf4 &&
        i + 3 < len &&
        (bytes[i + 1] & 0xc0) === 0x80 &&
        (bytes[i + 2] & 0xc0) === 0x80 &&
        (bytes[i + 3] & 0xc0) === 0x80
      ) {
        const b1 = bytes[i + 1];
        const valid4 =
          !(b0 === 0xf0 && b1 < 0x90) &&
          !(b0 === 0xf4 && b1 >= 0x90);
        if (valid4) {
          parts.push(utf8Decoder.decode(bytes.subarray(i, i + 4)));
          i += 4;
          continue;
        }
      }

      // Invalid UTF-8 byte: decode cleanly via Windows-1252 / Latin-1
      if (b0 >= 0x80 && b0 <= 0x9f) {
        parts.push(CP1252_HIGH[b0] ?? '');
      } else {
        parts.push(String.fromCharCode(b0));
      }
      i += 1;
    }

    return parts.join('');
  }
}

function decodeText(bytes: Uint8Array, encoding: number): string {
  if (encoding === 1252) {
    return decodeWindows1252(bytes);
  }
  return decodeUtf8WithCp1252Fallback(bytes);
}

/**
 * Standard PalmDOC LZ77 decompression (compression type 2).
 */
function decompressPalmDoc(input: Uint8Array): Uint8Array {
  const out: number[] = [];
  let i = 0;

  while (i < input.length) {
    const c = input[i];
    i += 1;

    if (c === 0 || (c >= 0x09 && c <= 0x7f)) {
      out.push(c);
    } else if (c >= 0x01 && c <= 0x08) {
      for (let j = 0; j < c && i < input.length; j += 1) {
        out.push(input[i]);
        i += 1;
      }
    } else if (c >= 0x80 && c <= 0xbf) {
      if (i >= input.length) break;
      const next = input[i];
      i += 1;
      const pair = ((c << 8) | next) & 0x3fff;
      const distance = pair >> 3;
      const length = (pair & 0x07) + 3;
      if (distance === 0 || distance > out.length) continue;
      for (let j = 0; j < length; j += 1) {
        out.push(out[out.length - distance]);
      }
    } else {
      out.push(0x20);
      out.push(c ^ 0x80);
    }
  }

  return new Uint8Array(out);
}

function getVarLenFromEnd(record: Uint8Array, end: number): number {
  let value = 0;
  const start = Math.max(0, end - 4);
  for (let i = start; i < end; i += 1) {
    const byte = record[i];
    if (byte & 0x80) {
      value = 0;
    }
    value = (value << 7) | (byte & 0x7f);
  }
  return value;
}

/**
 * Strips MOBI extra trailing data entries from a text record before decompression.
 */
function stripMobiTrailingEntries(record: Uint8Array, extraFlags: number): Uint8Array {
  if (!extraFlags || record.length === 0) return record;
  let end = record.length;

  // Higher bits (1..15): big-endian backward-encoded variable-length trailing entry sizes
  for (let bit = 1; bit < 16; bit += 1) {
    if ((extraFlags & (1 << bit)) === 0) continue;
    const size = getVarLenFromEnd(record, end);
    if (size > 0 && size <= end) {
      end -= size;
    }
  }

  // Bit 0: multibyte character overlap indicator in last byte
  if ((extraFlags & 1) !== 0 && end > 0) {
    const overlap = (record[end - 1] & 0x03) + 1;
    if (overlap <= end) {
      end -= overlap;
    }
  }

  return record.subarray(0, Math.max(0, end));
}

interface ParsedExth {
  title?: string;
  authors: string[];
  publisher?: string;
  description?: string;
  language?: string;
  coverOffset?: number;
  thumbnailOffset?: number;
  kf8Boundary?: number;
}

function parseExthBlock(rec0: Uint8Array, exthStart: number, encoding: number): ParsedExth {
  const result: ParsedExth = { authors: [] };
  if (exthStart + 12 > rec0.length) return result;
  if (readAscii(rec0, exthStart, 4) !== 'EXTH') return result;

  const view = new DataView(rec0.buffer, rec0.byteOffset, rec0.byteLength);
  const count = view.getUint32(exthStart + 8, false);
  let pos = exthStart + 12;

  for (let i = 0; i < count && pos + 8 <= rec0.length; i += 1) {
    const type = view.getUint32(pos, false);
    const len = view.getUint32(pos + 4, false);
    if (len < 8 || pos + len > rec0.length) break;

    const payload = rec0.subarray(pos + 8, pos + len);
    const payloadView = new DataView(payload.buffer, payload.byteOffset, payload.byteLength);

    if (type === 100) {
      const val = decodeText(payload, encoding).trim();
      if (val) result.authors.push(val);
    } else if (type === 101) {
      result.publisher = decodeText(payload, encoding).trim();
    } else if (type === 103) {
      result.description = decodeText(payload, encoding).trim();
    } else if (type === 121 && payload.length >= 4) {
      result.kf8Boundary = payloadView.getUint32(0, false);
    } else if (type === 201 && payload.length >= 4) {
      result.coverOffset = payloadView.getUint32(0, false);
    } else if (type === 202 && payload.length >= 4) {
      result.thumbnailOffset = payloadView.getUint32(0, false);
    } else if (type === 503) {
      result.title = decodeText(payload, encoding).trim();
    } else if (type === 524 && !result.language) {
      result.language = decodeText(payload, encoding).trim();
    }

    pos += len;
  }

  return result;
}

export interface PdbMobiHeaderInfo {
  pdbName: string;
  recordOffsets: number[];
  compression: number;
  textRecordCount: number;
  encryptionType: number;
  hasMobiHeader: boolean;
  mobiVersion: number;
  encoding: number;
  fullName: string;
  firstImageIndex: number;
  extraFlags: number;
  exth: ParsedExth;
}

/**
 * Inspects PalmDB + Record 0 headers without throwing on missing EXTH or older PalmDOC files.
 */
export function inspectPdbMobiHeader(bytes: Uint8Array): PdbMobiHeaderInfo | null {
  if (bytes.byteLength < 96) return null;
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const pdbName = readAscii(bytes, 0, 32).trim();
  const numRecords = view.getUint16(76, false);
  if (numRecords === 0 || 78 + numRecords * 8 > bytes.byteLength) return null;

  const recordOffsets: number[] = [];
  for (let i = 0; i < numRecords; i += 1) {
    recordOffsets.push(view.getUint32(78 + i * 8, false));
  }

  const rec0Start = recordOffsets[0];
  const rec0End = numRecords > 1 ? recordOffsets[1] : bytes.byteLength;
  if (rec0Start >= bytes.byteLength || rec0End <= rec0Start || rec0Start + 16 > bytes.byteLength) {
    return null;
  }

  const rec0 = bytes.subarray(rec0Start, Math.min(bytes.byteLength, rec0End));
  const r0View = new DataView(rec0.buffer, rec0.byteOffset, rec0.byteLength);

  const compression = r0View.getUint16(0, false);
  const textRecordCount = r0View.getUint16(8, false);
  const encryptionType = r0View.getUint16(12, false);

  const hasMobiHeader = rec0.length >= 32 && readAscii(rec0, 16, 4) === 'MOBI';
  let mobiVersion = 0;
  let encoding = 65001;
  let fullName = pdbName;
  let firstImageIndex = 0xffffffff;
  let extraFlags = 0;
  let exth: ParsedExth = { authors: [] };

  if (hasMobiHeader) {
    const mobiHeaderLen = r0View.getUint32(20, false);
    encoding = rec0.length >= 32 ? r0View.getUint32(28, false) : 65001;
    mobiVersion = rec0.length >= 40 ? r0View.getUint32(36, false) : 6;

    if (rec0.length >= 92) {
      const nameOff = r0View.getUint32(84, false);
      const nameLen = r0View.getUint32(88, false);
      if (nameOff > 0 && nameLen > 0 && nameOff + nameLen <= rec0.length) {
        fullName = decodeText(rec0.subarray(nameOff, nameOff + nameLen), encoding).trim() || pdbName;
      }
    }

    if (rec0.length >= 112) {
      firstImageIndex = r0View.getUint32(108, false);
    }

    if (mobiHeaderLen >= 228 && rec0.length >= 244) {
      extraFlags = r0View.getUint16(242, false);
    }

    const exthFlags = rec0.length >= 132 ? r0View.getUint32(128, false) : 0;
    if ((exthFlags & 0x40) !== 0 && 16 + mobiHeaderLen < rec0.length) {
      exth = parseExthBlock(rec0, 16 + mobiHeaderLen, encoding);
    }
  }

  return {
    pdbName,
    recordOffsets,
    compression,
    textRecordCount,
    encryptionType,
    hasMobiHeader,
    mobiVersion,
    encoding,
    fullName,
    firstImageIndex,
    extraFlags,
    exth,
  };
}

function extractCoverFromPdb(
  bytes: Uint8Array,
  info: PdbMobiHeaderInfo
): CoverImage | undefined {
  if (info.firstImageIndex >= info.recordOffsets.length) return undefined;

  // Note: coverOffset === 0 is valid and very common!
  const candidateOffsets: number[] = [];
  if (info.exth.coverOffset !== undefined && info.exth.coverOffset < 0xffffffff) {
    candidateOffsets.push(info.exth.coverOffset);
  }
  if (info.exth.thumbnailOffset !== undefined && info.exth.thumbnailOffset < 0xffffffff) {
    candidateOffsets.push(info.exth.thumbnailOffset);
  }

  for (const relOffset of candidateOffsets) {
    const recIdx = info.firstImageIndex + relOffset;
    if (recIdx < 0 || recIdx >= info.recordOffsets.length) continue;
    const start = info.recordOffsets[recIdx];
    const end =
      recIdx + 1 < info.recordOffsets.length ? info.recordOffsets[recIdx + 1] : bytes.byteLength;
    if (end <= start || start >= bytes.byteLength) continue;
    const slice = bytes.subarray(start, Math.min(bytes.byteLength, end));
    const mimeType = detectImageMime(slice);
    if (!mimeType) continue;
    const ext = mimeType.includes('png') ? 'png' : mimeType.includes('webp') ? 'webp' : 'jpg';
    return {
      filename: `cover.${ext}`,
      mimeType,
      dataUrl: `data:${mimeType};base64,${arrayBufferToBase64(slice)}`,
    };
  }

  return undefined;
}

/**
 * Native MOBI6 / PalmDOC HTML extractor (supports uncompressed and PalmDOC LZ77,
 * EXTH-less files, Windows-1252 or UTF-8, coverOffset 0, and arbitrary `<body ...>` attributes).
 */
function extractNativeMobi6(bytes: Uint8Array, info: PdbMobiHeaderInfo, filename: string): RawMobiExtract {
  if (info.compression !== 1 && info.compression !== 2) {
    throw new Error(`Compression type ${info.compression} requires KF8/HUFF parser.`);
  }

  const maxRecords = Math.min(info.textRecordCount, info.recordOffsets.length - 1);
  const chunks: Uint8Array[] = [];
  let totalLen = 0;

  for (let i = 1; i <= maxRecords; i += 1) {
    const start = info.recordOffsets[i];
    const end = i + 1 < info.recordOffsets.length ? info.recordOffsets[i + 1] : bytes.byteLength;
    if (end <= start || start >= bytes.byteLength) continue;

    const rawRec = bytes.subarray(start, Math.min(bytes.byteLength, end));
    const trimmed = stripMobiTrailingEntries(rawRec, info.extraFlags);
    const decoded = info.compression === 2 ? decompressPalmDoc(trimmed) : trimmed;
    chunks.push(decoded);
    totalLen += decoded.length;
  }

  const merged = new Uint8Array(totalLen);
  let cursor = 0;
  for (const chunk of chunks) {
    merged.set(chunk, cursor);
    cursor += chunk.length;
  }

  const fullText = decodeText(merged, info.encoding);
  const bodyOpenMatch = fullText.match(/<body\b[^>]*>/i);
  const bodyCloseIdx = fullText.search(/<\/body\s*>/i);

  let htmlBody = fullText;
  if (bodyOpenMatch && bodyOpenMatch.index !== undefined) {
    const startIdx = bodyOpenMatch.index + bodyOpenMatch[0].length;
    htmlBody = bodyCloseIdx > startIdx ? fullText.slice(startIdx, bodyCloseIdx) : fullText.slice(startIdx);
  }

  // Wrap plain text PalmDOC (no HTML tags at all) into basic paragraphs
  if (!/<(p|div|br|h[1-6]|mbp:pagebreak)\b/i.test(htmlBody)) {
    htmlBody = htmlBody
      .replace(/\r\n/g, '\n')
      .split(/\n{2,}/)
      .map((b) => `<p>${b.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')}</p>`)
      .join('\n');
  }

  const coverImage = extractCoverFromPdb(bytes, info);
  const fallbackTitle = filename.replace(/\.[^.]+$/, '').replace(/[-_]+/g, ' ').trim();

  const metadata: Partial<BookMetadata> = {
    title: info.exth.title || info.fullName || fallbackTitle,
    author: info.exth.authors.length > 0 ? info.exth.authors.join(', ') : 'Unknown Author',
    language: info.exth.language || 'en',
    description: info.exth.description || '',
    publisher: info.exth.publisher || '',
    ...(coverImage ? { coverImage } : {}),
  };

  // Split on <mbp:pagebreak> if present so chapter detection preserves author page breaks
  const pageBreakParts = htmlBody
    .split(/<mbp:pagebreak\s*\/?>/gi)
    .map((part) => part.trim())
    .filter((part) => part.length > 0);

  return {
    metadata,
    htmlSections:
      pageBreakParts.length > 1
        ? pageBreakParts.map((html) => ({ html }))
        : [{ html: htmlBody }],
    warnings: [],
  };
}

async function resolveCoverUrl(coverUrl: string | undefined): Promise<CoverImage | undefined> {
  if (!coverUrl) return undefined;
  if (coverUrl.startsWith('data:image/')) {
    const match = coverUrl.match(/^data:(image\/[a-zA-Z0-9.+-]+);base64,/);
    const mimeType = match?.[1] || 'image/jpeg';
    const ext = mimeType.includes('png') ? 'png' : mimeType.includes('webp') ? 'webp' : 'jpg';
    return { filename: `cover.${ext}`, mimeType, dataUrl: coverUrl };
  }
  if (coverUrl.startsWith('blob:') && typeof fetch === 'function') {
    try {
      const resp = await fetch(coverUrl);
      const blob = await resp.blob();
      const buf = new Uint8Array(await blob.arrayBuffer());
      const mimeType = blob.type || 'image/jpeg';
      const ext = mimeType.includes('png') ? 'png' : mimeType.includes('webp') ? 'webp' : 'jpg';
      return {
        filename: `cover.${ext}`,
        mimeType,
        dataUrl: `data:${mimeType};base64,${arrayBufferToBase64(buf)}`,
      };
    } catch {
      return undefined;
    }
  }
  return undefined;
}

async function extractViaLingoKf8OrMobi(
  bytes: Uint8Array,
  mode: 'kf8' | 'mobi',
  filename: string,
  pdbInfo: PdbMobiHeaderInfo | null
): Promise<RawMobiExtract> {
  const { initKf8File, initMobiFile } = await import('@lingo-reader/mobi-parser');
  const book = mode === 'kf8' ? await initKf8File(bytes) : await initMobiFile(bytes);

  // Inject our hybrid UTF-8 + Windows-1252 decoder so KF8 and HUFF/CDIC chapters
  // never emit U+FFFD replacement diamonds on CP1252 punctuation bytes.
  try {
    const mobiFileInternal = (book as unknown as {
      mobiFile?: {
        mobiHeader?: { encoding?: number };
        decoder?: { decode: (input?: BufferSource) => string };
      };
    }).mobiFile;
    if (mobiFileInternal) {
      const enc = mobiFileInternal.mobiHeader?.encoding ?? pdbInfo?.encoding ?? 65001;
      mobiFileInternal.decoder = {
        decode: (input?: BufferSource) => {
          if (!input) return '';
          const view =
            input instanceof ArrayBuffer
              ? new Uint8Array(input)
              : new Uint8Array(input.buffer, input.byteOffset, input.byteLength);
          return decodeText(view, enc);
        },
      };
    }
  } catch {
    // Non-fatal if internal structure differs
  }

  try {
    const rawMeta = book.getMetadata?.();
    let coverImage: CoverImage | undefined;
    try {
      coverImage = await resolveCoverUrl(book.getCoverImage?.());
    } catch {
      coverImage = undefined;
    }
    if (!coverImage && pdbInfo) {
      coverImage = extractCoverFromPdb(bytes, pdbInfo);
    }

    const fallbackTitle = filename.replace(/\.[^.]+$/, '').replace(/[-_]+/g, ' ').trim();
    const metadata: Partial<BookMetadata> = {
      title: rawMeta?.title?.trim() || pdbInfo?.exth.title || pdbInfo?.fullName || fallbackTitle,
      author:
        Array.isArray(rawMeta?.author) && rawMeta.author.length > 0
          ? rawMeta.author.filter(Boolean).join(', ')
          : pdbInfo?.exth.authors.join(', ') || 'Unknown Author',
      language: rawMeta?.language?.trim() || pdbInfo?.exth.language || 'en',
      description: rawMeta?.description?.trim() || pdbInfo?.exth.description || '',
      publisher: rawMeta?.publisher?.trim() || pdbInfo?.exth.publisher || '',
      ...(coverImage ? { coverImage } : {}),
    };

    const tocLabelById = new Map<string, string>();
    const walkToc = (items: Array<{ label: string; href: string; children?: unknown[] }> = []) => {
      for (const item of items) {
        const resolved = item.href ? book.resolveHref?.(item.href) : undefined;
        if (resolved?.id && item.label && !tocLabelById.has(resolved.id)) {
          tocLabelById.set(resolved.id, item.label.trim());
        }
        if (Array.isArray(item.children) && item.children.length > 0) {
          walkToc(item.children as Array<{ label: string; href: string; children?: unknown[] }>);
        }
      }
    };
    try {
      walkToc(book.getToc?.() as Array<{ label: string; href: string; children?: unknown[] }>);
    } catch {
      // Ignore malformed TOC trees
    }

    const spine = book.getSpine?.() ?? [];
    const htmlSections: Array<{ title?: string; html: string }> = [];

    for (const spineItem of spine) {
      const loaded = book.loadChapter(spineItem.id);
      if (!loaded?.html) continue;
      htmlSections.push({
        title: tocLabelById.get(spineItem.id),
        html: loaded.html,
      });
    }

    return { metadata, htmlSections, warnings: [] };
  } finally {
    book.destroy?.();
  }
}

/**
 * Resilient multi-strategy MOBI / AZW3 / KF8 / PRC extractor:
 *  1. Inspects PalmDB/MOBI/EXTH headers directly.
 *  2. Routes pure KF8 and dual-format MOBI+KF8 files through `initKf8File` first.
 *  3. Uses our lenient native MOBI6/PalmDOC extractor for standard `.mobi`/`.prc` files
 *     (avoiding strict XML TOC crashes, `<body ...>` bugs, missing EXTH crashes, and offset-0 cover skips).
 *  4. Falls back to `initMobiFile` for HUFF/CDIC (`compression === 17480`) MOBI6 books.
 */
export async function extractMobiContent(
  bytes: Uint8Array,
  filename: string
): Promise<RawMobiExtract> {
  const info = inspectPdbMobiHeader(bytes);
  const ext = filename.split('.').pop()?.toLowerCase() ?? 'mobi';
  const hasKf8Boundary =
    info !== null &&
    ((info.mobiVersion >= 8) ||
      (info.exth.kf8Boundary !== undefined && info.exth.kf8Boundary < 0xffffffff));

  const errors: string[] = [];

  // Strategy 1: KF8 / AZW3 / Dual-MOBI+KF8
  if (hasKf8Boundary || ext === 'azw3' || ext === 'kf8') {
    try {
      const res = await extractViaLingoKf8OrMobi(bytes, 'kf8', filename, info);
      const hasReplacementChars = res.htmlSections.some((s) => s.html.includes('\uFFFD'));
      if (res.htmlSections.length > 0 && !hasReplacementChars) return res;
      // If KF8 output contains replacement diamonds () and we can decode cleanly natively,
      // try native MOBI6 with strict UTF-8 / Windows-1252 fallback before keeping it.
      if (res.htmlSections.length > 0 && info && (info.compression === 1 || info.compression === 2)) {
        try {
          const nativeRes = extractNativeMobi6(bytes, info, filename);
          const nativeHasReplacement = nativeRes.htmlSections.some((s) => s.html.includes('\uFFFD'));
          if (nativeRes.htmlSections.length > 0 && !nativeHasReplacement) {
            return nativeRes;
          }
        } catch {
          // Keep KF8 result if native fallback fails
        }
        return res;
      }
      if (res.htmlSections.length > 0) return res;
    } catch (err) {
      errors.push(`KF8 parser: ${err instanceof Error ? err.message : String(err)}`);
    }
  }

  // Strategy 2: Native lenient MOBI6 / PalmDOC extractor (uncompressed or PalmDOC LZ77)
  if (info && (info.compression === 1 || info.compression === 2)) {
    try {
      const res = extractNativeMobi6(bytes, info, filename);
      if (res.htmlSections.length > 0) return res;
    } catch (err) {
      errors.push(`Native MOBI6: ${err instanceof Error ? err.message : String(err)}`);
    }
  }

  // Strategy 3: Lingo MOBI parser (covers HUFF/CDIC compression 17480)
  try {
    const res = await extractViaLingoKf8OrMobi(bytes, 'mobi', filename, info);
    if (res.htmlSections.length > 0) return res;
  } catch (err) {
    errors.push(`MOBI parser: ${err instanceof Error ? err.message : String(err)}`);
  }

  // Strategy 4: Final KF8 fallback if not already tried
  if (!hasKf8Boundary && ext !== 'azw3' && ext !== 'kf8') {
    try {
      const res = await extractViaLingoKf8OrMobi(bytes, 'kf8', filename, info);
      if (res.htmlSections.length > 0) return res;
    } catch (err) {
      errors.push(`KF8 fallback: ${err instanceof Error ? err.message : String(err)}`);
    }
  }

  throw new Error(
    errors[0] || `Could not unpack "${filename}". The file may be corrupted or use an unsupported compression format.`
  );
}
