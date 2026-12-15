import { describe, it, expect } from 'vitest';
import JSZip from 'jszip';
import { sanitizeHtmlToXhtml, escapeXml, countWords } from '@/lib/epub/sanitizer';
import {
  parseMarkdownToChapters,
  parsePlainTextToChapters,
  parseHtmlToChapters,
  parseExistingEpub,
} from '@/lib/epub/parsers';
import { compileEpub } from '@/lib/epub/compiler';
import { runPreflight } from '@/lib/epub/preflight';
import { createSampleBook } from '@/lib/epub/sampleBook';
import { DEFAULT_TYPOGRAPHY, generateThemeCss } from '@/lib/epub/themes';

describe('EPUB Sanitizer & XHTML Hygiene', () => {
  it('strips inline styles, scripts, layout divs, and enforces strict XML self-closing tags', () => {
    const messyHtml = `
      <div style="font-size: 99px; color: red;" class="wrapper">
        <script>alert("xss")</script>
        <p style="margin: 20px">AT&T & "Quotes" <br> Next line</p>
        <p>   </p>
        <p>***</p>
        <img src="https://example.com/pic.jpg">
        <a href="javascript:void(0)">Bad Link</a>
      </div>
    `;

    const xhtml = sanitizeHtmlToXhtml(messyHtml);

    expect(xhtml).not.toContain('style=');
    expect(xhtml).not.toContain('<script');
    expect(xhtml).not.toContain('<div');
    expect(xhtml).toContain('AT&amp;T');
    expect(xhtml).toMatch(/<br\s*\/>/);
    expect(xhtml).toMatch(/<hr class="scene-break"\s*\/>/);
    expect(xhtml).toContain('alt="Illustration"');
    expect(xhtml).not.toContain('javascript:');
    expect(xhtml).toContain('Bad Link');
  });

  it('escapes XML special characters cleanly', () => {
    expect(escapeXml(`Tom & Jerry's <"Book">`)).toBe(
      'Tom &amp; Jerry&#39;s &lt;&quot;Book&quot;&gt;'
    );
  });

  it('counts words accurately', () => {
    expect(countWords('<p>Hello <strong>beautiful</strong> world!</p>')).toBe(3);
  });
});

describe('4-Way Input Parsers', () => {
  it('splits multi-chapter Markdown on top-level H1 headings while ignoring code fences', () => {
    const md = `# First Chapter

Hello world.

\`\`\`bash
# This is a bash comment, not a chapter!
echo "hi"
\`\`\`

# Second Chapter

Another paragraph.`;

    const result = parseMarkdownToChapters(md, 'my-novel.md');
    expect(result.chapters).toHaveLength(2);
    expect(result.chapters[0].title).toBe('First Chapter');
    expect(result.chapters[0].xhtmlBody).toContain('This is a bash comment');
    expect(result.chapters[1].title).toBe('Second Chapter');
    expect(result.metadata?.title).toBe('my novel');
  });

  it('auto-splits Plain Text manuscripts on chapter headings', () => {
    const txt = `Prologue

It was a dark and stormy night.

Chapter 1: The Harbor

Morning came quickly.

***

Then the bells rang.`;

    const result = parsePlainTextToChapters(txt);
    expect(result.chapters).toHaveLength(2);
    expect(result.chapters[0].title).toBe('Prologue');
    expect(result.chapters[1].title).toBe('Chapter 1: The Harbor');
    expect(result.chapters[1].xhtmlBody).toContain('class="scene-break"');
  });

  it('parses HTML articles and strips nav/footer cruft', () => {
    const html = `<html><head><title>Web Article</title></head><body>
      <nav><a href="/">Home</a></nav>
      <h1>Clean Reading</h1>
      <p style="color:blue">Paragraph one.</p>
      <footer>Copyright 2026</footer>
    </body></html>`;

    const result = parseHtmlToChapters(html);
    expect(result.chapters).toHaveLength(1);
    expect(result.chapters[0].title).toBe('Clean Reading');
    expect(result.chapters[0].xhtmlBody).toContain('Paragraph one.');
    expect(result.chapters[0].xhtmlBody).not.toContain('Copyright 2026');
    expect(result.chapters[0].xhtmlBody).not.toContain('Home');
  });
});

