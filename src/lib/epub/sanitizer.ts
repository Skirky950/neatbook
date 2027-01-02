import DOMPurify from 'dompurify';
import type { CleanupStats } from './types';

let activeCleanupStats: CleanupStats | null = null;

/**
 * Runs an async (or sync) import parser while tallying real formatting fixes
 * performed by `sanitizeHtmlToXhtml` and `cleanTextPunctuation`.
 */
export async function collectCleanupStats<T>(
  fn: () => Promise<T> | T
): Promise<{ result: T; stats: CleanupStats }> {
  const stats: CleanupStats = {
    inlineStylesRemoved: 0,
    lineBreaksCleaned: 0,
    quotesRepaired: 0,
  };
  const previous = activeCleanupStats;
  activeCleanupStats = stats;
  try {
    const result = await fn();
    return { result, stats };
  } finally {
    activeCleanupStats = previous;
  }
}

/**
 * Formats a concise, plain-English 1-line summary of what Neatbook repaired on import.
 * Returns null if no cleanup actions occurred.
 */
export function formatCleanupSummary(
  stats: CleanupStats | undefined,
  chapterCount: number
): string | null {
  if (!stats) return null;
  const parts: string[] = [];
  if (stats.inlineStylesRemoved > 0) {
    parts.push(
      `${stats.inlineStylesRemoved.toLocaleString()} locked ${stats.inlineStylesRemoved === 1 ? 'style' : 'styles'}`
    );
  }
  if (stats.lineBreaksCleaned > 0) {
    parts.push(
      `${stats.lineBreaksCleaned.toLocaleString()} stray line ${stats.lineBreaksCleaned === 1 ? 'break' : 'breaks'}`
    );
  }
  if (stats.quotesRepaired > 0) {
    parts.push(
      `${stats.quotesRepaired.toLocaleString()} misplaced ${stats.quotesRepaired === 1 ? 'quote' : 'quotes'}`
    );
  }
  if (parts.length === 0) return null;

  const list =
    parts.length === 1
      ? parts[0]
      : parts.length === 2
        ? `${parts[0]} and ${parts[1]}`
        : `${parts.slice(0, -1).join(', ')}, and ${parts[parts.length - 1]}`;

  if (chapterCount > 1) {
    return `Cleaned ${list}, and organized ${chapterCount.toLocaleString()} chapters.`;
  }
  return `Cleaned ${list}.`;
}

const ALLOWED_TAGS = [
  'div',
  'p',
  'h1',
  'h2',
  'h3',
  'h4',
  'h5',
  'h6',
  'br',
  'hr',
  'b',
  'i',
  'strong',
  'em',
  'u',
  's',
  'del',
  'sub',
  'sup',
  'a',
  'img',
  'ul',
  'ol',
  'li',
  'blockquote',
  'pre',
  'code',
  'figure',
  'figcaption',
  'table',
  'thead',
  'tbody',
  'tfoot',
  'tr',
  'th',
  'td',
  'dl',
  'dt',
  'dd',
  'cite',
  'q',
  'abbr',
];

const BLOCK_TAG_NAMES = new Set([
  'div',
  'p',
  'h1',
  'h2',
  'h3',
  'h4',
  'h5',
  'h6',
  'hr',
  'ul',
  'ol',
  'li',
  'blockquote',
  'pre',
  'figure',
  'figcaption',
  'table',
  'dl',
]);

const FORBID_ATTR = [
  'style',
  'class',
  'id',
  'width',
  'height',
  'align',
  'valign',
  'bgcolor',
  'color',
  'border',
  'cellpadding',
  'cellspacing',
  'target',
  'onclick',
  'onload',
  'onerror',
  'filepos',
  'recindex',
  'mediarecindex',
];

