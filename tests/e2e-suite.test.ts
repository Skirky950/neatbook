import { describe, it, expect, beforeEach } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import JSZip from 'jszip';
import {
  parseExistingEpub,
  parseHtmlToChapters,
  parseMarkdownToChapters,
  parsePlainTextToChapters,
} from '@/lib/epub/parsers';
import { compileEpub } from '@/lib/epub/compiler';
import { runPreflight } from '@/lib/epub/preflight';
import { DEFAULT_TYPOGRAPHY, generateThemeCss, PUBLIC_THEME_LIST, THEME_LIST } from '@/lib/epub/themes';
import { sanitizeHtmlToXhtml } from '@/lib/epub/sanitizer';
import {
  clearStoredLicense,
  getStoredLicense,
  verifyAndActivateLicense,
} from '@/lib/licensing';
import type { BookProject, ThemeId } from '@/lib/epub/types';

const SAMPLES_DIR = path.resolve(__dirname, '../samples');

const TINY_PNG_DATA_URL =
  'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';

/**
 * Helper: validates that every XML/XHTML file inside a compiled EPUB parses with zero XML errors
 * and conforms to EPUB 3 core packaging rules.
 */
async function assertValidEpub3Archive(bytes: Uint8Array, expectedChapterCount: number) {
  // 1. Uncompressed mimetype must appear at the very start of the ZIP binary
  const headerAscii = new TextDecoder('ascii').decode(bytes.slice(0, 80));
  expect(headerAscii).toContain('mimetypeapplication/epub+zip');

  const zip = await JSZip.loadAsync(bytes);
  expect(await zip.file('mimetype')?.async('string')).toBe('application/epub+zip');

  const requiredFiles = [
    'META-INF/container.xml',
    'OEBPS/content.opf',
    'OEBPS/toc.xhtml',
    'OEBPS/toc.ncx',
    'OEBPS/Styles/theme.css',
  ];

  for (const req of requiredFiles) {
    expect(zip.file(req), `Missing required EPUB file: ${req}`).toBeTruthy();
  }

  // Verify every chapter file exists
  for (let i = 1; i <= expectedChapterCount; i += 1) {
    const padded = String(i).padStart(3, '0');
    const chPath = `OEBPS/Text/chapter_${padded}.xhtml`;
    expect(zip.file(chPath), `Missing chapter file: ${chPath}`).toBeTruthy();
  }

  // Strict XML parse check on EVERY xml/xhtml/opf/ncx file in the archive
  const xmlParser = new DOMParser();
  const xmlFiles = Object.keys(zip.files).filter((name) =>
    /\.(xml|xhtml|opf|ncx)$/i.test(name)
  );
  expect(xmlFiles.length).toBeGreaterThanOrEqual(4 + expectedChapterCount);

  for (const filePath of xmlFiles) {
    const content = await zip.file(filePath)!.async('string');
    const doc = xmlParser.parseFromString(content, 'application/xml');
    const err = doc.querySelector('parsererror');
    expect(err, `XML parser error in ${filePath}: ${err?.textContent ?? ''}`).toBeNull();
  }

  // Verify mandatory EPUB 3 dcterms:modified timestamp
  const opf = await zip.file('OEBPS/content.opf')!.async('string');
  expect(opf).toMatch(
    /<meta property="dcterms:modified">\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z<\/meta>/
  );
  return zip;
}

