import { marked } from 'marked';
import { extractMobiContent, inspectPdbMobiHeader } from './mobiParser';
import {
  cleanTextPunctuation,
  collectCleanupStats,
  countWords,
  extractDecorativeBannerTitle,
  sanitizeHtmlToXhtml,
} from './sanitizer';
import type { BookMetadata, Chapter, ImportResult } from './types';

export const ACCEPTED_FILE_EXTENSIONS =
  '.epub,.mobi,.azw3,.azw,.kf8,.prc,.fb2,.docx,.md,.markdown,.html,.htm,.xhtml,.txt';

export const SUPPORTED_FORMATS_LABEL =
  '.epub, .mobi, .azw3, .fb2, .docx, .md, .html, or .txt';

export class DrmProtectedError extends Error {
  constructor(message = 'This file is DRM-protected and cannot be converted in the browser.') {
    super(message);
    this.name = 'DrmProtectedError';
  }
}

function makeId(prefix = 'ch'): string {
  return `${prefix}_${Math.random().toString(36).slice(2, 10)}`;
}

function stripFileExtension(filename: string): string {
  return filename.replace(/\.[^.]+$/, '').replace(/[-_]+/g, ' ').trim();
}

function escapeHtmlText(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

/**
 * Compiles raw chapter source (markdown, html, or text) into strict sanitized XHTML.
 */
export function compileChapterContent(
  rawContent: string,
  format: 'markdown' | 'html' | 'text'
): { xhtmlBody: string; wordCount: number } {
  let html: string;

  if (format === 'markdown') {
    html = marked.parse(rawContent, { async: false, gfm: true, breaks: false }) as string;
  } else if (format === 'text') {
    html = plainTextToHtml(rawContent);
  } else {
    html = rawContent;
  }

  const xhtmlBody = sanitizeHtmlToXhtml(html);
  return {
    xhtmlBody,
    wordCount: countWords(xhtmlBody),
  };
}

function plainTextToHtml(text: string): string {
  const normalized = text.replace(/\r\n/g, '\n').trim();
  if (!normalized) return '<p></p>';

  const blocks = normalized.split(/\n{2,}/);
  return blocks
    .map((block) => {
      const trimmed = block.trim();
      if (!trimmed) return '';
      if (/^(\*\s*\*\s*\*|-\s*-\s*-|###)$/.test(trimmed)) {
        return '<hr />';
      }
      const escaped = escapeHtmlText(trimmed).replace(/\n/g, '<br />');
      return `<p>${escaped}</p>`;
    })
    .filter(Boolean)
    .join('\n');
}

/**
 * Parses Markdown into one or more chapters.
 * Automatically splits on top-level `# Heading` markers when 2+ chapters are present.
 */
export function parseMarkdownToChapters(markdown: string, filename?: string): ImportResult {
  const normalized = markdown.replace(/\r\n/g, '\n').trim();
  const warnings: string[] = [];

  if (!normalized) {
    return {
      chapters: [],
      sourceLabel: filename || 'Markdown',
      warnings: ['Input Markdown was empty.'],
    };
  }

  const lines = normalized.split('\n');
  const sections: Array<{ title: string; bodyLines: string[] }> = [];
  let inCodeFence = false;
  let current: { title: string; bodyLines: string[] } | null = null;

  for (const line of lines) {
    if (/^\s*```/.test(line)) {
      inCodeFence = !inCodeFence;
    }

    const h1Match = !inCodeFence ? line.match(/^#\s+(.+?)\s*#*$/) : null;
    if (h1Match) {
      if (current) {
        sections.push(current);
      }
      current = { title: h1Match[1].trim(), bodyLines: [] };
    } else {
      if (!current) {
        current = {
          title: filename ? stripFileExtension(filename) : 'Chapter 1',
          bodyLines: [],
        };
      }
      current.bodyLines.push(line);
    }
  }
  if (current) {
    sections.push(current);
  }

  const meaningful = sections.filter(
    (s, idx) => idx > 0 || s.bodyLines.join('\n').trim().length > 0 || sections.length === 1
  );

  const chapters: Chapter[] = meaningful.map((sec, idx) => {
    const rawBody = sec.bodyLines.join('\n').trim();
    const { xhtmlBody, wordCount } = compileChapterContent(rawBody, 'markdown');
    return {
      id: makeId(),
      title: sec.title || `Chapter ${idx + 1}`,
      rawContent: rawBody,
      contentFormat: 'markdown',
      xhtmlBody,
      wordCount,
    };
  });

  const inferredTitle =
    filename ? stripFileExtension(filename) : chapters.length === 1 ? chapters[0].title : undefined;

  return {
    metadata: inferredTitle ? { title: inferredTitle } : undefined,
    chapters,
    sourceLabel: filename || 'Markdown paste',
    warnings,
  };
}

/**
 * Parses Plain Text into one or more chapters, auto-detecting standard chapter headings
 * like "Chapter 1", "CHAPTER IV", "Prologue", or "Epilogue".
 */
export function parsePlainTextToChapters(text: string, filename?: string): ImportResult {
  const normalized = text.replace(/\r\n/g, '\n').trim();
  if (!normalized) {
    return {
      chapters: [],
      sourceLabel: filename || 'Plain Text',
      warnings: ['Input text was empty.'],
    };
  }

  const chapterHeadingRegex =
    /^(?:(?:chapter|part|book|section)\s+(?:[0-9]+|[ivxlcdm]+|one|two|three|four|five|six|seven|eight|nine|ten)(?:\s*[:.\-–—]\s*.*)?|prologue|epilogue|introduction|preface|afterword)$/i;

  const lines = normalized.split('\n');
  const sections: Array<{ title: string; bodyLines: string[] }> = [];
  let current: { title: string; bodyLines: string[] } | null = null;

  for (const line of lines) {
    const trimmed = line.trim();
    if (trimmed.length > 0 && trimmed.length <= 90 && chapterHeadingRegex.test(trimmed)) {
      if (current && current.bodyLines.join('\n').trim()) {
        sections.push(current);
      }
      current = { title: trimmed, bodyLines: [] };
    } else {
      if (!current) {
        current = {
          title: filename ? stripFileExtension(filename) : 'Chapter 1',
          bodyLines: [],
        };
      }
      current.bodyLines.push(line);
    }
  }
  if (current) {
    sections.push(current);
  }

  const chapters: Chapter[] = sections.map((sec, idx) => {
    const rawBody = sec.bodyLines.join('\n').trim();
    const { xhtmlBody, wordCount } = compileChapterContent(rawBody, 'text');
    return {
      id: makeId(),
      title: sec.title || `Chapter ${idx + 1}`,
      rawContent: rawBody,
      contentFormat: 'text',
      xhtmlBody,
      wordCount,
    };
  });

  return {
    metadata: filename ? { title: stripFileExtension(filename) } : undefined,
    chapters,
    sourceLabel: filename || 'Plain text paste',
    warnings: [],
  };
}

/**
 * Parses raw HTML (such as a copied web article or exported Google Doc) into a clean sanitized chapter.
 */
export function parseHtmlToChapters(html: string, filename?: string): ImportResult {
  const trimmed = html.trim();
  if (!trimmed) {
    return {
      chapters: [],
      sourceLabel: filename || 'HTML',
      warnings: ['Input HTML was empty.'],
    };
  }

  const parser = new DOMParser();
  const doc = parser.parseFromString(trimmed, 'text/html');

  const extractedTitle =
    doc.querySelector('h1')?.textContent?.trim() ||
    doc.querySelector('title')?.textContent?.trim() ||
    (filename ? stripFileExtension(filename) : 'Imported Article');

  const firstH1 = doc.querySelector('h1');
  if (firstH1 && firstH1.textContent?.trim() === extractedTitle) {
    firstH1.remove();
  }

  const bodyHtml = doc.body?.innerHTML || trimmed;
  const xhtmlBody = sanitizeHtmlToXhtml(bodyHtml);

  const chapter: Chapter = {
    id: makeId(),
    title: extractedTitle,
    rawContent: xhtmlBody,
    contentFormat: 'html',
    xhtmlBody,
    wordCount: countWords(xhtmlBody),
  };

  return {
    metadata: { title: extractedTitle },
    chapters: [chapter],
    sourceLabel: filename || 'HTML paste',
    warnings: [],
  };
}

function resolveRelativePath(basePath: string, relativeHref: string): string {
  const cleanHref = relativeHref.split('#')[0].split('?')[0];
  const baseParts = basePath.split('/').slice(0, -1);
  const relParts = cleanHref.split('/');
  const combined = [...baseParts];

  for (const part of relParts) {
    if (!part || part === '.') continue;
    if (part === '..') {
      combined.pop();
    } else {
      combined.push(part);
    }
  }
  return combined.join('/');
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

/**
 * Unpacks an existing `.epub` archive in the browser, extracts metadata + cover art + chapters,
 * strips messy inline CSS/divs, and prepares it for clean re-theming.
 */
export async function parseExistingEpub(
  data: ArrayBuffer | Uint8Array,
  filename = 'imported.epub'
): Promise<ImportResult> {
  const { default: JSZip } = await import('jszip');
  const warnings: string[] = [];
  const zip = await JSZip.loadAsync(data);

  const containerFile = zip.file('META-INF/container.xml');
  if (!containerFile) {
    throw new Error('Invalid EPUB: missing META-INF/container.xml');
  }

  const parser = new DOMParser();
  const containerXml = await containerFile.async('string');
  const containerDoc = parser.parseFromString(containerXml, 'application/xml');
  const rootfileEl = containerDoc.querySelector('rootfile');
  const opfPath = rootfileEl?.getAttribute('full-path');

  if (!opfPath) {
    throw new Error('Invalid EPUB: container.xml does not specify an OPF package path.');
  }

  const opfFile = zip.file(opfPath);
  if (!opfFile) {
    throw new Error(`Invalid EPUB: OPF file not found at ${opfPath}`);
  }

  const opfXml = await opfFile.async('string');
  const opfDoc = parser.parseFromString(opfXml, 'application/xml');

  const getMetaText = (localName: string): string => {
    const els = opfDoc.getElementsByTagNameNS('*', localName);
    return els.length > 0 ? (els[0].textContent ?? '').trim() : '';
  };

  const metadata: Partial<BookMetadata> = {
    title: getMetaText('title') || stripFileExtension(filename),
    author: getMetaText('creator') || 'Unknown Author',
    language: getMetaText('language') || 'en',
    description: getMetaText('description') || '',
    publisher: getMetaText('publisher') || '',
  };

  const manifestMap = new Map<
    string,
    { href: string; mediaType: string; properties: string }
  >();

  let coverManifestId: string | null = null;
  Array.from(opfDoc.getElementsByTagNameNS('*', 'meta')).forEach((meta) => {
    if (meta.getAttribute('name') === 'cover' && meta.getAttribute('content')) {
      coverManifestId = meta.getAttribute('content');
    }
  });

  Array.from(opfDoc.getElementsByTagNameNS('*', 'item')).forEach((item) => {
    const id = item.getAttribute('id') ?? '';
    const href = item.getAttribute('href') ?? '';
    const mediaType = item.getAttribute('media-type') ?? '';
    const properties = item.getAttribute('properties') ?? '';
    if (id && href) {
      manifestMap.set(id, { href, mediaType, properties });
      if (properties.split(/\s+/).includes('cover-image')) {
        coverManifestId = id;
      }
    }
  });

  if (coverManifestId && manifestMap.has(coverManifestId)) {
    const coverEntry = manifestMap.get(coverManifestId)!;
    const coverZipPath = resolveRelativePath(opfPath, decodeURIComponent(coverEntry.href));
    const coverFile = zip.file(coverZipPath);
    if (coverFile) {
      const bytes = await coverFile.async('uint8array');
      const mimeType = coverEntry.mediaType || 'image/jpeg';
      const base64 = arrayBufferToBase64(bytes);
      const ext = mimeType.includes('png') ? 'png' : mimeType.includes('webp') ? 'webp' : 'jpg';
      metadata.coverImage = {
        filename: `cover.${ext}`,
        mimeType,
        dataUrl: `data:${mimeType};base64,${base64}`,
      };
    }
  }

  const spineRefs = Array.from(opfDoc.getElementsByTagNameNS('*', 'itemref')).map(
    (ref) => ref.getAttribute('idref') ?? ''
  );

  const chapters: TaggedChapter[] = [];
  let chapterCounter = 1;

  for (const idref of spineRefs) {
    const entry = manifestMap.get(idref);
    if (!entry) continue;
    if (!entry.mediaType.includes('html') && !entry.mediaType.includes('xml')) continue;
    if (entry.properties.split(/\s+/).includes('nav')) continue;

    const fullPath = resolveRelativePath(opfPath, decodeURIComponent(entry.href));
    const chapterFile = zip.file(fullPath);
    if (!chapterFile) {
      warnings.push(`Skipped missing spine file: ${fullPath}`);
      continue;
    }

    const rawFileStr = await chapterFile.async('string');
    const htmlDoc = parser.parseFromString(rawFileStr, 'text/html');

    const bodyText = (htmlDoc.body?.textContent ?? '').trim();
    if (!bodyText && htmlDoc.querySelectorAll('img, svg').length > 0 && chapters.length === 0) {
      continue;
    }

    const headingEl = htmlDoc.querySelector('h1, h2');
    const docTitleText = htmlDoc.querySelector('title')?.textContent?.trim() || '';
    const isGenericDocTitle =
      !docTitleText ||
      docTitleText.toLowerCase() === (metadata.title || '').toLowerCase() ||
      /^unknown$/i.test(docTitleText);
    const extractedTitle =
      headingEl?.textContent?.trim() || (!isGenericDocTitle ? docTitleText : '');
    const isSynthetic = !extractedTitle;
    const chapterTitle = extractedTitle || `Chapter ${chapterCounter}`;

    if (headingEl && headingEl.tagName.toLowerCase() === 'h1') {
      headingEl.remove();
    }

    const bodyHtml = htmlDoc.body?.innerHTML ?? '';
    const xhtmlBody = sanitizeHtmlToXhtml(bodyHtml);
    const wordCount = countWords(xhtmlBody);

    if (wordCount === 0 && !xhtmlBody.includes('<img')) {
      continue;
    }

    chapters.push({
      id: makeId(),
      title: chapterTitle,
      rawContent: xhtmlBody,
      contentFormat: 'html',
      xhtmlBody,
      wordCount,
      _syntheticTitle: isSynthetic,
    });
    chapterCounter += 1;
  }

  // If an imported EPUB stored the whole book in 1 long chapter, auto-detect chapter splits
  let finalChapters: Chapter[] = reconcileChapterTitles(chapters, metadata.title);
  if (finalChapters.length === 1 && finalChapters[0].wordCount > 1000) {
    const autoSplit = splitLargeHtmlIntoChapters(finalChapters[0].xhtmlBody, finalChapters[0].title);
    if (autoSplit.length > 1) {
      finalChapters = autoSplit;
    }
  }

  if (finalChapters.length === 0) {
    warnings.push('No readable chapters were found in this EPUB.');
  }

  return {
    metadata,
    chapters: finalChapters,
    sourceLabel: filename,
    warnings,
  };
}

/**
 * Checks PalmDB Record 0 PalmDOC header encryption flag (`encryptionType !== 0`)
 * to detect DRM-protected `.mobi` / `.azw` / `.azw3` / `.prc` files cleanly before parsing.
 */
export function detectMobiDrm(bytes: Uint8Array): boolean {
  const info = inspectPdbMobiHeader(bytes);
  return info !== null && info.encryptionType !== 0;
}

const CHAPTER_HEADING_TEXT_REGEX =
  /^(?:(?:chapter|chap\.?|ch\.?|part|book|section|act|scene)\s+(?:[0-9]{1,3}|[ivxlcdm]{1,7}|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|thirteen|fourteen|fifteen|sixteen|seventeen|eighteen|nineteen|twenty|thirty|forty|fifty)(?:\s*[:.\-–—]\s*.*)?|prologue|epilogue|introduction|preface|foreword|afterword|postscript|acknowledgm?ents|appendix(?:\s+[a-z0-9]+)?)$/i;

const STANDALONE_NUMERAL_REGEX = /^(?:[0-9]{1,3}|[IVXLCDM]{1,6})$/;

const SPELLED_NUMBERS: Record<string, number> = {
  one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10,
  eleven: 11, twelve: 12, thirteen: 13, fourteen: 14, fifteen: 15, sixteen: 16, seventeen: 17,
  eighteen: 18, nineteen: 19, twenty: 20, 'twenty-one': 21, 'twenty-two': 22, 'twenty-three': 23,
  'twenty-four': 24, 'twenty-five': 25, 'twenty-six': 26, 'twenty-seven': 27, 'twenty-eight': 28,
  'twenty-nine': 29, thirty: 30, 'thirty-one': 31, 'thirty-two': 32, 'thirty-three': 33,
  'thirty-four': 34, 'thirty-five': 35, 'thirty-six': 36, 'thirty-seven': 37, 'thirty-eight': 38,
  'thirty-nine': 39, forty: 40, fifty: 50,
};

function parseRomanNumeral(str: string): number | null {
  const s = str.trim().toUpperCase();
  if (!/^[IVXLCDM]{1,7}$/.test(s)) return null;
  const map: Record<string, number> = { I: 1, V: 5, X: 10, L: 50, C: 100, D: 500, M: 1000 };
  let total = 0;
  let prev = 0;
  for (let i = s.length - 1; i >= 0; i -= 1) {
    const val = map[s[i]];
    if (!val) return null;
    total += val < prev ? -val : val;
    prev = val;
  }
  return total > 0 && total <= 200 ? total : null;
}

function parseBareChapterSequenceNumber(text: string): { kind: 'arabic' | 'roman' | 'word'; num: number } | null {
  const trimmed = text.trim().replace(/[.:]+$/, '');
  if (!trimmed || trimmed.length > 20) return null;
  if (/^[0-9]{1,3}$/.test(trimmed)) {
    const n = parseInt(trimmed, 10);
    if (n >= 1 && n <= 200) return { kind: 'arabic', num: n };
  }
  const roman = parseRomanNumeral(trimmed);
  if (roman !== null) return { kind: 'roman', num: roman };
  const wordVal = SPELLED_NUMBERS[trimmed.toLowerCase()];
  if (wordVal !== undefined) return { kind: 'word', num: wordVal };
  return null;
}

/**
 * Finds sequential unstyled chapter markers like plain `<p>1</p>`, `<p>2</p>`, `<p>3</p>`
 * (or `I`, `II`, `III` or `One`, `Two`, `Three`) separated by real book prose.
 * Common in novels like Douglas Adams's *Dirk Gently* where CSS classes centered the numbers.
 */
function findSequentialBareNumeralSplits(blocks: Element[]): number[] {
  const candidatesByKind: Record<'arabic' | 'roman' | 'word', Array<{ idx: number; num: number }>> = {
    arabic: [],
    roman: [],
    word: [],
  };

  blocks.forEach((el, idx) => {
    const tag = el.tagName.toLowerCase();
    if (!['p', 'div', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6'].includes(tag)) return;
    const text = (el.textContent ?? '').replace(/\s+/g, ' ').trim();
    const parsed = parseBareChapterSequenceNumber(text);
    if (parsed) {
      candidatesByKind[parsed.kind].push({ idx, num: parsed.num });
    }
  });

  // Pick the best sequential run starting at 1 (or 2 if Chapter 1 is implicit) with increasing numbers
  // and substantial prose between chapter markers (so we never false-trigger on short numbered lists).
  let bestRun: number[] = [];

  for (const kind of ['arabic', 'roman', 'word'] as const) {
    const list = candidatesByKind[kind];
    if (list.length < 2) continue;

    // Try starting from every candidate with num <= 2 (so an inline TOC at the top
    // doesn't hijack the start of the real Chapter 1..N sequence in the body).
    for (let s = 0; s < list.length; s += 1) {
      if (list[s].num > 2) continue;
      const run: Array<{ idx: number; num: number }> = [list[s]];

      for (let k = s + 1; k < list.length; k += 1) {
        const item = list[k];
        const prev = run[run.length - 1];
        if (item.num > prev.num && item.num <= prev.num + 3) {
          const betweenText = blocks
            .slice(prev.idx + 1, item.idx)
            .map((el) => el.textContent ?? '')
            .join(' ');
          if (countWords(betweenText) >= 40) {
            run.push(item);
          }
        }
      }

      // Prefer the longest run; break ties in favor of the later start (skips front-matter TOC)
      if (run.length >= 2 && run.length >= bestRun.length) {
        bestRun = run.map((r) => r.idx);
      }
    }
  }

  return bestRun;
}

const EXPLICIT_CHAPTER_ONE_REGEX = /^(?:chapter|chap\.?|ch\.?)\s+(?:1|01|i|one)\b/i;

const SELF_LABELED_SECTION_REGEX =
  /^(?:(?:chapter|chap\.?|ch\.?|part|book|section|act|scene|appendix)\b|(?:prologue|epilogue|introduction|preface|foreword|afterword|postscript|acknowledgm?ents|author['’]?s note|title page|copyright|dedication|front matter|back matter|about the author|also by|table of contents|contents|colophon)(?:\b|$)|(?:[0-9]{1,3}|[IVXLCDM]{1,6})$)/i;

/**
 * Returns true when a chapter title is a pure descriptive title (e.g. "Lanterns on the Pier")
 * that benefits from a separate "Chapter N" label, and false when the title already labels itself
 * (e.g. "Chapter 1", "Prologue", "Copyright", "Title Page").
 */
export function needsChapterNumberLabel(title: string): boolean {
  const trimmed = title.trim();
  if (!trimmed) return true;
  return !SELF_LABELED_SECTION_REGEX.test(trimmed);
}

function classifyMatterTitle(
  plainText: string,
  wordCount: number,
  index: number,
  bookTitle?: string,
  position: 'front' | 'back' | 'any' = 'any'
): string | null {
  const lower = plainText.toLowerCase();
  const sample = lower.slice(0, 800);

  if (
    wordCount < 500 &&
    (/\bcopyright\b/.test(sample) ||
      sample.includes('©') ||
      /\ball rights reserved\b/.test(sample) ||
      /\bisbn\b/.test(sample))
  ) {
    return 'Copyright';
  }
  if (wordCount < 350 && /\babout the author\b/.test(sample)) {
    return 'About the Author';
  }
  if (wordCount < 350 && /\balso by\b/.test(sample)) {
    return 'Also By';
  }
  if (wordCount < 450 && /\backnowledgm?ents?\b/.test(sample)) {
    return 'Acknowledgments';
  }
  if (wordCount < 140 && (/\bdedication\b/.test(sample) || /^(for|to)\s+(my|the|[a-z]+\s+[a-z]+)/i.test(plainText.trim()))) {
    return 'Dedication';
  }
  if (
    index === 0 &&
    wordCount < 150 &&
    bookTitle &&
    lower.includes(bookTitle.toLowerCase().slice(0, Math.min(20, bookTitle.length)))
  ) {
    return 'Title Page';
  }
  if (position === 'front') {
    return index === 0 && wordCount < 150 ? 'Title Page' : 'Front Matter';
  }
  if (position === 'back') {
    return 'Back Matter';
  }
  return null;
}

interface TaggedChapter extends Chapter {
  _syntheticTitle?: boolean;
}

/**
 * Reconciles untitled front/back matter sections so they never show up as
 * "Chapter 1, Chapter 2, Chapter 3" right before the book's actual "Chapter 1".
 */
function reconcileChapterTitles(items: TaggedChapter[], bookTitle?: string): Chapter[] {
  const firstRealChapterIdx = items.findIndex(
    (ch) => !ch._syntheticTitle && EXPLICIT_CHAPTER_ONE_REGEX.test(ch.title.trim())
  );
  const lastRealChapterIdx = (() => {
    for (let i = items.length - 1; i >= 0; i -= 1) {
      if (!items[i]._syntheticTitle && CHAPTER_HEADING_TEXT_REGEX.test(items[i].title.trim())) {
        return i;
      }
    }
    return -1;
  })();

  const usedMatterCounts = new Map<string, number>();
  const uniqueLabel = (base: string): string => {
    const count = (usedMatterCounts.get(base) ?? 0) + 1;
    usedMatterCounts.set(base, count);
    return count === 1 ? base : `${base} ${count}`;
  };

  let fallbackCounter = 1;
  return items.map((item, idx) => {
    const { _syntheticTitle, ...rawClean } = item;
    const clean = { ...rawClean, title: cleanTextPunctuation(rawClean.title) };
    if (!_syntheticTitle) return clean;

    const plain = clean.xhtmlBody.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();

    // Anything before the real "Chapter 1" is front matter, never "Chapter 1/2/3"!
    if (firstRealChapterIdx > 0 && idx < firstRealChapterIdx) {
      const label =
        classifyMatterTitle(plain, clean.wordCount, idx, bookTitle, 'front') || 'Front Matter';
      return { ...clean, title: uniqueLabel(label) };
    }

    // Untitled trailing sections after the last numbered chapter are back matter
    if (lastRealChapterIdx >= 0 && idx > lastRealChapterIdx && clean.wordCount < 600) {
      const label =
        classifyMatterTitle(plain, clean.wordCount, idx, bookTitle, 'back') || 'Back Matter';
      return { ...clean, title: uniqueLabel(label) };
    }

    // Even without an explicit "Chapter 1", still recognize obvious Copyright / Dedication / Title pages
    const detected = classifyMatterTitle(plain, clean.wordCount, idx, bookTitle, 'any');
    if (detected) {
      return { ...clean, title: uniqueLabel(detected) };
    }

    const num = fallbackCounter;
    fallbackCounter += 1;
    return { ...clean, title: `Chapter ${num}` };
  });
}

function flattenWrapperBlocks(root: Element): Element[] {
  let current: Element = root;
  // Unwrap nested single-container divs/sections/articles (very common in Calibre & MOBI exports)
  while (
    current.children.length === 1 &&
    ['div', 'section', 'article', 'main'].includes(current.children[0].tagName.toLowerCase())
  ) {
    current = current.children[0];
  }

  const flat: Element[] = [];
  const walk = (parent: Element) => {
    for (const el of Array.from(parent.children)) {
      const tag = el.tagName.toLowerCase();
      if (['div', 'section', 'article', 'main'].includes(tag)) {
        const hasNestedBlock = Array.from(el.children).some((c) =>
          ['div', 'section', 'article', 'p', 'h1', 'h2', 'h3', 'h4', 'blockquote', 'ul', 'ol', 'hr', 'table'].includes(
            c.tagName.toLowerCase()
          )
        );
        if (hasNestedBlock) {
          walk(el);
          continue;
        }
      }
      flat.push(el);
    }
  };
  walk(current);
  return flat;
}

function isPatternChapterHeading(el: Element): boolean {
  const tag = el.tagName.toLowerCase();
  if (!['p', 'div', 'h1', 'h2', 'h3', 'h4', 'h5'].includes(tag)) return false;
  const text = (el.textContent ?? '').replace(/\s+/g, ' ').trim();
  if (!text || text.length > 96) return false;
  if (CHAPTER_HEADING_TEXT_REGEX.test(text)) return true;

  // Standalone bold/heading numeral like "I", "II", "1", "2"
  if (STANDALONE_NUMERAL_REGEX.test(text)) {
    const isHeadingTag = /^h[1-5]$/.test(tag);
    const hasEmphasisWrapper = el.querySelector('b, strong') !== null;
    const isCentered =
      (el.getAttribute('align') || '').toLowerCase() === 'center' ||
      /text-align\s*:\s*center/i.test(el.getAttribute('style') || '');
    return isHeadingTag || hasEmphasisWrapper || isCentered;
  }

  return false;
}

/**
 * Smart chapter auto-detector for raw HTML flows (used by MOBI, AZW3, single-file EPUBs, and long HTML).
 * Automatically unwraps Calibre/MOBI wrapper divs, detects heading levels (h1/h2/h3),
 * and recognizes typographic chapter markers ("Chapter 1", "PROLOGUE", bold Roman numerals, etc.).
 */
export function splitLargeHtmlIntoChapters(rawHtml: string, fallbackTitle: string): Chapter[] {
  const parser = new DOMParser();
  const doc = parser.parseFromString(rawHtml, 'text/html');
  const body = doc.body;
  if (!body) return [];

  const blocks = flattenWrapperBlocks(body);

  // Strategy 0: Legacy ASCII decorative chapter banners like "[::: CHAPTER 1 ::::::::::]"
  // or "[::: AUTHOR'S NOTE ::::::::::]"
  let splitIndices: number[] = [];
  const bannerIndices: number[] = [];
  blocks.forEach((el, idx) => {
    const tag = el.tagName.toLowerCase();
    if (['p', 'div', 'h1', 'h2', 'h3', 'h4'].includes(tag)) {
      const text = (el.textContent ?? '').replace(/\s+/g, ' ').trim();
      if (extractDecorativeBannerTitle(text)) {
        bannerIndices.push(idx);
      }
    }
  });
  if (bannerIndices.length >= 2) {
    splitIndices = bannerIndices;
  }

  // Strategy 1: Structural heading tags (h1, h2, or h3) appearing 2+ times
  if (splitIndices.length < 2) {
    for (const tag of ['h1', 'h2', 'h3']) {
      const indices: number[] = [];
      blocks.forEach((el, idx) => {
        if (el.tagName.toLowerCase() === tag && (el.textContent ?? '').trim().length > 0) {
          indices.push(idx);
        }
      });
      if (indices.length >= 2) {
        splitIndices = indices;
        break;
      }
    }
  }

  // Strategy 2: Pattern-based chapter titles ("Chapter 1", "PROLOGUE", bold "I", "II", etc.)
  if (splitIndices.length < 2) {
    const patternIndices: number[] = [];
    blocks.forEach((el, idx) => {
      if (isPatternChapterHeading(el)) {
        patternIndices.push(idx);
      }
    });
    if (patternIndices.length >= 2) {
      splitIndices = patternIndices;
    }
  }

  // Strategy 3: Sequential bare numerals / Roman / spelled-out numbers (<p>1</p>, <p>2</p>, <p>3</p>...)
  // separated by real prose (catches novels where numbering was styled purely by stripped CSS classes).
  let usedBareNumeralSplits = false;
  if (splitIndices.length < 2) {
    const seqIndices = findSequentialBareNumeralSplits(blocks);
    if (seqIndices.length >= 2) {
      splitIndices = seqIndices;
      usedBareNumeralSplits = true;
    }
  }

  if (splitIndices.length < 2) {
    const firstHeading = body.querySelector('h1, h2, h3');
    const title = firstHeading?.textContent?.replace(/\s+/g, ' ').trim() || fallbackTitle;
    if (firstHeading && /^h[12]$/i.test(firstHeading.tagName)) {
      firstHeading.remove();
    }
    const xhtmlBody = sanitizeHtmlToXhtml(body.innerHTML);
    const wordCount = countWords(xhtmlBody);
    if (wordCount === 0) return [];

    // Second-chance pass: if the raw HTML had <br><br>1<br><br> inside a single giant block,
    // sanitizeHtmlToXhtml() has now split it into clean <p> elements—re-scan once!
    if (wordCount > 1500 && rawHtml !== xhtmlBody) {
      const normalizedDoc = parser.parseFromString(xhtmlBody, 'text/html');
      const normalizedBlocks = flattenWrapperBlocks(normalizedDoc.body);
      if (normalizedBlocks.length > blocks.length) {
        const retryChapters = splitLargeHtmlIntoChapters(xhtmlBody, fallbackTitle);
        if (retryChapters.length > 1) {
          return retryChapters;
        }
      }
    }

    return [
      {
        id: makeId(),
        title: cleanTextPunctuation(title),
        rawContent: xhtmlBody,
        contentFormat: 'html',
        xhtmlBody,
        wordCount,
      },
    ];
  }

  const sections: Array<{ title: string; nodes: string[] }> = [];

  // Optional front-matter before first detected chapter heading (only keep if substantial)
  if (splitIndices[0] > 0) {
    const leadHtml = blocks
      .slice(0, splitIndices[0])
      .map((el) => el.outerHTML)
      .join('\n');
    const leadClean = sanitizeHtmlToXhtml(leadHtml);
    if (countWords(leadClean) >= 30) {
      sections.push({
        title: 'Front Matter',
        nodes: [leadHtml],
      });
    }
  }

  for (let s = 0; s < splitIndices.length; s += 1) {
    const startIdx = splitIndices[s];
    const endIdx = s + 1 < splitIndices.length ? splitIndices[s + 1] : blocks.length;
    const headingEl = blocks[startIdx];
    const rawHeadingText = (headingEl.textContent ?? '').replace(/\s+/g, ' ').trim();
    const bannerTitle = extractDecorativeBannerTitle(rawHeadingText);
    const baseHeadingText = bannerTitle ?? rawHeadingText;
    const headingText =
      (usedBareNumeralSplits || bannerTitle !== null) &&
      /^[0-9]{1,3}$/.test(baseHeadingText.replace(/[.:]+$/, ''))
        ? `Chapter ${baseHeadingText.replace(/[.:]+$/, '')}`
        : baseHeadingText;
    const contentNodes = blocks.slice(startIdx + 1, endIdx).map((el) => el.outerHTML);

    // If two chapter headings sit back-to-back (e.g., "CHAPTER 1" followed by "The Lantern"),
    // merge them cleanly into one chapter title!
    if (contentNodes.length === 0 && s + 1 < splitIndices.length) {
      const nextHeading = blocks[splitIndices[s + 1]];
      const nextText = (nextHeading.textContent ?? '').replace(/\s+/g, ' ').trim();
      if (nextText && !CHAPTER_HEADING_TEXT_REGEX.test(nextText)) {
        nextHeading.textContent = `${headingText}: ${nextText}`;
      }
      continue;
    }

    sections.push({
      title: headingText || `Chapter ${sections.length + 1}`,
      nodes: contentNodes,
    });
  }

  return sections
    .map((sec, idx) => {
      const xhtmlBody = sanitizeHtmlToXhtml(sec.nodes.join('\n'));
      const wordCount = countWords(xhtmlBody);
      return {
        id: makeId(),
        title: cleanTextPunctuation(sec.title || `Chapter ${idx + 1}`),
        rawContent: xhtmlBody,
        contentFormat: 'html' as const,
        xhtmlBody,
        wordCount,
      };
    })
    .filter((ch) => ch.wordCount > 0);
}

/**
 * Unpacks DRM-free `.mobi`, `.azw3`, `.azw`, `.kf8`, and `.prc` files directly in the browser,
 * preserving metadata, cover art, and auto-detected chapters while cleaning legacy markup.
 */
export async function parseMobiOrAzw3(
  data: ArrayBuffer | Uint8Array,
  filename = 'book.mobi'
): Promise<ImportResult> {
  const bytes = data instanceof Uint8Array ? data : new Uint8Array(data);
  if (detectMobiDrm(bytes)) {
    throw new DrmProtectedError(
      `"${filename}" is DRM-protected. Neatbook can only convert DRM-free MOBI and AZW3 files.`
    );
  }

  const extracted = await extractMobiContent(bytes, filename);
  const rawChapters: TaggedChapter[] = [];
  const domParser = new DOMParser();

  if (extracted.htmlSections.length === 1) {
    const only = extracted.htmlSections[0];
    rawChapters.push(
      ...splitLargeHtmlIntoChapters(
        only.html,
        only.title || extracted.metadata.title || 'Chapter 1'
      )
    );
  } else {
    for (const sec of extracted.htmlSections) {
      const doc = domParser.parseFromString(sec.html, 'text/html');
      const rawWordCount = countWords(doc.body?.textContent ?? '');
      if (rawWordCount === 0) continue;

      if (rawWordCount > 2500) {
        const subChapters = splitLargeHtmlIntoChapters(
          sec.html,
          sec.title || `Chapter ${rawChapters.length + 1}`
        );
        if (subChapters.length > 1) {
          rawChapters.push(...subChapters);
          continue;
        }
      }

      const blocks = flattenWrapperBlocks(doc.body);
      const firstBlock = blocks[0];
      let chapterTitle = sec.title?.trim() || '';
      let isSynthetic = false;

      if (!chapterTitle && firstBlock) {
        const firstText = (firstBlock.textContent ?? '').replace(/\s+/g, ' ').trim();
        if (
          /^h[1-4]$/i.test(firstBlock.tagName) ||
          isPatternChapterHeading(firstBlock) ||
          (firstText.length > 0 && firstText.length <= 72 && blocks.length > 1)
        ) {
          chapterTitle = firstText;
          firstBlock.remove();
        }
      }

      if (!chapterTitle) {
        chapterTitle = `Section ${rawChapters.length + 1}`;
        isSynthetic = true;
      }

      const xhtmlBody = sanitizeHtmlToXhtml(doc.body?.innerHTML || sec.html);
      const wordCount = countWords(xhtmlBody);
      if (wordCount === 0) continue;

      rawChapters.push({
        id: makeId(),
        title: chapterTitle,
        rawContent: xhtmlBody,
        contentFormat: 'html',
        xhtmlBody,
        wordCount,
        _syntheticTitle: isSynthetic,
      });
    }
  }

  const reconciled = reconcileChapterTitles(rawChapters, extracted.metadata.title);

  // Filter out pure table-of-contents link lists if real chapters exist
  const cleanedChapters =
    reconciled.length > 2
      ? reconciled.filter((ch) => {
          const isTocTitle = /^(table of contents|contents)$/i.test(ch.title.trim());
          return !(isTocTitle && ch.wordCount < 180);
        })
      : reconciled;

  const warnings = [...extracted.warnings];
  if (cleanedChapters.length === 0) {
    warnings.push('No readable chapters were extracted from this MOBI/AZW3 file.');
  }

  const cleanedMetadata: Partial<BookMetadata> = {
    ...extracted.metadata,
    ...(extracted.metadata.title ? { title: cleanTextPunctuation(extracted.metadata.title) } : {}),
    ...(extracted.metadata.author
      ? { author: cleanTextPunctuation(extracted.metadata.author) }
      : {}),
    ...(extracted.metadata.description
      ? { description: cleanTextPunctuation(extracted.metadata.description) }
      : {}),
    ...(extracted.metadata.publisher
      ? { publisher: cleanTextPunctuation(extracted.metadata.publisher) }
      : {}),
  };

  return {
    metadata: cleanedMetadata,
    chapters: cleanedChapters,
    sourceLabel: filename,
    warnings,
  };
}

/**
 * Parses a `.docx` Word manuscript locally using lazy-loaded `JSZip` + native `DOMParser`.
 * Reads `docProps/core.xml` metadata and splits on Heading 1/2 styles into clean chapters.
 */
export async function parseDocxToChapters(
  data: ArrayBuffer | Uint8Array,
  filename = 'manuscript.docx'
): Promise<ImportResult> {
  const { default: JSZip } = await import('jszip');
  const zip = await JSZip.loadAsync(data);
  const docFile = zip.file('word/document.xml');
  if (!docFile) {
    throw new Error('Invalid DOCX file: missing word/document.xml');
  }

  const parser = new DOMParser();
  const metadata: Partial<BookMetadata> = {
    title: stripFileExtension(filename),
    author: 'Unknown Author',
    language: 'en',
  };

  const coreFile = zip.file('docProps/core.xml');
  if (coreFile) {
    const coreDoc = parser.parseFromString(await coreFile.async('string'), 'application/xml');
    const title = coreDoc.getElementsByTagNameNS('*', 'title')[0]?.textContent?.trim();
    const creator = coreDoc.getElementsByTagNameNS('*', 'creator')[0]?.textContent?.trim();
    const desc = coreDoc.getElementsByTagNameNS('*', 'description')[0]?.textContent?.trim();
    if (title) metadata.title = title;
    if (creator) metadata.author = creator;
    if (desc) metadata.description = desc;
  }

  const wordDoc = parser.parseFromString(await docFile.async('string'), 'application/xml');
  const bodyEl = wordDoc.getElementsByTagNameNS('*', 'body')[0];
  if (!bodyEl) {
    return {
      metadata,
      chapters: [],
      sourceLabel: filename,
      warnings: ['DOCX document body was empty.'],
    };
  }

  const renderRuns = (pEl: Element): string => {
    const parts: string[] = [];
    const runs = Array.from(pEl.getElementsByTagNameNS('*', 'r'));
    for (const run of runs) {
      const rPr = run.getElementsByTagNameNS('*', 'rPr')[0];
      const isBold = Boolean(rPr?.getElementsByTagNameNS('*', 'b')[0]);
      const isItalic = Boolean(rPr?.getElementsByTagNameNS('*', 'i')[0]);

      let runText = '';
      for (const child of Array.from(run.childNodes)) {
        if (child.nodeType !== 1) continue;
        const local = (child as Element).localName;
        if (local === 't') {
          runText += escapeHtmlText(child.textContent ?? '');
        } else if (local === 'br' || local === 'cr') {
          runText += '<br />';
        } else if (local === 'tab') {
          runText += ' ';
        }
      }
      if (!runText) continue;
      if (isBold) runText = `<strong>${runText}</strong>`;
      if (isItalic) runText = `<em>${runText}</em>`;
      parts.push(runText);
    }
    return parts.join('');
  };

  type Block =
    | { kind: 'heading'; level: number; text: string }
    | { kind: 'html'; html: string };

  const blocks: Block[] = [];
  for (const child of Array.from(bodyEl.children)) {
    if (child.localName === 'p') {
      const pPr = child.getElementsByTagNameNS('*', 'pPr')[0];
      const pStyle = pPr?.getElementsByTagNameNS('*', 'pStyle')[0];
      const styleVal = (pStyle?.getAttribute('w:val') || pStyle?.getAttribute('val') || '').toLowerCase();
      const plainText = (child.textContent ?? '').trim();
      if (!plainText) continue;

      if (/^(\*\s*\*\s*\*|-\s*-\s*-|###)$/.test(plainText)) {
        blocks.push({ kind: 'html', html: '<hr />' });
        continue;
      }

      if (styleVal === 'title' && !metadata.title) {
        metadata.title = plainText;
        continue;
      }

      const headingMatch = styleVal.match(/^heading([1-6])$/);
      if (headingMatch) {
        blocks.push({ kind: 'heading', level: Number(headingMatch[1]), text: plainText });
        continue;
      }

      const inner = renderRuns(child);
      if (!inner.trim()) continue;
      if (styleVal.includes('quote')) {
        blocks.push({ kind: 'html', html: `<blockquote><p>${inner}</p></blockquote>` });
      } else {
        blocks.push({ kind: 'html', html: `<p>${inner}</p>` });
      }
    } else if (child.localName === 'tbl') {
      const rows = Array.from(child.getElementsByTagNameNS('*', 'tr')).map((tr) => {
        const cells = Array.from(tr.getElementsByTagNameNS('*', 'tc'))
          .map((tc) => `<td>${escapeHtmlText((tc.textContent ?? '').trim())}</td>`)
          .join('');
        return `<tr>${cells}</tr>`;
      });
      if (rows.length > 0) {
        blocks.push({ kind: 'html', html: `<table><tbody>${rows.join('')}</tbody></table>` });
      }
    }
  }

  const splitLevel = blocks.some((b) => b.kind === 'heading' && b.level === 1)
    ? 1
    : blocks.some((b) => b.kind === 'heading' && b.level === 2)
      ? 2
      : null;

  const sections: Array<{ title: string; htmlParts: string[] }> = [];
  let current: { title: string; htmlParts: string[] } | null = null;

  for (const block of blocks) {
    if (block.kind === 'heading' && splitLevel !== null && block.level === splitLevel) {
      if (current && current.htmlParts.length > 0) {
        sections.push(current);
      }
      current = { title: block.text, htmlParts: [] };
    } else {
      if (!current) {
        current = { title: metadata.title || 'Chapter 1', htmlParts: [] };
      }
      if (block.kind === 'heading') {
        const tag = `h${Math.min(6, Math.max(2, block.level))}`;
        current.htmlParts.push(`<${tag}>${escapeHtmlText(block.text)}</${tag}>`);
      } else {
        current.htmlParts.push(block.html);
      }
    }
  }
  if (current && current.htmlParts.length > 0) {
    sections.push(current);
  }

  const chapters: Chapter[] = sections
    .map((sec, idx) => {
      const xhtmlBody = sanitizeHtmlToXhtml(sec.htmlParts.join('\n'));
      return {
        id: makeId(),
        title: sec.title || `Chapter ${idx + 1}`,
        rawContent: xhtmlBody,
        contentFormat: 'html' as const,
        xhtmlBody,
        wordCount: countWords(xhtmlBody),
      };
    })
    .filter((ch) => ch.wordCount > 0);

  return {
    metadata,
    chapters,
    sourceLabel: filename,
    warnings: chapters.length === 0 ? ['No readable text found in DOCX file.'] : [],
  };
}

/**
 * Parses a FictionBook 2 (`.fb2`) XML ebook locally using native `DOMParser`.
 * Extracts title, author, language, annotation, embedded cover art, and `<section>` chapters.
 */
export function parseFb2ToChapters(xml: string, filename = 'book.fb2'): ImportResult {
  const parser = new DOMParser();
  const doc = parser.parseFromString(xml, 'application/xml');
  const titleInfo = doc.getElementsByTagNameNS('*', 'title-info')[0];
  const publishInfo = doc.getElementsByTagNameNS('*', 'publish-info')[0];

  const getFirstText = (root: Element | Document | undefined, tag: string): string => {
    if (!root) return '';
    return root.getElementsByTagNameNS('*', tag)[0]?.textContent?.trim() ?? '';
  };

  const authorEl = titleInfo?.getElementsByTagNameNS('*', 'author')[0];
  const authorParts = [
    getFirstText(authorEl, 'first-name'),
    getFirstText(authorEl, 'middle-name'),
    getFirstText(authorEl, 'last-name'),
  ].filter(Boolean);

  const metadata: Partial<BookMetadata> = {
    title: getFirstText(titleInfo, 'book-title') || stripFileExtension(filename),
    author: authorParts.join(' ') || getFirstText(authorEl, 'nickname') || 'Unknown Author',
    language: getFirstText(titleInfo, 'lang') || 'en',
    description: getFirstText(titleInfo, 'annotation'),
    publisher: getFirstText(publishInfo, 'publisher'),
  };

  // Embedded base64 cover image
  const coverImageEl = titleInfo
    ?.getElementsByTagNameNS('*', 'coverpage')[0]
    ?.getElementsByTagNameNS('*', 'image')[0];
  const coverHref =
    coverImageEl?.getAttribute('l:href') ||
    coverImageEl?.getAttribute('xlink:href') ||
    coverImageEl?.getAttribute('href') ||
    '';
  const coverId = coverHref.replace(/^#/, '');
  if (coverId) {
    const binaries = Array.from(doc.getElementsByTagNameNS('*', 'binary'));
    const bin = binaries.find((b) => b.getAttribute('id') === coverId);
    const b64 = bin?.textContent?.replace(/\s+/g, '');
    if (b64) {
      const mimeType = bin?.getAttribute('content-type') || 'image/jpeg';
      const ext = mimeType.includes('png') ? 'png' : 'jpg';
      metadata.coverImage = {
        filename: `cover.${ext}`,
        mimeType,
        dataUrl: `data:${mimeType};base64,${b64}`,
      };
    }
  }

  const renderInline = (el: Element): string => {
    let out = '';
    for (const node of Array.from(el.childNodes)) {
      if (node.nodeType === 3) {
        out += escapeHtmlText(node.textContent ?? '');
      } else if (node.nodeType === 1) {
        const child = node as Element;
        const name = child.localName;
        if (name === 'emphasis') out += `<em>${renderInline(child)}</em>`;
        else if (name === 'strong') out += `<strong>${renderInline(child)}</strong>`;
        else if (name === 'code') out += `<code>${renderInline(child)}</code>`;
        else if (name === 'sup') out += `<sup>${renderInline(child)}</sup>`;
        else if (name === 'sub') out += `<sub>${renderInline(child)}</sub>`;
        else out += renderInline(child);
      }
    }
    return out;
  };

  const renderSectionContent = (section: Element): string => {
    const parts: string[] = [];
    for (const child of Array.from(section.children)) {
      const name = child.localName;
      if (name === 'title') continue;
      if (name === 'p') {
        parts.push(`<p>${renderInline(child)}</p>`);
      } else if (name === 'subtitle') {
        parts.push(`<h2>${renderInline(child)}</h2>`);
      } else if (name === 'empty-line') {
        parts.push('<hr />');
      } else if (name === 'cite' || name === 'epigraph') {
        const inner = Array.from(child.children)
          .map((c) => `<p>${renderInline(c)}</p>`)
          .join('');
        if (inner) parts.push(`<blockquote>${inner}</blockquote>`);
      } else if (name === 'poem') {
        const lines = Array.from(child.getElementsByTagNameNS('*', 'v'))
          .map((v) => renderInline(v))
          .join('<br />');
        if (lines) parts.push(`<blockquote><p>${lines}</p></blockquote>`);
      } else if (name === 'section') {
        const subTitle = child.getElementsByTagNameNS('*', 'title')[0]?.textContent?.trim();
        if (subTitle) parts.push(`<h2>${escapeHtmlText(subTitle)}</h2>`);
        parts.push(renderSectionContent(child));
      }
    }
    return parts.join('\n');
  };

  const bodyEl = doc.getElementsByTagNameNS('*', 'body')[0];
  const topSections = bodyEl
    ? Array.from(bodyEl.children).filter((el) => el.localName === 'section')
    : [];

  const chapters: Chapter[] = topSections
    .map((sec, idx) => {
      const titleEl = Array.from(sec.children).find((el) => el.localName === 'title');
      const title = titleEl?.textContent?.replace(/\s+/g, ' ').trim() || `Chapter ${idx + 1}`;
      const xhtmlBody = sanitizeHtmlToXhtml(renderSectionContent(sec));
      return {
        id: makeId(),
        title,
        rawContent: xhtmlBody,
        contentFormat: 'html' as const,
        xhtmlBody,
        wordCount: countWords(xhtmlBody),
      };
    })
    .filter((ch) => ch.wordCount > 0);

  return {
    metadata,
    chapters,
    sourceLabel: filename,
    warnings: chapters.length === 0 ? ['No readable sections were found in this FB2 file.'] : [],
  };
}

async function readFileAsArrayBuffer(file: File): Promise<ArrayBuffer> {
  if (typeof file.arrayBuffer === 'function') {
    return file.arrayBuffer();
  }
  return new Promise<ArrayBuffer>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as ArrayBuffer);
    reader.onerror = () => reject(reader.error || new Error('Failed to read file.'));
    reader.readAsArrayBuffer(file);
  });
}

async function readFileAsText(file: File): Promise<string> {
  if (typeof file.text === 'function') {
    return file.text();
  }
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result ?? ''));
    reader.onerror = () => reject(reader.error || new Error('Failed to read file.'));
    reader.readAsText(file);
  });
}

/**
 * Unified browser file parser supporting EPUB, MOBI, AZW3, AZW, KF8, PRC, FB2, DOCX, MD, HTML, and TXT.
 */
export async function parseUploadedFile(file: File): Promise<ImportResult> {
  const ext = file.name.split('.').pop()?.toLowerCase() ?? '';
  const { result, stats } = await collectCleanupStats(async () => {
    if (ext === 'epub') {
      return parseExistingEpub(await readFileAsArrayBuffer(file), file.name);
    }
    if (ext === 'mobi' || ext === 'azw3' || ext === 'azw' || ext === 'kf8' || ext === 'prc') {
      return parseMobiOrAzw3(await readFileAsArrayBuffer(file), file.name);
    }
    if (ext === 'docx') {
      return parseDocxToChapters(await readFileAsArrayBuffer(file), file.name);
    }
    if (ext === 'fb2') {
      return parseFb2ToChapters(await readFileAsText(file), file.name);
    }
    if (ext === 'md' || ext === 'markdown') {
      return parseMarkdownToChapters(await readFileAsText(file), file.name);
    }
    if (ext === 'html' || ext === 'htm' || ext === 'xhtml') {
      return parseHtmlToChapters(await readFileAsText(file), file.name);
    }
    if (ext === 'txt' || ext === 'text') {
      return parsePlainTextToChapters(await readFileAsText(file), file.name);
    }
    throw new Error(`Unsupported file ".${ext}". Supported formats: ${SUPPORTED_FORMATS_LABEL}.`);
  });

  if (result.chapters.length === 0) {
    throw new Error(result.warnings[0] || `No readable chapters found in "${file.name}".`);
  }

  return {
    ...result,
    cleanupStats: stats,
  };
}
