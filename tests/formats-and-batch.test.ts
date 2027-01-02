// @vitest-environment jsdom
import JSZip from 'jszip';
import { describe, expect, it } from 'vitest';
import {
  buildBatchZip,
  convertBatchItem,
  createBatchQueueItem,
  filterSupportedBookFiles,
  planBatchZipChunks,
  type BatchQueueItem,
  type DirectoryHandleLike,
} from '@/lib/epub/batch';
import { compileEpub } from '@/lib/epub/compiler';
import {
  DrmProtectedError,
  detectMobiDrm,
  parseDocxToChapters,
  parseFb2ToChapters,
  parseMobiOrAzw3,
  parseUploadedFile,
  splitLargeHtmlIntoChapters,
} from '@/lib/epub/parsers';
import { formatCleanupSummary, sanitizeHtmlToXhtml } from '@/lib/epub/sanitizer';
import { createSampleBook } from '@/lib/epub/sampleBook';

const DEFAULT_TYPOGRAPHY = createSampleBook().typography;

/**
 * Constructs a minimal valid PalmDB / MOBI6 binary buffer for testing.
 */
function buildMinimalMobiBuffer(options: {
  title: string;
  htmlBody: string;
  encryptionType?: number;
  includeExth?: boolean;
}): Uint8Array {
  const enc = new TextEncoder();
  const textBytes = enc.encode(options.htmlBody);
  const titleBytes = enc.encode(options.title);
  const includeExth = options.includeExth ?? true;

  // PalmDB header (78 bytes) + 2 record info entries (16 bytes) + 2 bytes gap = 96 bytes
  const headerSize = 96;
  const mobiHeaderLen = 232;
  const exthHeaderLen = includeExth ? 12 : 0; // 'EXTH' + length (12) + count (0)
  const fullNameOffset = 16 + mobiHeaderLen + exthHeaderLen;
  const rec0Size = fullNameOffset + titleBytes.length + 16;
  const rec0Offset = headerSize;
  const rec1Offset = rec0Offset + rec0Size;
  const totalSize = rec1Offset + textBytes.length;

  const buf = new ArrayBuffer(totalSize);
  const bytes = new Uint8Array(buf);
  const view = new DataView(buf);

  bytes.set(titleBytes.slice(0, 31), 0);
  bytes.set(enc.encode('BOOKMOBI'), 60);
  view.setUint16(76, 2, false);
  view.setUint32(78, rec0Offset, false);
  view.setUint32(86, rec1Offset, false);

  view.setUint16(rec0Offset + 0, 1, false); // compression = 1 (uncompressed)
  view.setUint32(rec0Offset + 4, textBytes.length, false);
  view.setUint16(rec0Offset + 8, 1, false);
  view.setUint16(rec0Offset + 10, 4096, false);
  view.setUint16(rec0Offset + 12, options.encryptionType ?? 0, false);

  const mobiStart = rec0Offset + 16;
  bytes.set(enc.encode('MOBI'), mobiStart);
  view.setUint32(mobiStart + 4, mobiHeaderLen, false);
  view.setUint32(mobiStart + 8, 2, false);
  view.setUint32(mobiStart + 12, 65001, false);
  view.setUint32(mobiStart + 20, 6, false);
  for (const off of [24, 28, 32, 36, 40, 44, 48, 52, 56, 60]) {
    view.setUint32(mobiStart + off, 0xffffffff, false);
  }
  view.setUint32(mobiStart + 68, fullNameOffset, false);
  view.setUint32(mobiStart + 72, titleBytes.length, false);
  view.setUint32(mobiStart + 76, 0x09, false);
  view.setUint32(mobiStart + 92, 0xffffffff, false);
  view.setUint32(mobiStart + 112, includeExth ? 0x40 : 0, false);

  if (includeExth) {
    const exthStart = mobiStart + mobiHeaderLen;
    bytes.set(enc.encode('EXTH'), exthStart);
    view.setUint32(exthStart + 4, exthHeaderLen, false);
    view.setUint32(exthStart + 8, 0, false);
  }

  bytes.set(titleBytes, rec0Offset + fullNameOffset);
  bytes.set(textBytes, rec1Offset);

  return bytes;
}