describe('E2E File Format Pipelines', () => {
  it('HTML (.html): imports samples/messy-web-article.html, strips junk & compiles valid EPUB 3', async () => {
    const rawHtml = fs.readFileSync(path.join(SAMPLES_DIR, 'messy-web-article.html'), 'utf8');
    const imported = parseHtmlToChapters(rawHtml, 'messy-web-article.html');

    expect(imported.chapters).toHaveLength(1);
    const ch = imported.chapters[0];
    expect(ch.title).toBe("The Clockmaker's Ledger");
    expect(ch.wordCount).toBeGreaterThan(100);

    // Verify messy web chrome & XSS/styles were stripped
    expect(ch.xhtmlBody).not.toContain('Subscribe Now');
    expect(ch.xhtmlBody).not.toContain('Tracking pixel');
    expect(ch.xhtmlBody).not.toContain('Buy 500 Fonts');
    expect(ch.xhtmlBody).not.toContain('MessyBlog Inc.');
    expect(ch.xhtmlBody).not.toContain('style=');
    expect(ch.xhtmlBody).not.toContain('javascript:');
    expect(ch.xhtmlBody).not.toContain('<div');

    // Verify legitimate content, entities, links, scene breaks, and lists survived cleanly
    expect(ch.xhtmlBody).toContain('Baker &amp; Taylor');
    expect(ch.xhtmlBody).toContain('https://example.com/observatory');
    expect(ch.xhtmlBody).toMatch(/<hr class="scene-break"\s*\/>/);
    expect(ch.xhtmlBody).toContain('<ul>');
    expect(ch.xhtmlBody).toContain('<code>delta_t = k * (T - T0)^2</code>');

    const project: BookProject = {
      metadata: {
        title: imported.metadata?.title || "The Clockmaker's Ledger",
        author: 'Arthur Pendelton',
        language: 'en',
        description: 'Sanitized from messy web HTML.',
        publisher: 'Neatbook E2E',
        identifier: 'urn:uuid:e2e-html-001',
      },
      chapters: imported.chapters,
      themeId: 'classic-serif',
      typography: { ...DEFAULT_TYPOGRAPHY },
    };

    const compiled = await compileEpub(project);
    await assertValidEpub3Archive(compiled.uint8Array, 1);
  });

  it('Markdown (.md): imports samples/multi-chapter-draft.md, splits 3 chapters & compiles valid EPUB 3', async () => {
    const rawMd = fs.readFileSync(path.join(SAMPLES_DIR, 'multi-chapter-draft.md'), 'utf8');
    const imported = parseMarkdownToChapters(rawMd, 'multi-chapter-draft.md');

    expect(imported.chapters).toHaveLength(3);
    expect(imported.chapters.map((c) => c.title)).toEqual([
      'The Northbound Ferry',
      'Notes from the Chartroom',
      'Arrival at Dusk',
    ]);
    expect(imported.chapters[0].xhtmlBody).toContain('<blockquote>');
    expect(imported.chapters[0].xhtmlBody).toMatch(/<hr class="scene-break"\s*\/>/);
    expect(imported.chapters[1].xhtmlBody).toContain('<pre><code>');

    const project: BookProject = {
      metadata: {
        title: 'Northbound Crossing',
        author: 'Elena Lind',
        language: 'en',
        description: 'Multi-chapter Markdown E2E test.',
        publisher: 'Neatbook E2E',
        identifier: 'urn:uuid:e2e-md-001',
        coverImage: {
          filename: 'cover.png',
          mimeType: 'image/png',
          dataUrl: TINY_PNG_DATA_URL,
        },
      },
      chapters: imported.chapters,
      themeId: 'technical-code',
      typography: { ...DEFAULT_TYPOGRAPHY, paragraphStyle: 'block-spaced' },
    };

    const compiled = await compileEpub(project);
    const zip = await assertValidEpub3Archive(compiled.uint8Array, 3);
    expect(zip.file('OEBPS/Images/cover.png')).toBeTruthy();
    expect(zip.file('OEBPS/Text/cover.xhtml')).toBeTruthy();
  });

  it('Plain Text (.txt): auto-splits Prologue, Chapters 1-2, and Epilogue & compiles valid EPUB 3', async () => {
    const rawTxt = fs.readFileSync(path.join(SAMPLES_DIR, 'manuscript.txt'), 'utf8');
    const imported = parsePlainTextToChapters(rawTxt, 'manuscript.txt');

    expect(imported.chapters).toHaveLength(4);
    expect(imported.chapters.map((c) => c.title)).toEqual([
      'Prologue',
      'Chapter 1: The Signal Lamp',
      'Chapter 2: Morning Tide',
      'Epilogue',
    ]);
    expect(imported.chapters[1].xhtmlBody).toMatch(/<hr class="scene-break"\s*\/>/);

    const project: BookProject = {
      metadata: {
        title: 'The Signal Lamp',
        author: 'Hannah Berg',
        language: 'en',
        description: '',
        publisher: '',
        identifier: 'urn:uuid:e2e-txt-001',
      },
      chapters: imported.chapters,
      themeId: 'eink-crisp',
      typography: { ...DEFAULT_TYPOGRAPHY, deviceProfile: 'kindle' },
    };

    const compiled = await compileEpub(project);
    await assertValidEpub3Archive(compiled.uint8Array, 4);
  });

  it('Existing EPUB (.epub): unpacks messy legacy OPS/ EPUB, strips inline CSS, preserves cover & re-compiles', async () => {
    // Build a messy legacy EPUB with non-standard OPS/ folder and inline styles
    const legacyZip = new JSZip();
    legacyZip.file('mimetype', 'application/epub+zip', { compression: 'STORE' });
    legacyZip.folder('META-INF')!.file(
      'container.xml',
      `<?xml version="1.0"?>
      <container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container">
        <rootfiles>
          <rootfile full-path="OPS/package.opf" media-type="application/oebps-package+xml"/>
        </rootfiles>
      </container>`
    );
    const ops = legacyZip.folder('OPS')!;
    const pngBytes = Uint8Array.from(atob(TINY_PNG_DATA_URL.split(',')[1]), (c) => c.charCodeAt(0));
    ops.folder('img')!.file('front.png', pngBytes);
    ops.folder('xhtml')!.file(
      'ch1.xhtml',
      `<?xml version="1.0" encoding="utf-8"?>
      <html xmlns="http://www.w3.org/1999/xhtml">
        <head><title>Legacy Ch 1</title></head>
        <body>
          <h1 style="color:red">Storm Over Bristol</h1>
          <div style="font-size:9px;color:#555"><p style="margin:40px">Salt &amp; timber creaked under the gale.</p><p>&nbsp;</p></div>
        </body>
      </html>`
    );
    ops.file(
      'package.opf',
      `<?xml version="1.0" encoding="utf-8"?>
      <package xmlns="http://www.idpf.org/2007/opf" version="2.0" unique-identifier="uid">
        <metadata xmlns:dc="http://purl.org/dc/elements/1.1/">
          <dc:title>Bristol Tales</dc:title>
          <dc:creator>C. Marlowe</dc:creator>
          <dc:language>en</dc:language>
          <meta name="cover" content="cov"/>
        </metadata>
        <manifest>
          <item id="cov" href="img/front.png" media-type="image/png"/>
          <item id="c1" href="xhtml/ch1.xhtml" media-type="application/xhtml+xml"/>
        </manifest>
        <spine>
          <itemref idref="c1"/>
        </spine>
      </package>`
    );

    const legacyBytes = await legacyZip.generateAsync({ type: 'uint8array' });
    const imported = await parseExistingEpub(legacyBytes, 'bristol-legacy.epub');

    expect(imported.metadata?.title).toBe('Bristol Tales');
    expect(imported.metadata?.author).toBe('C. Marlowe');
    expect(imported.metadata?.coverImage?.mimeType).toBe('image/png');
    expect(imported.chapters).toHaveLength(1);
    expect(imported.chapters[0].title).toBe('Storm Over Bristol');
    expect(imported.chapters[0].xhtmlBody).not.toContain('style=');
    expect(imported.chapters[0].xhtmlBody).not.toContain('<div');
    expect(imported.chapters[0].xhtmlBody).toContain('Salt &amp; timber');

    // Re-theme and compile into clean EPUB 3
    const rethemed: BookProject = {
      metadata: {
        title: imported.metadata!.title!,
        author: imported.metadata!.author!,
        language: imported.metadata!.language || 'en',
        description: '',
        publisher: 'Neatbook',
        identifier: 'urn:uuid:e2e-retheme-001',
        coverImage: imported.metadata!.coverImage,
      },
      chapters: imported.chapters,
      themeId: 'kanagawa-dark',
      typography: { ...DEFAULT_TYPOGRAPHY, fontSizeEm: 1.15, lineHeight: 1.75 },
    };

    const compiled = await compileEpub(rethemed);
    const zip = await assertValidEpub3Archive(compiled.uint8Array, 1);
    const css = await zip.file('OEBPS/Styles/theme.css')!.async('string');
    expect(css).toContain('#1f1f28');
    expect(css).toContain('font-size: 1.15em');
  });
});

