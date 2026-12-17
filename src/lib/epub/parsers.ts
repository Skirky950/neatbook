import { marked } from 'marked';
import { countWords, sanitizeHtmlToXhtml } from './sanitizer';
import type { BookMetadata, Chapter, CoverImage, ImportResult } from './types';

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

  const chapters: Chapter[] = [];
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
    const chapterTitle =
      headingEl?.textContent?.trim() ||
      htmlDoc.querySelector('title')?.textContent?.trim() ||
      `Chapter ${chapterCounter}`;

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
    });
    chapterCounter += 1;
  }

  if (chapters.length === 0) {
    warnings.push('No readable chapters were found in this EPUB.');
  }

  return {
    metadata,
    chapters,
    sourceLabel: filename,
    warnings,
  };
}

/**
 * Checks PalmDB Record 0 PalmDOC header encryption flag (`encryptionType !== 0`)
 * to detect DRM-protected `.mobi` / `.azw` / `.azw3` / `.prc` files cleanly before parsing.
 */
export function detectMobiDrm(bytes: Uint8Array): boolean {
  if (bytes.byteLength < 96) return false;
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const numRecords = view.getUint16(76, false);
  if (numRecords === 0 || 78 + numRecords * 8 > bytes.byteLength) return false;
  const rec0Offset = view.getUint32(78, false);
  if (rec0Offset + 14 > bytes.byteLength) return false;
  const encryptionType = view.getUint16(rec0Offset + 12, false);
  return encryptionType !== 0;
}