describe('Extended Ebook & Manuscript Formats + Batch Engine', () => {
  it('parses a DOCX Word manuscript with metadata and Heading1 chapter splitting', async () => {
    const zip = new JSZip();
    zip.file(
      'docProps/core.xml',
      `<?xml version="1.0" encoding="UTF-8"?>
      <cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/">
        <dc:title>Northern Lighthouses</dc:title>
        <dc:creator>Clara Vestergaard</dc:creator>
        <dc:description>Coastal field notes.</dc:description>
      </cp:coreProperties>`
    );
    zip.file(
      'word/document.xml',
      `<?xml version="1.0" encoding="UTF-8"?>
      <w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
        <w:body>
          <w:p><w:pPr><w:pStyle w:val="Heading1"/></w:pPr><w:r><w:t>Chapter One: The Lantern</w:t></w:r></w:p>
          <w:p><w:r><w:t>The foghorn echoed across </w:t></w:r><w:r><w:rPr><w:i/></w:rPr><w:t>Bergen</w:t></w:r><w:r><w:t>.</w:t></w:r></w:p>
          <w:p><w:r><w:t>***</w:t></w:r></w:p>
          <w:p><w:pPr><w:pStyle w:val="Heading1"/></w:pPr><w:r><w:t>Chapter Two: The Keeper</w:t></w:r></w:p>
          <w:p><w:r><w:rPr><w:b/></w:rPr><w:t>Morning arrived early.</w:t></w:r></w:p>
        </w:body>
      </w:document>`
    );

    const bytes = await zip.generateAsync({ type: 'uint8array' });
    const res = await parseDocxToChapters(bytes, 'northern-lighthouses.docx');

    expect(res.metadata?.title).toBe('Northern Lighthouses');
    expect(res.metadata?.author).toBe('Clara Vestergaard');
    expect(res.chapters.length).toBe(2);
    expect(res.chapters[0].title).toBe('Chapter One: The Lantern');
    expect(res.chapters[0].xhtmlBody).toContain('<em>Bergen</em>');
    expect(res.chapters[0].xhtmlBody).toContain('scene-break');
    expect(res.chapters[1].xhtmlBody).toContain('<strong>Morning arrived early.</strong>');
  });

  it('parses an FB2 FictionBook with metadata, embedded cover, and chapters', () => {
    const fb2 = `<?xml version="1.0" encoding="utf-8"?>
      <FictionBook xmlns="http://www.gribuser.ru/xml/fictionbook/2.0" xmlns:l="http://www.w3.org/1999/xlink">
        <description>
          <title-info>
            <author><first-name>Erik</first-name><last-name>Solberg</last-name></author>
            <book-title>Soundings at Dusk</book-title>
            <annotation><p>Archival chart logs.</p></annotation>
            <coverpage><image l:href="#cover.png"/></coverpage>
            <lang>en</lang>
          </title-info>
        </description>
        <body>
          <section>
            <title><p>Part One</p></title>
            <p>Salt spray settled along the <emphasis>compass</emphasis> rim.</p>
            <empty-line/>
            <p>A second paragraph followed.</p>
          </section>
          <section>
            <title><p>Part Two</p></title>
            <p>By midnight the harbor bell fell silent.</p>
          </section>
        </body>
        <binary id="cover.png" content-type="image/png">iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=</binary>
      </FictionBook>`;

    const res = parseFb2ToChapters(fb2, 'soundings.fb2');
    expect(res.metadata?.title).toBe('Soundings at Dusk');
    expect(res.metadata?.author).toBe('Erik Solberg');
    expect(res.metadata?.coverImage?.dataUrl).toContain('data:image/png;base64,');
    expect(res.chapters.length).toBe(2);
    expect(res.chapters[0].xhtmlBody).toContain('<em>compass</em>');
    expect(res.chapters[0].xhtmlBody).toContain('scene-break');
  });

  it('detects DRM-encrypted MOBI files cleanly and throws DrmProtectedError', async () => {
    const drmBytes = buildMinimalMobiBuffer({
      title: 'Locked Book',
      htmlBody: '<html><body><p>Encrypted</p></body></html>',
      encryptionType: 2,
    });

    expect(detectMobiDrm(drmBytes)).toBe(true);
    await expect(parseMobiOrAzw3(drmBytes, 'locked.mobi')).rejects.toThrow(DrmProtectedError);
  });

  it('parses a DRM-free MOBI book, strips inline styles, and compiles to valid EPUB 3', async () => {
    const mobiBytes = buildMinimalMobiBuffer({
      title: 'Harbor Fog',
      htmlBody:
        '<html><body><h1>Chapter 1</h1><p style="font-size:9px;color:red">Lanterns glowed over the pier.</p><h1>Chapter 2</h1><p>The ferry departed at dawn.</p></body></html>',
    });

    expect(detectMobiDrm(mobiBytes)).toBe(false);
    const res = await parseMobiOrAzw3(mobiBytes, 'harbor-fog.mobi');
    expect(res.metadata?.title).toBe('Harbor Fog');
    expect(res.chapters.length).toBe(2);
    expect(res.chapters[0].xhtmlBody).not.toContain('style=');
    expect(res.chapters[0].xhtmlBody).toContain('Lanterns glowed over the pier.');

    const compiled = await compileEpub({
      metadata: {
        title: res.metadata?.title || 'Harbor Fog',
        author: res.metadata?.author || 'Unknown',
        language: 'en',
        description: '',
        publisher: '',
        identifier: 'urn:uuid:test-mobi-001',
      },
      chapters: res.chapters,
      themeId: 'classic-serif',
      typography: DEFAULT_TYPOGRAPHY,
    });

    expect(compiled.filename).toBe('harbor-fog.epub');
    expect(compiled.chapterCount).toBe(2);
    expect(compiled.sizeBytes).toBeGreaterThan(500);
  });

  it('converts a mixed batch queue while isolating DRM-protected files', async () => {
    const mdFile = new File(['# First\n\nClean prose here.'], 'essay.md', { type: 'text/markdown' });
    const drmBytes = buildMinimalMobiBuffer({
      title: 'Protected',
      htmlBody: '<html><body><p>Secret</p></body></html>',
      encryptionType: 2,
    });
    const drmFile = new File([new Uint8Array(drmBytes)], 'protected.mobi', {
      type: 'application/x-mobipocket-ebook',
    });

    const doneItem = await convertBatchItem(
      createBatchQueueItem(mdFile),
      'classic-serif',
      DEFAULT_TYPOGRAPHY
    );
    const drmItem = await convertBatchItem(
      createBatchQueueItem(drmFile),
      'classic-serif',
      DEFAULT_TYPOGRAPHY
    );

    expect(doneItem.status).toBe('done');
    expect(doneItem.outputFilename).toBe('essay.epub');
    expect(doneItem.blob).toBeDefined();
    expect(drmItem.status).toBe('drm');
    expect(drmItem.errorMessage).toContain('DRM-protected');
  });

  it('parses EXTH-less legacy MOBI with <body class="calibre"> and <mbp:pagebreak> chapters', async () => {
    const mobiBytes = buildMinimalMobiBuffer({
      title: 'Old Sea Tales',
      includeExth: false,
      htmlBody: `<html><body class="calibre">
        <div class="calibre1">
          <p align="center"><b>PROLOGUE</b></p>
          <p>The tide turned slowly beneath the wooden pilings.<br><br>Fog drifted past the buoy.</p>
          <mbp:pagebreak/>
          <p align="center"><b>CHAPTER 1: The Harbor</b></p>
          <p><br></p>
          <p>Rain fell steadily across the slate roofs.<br>Morning bells rang out across the stone quay as fishermen sorted their nets.</p>
        </div>
      </body></html>`,
    });

    const res = await parseMobiOrAzw3(mobiBytes, 'old-sea-tales.mobi');
    expect(res.chapters.length).toBe(2);
    expect(res.chapters[0].title).toBe('PROLOGUE');
    expect(res.chapters[1].title).toBe('CHAPTER 1: The Harbor');
    // Double <br> and long single-<br> lines split cleanly into <p> tags with zero stray <br />
    expect(res.chapters[0].xhtmlBody).not.toContain('<br');
    expect(res.chapters[0].xhtmlBody).toContain('<p>Fog drifted past the buoy.</p>');
    expect(res.chapters[1].xhtmlBody).not.toContain('<br');
  });

  it('auto-detects chapters nested inside Calibre wrapper divs using bold chapter patterns', () => {
    const wrappedHtml = `
      <div class="calibre1">
        <div class="inner">
          <p align="center"><strong>Chapter One</strong></p>
          <p>First chapter prose goes here with enough words to count cleanly.</p>
          <p align="center"><strong>Chapter Two</strong></p>
          <p>Second chapter begins after a quiet night on the moor.</p>
          <p align="center"><strong>Epilogue</strong></p>
          <p>Years later the lighthouse still burned through winter storms.</p>
        </div>
      </div>
    `;
    const chapters = splitLargeHtmlIntoChapters(wrappedHtml, 'Fallback');
    expect(chapters.length).toBe(3);
    expect(chapters.map((c) => c.title)).toEqual(['Chapter One', 'Chapter Two', 'Epilogue']);
  });

  it('strips empty <p><br /></p> spacers, leading/trailing <br>, and splits double <br> into paragraphs', () => {
    const messy = `
      <div><br />First line of story.<br /><br />Second paragraph of story.<br /></div>
      <p><br /></p>
      <p>&nbsp;<br /></p>
      <p>Third paragraph.<br /><br /><br />Fourth paragraph.</p>
    `;
    const clean = sanitizeHtmlToXhtml(messy);
    expect(clean).not.toContain('<br');
    expect(clean).toContain('<p>First line of story.</p>');
    expect(clean).toContain('<p>Second paragraph of story.</p>');
    expect(clean).toContain('<p>Third paragraph.</p>');
    expect(clean).toContain('<p>Fourth paragraph.</p>');
  });

  it('labels front matter cleanly instead of Chapter 1, 2, 3 before the real Chapter 1', async () => {
    const mobiBytes = buildMinimalMobiBuffer({
      title: 'The Northern Reach',
      htmlBody: `<html><body>
        <p>The Northern Reach by Clara Vestergaard, an edition of coastal maritime tales.</p>
        <mbp:pagebreak/>
        <p>Copyright © 2024 Clara Vestergaard. All rights reserved. ISBN 978-0-000000-00-0.</p>
        <mbp:pagebreak/>
        <p>For my grandmother, who kept every map.</p>
        <mbp:pagebreak/>
        <h1>Chapter 1</h1>
        <p>The packet boat arrived before sunrise with three sealed letters.</p>
        <mbp:pagebreak/>
        <h1>Chapter 2</h1>
        <p>Across the inlet, the bell buoy tolled in the rising swell.</p>
      </body></html>`,
    });

    const res = await parseMobiOrAzw3(mobiBytes, 'northern-reach.mobi');
    expect(res.chapters.map((c) => c.title)).toEqual([
      'Title Page',
      'Copyright',
      'Dedication',
      'Chapter 1',
      'Chapter 2',
    ]);

    // Ensure compiled EPUB does NOT print a conflicting "Chapter 4" label above "Chapter 1"
    const compiled = await compileEpub({
      metadata: {
        title: 'The Northern Reach',
        author: 'Clara Vestergaard',
        language: 'en',
        description: '',
        publisher: '',
        identifier: 'urn:uuid:test-frontmatter',
      },
      chapters: res.chapters,
      themeId: 'classic-serif',
      typography: DEFAULT_TYPOGRAPHY,
    });
    const outZip = await JSZip.loadAsync(compiled.uint8Array);
    const ch4Xhtml = await outZip.file('OEBPS/Text/chapter_004.xhtml')!.async('string');
    expect(ch4Xhtml).toContain('<h1 class="chapter-title">Chapter 1</h1>');
    expect(ch4Xhtml).not.toContain('Chapter 4');
  });

  it('auto-falls back to Windows-1252 when a MOBI falsely declares UTF-8 (fixes  apostrophes)', async () => {
    // Build raw Windows-1252 bytes: "It’s “quiet”—very quiet."
    // 0x92 = ’ (right single quote/apostrophe), 0x93 = “, 0x94 = ”, 0x97 = —
    const prefix = new TextEncoder().encode('<html><body><h1>Chapter 1</h1><p>It');
    const middle1 = new TextEncoder().encode('s ');
    const middle2 = new TextEncoder().encode('quiet');
    const suffix = new TextEncoder().encode('very quiet.</p></body></html>');
    const cp1252Html = new Uint8Array(
      prefix.length + 1 + middle1.length + 1 + middle2.length + 2 + suffix.length
    );
    let offset = 0;
    cp1252Html.set(prefix, offset);
    offset += prefix.length;
    cp1252Html[offset++] = 0x92; // ’
    cp1252Html.set(middle1, offset);
    offset += middle1.length;
    cp1252Html[offset++] = 0x93; // “
    cp1252Html.set(middle2, offset);
    offset += middle2.length;
    cp1252Html[offset++] = 0x94; // ”
    cp1252Html[offset++] = 0x97; // —
    cp1252Html.set(suffix, offset);

    // Build MOBI declaring UTF-8 (65001) in header even though payload is CP1252
    const placeholder = buildMinimalMobiBuffer({
      title: 'Smart Quotes Test',
      htmlBody: 'X'.repeat(cp1252Html.length),
    });
    const rec1Offset = new DataView(placeholder.buffer).getUint32(86, false);
    placeholder.set(cp1252Html, rec1Offset);

    const res = await parseMobiOrAzw3(placeholder, 'smart-quotes.mobi');
    expect(res.chapters.length).toBe(1);
    expect(res.chapters[0].xhtmlBody).not.toContain('\uFFFD');
    expect(res.chapters[0].xhtmlBody).toContain('It’s “quiet”—very quiet.');
  });

  it('decodes mixed UTF-8 + Windows-1252 bytes cleanly and repairs pre-corrupted intra-word U+FFFD apostrophes', async () => {
    const enc = new TextEncoder();
    // Valid UTF-8 ("café — ") mixed with a raw CP1252 0x92 apostrophe ("don<0x92>t")
    const partA = enc.encode('<html><body><h1>The Cartographer\uFFFDs Parcel</h1><p>At the café — don');
    const partB = enc.encode('t forget it\uFFFDs O\uFFFDConnor\uFFFDs map.</p></body></html>');
    const mixed = new Uint8Array(partA.length + 1 + partB.length);
    mixed.set(partA, 0);
    mixed[partA.length] = 0x92;
    mixed.set(partB, partA.length + 1);

    const placeholder = buildMinimalMobiBuffer({
      title: 'Mixed Encoding Test',
      htmlBody: 'X'.repeat(mixed.length),
    });
    const rec1Offset = new DataView(placeholder.buffer).getUint32(86, false);
    placeholder.set(mixed, rec1Offset);

    const res = await parseMobiOrAzw3(placeholder, 'mixed.mobi');
    expect(res.chapters[0].title).toBe('The Cartographer’s Parcel');
    expect(res.chapters[0].xhtmlBody).not.toContain('\uFFFD');
    expect(res.chapters[0].xhtmlBody).not.toContain('â€');
    expect(res.chapters[0].xhtmlBody).toContain('At the café — don’t forget it’s O’Connor’s map.');
  });

  it('auto-detects bare numbered chapters (<p class="calibre8">1</p>, 2, 3) like Dirk Gently even after a TOC', () => {
    const proseChunk =
      'This time there would be no witnesses, no strange sofa wedged permanently on the stairwell, and no inexplicable electric monk riding a horse across the pale alien ridge toward the valley below while Dirk searched for his missing hat in the rain.';
    const html = `
      <div class="calibre1">
        <p class="toc">1</p><p class="toc">2</p><p class="toc">3</p>
        <p class="calibre8">1</p>
        <p>${proseChunk} ${proseChunk}</p>
        <p class="calibre8">2</p>
        <p>${proseChunk} ${proseChunk}</p>
        <p class="calibre8">3</p>
        <p>${proseChunk} ${proseChunk}</p>
      </div>
    `;
    const chapters = splitLargeHtmlIntoChapters(html, "Dirk Gently's Holistic Detective Agency");
    expect(chapters.map((c) => c.title)).toEqual(['Chapter 1', 'Chapter 2', 'Chapter 3']);
  });

  it('splits legacy ASCII decorative banners ([::: AUTHOR\'S NOTE ::::::::::] / [::: CHAPTER 1 ::::::::::]) cleanly', () => {
    const html = `
      <div>
        <p>to my mother, who liked the bit about the horse</p>
        <p>[::: AUTHOR'S NOTE ::::::::::::::::::::::::::::::::::::::::::]</p>
        <p>The physical descriptions of St Cedd's College in this book are fictional.</p>
        <p>[::: 1 ::::::::::::::::::::::::::::::::::::::::::::::::::::::]</p>
        <p>This time there would be no witnesses on the pale alien plain.</p>
        <p>[::: 2 ::::::::::::::::::::::::::::::::::::::::::::::::::::::]</p>
        <p>Richard MacDuff sat staring at his Macintosh Plus screen.</p>
      </div>
    `;
    const chapters = splitLargeHtmlIntoChapters(html, "Dirk Gently's Holistic Detective Agency");
    expect(chapters.map((c) => c.title)).toEqual(["Author's Note", 'Chapter 1', 'Chapter 2']);
    expect(chapters[0].xhtmlBody).not.toContain('[:::');
    expect(chapters[0].xhtmlBody).toContain("St Cedd's College");
  });

  it('filters Calibre library folders to supported ebook files and skips cover/metadata junk', () => {
    const files = [
      new File(['a'], 'Dirk Gently.mobi'),
      new File(['b'], 'Dune.azw3'),
      new File(['c'], 'cover.jpg'),
      new File(['d'], 'metadata.opf'),
      new File(['e'], '.DS_Store'),
      new File(['f'], '._ghost.mobi'),
    ];
    const { supported, skippedCount } = filterSupportedBookFiles(files);
    expect(supported.map((f) => f.name)).toEqual(['Dirk Gently.mobi', 'Dune.azw3']);
    expect(skippedCount).toBe(4);
  });

  it('streams converted EPUBs directly to an output folder, deduplicates names, and drops RAM blobs', async () => {
    const written = new Map<string, Blob>();
    const mockDir: DirectoryHandleLike = {
      name: 'Converted EPUBs',
      async getFileHandle(name) {
        return {
          async createWritable() {
            return {
              async write(data) {
                written.set(name, data);
              },
              async close() {},
            };
          },
        };
      },
    };

    const usedNames = new Set<string>();
    const f1 = new File(['# One\n\nFirst copy prose.'], 'essay.md', { type: 'text/markdown' });
    const f2 = new File(['# One\n\nSecond copy prose.'], 'essay.md', { type: 'text/markdown' });

    const r1 = await convertBatchItem(createBatchQueueItem(f1), 'classic-serif', DEFAULT_TYPOGRAPHY, {
      outputDir: mockDir,
      usedNames,
    });
    const r2 = await convertBatchItem(createBatchQueueItem(f2), 'classic-serif', DEFAULT_TYPOGRAPHY, {
      outputDir: mockDir,
      usedNames,
    });

    expect(r1.status).toBe('done');
    expect(r1.savedToDisk).toBe(true);
    expect(r1.blob).toBeUndefined();
    expect(r1.outputFilename).toBe('essay.epub');
    expect(r2.outputFilename).toBe('essay-2.epub');
    expect(Array.from(written.keys())).toEqual(['essay.epub', 'essay-2.epub']);
  });

  it('plans safe chunked ZIP archives for large 200+ book queues', () => {
    const dummyBlob = new Blob(['x'.repeat(1024)], { type: 'application/epub+zip' });
    const fakeItems: BatchQueueItem[] = Array.from({ length: 245 }, (_, i) => ({
      id: `b_${i}`,
      file: new File(['x'], `book-${i + 1}.mobi`),
      filename: `book-${i + 1}.mobi`,
      extension: 'mobi',
      sourceBytes: 1024,
      status: 'done',
      outputFilename: `book-${i + 1}.epub`,
      outputBytes: 1024,
      blob: dummyBlob,
    }));

    const chunks = planBatchZipChunks(fakeItems, 100);
    expect(chunks.length).toBe(3);
    expect(chunks[0]).toMatchObject({ partNumber: 1, totalParts: 3, startIndex: 1, endIndex: 100 });
    expect(chunks[1]).toMatchObject({ partNumber: 2, totalParts: 3, startIndex: 101, endIndex: 200 });
    expect(chunks[2]).toMatchObject({ partNumber: 3, totalParts: 3, startIndex: 201, endIndex: 245 });
  });

  it('builds macOS Archive Utility-safe STORE ZIPs with folder wrapper so nested EPUB mimetype sits past byte 130', async () => {
    const f = new File(['# Chapter 1\n\nOpening paragraph of a short book.'], 'a.md', {
      type: 'text/markdown',
    });
    const converted = await convertBatchItem(createBatchQueueItem(f), 'classic-serif', DEFAULT_TYPOGRAPHY);
    expect(converted.status).toBe('done');
    expect(converted.blob).toBeDefined();

    // Force worst-case 1-letter filename ("a.epub")
    const item: BatchQueueItem = { ...converted, outputFilename: 'a.epub' };
    const chunks = planBatchZipChunks([item]);
    const built = await buildBatchZip(chunks[0], '2026-12-17');

    // Verify nested `application/epub+zip` signature never appears in bytes 0..130
    // (macOS libmagic excludes ZIPs containing `application/epub+zip` in bytes 30..130)
    const headAscii = new TextDecoder('latin1').decode(built.bytes.slice(0, 140));
    expect(headAscii).not.toContain('application/epub+zip');

    // Verify archive unpacks cleanly with folder entry + book
    const unpacked = await JSZip.loadAsync(built.bytes);
    expect(unpacked.file('neatbook-epubs-2026-12-17/a.epub')).not.toBeNull();
  });

  it('embeds Kindle-safe SVG ornaments and page-break CSS for ornamental chapter page designs', async () => {
    const compiled = await compileEpub({
      metadata: {
        title: 'The Shopping Expedition',
        author: 'A. Writer',
        language: 'en',
        description: '',
        publisher: '',
        identifier: 'urn:uuid:test-chapter-design',
      },
      chapters: [
        {
          id: 'ch_1',
          title: 'Part 2: The Shopping Expedition',
          rawContent: 'Opening paragraph.',
          contentFormat: 'text',
          xhtmlBody: '<p>Opening paragraph.</p>',
          wordCount: 2,
        },
      ],
      themeId: 'classic-serif',
      typography: {
        ...DEFAULT_TYPOGRAPHY,
        headingStyle: 'circuit-frame',
        chapterPageBreak: true,
      },
    });

    const outZip = await JSZip.loadAsync(compiled.uint8Array);
    expect(outZip.file('OEBPS/Images/chapter-ornament-top.svg')).not.toBeNull();
    expect(outZip.file('OEBPS/Images/chapter-ornament-bottom.svg')).not.toBeNull();

    const opf = await outZip.file('OEBPS/content.opf')!.async('string');
    expect(opf).toContain('href="Images/chapter-ornament-top.svg" media-type="image/svg+xml"');
    expect(opf).toContain('href="Images/chapter-ornament-bottom.svg" media-type="image/svg+xml"');

    const ch1 = await outZip.file('OEBPS/Text/chapter_001.xhtml')!.async('string');
    expect(ch1).toContain('chapter-style-circuit-frame');
    expect(ch1).toContain('src="../Images/chapter-ornament-top.svg"');
    expect(ch1).toContain('src="../Images/chapter-ornament-bottom.svg"');

    const css = await outZip.file('OEBPS/Styles/theme.css')!.async('string');
    expect(css).toContain('page-break-after: always;');
  });

  it('tracks real cleanup stats on messy HTML import and formats a plain-English summary', async () => {
    const messyHtml = `<!doctype html><html><head><title>Harbor Tales</title></head><body>
      <h1>Chapter 1</h1>
      <div style="font-size:10px;color:#000">It\uFFFDs quiet on the inlet.<br/><br/>The lantern burned all night.<br/><br/></div>
      <h1>Chapter 2</h1>
      <p style="font-family:Arial">They sailed before dawn\u0092s first light.</p>
    </body></html>`;
    const file = new File([messyHtml], 'harbor-tales.html', { type: 'text/html' });
    const result = await parseUploadedFile(file);

    expect(result.cleanupStats).toBeDefined();
    expect(result.cleanupStats!.inlineStylesRemoved).toBeGreaterThanOrEqual(2);
    expect(result.cleanupStats!.lineBreaksCleaned).toBeGreaterThanOrEqual(4);
    expect(result.cleanupStats!.quotesRepaired).toBeGreaterThanOrEqual(2);

    const summary = formatCleanupSummary(result.cleanupStats, result.chapters.length);
    expect(summary).toContain('locked styles');
    expect(summary).toContain('stray line breaks');
    expect(summary).toContain('misplaced quotes');

    const multiSummary = formatCleanupSummary(result.cleanupStats, 6);
    expect(multiSummary).toContain('organized 6 chapters');
  });
});