describe('E2E Themes, Preflight, Security & Licensing', () => {
  beforeEach(() => {
    clearStoredLicense();
  });

  it('generates valid EPUB and preview-scoped CSS for all 6 themes and typography combinations', () => {
    for (const theme of THEME_LIST) {
      const epubCss = generateThemeCss(theme.id as ThemeId, {
        ...DEFAULT_TYPOGRAPHY,
        fontSizeEm: 1.25,
        lineHeight: 1.8,
        marginPercent: 8,
        dropCaps: true,
        justifyText: false,
        headingStyle: 'editorial-left',
        sceneBreak: 'fleuron',
        deviceProfile: 'kobo',
        customCss: 'p { letter-spacing: 0.01em; }',
      });
      expect(epubCss).toContain('@charset "UTF-8";');
      expect(epubCss).toContain('font-size: 1.25em;');
      expect(epubCss).toContain('line-height: 1.8;');
      expect(epubCss).toContain('padding: 8%;');
      expect(epubCss).toContain('content: "❦";');

      const scoped = generateThemeCss(
        theme.id as ThemeId,
        {
          ...DEFAULT_TYPOGRAPHY,
          fontSizeEm: 1.25,
          lineHeight: 1.8,
          marginPercent: 8,
          customCss: 'p { letter-spacing: 0.01em; }',
        },
        { scopeSelector: '.epub-preview-canvas' }
      );
      expect(scoped).toContain('.epub-preview-canvas {\n  font-family:');
      expect(scoped).toContain('.epub-preview-canvas p { letter-spacing: 0.01em; }');
      expect(scoped).not.toContain('/*');
    }
  });

  it('neutralizes XSS payloads and handles corrupt EPUBs safely', async () => {
    const xss = `<img src="x" onerror="alert(1)"><svg onload="alert(2)"></svg><iframe src="https://evil.test"></iframe><p>Safe text</p>`;
    const clean = sanitizeHtmlToXhtml(xss);
    expect(clean).not.toContain('onerror');
    expect(clean).not.toContain('onload');
    expect(clean).not.toContain('<iframe');
    expect(clean).toContain('Safe text');

    const badZip = new JSZip();
    badZip.file('hello.txt', 'not an epub');
    const badBytes = await badZip.generateAsync({ type: 'uint8array' });
    await expect(parseExistingEpub(badBytes, 'bad.epub')).rejects.toThrow(
      /missing META-INF\/container\.xml/i
    );
  });

  it('reports pass, warn, and fail statuses accurately in Preflight', () => {
    const emptyBook: BookProject = {
      metadata: {
        title: '',
        author: '',
        language: 'en',
        description: '',
        publisher: '',
        identifier: 'urn:uuid:empty',
      },
      chapters: [],
      themeId: 'classic-serif',
      typography: { ...DEFAULT_TYPOGRAPHY },
    };

    const report = runPreflight(emptyBook);
    expect(report.checks.find((c) => c.id === 'metadata')?.status).toBe('warn');
    expect(report.checks.find((c) => c.id === 'chapters')?.status).toBe('fail');
    expect(report.checks.find((c) => c.id === 'cover')?.status).toBe('warn');
  });

  it('hides parked Pro themes in public UI while preserving license verification logic', async () => {
    expect(THEME_LIST).toHaveLength(6);
    expect(PUBLIC_THEME_LIST).toHaveLength(3);
    expect(PUBLIC_THEME_LIST.every((t) => !t.isPro)).toBe(true);

    const bad = await verifyAndActivateLicense('BAD-KEY-123');
    expect(bad.ok).toBe(false);

    const ok = await verifyAndActivateLicense('NEATBOOK-PRO-DEMO');
    expect(ok.ok).toBe(true);
    expect(getStoredLicense().isPro).toBe(true);

    clearStoredLicense();
    expect(getStoredLicense().source).toBe('paywall-disabled');
  });
});