const SCENE_BREAK_PATTERN = /^(\*\s*\*\s*\*|-\s*-\s*-|—\s*—\s*—|~+\s*~*|•\s*•\s*•|###|\*\*\*)$/;

/**
 * Normalizes legacy Windows-1252 C1 punctuation codes/entities and repairs
 * pre-corrupted intra-word U+FFFD replacement diamonds (e.g. "Cartographer\uFFFDs" -> "Cartographer’s").
 */
export function cleanTextPunctuation(value: string): string {
  if (!value) return value;
  let repaired = 0;
  const count = (_match: string, replacement: string) => {
    repaired += 1;
    return replacement;
  };
  const out = value
    .replace(/&#(?:133|x85);|\u0085/gi, (m) => count(m, '…'))
    .replace(/&#(?:145|x91);|\u0091/gi, (m) => count(m, '‘'))
    .replace(/&#(?:146|x92);|\u0092/gi, (m) => count(m, '’'))
    .replace(/&#(?:147|x93);|\u0093/gi, (m) => count(m, '“'))
    .replace(/&#(?:148|x94);|\u0094/gi, (m) => count(m, '”'))
    .replace(/&#(?:150|x96);|\u0096/gi, (m) => count(m, '–'))
    .replace(/&#(?:151|x97);|\u0097/gi, (m) => count(m, '—'))
    .replace(/([A-Za-z])\uFFFD([A-Za-z]{1,3}\b)/g, (_, a, b) => {
      repaired += 1;
      return `${a}’${b}`;
    })
    .replace(/\b([A-Za-z])\uFFFD([A-Z][a-z]+)/g, (_, a, b) => {
      repaired += 1;
      return `${a}’${b}`;
    });
  if (activeCleanupStats && repaired > 0) {
    activeCleanupStats.quotesRepaired += repaired;
  }
  return out;
}

const DECORATIVE_BANNER_REGEX =
  /^[\[\(\{<]?\s*[:*=~_\-#•·]{2,}\s*([A-Za-z0-9](?:[^:\n]*?[A-Za-z0-9!?.'"’)])?)\s*[:*=~_\-#•·]{2,}\s*[\]\)\}>]?$/;

function toReadableBannerTitle(raw: string): string {
  const cleaned = cleanTextPunctuation(raw.replace(/\s+/g, ' ').trim());
  // Convert pure ALL-CAPS banners ("AUTHOR'S NOTE", "CHAPTER 1") into clean Title Case
  if (cleaned === cleaned.toUpperCase() && /[A-Z]{2,}/.test(cleaned)) {
    // Keep pure Roman numerals uppercase (I, II, III, IV...)
    if (/^[IVXLCDM]+$/.test(cleaned)) return cleaned;
    return cleaned
      .toLowerCase()
      .replace(/(^|[\s\-—–("‘'’])([a-z])/g, (_, sep: string, ch: string) => `${sep}${ch.toUpperCase()}`)
      .replace(/([’'])([A-Z])\b/g, (_, ap: string, ch: string) => `${ap}${ch.toLowerCase()}`);
  }
  return cleaned;
}

/**
 * Extracts a clean title from legacy ASCII decorative banners such as:
 *   `[::: AUTHOR'S NOTE ::::::::::::::::::::::::::::::::::::::::::]` -> `"Author's Note"`
 *   `[::: CHAPTER 1 ::::::::::::::::::::::::::::::::::::::::::::::]` -> `"Chapter 1"`
 *   `*** PROLOGUE ***` -> `"Prologue"`
 */
export function extractDecorativeBannerTitle(text: string): string | null {
  const trimmed = text.replace(/\s+/g, ' ').trim();
  if (!trimmed || trimmed.length > 140) return null;
  const match = trimmed.match(DECORATIVE_BANNER_REGEX);
  if (!match) return null;
  const inner = match[1].trim();
  if (!inner || inner.length > 80) return null;
  return toReadableBannerTitle(inner);
}

/**
 * Escapes XML special characters for safe insertion into XML text nodes and attributes.
 */
export function escapeXml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/**
 * Counts words from an HTML or plain-text string.
 */
export function countWords(htmlOrText: string): number {
  const plain = htmlOrText
    .replace(/<[^>]+>/g, ' ')
    .replace(/&[a-z0-9#]+;/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (!plain) return 0;
  return plain.split(' ').length;
}

function hasBlockChild(el: Element): boolean {
  return Array.from(el.children).some((child) => BLOCK_TAG_NAMES.has(child.tagName.toLowerCase()));
}

function trimEdgeBreaks(el: Element): void {
  // Remove leading <br> and empty whitespace text nodes
  while (el.firstChild) {
    const first = el.firstChild;
    if (first.nodeType === 3 && !(first.textContent ?? '').trim()) {
      first.remove();
    } else if (first.nodeType === 1 && (first as Element).tagName.toLowerCase() === 'br') {
      first.remove();
    } else {
      break;
    }
  }
  // Remove trailing <br> and empty whitespace text nodes
  while (el.lastChild) {
    const last = el.lastChild;
    if (last.nodeType === 3 && !(last.textContent ?? '').trim()) {
      last.remove();
    } else if (last.nodeType === 1 && (last as Element).tagName.toLowerCase() === 'br') {
      last.remove();
    } else {
      break;
    }
  }
}

/**
 * Splits a `<p>` element containing runs of 2+ `<br>` tags (or `<br>` separated paragraphs
 * common in MOBI6 / legacy HTML) into clean separate `<p>` elements.
 */
function splitParagraphOnDoubleBreaks(doc: Document, p: Element): void {
  const children = Array.from(p.childNodes);
  const groups: Node[][] = [[]];
  let i = 0;

  while (i < children.length) {
    const node = children[i];
    if (node.nodeType === 1 && (node as Element).tagName.toLowerCase() === 'br') {
      // Count consecutive <br> tags (ignoring whitespace text nodes between them)
      let j = i + 1;
      let brCount = 1;
      while (j < children.length) {
        const next = children[j];
        if (next.nodeType === 3 && !(next.textContent ?? '').trim()) {
          j += 1;
        } else if (next.nodeType === 1 && (next as Element).tagName.toLowerCase() === 'br') {
          brCount += 1;
          j += 1;
        } else {
          break;
        }
      }

      if (brCount >= 2) {
        groups.push([]);
        i = j;
        continue;
      }
    }

    groups[groups.length - 1].push(node);
    i += 1;
  }

  if (groups.length <= 1) {
    trimEdgeBreaks(p);
    return;
  }

  const fragment = doc.createDocumentFragment();
  for (const group of groups) {
    const nextP = doc.createElement('p');
    for (const n of group) {
      nextP.appendChild(n);
    }
    trimEdgeBreaks(nextP);
    if ((nextP.textContent ?? '').trim() || nextP.querySelector('img, code')) {
      fragment.appendChild(nextP);
    }
  }
  p.replaceWith(fragment);
}

/**
 * Wraps bare inline nodes sitting directly inside `<body>` (common in MOBI6 exports
 * where `<div>` or `<font>` wrappers were stripped) into clean `<p>` elements,
 * splitting whenever `<br>` breaks occur.
 */
function wrapBareBodyInlineNodes(doc: Document): void {
  const body = doc.body;
  const nodes = Array.from(body.childNodes);
  let inlineBuffer: Node[] = [];

  const flushInlineBuffer = (beforeNode: Node | null) => {
    if (inlineBuffer.length === 0) return;
    const p = doc.createElement('p');
    for (const n of inlineBuffer) {
      p.appendChild(n);
    }
    inlineBuffer = [];
    trimEdgeBreaks(p);
    if ((p.textContent ?? '').trim() || p.querySelector('img, code')) {
      body.insertBefore(p, beforeNode);
      splitParagraphOnDoubleBreaks(doc, p);
    }
  };

  for (const node of nodes) {
    const isBlock =
      node.nodeType === 1 && BLOCK_TAG_NAMES.has((node as Element).tagName.toLowerCase());
    if (isBlock) {
      flushInlineBuffer(node);
    } else {
      inlineBuffer.push(node);
    }
  }
  flushInlineBuffer(null);
}

/**
 * Sanitizes messy web/editor/MOBI HTML into clean, semantic, EPUB 3-compliant XHTML body content.
 * Strips inline styles, layout divs/spans, scripts, Mobipocket cruft, stray `<br />` clutter,
 * and empty spacer paragraphs.
 */
export function sanitizeHtmlToXhtml(rawHtml: string): string {
  if (!rawHtml || !rawHtml.trim()) {
    return '<p></p>';
  }

  let inputBrCount = 0;
  if (activeCleanupStats) {
    const styleMatches = rawHtml.match(/\sstyle\s*=\s*["']|<font\b|<style\b/gi);
    if (styleMatches) {
      activeCleanupStats.inlineStylesRemoved += styleMatches.length;
    }
    const brMatches = rawHtml.match(/<br\b/gi);
    inputBrCount = brMatches ? brMatches.length : 0;
  }

  // Strip non-content blocks, normalize Windows-1252/U+FFFD punctuation,
  // and strip Mobipocket-specific XML tags before DOMPurify
  const preCleaned = cleanTextPunctuation(
    rawHtml.replace(
      /<(script|style|noscript|nav|header|footer|aside|iframe|form|button)\b[^>]*>[\s\S]*?<\/\1>/gi,
      ''
    )
  )
    .replace(/<\/?mbp:[^>]*>/gi, '')
    .replace(/<a\b[^>]*>\s*<\/a>/gi, '');

  // Safe fallback when invoked in SSR (Node.js without DOM APIs)
  if (
    typeof window === 'undefined' ||
    typeof DOMParser === 'undefined' ||
    typeof XMLSerializer === 'undefined' ||
    typeof DOMPurify?.sanitize !== 'function'
  ) {
    return preCleaned.trim() || '<p></p>';
  }

  const cleanHtml = DOMPurify.sanitize(preCleaned, {
    ALLOWED_TAGS,
    ALLOWED_ATTR: ['href', 'src', 'alt', 'title', 'colspan', 'rowspan'],
    FORBID_ATTR,
    ALLOW_DATA_ATTR: false,
  });

  const parser = new DOMParser();
  const doc = parser.parseFromString(cleanHtml, 'text/html');

  // Normalize <div> elements (bottom-up): leaf divs become <p>, wrapper divs are unwrapped
  const allDivs = Array.from(doc.querySelectorAll('div')).reverse();
  for (const div of allDivs) {
    if (!hasBlockChild(div)) {
      const p = doc.createElement('p');
      while (div.firstChild) {
        p.appendChild(div.firstChild);
      }
      div.replaceWith(p);
    } else {
      const frag = doc.createDocumentFragment();
      while (div.firstChild) {
        frag.appendChild(div.firstChild);
      }
      div.replaceWith(frag);
    }
  }

  // Wrap any loose text/inline nodes directly under <body> into clean <p> elements
  wrapBareBodyInlineNodes(doc);

  // Fix <img> tags: require alt attribute, drop empty or unresolvable blob/local srcs
  doc.querySelectorAll('img').forEach((img) => {
    const src = img.getAttribute('src')?.trim() ?? '';
    if (!src || /^(blob:|file:|kindle:|recindex:)/i.test(src)) {
      img.remove();
      return;
    }
    if (!img.hasAttribute('alt') || !img.getAttribute('alt')?.trim()) {
      img.setAttribute('alt', 'Illustration');
    }
  });

  // Clean links: strip javascript:, empty, or broken internal filepos hrefs while preserving text
  doc.querySelectorAll('a').forEach((anchor) => {
    const href = anchor.getAttribute('href')?.trim() ?? '';
    if (!href || /^(javascript:|blob:|kindle:)/i.test(href)) {
      const text = doc.createTextNode(anchor.textContent ?? '');
      anchor.replaceWith(text);
    }
  });

  // Split double-<br> runs inside paragraphs into proper <p> elements and trim edge <br>s
  Array.from(doc.querySelectorAll('p')).forEach((p) => {
    splitParagraphOnDoubleBreaks(doc, p);
  });

  // Trim stray edge <br> tags inside headings, blockquotes, and list items
  doc.querySelectorAll('h1, h2, h3, h4, h5, h6, blockquote, li').forEach((el) => {
    trimEdgeBreaks(el);
  });

  // Remove excessive single <br> tags inside regular paragraphs (not inside blockquote poetry/pre)
  // when a paragraph contains multiple prose lines separated by single <br> tags
  Array.from(doc.querySelectorAll('p')).forEach((p) => {
    if (p.closest('blockquote, pre, td, th')) return;
    const brs = Array.from(p.querySelectorAll('br'));
    if (brs.length === 0) return;

    // If a paragraph has long prose lines separated by <br> (avg segment > 45 chars),
    // split them into clean paragraphs instead of keeping raw <br /> tags
    const rawText = p.textContent ?? '';
    const avgSegmentLen = rawText.trim().length / (brs.length + 1);
    if (avgSegmentLen >= 45) {
      const parts: Node[][] = [[]];
      for (const child of Array.from(p.childNodes)) {
        if (child.nodeType === 1 && (child as Element).tagName.toLowerCase() === 'br') {
          parts.push([]);
        } else {
          parts[parts.length - 1].push(child);
        }
      }
      const frag = doc.createDocumentFragment();
      for (const part of parts) {
        const nextP = doc.createElement('p');
        part.forEach((n) => nextP.appendChild(n));
        trimEdgeBreaks(nextP);
        if ((nextP.textContent ?? '').trim() || nextP.querySelector('img, code')) {
          frag.appendChild(nextP);
        }
      }
      p.replaceWith(frag);
    }
  });

  // Normalize scene breaks and remove empty / <br>-only spacer paragraphs
  doc.querySelectorAll('p').forEach((p) => {
    trimEdgeBreaks(p);
    const text = (p.textContent ?? '').trim();
    const hasMedia = p.querySelector('img, code') !== null;

    if (!text && !hasMedia) {
      p.remove();
      return;
    }

    if (text && !hasMedia && SCENE_BREAK_PATTERN.test(text)) {
      const hr = doc.createElement('hr');
      hr.setAttribute('class', 'scene-break');
      p.replaceWith(hr);
      return;
    }

    const bannerTitle = text && !hasMedia ? extractDecorativeBannerTitle(text) : null;
    if (bannerTitle) {
      const h2 = doc.createElement('h2');
      h2.textContent = bannerTitle;
      p.replaceWith(h2);
    }
  });

  // Remove any stray top-level <br> elements sitting directly under <body>
  Array.from(doc.body.children).forEach((el) => {
    if (el.tagName.toLowerCase() === 'br') el.remove();
  });

  // Ensure every <hr> gets the scene-break class and collapse adjacent duplicate <hr>s
  let prevWasHr = false;
  Array.from(doc.body.children).forEach((el) => {
    if (el.tagName.toLowerCase() === 'hr') {
      if (prevWasHr) {
        el.remove();
      } else {
        el.setAttribute('class', 'scene-break');
        prevWasHr = true;
      }
    } else {
      prevWasHr = false;
    }
  });

  doc.querySelectorAll('hr').forEach((hr) => {
    hr.setAttribute('class', 'scene-break');
  });

  // Convert H1 inside chapter body to H2 so the chapter's own H1 remains unique
  doc.querySelectorAll('h1').forEach((h1) => {
    const h2 = doc.createElement('h2');
    h2.innerHTML = h1.innerHTML;
    h1.replaceWith(h2);
  });

  // Serialize to strict XML
  const serializer = new XMLSerializer();
  let xhtml = serializer.serializeToString(doc.body);

  xhtml = xhtml.replace(/^<body[^>]*>/i, '').replace(/<\/body>$/i, '');
  xhtml = xhtml.replace(/\s+xmlns="http:\/\/www\.w3\.org\/1999\/xhtml"/g, '');
  xhtml = xhtml.trim();

  if (activeCleanupStats && inputBrCount > 0) {
    const remainingBr = (xhtml.match(/<br\b/gi) || []).length;
    const cleanedBr = Math.max(0, inputBrCount - remainingBr);
    activeCleanupStats.lineBreaksCleaned += cleanedBr;
  }

  return xhtml || '<p></p>';
}
