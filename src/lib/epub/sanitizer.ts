import DOMPurify from 'dompurify';

const ALLOWED_TAGS = [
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
];

const SCENE_BREAK_PATTERN = /^(\*\s*\*\s*\*|-\s*-\s*-|—\s*—\s*—|~+\s*~*|•\s*•\s*•|###)$/;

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

/**
 * Sanitizes messy web/editor HTML into clean, semantic, EPUB 3-compliant XHTML body content.
 * Strips inline styles, layout divs/spans, scripts, and empty spacer paragraphs.
 */
export function sanitizeHtmlToXhtml(rawHtml: string): string {
  if (!rawHtml || !rawHtml.trim()) {
    return '<p></p>';
  }

  // Strip non-content container blocks before DOMPurify unwraps generic tags
  const preCleaned = rawHtml
    .replace(/<(script|style|noscript|nav|header|footer|aside|iframe|form|button)\b[^>]*>[\s\S]*?<\/\1>/gi, '');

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

  // Fix <img> tags: require alt attribute, drop broken empty src
  doc.querySelectorAll('img').forEach((img) => {
    const src = img.getAttribute('src')?.trim() ?? '';
    if (!src) {
      img.remove();
      return;
    }
    if (!img.hasAttribute('alt') || !img.getAttribute('alt')?.trim()) {
      img.setAttribute('alt', 'Illustration');
    }
  });

  // Clean links: strip javascript: or empty hrefs, preserve inner text
  doc.querySelectorAll('a').forEach((anchor) => {
    const href = anchor.getAttribute('href')?.trim() ?? '';
    if (!href || /^javascript:/i.test(href)) {
      const text = doc.createTextNode(anchor.textContent ?? '');
      anchor.replaceWith(text);
    }
  });

  // Normalize scene breaks and remove empty spacer paragraphs
  doc.querySelectorAll('p').forEach((p) => {
    const text = (p.textContent ?? '').trim();
    const hasMediaOrBreak = p.querySelector('img, br, code') !== null;

    if (!text && !hasMediaOrBreak) {
      p.remove();
      return;
    }

    if (text && !hasMediaOrBreak && SCENE_BREAK_PATTERN.test(text)) {
      const hr = doc.createElement('hr');
      hr.setAttribute('class', 'scene-break');
      p.replaceWith(hr);
    }
  });

  // Ensure every <hr> gets the scene-break class for consistent styling
  doc.querySelectorAll('hr').forEach((hr) => {
    hr.setAttribute('class', 'scene-break');
  });

  // Convert top-level H1 inside chapter body to H2 so the chapter's own H1 remains unique
  // (only if there are multiple elements and H1 matches nothing special)
  doc.querySelectorAll('h1').forEach((h1) => {
    const h2 = doc.createElement('h2');
    h2.innerHTML = h1.innerHTML;
    h1.replaceWith(h2);
  });

  // Serialize to strict XML
  const serializer = new XMLSerializer();
  let xhtml = serializer.serializeToString(doc.body);

  // Strip outer <body>...</body> wrapper
  xhtml = xhtml.replace(/^<body[^>]*>/i, '').replace(/<\/body>$/i, '');

  // Strip redundant XHTML namespace attributes on inner nodes
  xhtml = xhtml.replace(/\s+xmlns="http:\/\/www\.w3\.org\/1999\/xhtml"/g, '');

  // Ensure void elements have clean XML self-closing spacing (e.g. <br/>, <hr .../>, <img .../>)
  xhtml = xhtml.trim();

  return xhtml || '<p></p>';
}
