import { getChapterDesign } from './chapterDesigns';
import { needsChapterNumberLabel } from './parsers';
import { escapeXml } from './sanitizer';
import { generateThemeCss } from './themes';
import type { BookProject } from './types';

export interface CompiledEpub {
  uint8Array: Uint8Array;
  blob: Blob;
  filename: string;
  sizeBytes: number;
  chapterCount: number;
}

function formatUtcTimestamp(date = new Date()): string {
  return date.toISOString().replace(/\.\d{3}Z$/, 'Z');
}

function slugifyFilename(title: string): string {
  const cleaned = title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 64);
  return `${cleaned || 'book'}.epub`;
}

function dataUrlToUint8Array(dataUrl: string): Uint8Array {
  const commaIdx = dataUrl.indexOf(',');
  const base64 = commaIdx >= 0 ? dataUrl.slice(commaIdx + 1) : dataUrl;
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

function padChapterNumber(n: number): string {
  return String(n).padStart(3, '0');
}

/**
 * Compiles a BookProject into a validated EPUB 3.2/3.3 archive (with EPUB 2 toc.ncx fallback).
 * Runs 100% client-side with zero server calls.
 */
export async function compileEpub(project: BookProject): Promise<CompiledEpub> {
  const { default: JSZip } = await import('jszip');
  const zip = new JSZip();

  const title = project.metadata.title.trim() || 'Untitled Book';
  const author = project.metadata.author.trim() || 'Anonymous';
  const language = project.metadata.language.trim() || 'en';
  const description = project.metadata.description.trim();
  const publisher = project.metadata.publisher.trim() || 'Neatbook';
  const identifier =
    project.metadata.identifier.trim() ||
    `urn:uuid:${typeof crypto !== 'undefined' && crypto.randomUUID ? crypto.randomUUID() : `neatbook-${Date.now()}`}`;
  const modifiedIso = formatUtcTimestamp();

  // 1. Strict EPUB rule: mimetype MUST be the first entry, uncompressed ("STORE"), no trailing newline
  zip.file('mimetype', 'application/epub+zip', { compression: 'STORE' });

  // 2. META-INF/container.xml
  const containerXml = `<?xml version="1.0" encoding="UTF-8"?>
<container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container">
  <rootfiles>
    <rootfile full-path="OEBPS/content.opf" media-type="application/oebps-package+xml"/>
  </rootfiles>
</container>`;
  zip.folder('META-INF')!.file('container.xml', containerXml);

  // 3. OEBPS folder & theme CSS
  const oebps = zip.folder('OEBPS')!;
  const cssContent = generateThemeCss(project.themeId, project.typography);
  oebps.folder('Styles')!.file('theme.css', cssContent);

  const manifestEntries: string[] = [
    '    <item id="nav" href="toc.xhtml" media-type="application/xhtml+xml" properties="nav"/>',
    '    <item id="ncx" href="toc.ncx" media-type="application/x-dtbncx+xml"/>',
    '    <item id="theme-css" href="Styles/theme.css" media-type="text/css"/>',
  ];
  const spineEntries: string[] = [];
  const navLinks: string[] = [];
  const ncxNavPoints: string[] = [];

  // 4. Optional Cover Image + Cover XHTML page
  let coverMetaTag = '';
  if (project.metadata.coverImage?.dataUrl) {
    const cover = project.metadata.coverImage;
    const ext = cover.mimeType.includes('png')
      ? 'png'
      : cover.mimeType.includes('webp')
        ? 'webp'
        : 'jpg';
    const coverHref = `Images/cover.${ext}`;
    const coverBytes = dataUrlToUint8Array(cover.dataUrl);

    oebps.folder('Images')!.file(`cover.${ext}`, coverBytes);
    manifestEntries.push(
      `    <item id="cover-image" href="${coverHref}" media-type="${escapeXml(cover.mimeType)}" properties="cover-image"/>`
    );
    coverMetaTag = `\n    <meta name="cover" content="cover-image"/>`;

    const coverXhtml = `<?xml version="1.0" encoding="utf-8"?>
<!DOCTYPE html>
<html xmlns="http://www.w3.org/1999/xhtml" xmlns:epub="http://www.idpf.org/2007/ops" xml:lang="${escapeXml(language)}" lang="${escapeXml(language)}">
<head>
  <meta charset="utf-8"/>
  <title>Cover — ${escapeXml(title)}</title>
  <style type="text/css">
    body { margin: 0; padding: 0; text-align: center; background: #000000; }
    img { max-width: 100%; max-height: 100vh; height: auto; display: block; margin: 0 auto; }
  </style>
</head>
<body epub:type="cover">
  <img src="../${coverHref}" alt="Cover of ${escapeXml(title)}"/>
</body>
</html>`;
    oebps.folder('Text')!.file('cover.xhtml', coverXhtml);
    manifestEntries.push(
      '    <item id="cover-page" href="Text/cover.xhtml" media-type="application/xhtml+xml"/>'
    );
    spineEntries.push('    <itemref idref="cover-page" linear="yes"/>');
  }

  // 4b. Optional chapter opener SVG ornaments (reused across all chapters, ~3 KB total)
  const chapterDesign = getChapterDesign(project.typography.headingStyle);
  const topOrnamentHref = chapterDesign.topSvg ? 'Images/chapter-ornament-top.svg' : null;
  const bottomOrnamentHref = chapterDesign.bottomSvg ? 'Images/chapter-ornament-bottom.svg' : null;

  if (chapterDesign.topSvg && topOrnamentHref) {
    oebps.folder('Images')!.file('chapter-ornament-top.svg', chapterDesign.topSvg);
    manifestEntries.push(
      `    <item id="chapter-ornament-top" href="${topOrnamentHref}" media-type="image/svg+xml"/>`
    );
  }
  if (chapterDesign.bottomSvg && bottomOrnamentHref) {
    oebps.folder('Images')!.file('chapter-ornament-bottom.svg', chapterDesign.bottomSvg);
    manifestEntries.push(
      `    <item id="chapter-ornament-bottom" href="${bottomOrnamentHref}" media-type="image/svg+xml"/>`
    );
  }

  // 5. Chapter XHTML documents
  const chapters =
    project.chapters.length > 0
      ? project.chapters
      : [
          {
            id: 'ch_empty',
            title: 'Chapter 1',
            rawContent: '',
            contentFormat: 'text' as const,
            xhtmlBody: '<p></p>',
            wordCount: 0,
          },
        ];

  chapters.forEach((chapter, index) => {
    const num = index + 1;
    const id = `chapter_${padChapterNumber(num)}`;
    const fileName = `${id}.xhtml`;
    const chapterTitle = chapter.title.trim() || `Chapter ${num}`;
    const safeTitle = escapeXml(chapterTitle);
    const labelHtml = needsChapterNumberLabel(chapterTitle)
      ? `\n        <span class="chapter-label">Chapter ${num}</span>`
      : '';
    const dividerHtml = chapterDesign.hasDivider
      ? '\n        <span class="chapter-divider"></span>'
      : '';
    const topImgHtml = topOrnamentHref
      ? `\n      <img class="chapter-ornament chapter-ornament-top" src="../${topOrnamentHref}" alt=""/>`
      : '';
    const bottomImgHtml = bottomOrnamentHref
      ? `\n      <img class="chapter-ornament chapter-ornament-bottom" src="../${bottomOrnamentHref}" alt=""/>`
      : '';
    const headerBody =
      topOrnamentHref || bottomOrnamentHref || chapterDesign.hasFrame
        ? `${topImgHtml}
      <div class="chapter-header-inner">${labelHtml}
        <h1 class="chapter-title">${safeTitle}</h1>${dividerHtml}
      </div>${bottomImgHtml}`
        : `${labelHtml}
      <h1 class="chapter-title">${safeTitle}</h1>`;

    const chapterXhtml = `<?xml version="1.0" encoding="utf-8"?>
<!DOCTYPE html>
<html xmlns="http://www.w3.org/1999/xhtml" xmlns:epub="http://www.idpf.org/2007/ops" xml:lang="${escapeXml(language)}" lang="${escapeXml(language)}">
<head>
  <meta charset="utf-8"/>
  <title>${safeTitle}</title>
  <link href="../Styles/theme.css" rel="stylesheet" type="text/css"/>
</head>
<body>
  <section epub:type="chapter" id="${id}">
    <header class="chapter-header chapter-style-${escapeXml(chapterDesign.id)}">${headerBody}
    </header>
    ${chapter.xhtmlBody}
  </section>
</body>
</html>`;

    oebps.folder('Text')!.file(fileName, chapterXhtml);
    manifestEntries.push(
      `    <item id="${id}" href="Text/${fileName}" media-type="application/xhtml+xml"/>`
    );
    spineEntries.push(`    <itemref idref="${id}"/>`);
    navLinks.push(`        <li><a href="Text/${fileName}">${safeTitle}</a></li>`);
    ncxNavPoints.push(`    <navPoint id="navPoint-${num}" playOrder="${num}">
      <navLabel><text>${safeTitle}</text></navLabel>
      <content src="Text/${fileName}"/>
    </navPoint>`);
  });

  // 6. EPUB 3 Navigation Document (OEBPS/toc.xhtml)
  const tocXhtml = `<?xml version="1.0" encoding="utf-8"?>
<!DOCTYPE html>
<html xmlns="http://www.w3.org/1999/xhtml" xmlns:epub="http://www.idpf.org/2007/ops" xml:lang="${escapeXml(language)}" lang="${escapeXml(language)}">
<head>
  <meta charset="utf-8"/>
  <title>Table of Contents</title>
  <link href="Styles/theme.css" rel="stylesheet" type="text/css"/>
</head>
<body>
  <nav epub:type="toc" id="toc">
    <h1>Table of Contents</h1>
    <ol>
${navLinks.join('\n')}
    </ol>
  </nav>
</body>
</html>`;
  oebps.file('toc.xhtml', tocXhtml);

  // 7. EPUB 2 NCX Navigation Fallback (OEBPS/toc.ncx) for legacy Kindles & readers
  const tocNcx = `<?xml version="1.0" encoding="UTF-8"?>
<ncx xmlns="http://www.daisy.org/z3986/2005/ncx/" version="2005-1">
  <head>
    <meta name="dtb:uid" content="${escapeXml(identifier)}"/>
    <meta name="dtb:depth" content="1"/>
    <meta name="dtb:totalPageCount" content="0"/>
    <meta name="dtb:maxPageNumber" content="0"/>
  </head>
  <docTitle><text>${escapeXml(title)}</text></docTitle>
  <navMap>
${ncxNavPoints.join('\n')}
  </navMap>
</ncx>`;
  oebps.file('toc.ncx', tocNcx);

  // 8. Package Document (OEBPS/content.opf) with mandatory dcterms:modified
  const descriptionTag = description
    ? `\n    <dc:description>${escapeXml(description)}</dc:description>`
    : '';
  const publisherTag = publisher
    ? `\n    <dc:publisher>${escapeXml(publisher)}</dc:publisher>`
    : '';

  const contentOpf = `<?xml version="1.0" encoding="utf-8"?>
<package xmlns="http://www.idpf.org/2007/opf" unique-identifier="BookId" version="3.0" xml:lang="${escapeXml(language)}">
  <metadata xmlns:dc="http://purl.org/dc/elements/1.1/">
    <dc:identifier id="BookId">${escapeXml(identifier)}</dc:identifier>
    <dc:title>${escapeXml(title)}</dc:title>
    <dc:creator>${escapeXml(author)}</dc:creator>
    <dc:language>${escapeXml(language)}</dc:language>${descriptionTag}${publisherTag}
    <meta property="dcterms:modified">${modifiedIso}</meta>${coverMetaTag}
  </metadata>
  <manifest>
${manifestEntries.join('\n')}
  </manifest>
  <spine toc="ncx">
${spineEntries.join('\n')}
  </spine>
</package>`;
  oebps.file('content.opf', contentOpf);

  // 9. Generate compressed EPUB bytes (preserving STORE on mimetype)
  const uint8Array = await zip.generateAsync({
    type: 'uint8array',
    mimeType: 'application/epub+zip',
    compression: 'DEFLATE',
    compressionOptions: { level: 6 },
  });

  const blob = new Blob([new Uint8Array(uint8Array)], { type: 'application/epub+zip' });
  const filename = slugifyFilename(title);

  return {
    uint8Array,
    blob,
    filename,
    sizeBytes: uint8Array.byteLength,
    chapterCount: chapters.length,
  };
}

/**
 * Triggers a browser file download for a compiled EPUB.
 */
export function downloadCompiledEpub(compiled: CompiledEpub): void {
  const url = URL.createObjectURL(compiled.blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = compiled.filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(url), 2500);
}