describe('EPUB 3 Compiler & Round-Trip Re-Theming', () => {
  it('produces a valid EPUB 3 archive with uncompressed mimetype, dcterms:modified, toc.xhtml, toc.ncx, and cover', async () => {
    const project = createSampleBook();
    project.metadata.title = 'Salt & Ink: A <Test> Edition';
    // Tiny 1x1 transparent PNG data URL
    project.metadata.coverImage = {
      filename: 'cover.png',
      mimeType: 'image/png',
      dataUrl:
        'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',
    };

    const compiled = await compileEpub(project);
    expect(compiled.sizeBytes).toBeGreaterThan(500);
    expect(compiled.filename).toBe('salt-ink-a-test-edition.epub');

    // Verify ZIP binary header starts with uncompressed "mimetype" entry
    const headerAscii = new TextDecoder('ascii').decode(compiled.uint8Array.slice(0, 80));
    expect(headerAscii).toContain('mimetypeapplication/epub+zip');

    // Inspect archive contents
    const zip = await JSZip.loadAsync(compiled.uint8Array);
    expect(await zip.file('mimetype')?.async('string')).toBe('application/epub+zip');
    expect(zip.file('META-INF/container.xml')).toBeTruthy();
    expect(zip.file('OEBPS/content.opf')).toBeTruthy();
    expect(zip.file('OEBPS/toc.xhtml')).toBeTruthy();
    expect(zip.file('OEBPS/toc.ncx')).toBeTruthy();
    expect(zip.file('OEBPS/Styles/theme.css')).toBeTruthy();
    expect(zip.file('OEBPS/Images/cover.png')).toBeTruthy();
    expect(zip.file('OEBPS/Text/cover.xhtml')).toBeTruthy();
    expect(zip.file('OEBPS/Text/chapter_001.xhtml')).toBeTruthy();
    expect(zip.file('OEBPS/Text/chapter_003.xhtml')).toBeTruthy();

    const opf = await zip.file('OEBPS/content.opf')!.async('string');
    expect(opf).toContain('version="3.0"');
    expect(opf).toContain('<dc:title>Salt &amp; Ink: A &lt;Test&gt; Edition</dc:title>');
    expect(opf).toMatch(/<meta property="dcterms:modified">\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z<\/meta>/);
    expect(opf).toContain('properties="cover-image"');
    expect(opf).toContain('<meta name="cover" content="cover-image"/>');

    // Verify every XML/XHTML file parses cleanly as strict application/xml
    const xmlPaths = [
      'META-INF/container.xml',
      'OEBPS/content.opf',
      'OEBPS/toc.xhtml',
      'OEBPS/toc.ncx',
      'OEBPS/Text/cover.xhtml',
      'OEBPS/Text/chapter_001.xhtml',
      'OEBPS/Text/chapter_002.xhtml',
      'OEBPS/Text/chapter_003.xhtml',
    ];
    const xmlParser = new DOMParser();
    for (const filePath of xmlPaths) {
      const content = await zip.file(filePath)!.async('string');
      const doc = xmlParser.parseFromString(content, 'application/xml');
      const parseError = doc.querySelector('parsererror');
      expect(parseError, `XML error in ${filePath}`).toBeNull();
    }

    // Round-trip: re-import the compiled EPUB via parseExistingEpub()
    const reimported = await parseExistingEpub(compiled.uint8Array, compiled.filename);
    expect(reimported.metadata?.title).toBe('Salt & Ink: A <Test> Edition');
    expect(reimported.metadata?.author).toBe('Mara Lindqvist');
    expect(reimported.metadata?.coverImage?.mimeType).toBe('image/png');
    expect(reimported.chapters).toHaveLength(3);
    expect(reimported.chapters[0].title).toBe('Lanterns on the Pier');
  });

  it('scopes preview CSS cleanly without leaking unscoped body rules or breaking typography', () => {
    const scoped = generateThemeCss(
      'kanagawa-dark',
      {
        ...DEFAULT_TYPOGRAPHY,
        fontSizeEm: 1.3,
        lineHeight: 1.85,
        marginPercent: 10,
        justifyText: false,
        customCss: 'blockquote { letter-spacing: 0.05em; }',
      },
      { scopeSelector: '.epub-preview-canvas' }
    );
    expect(scoped).toContain('.epub-preview-canvas {\n  font-family:');
    expect(scoped).toContain('font-size: 1.3em;');
    expect(scoped).toContain('line-height: 1.85;');
    expect(scoped).toContain('padding: 10%;');
    expect(scoped).toContain('text-align: left;');
    expect(scoped).toContain('.epub-preview-canvas blockquote { letter-spacing: 0.05em; }');
    expect(scoped).not.toContain('.epub-preview-canvas /*');
  });

  it('generates accurate preflight reports', () => {
    const sample = createSampleBook();
    const report = runPreflight(sample);
    expect(report.chapterCount).toBe(3);
    expect(report.totalWords).toBeGreaterThan(150);
    expect(report.checks.some((c) => c.id === 'spec' && c.status === 'pass')).toBe(true);
    expect(report.checks.some((c) => c.id === 'cover' && c.status === 'warn')).toBe(true);
  });
});