async function resolveCoverUrlToDataUrl(coverUrl: string | undefined): Promise<CoverImage | undefined> {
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

function splitLargeHtmlIntoChapters(rawHtml: string, fallbackTitle: string): Chapter[] {
  const parser = new DOMParser();
  const doc = parser.parseFromString(rawHtml, 'text/html');
  const body = doc.body;
  if (!body) return [];

  // Split by top-level heading elements (h1 or h2) if 2+ headings exist
  const children = Array.from(body.children);
  const headingTag =
    children.filter((el) => el.tagName.toLowerCase() === 'h1').length >= 2
      ? 'h1'
      : children.filter((el) => el.tagName.toLowerCase() === 'h2').length >= 2
        ? 'h2'
        : null;

  if (!headingTag) {
    const firstHeading = body.querySelector('h1, h2');
    const title = firstHeading?.textContent?.trim() || fallbackTitle;
    if (firstHeading && firstHeading.tagName.toLowerCase() === 'h1') {
      firstHeading.remove();
    }
    const xhtmlBody = sanitizeHtmlToXhtml(body.innerHTML);
    const wordCount = countWords(xhtmlBody);
    if (wordCount === 0) return [];
    return [
      {
        id: makeId(),
        title,
        rawContent: xhtmlBody,
        contentFormat: 'html',
        xhtmlBody,
        wordCount,
      },
    ];
  }

  const sections: Array<{ title: string; nodes: string[] }> = [];
  let current: { title: string; nodes: string[] } | null = null;

  for (const el of children) {
    if (el.tagName.toLowerCase() === headingTag) {
      if (current && current.nodes.length > 0) {
        sections.push(current);
      }
      current = {
        title: el.textContent?.trim() || `Chapter ${sections.length + 1}`,
        nodes: [],
      };
    } else {
      if (!current) {
        current = { title: fallbackTitle, nodes: [] };
      }
      current.nodes.push(el.outerHTML);
    }
  }
  if (current && current.nodes.length > 0) {
    sections.push(current);
  }

  return sections
    .map((sec, idx) => {
      const xhtmlBody = sanitizeHtmlToXhtml(sec.nodes.join('\n'));
      const wordCount = countWords(xhtmlBody);
      return {
        id: makeId(),
        title: sec.title || `Chapter ${idx + 1}`,
        rawContent: xhtmlBody,
        contentFormat: 'html' as const,
        xhtmlBody,
        wordCount,
      };
    })
    .filter((ch) => ch.wordCount > 0);
}

/**
 * Lazy-loads `@lingo-reader/mobi-parser` to unpack DRM-free `.mobi`, `.azw3`, `.azw`, `.kf8`,
 * and `.prc` files directly in the browser, preserving metadata, cover, and chapters while
 * sanitizing legacy markup for clean EPUB 3 output.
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

  const { initMobiFile, initKf8File } = await import('@lingo-reader/mobi-parser');
  const ext = filename.split('.').pop()?.toLowerCase() ?? 'mobi';
  const preferKf8 = ext === 'azw3' || ext === 'kf8';

  const openBook = async () => {
    try {
      return preferKf8 ? await initKf8File(bytes) : await initMobiFile(bytes);
    } catch (primaryErr) {
      const msg = primaryErr instanceof Error ? primaryErr.message.toLowerCase() : '';
      if (msg.includes('drm') || msg.includes('encrypt')) {
        throw new DrmProtectedError(
          `"${filename}" is DRM-protected. Neatbook can only convert DRM-free MOBI and AZW3 files.`
        );
      }
      try {
        return preferKf8 ? await initMobiFile(bytes) : await initKf8File(bytes);
      } catch (secondaryErr) {
        const msg2 = secondaryErr instanceof Error ? secondaryErr.message.toLowerCase() : '';
        if (msg2.includes('drm') || msg2.includes('encrypt')) {
          throw new DrmProtectedError(
            `"${filename}" is DRM-protected. Neatbook can only convert DRM-free MOBI and AZW3 files.`
          );
        }
        throw primaryErr;
      }
    }
  };

  const book = await openBook();
  const warnings: string[] = [];

  try {
    const rawMeta = book.getMetadata();
    const coverImage = await resolveCoverUrlToDataUrl(book.getCoverImage?.());
    const metadata: Partial<BookMetadata> = {
      title: rawMeta?.title?.trim() || stripFileExtension(filename),
      author:
        Array.isArray(rawMeta?.author) && rawMeta.author.length > 0
          ? rawMeta.author.filter(Boolean).join(', ')
          : 'Unknown Author',
      language: rawMeta?.language?.trim() || 'en',
      description: rawMeta?.description?.trim() || '',
      publisher: rawMeta?.publisher?.trim() || '',
      ...(coverImage ? { coverImage } : {}),
    };

    // Map TOC labels to spine chapter IDs whenever possible
    const tocLabelById = new Map<string, string>();
    const walkToc = (items: Array<{ label: string; href: string; children?: any[] }> = []) => {
      for (const item of items) {
        const resolved = item.href ? book.resolveHref?.(item.href) : undefined;
        if (resolved?.id && item.label && !tocLabelById.has(resolved.id)) {
          tocLabelById.set(resolved.id, item.label.trim());
        }
        if (Array.isArray(item.children) && item.children.length > 0) {
          walkToc(item.children);
        }
      }
    };
    walkToc(book.getToc?.() as Array<{ label: string; href: string; children?: any[] }>);

    const spine = book.getSpine?.() ?? [];
    const chapters: Chapter[] = [];
    const domParser = new DOMParser();

    for (let i = 0; i < spine.length; i++) {
      const spineItem = spine[i];
      const loaded = book.loadChapter(spineItem.id);
      if (!loaded?.html) continue;

      if (spine.length === 1) {
        const split = splitLargeHtmlIntoChapters(
          loaded.html,
          tocLabelById.get(spineItem.id) || metadata.title || 'Chapter 1'
        );
        chapters.push(...split);
        continue;
      }

      const doc = domParser.parseFromString(loaded.html, 'text/html');
      const headingEl = doc.querySelector('h1, h2');
      const chapterTitle =
        tocLabelById.get(spineItem.id) ||
        headingEl?.textContent?.trim() ||
        `Chapter ${chapters.length + 1}`;

      if (headingEl && headingEl.tagName.toLowerCase() === 'h1') {
        headingEl.remove();
      }

      const xhtmlBody = sanitizeHtmlToXhtml(doc.body?.innerHTML || loaded.html);
      const wordCount = countWords(xhtmlBody);
      if (wordCount === 0) continue;

      chapters.push({
        id: makeId(),
        title: chapterTitle,
        rawContent: xhtmlBody,
        contentFormat: 'html',
        xhtmlBody,
        wordCount,
      });
    }

    if (chapters.length === 0) {
      warnings.push('No readable chapters were extracted from this MOBI/AZW3 file.');
    }

    return {
      metadata,
      chapters,
      sourceLabel: filename,
      warnings,
    };
  } finally {
    book.destroy?.();
  }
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
  let result: ImportResult;

  if (ext === 'epub') {
    result = await parseExistingEpub(await readFileAsArrayBuffer(file), file.name);
  } else if (ext === 'mobi' || ext === 'azw3' || ext === 'azw' || ext === 'kf8' || ext === 'prc') {
    result = await parseMobiOrAzw3(await readFileAsArrayBuffer(file), file.name);
  } else if (ext === 'docx') {
    result = await parseDocxToChapters(await readFileAsArrayBuffer(file), file.name);
  } else if (ext === 'fb2') {
    result = parseFb2ToChapters(await readFileAsText(file), file.name);
  } else if (ext === 'md' || ext === 'markdown') {
    result = parseMarkdownToChapters(await readFileAsText(file), file.name);
  } else if (ext === 'html' || ext === 'htm' || ext === 'xhtml') {
    result = parseHtmlToChapters(await readFileAsText(file), file.name);
  } else if (ext === 'txt' || ext === 'text') {
    result = parsePlainTextToChapters(await readFileAsText(file), file.name);
  } else {
    throw new Error(`Unsupported file ".${ext}". Supported formats: ${SUPPORTED_FORMATS_LABEL}.`);
  }

  if (result.chapters.length === 0) {
    throw new Error(result.warnings[0] || `No readable chapters found in "${file.name}".`);
  }

  return result;
}
