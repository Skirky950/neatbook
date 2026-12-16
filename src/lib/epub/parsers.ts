import { marked } from 'marked';
import { countWords, sanitizeHtmlToXhtml } from './sanitizer';
import type { BookMetadata, Chapter, ImportResult } from './types';

function makeId(prefix = 'ch'): string {
  return `${prefix}_${Math.random().toString(36).slice(2, 10)}`;
}

function stripFileExtension(filename: string): string {
  return filename.replace(/\.[^.]+$/, '').replace(/[-_]+/g, ' ').trim();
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
      const escaped = trimmed
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/\n/g, '<br />');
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

  // Split on top-level H1 headings (`# Title`) outside fenced code blocks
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

  // Filter out completely empty leading sections if a file started right with `# Title`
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

  // Remove the first H1 from body if we promoted it to chapter title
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

  // 1. Locate OPF via META-INF/container.xml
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

  // 2. Extract Dublin Core metadata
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

  // 3. Index manifest items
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

  // Extract cover image if found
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

  // 4. Walk spine reading order and sanitize each content chapter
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

    // Skip pure cover-image wrapper pages (no real text content)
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
