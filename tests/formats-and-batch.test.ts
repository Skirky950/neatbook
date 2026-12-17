// @vitest-environment jsdom
import JSZip from 'jszip';
import { describe, expect, it } from 'vitest';
import { convertBatchItem, createBatchQueueItem } from '@/lib/epub/batch';
import { compileEpub } from '@/lib/epub/compiler';
import {
  DrmProtectedError,
  detectMobiDrm,
  parseDocxToChapters,
  parseFb2ToChapters,
  parseMobiOrAzw3,
} from '@/lib/epub/parsers';
import { createSampleBook } from '@/lib/epub/sampleBook';

const DEFAULT_TYPOGRAPHY = createSampleBook().typography;

/**
 * Constructs a minimal valid PalmDB / MOBI6 binary buffer for testing.
 */
function buildMinimalMobiBuffer(options: {
  title: string;
  htmlBody: string;
  encryptionType?: number;
}): Uint8Array {
  const enc = new TextEncoder();
  const textBytes = enc.encode(options.htmlBody);
  const titleBytes = enc.encode(options.title);

  // PalmDB header (78 bytes) + 2 record info entries (16 bytes) + 2 bytes gap = 96 bytes
  const headerSize = 96;
  const mobiHeaderLen = 232;
  const exthHeaderLen = 12; // 'EXTH' + length (12) + count (0)
  const fullNameOffset = 16 + mobiHeaderLen + exthHeaderLen;
  const rec0Size = fullNameOffset + titleBytes.length + 16;
  const rec0Offset = headerSize;
  const rec1Offset = rec0Offset + rec0Size;
  const totalSize = rec1Offset + textBytes.length;

  const buf = new ArrayBuffer(totalSize);
  const bytes = new Uint8Array(buf);
  const view = new DataView(buf);

  // PDB name (bytes 0..31)
  bytes.set(titleBytes.slice(0, 31), 0);
  // Type 'BOOK' + Creator 'MOBI' (bytes 60..67)
  bytes.set(enc.encode('BOOKMOBI'), 60);
  // Number of records = 2 (bytes 76..77)
  view.setUint16(76, 2, false);

  // Record 0 info (bytes 78..85)
  view.setUint32(78, rec0Offset, false);
  // Record 1 info (bytes 86..93)
  view.setUint32(86, rec1Offset, false);

  // Record 0: PalmDOC header (16 bytes)
  view.setUint16(rec0Offset + 0, 1, false); // compression = 1 (uncompressed)
  view.setUint32(rec0Offset + 4, textBytes.length, false); // text length
  view.setUint16(rec0Offset + 8, 1, false); // record count = 1
  view.setUint16(rec0Offset + 10, 4096, false); // record size
  view.setUint16(rec0Offset + 12, options.encryptionType ?? 0, false); // encryption

  // MOBI header (starts at rec0Offset + 16)
  const mobiStart = rec0Offset + 16;
  bytes.set(enc.encode('MOBI'), mobiStart);
  view.setUint32(mobiStart + 4, mobiHeaderLen, false); // header length
  view.setUint32(mobiStart + 8, 2, false); // mobi type = Mobipocket book
  view.setUint32(mobiStart + 12, 65001, false); // UTF-8 encoding
  view.setUint32(mobiStart + 20, 6, false); // file version 6
  for (const off of [24, 28, 32, 36, 40, 44, 48, 52, 56, 60]) {
    view.setUint32(mobiStart + off, 0xffffffff, false);
  }
  view.setUint32(mobiStart + 68, fullNameOffset, false); // full name offset from rec0
  view.setUint32(mobiStart + 72, titleBytes.length, false); // full name length
  view.setUint32(mobiStart + 76, 0x09, false); // English locale
  view.setUint32(mobiStart + 92, 0xffffffff, false); // first image index (none)
  view.setUint32(mobiStart + 112, 0x40, false); // EXTH flags (bit 6 = EXTH present)

  // Minimal EXTH header immediately after MOBI header
  const exthStart = mobiStart + mobiHeaderLen;
  bytes.set(enc.encode('EXTH'), exthStart);
  view.setUint32(exthStart + 4, exthHeaderLen, false);
  view.setUint32(exthStart + 8, 0, false);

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
    expect(doneItem.compiled?.filename).toBe('essay.epub');
    expect(drmItem.status).toBe('drm');
    expect(drmItem.errorMessage).toContain('DRM-protected');
  });
});
