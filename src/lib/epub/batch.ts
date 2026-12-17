import { compileEpub } from './compiler';
import { DrmProtectedError, parseUploadedFile } from './parsers';
import type { BookProject, ThemeId, TypographySettings } from './types';

export type BatchItemStatus = 'queued' | 'converting' | 'done' | 'drm' | 'error';

export const SUPPORTED_EXTENSION_SET = new Set([
  'epub',
  'mobi',
  'azw3',
  'azw',
  'kf8',
  'prc',
  'fb2',
  'docx',
  'md',
  'markdown',
  'html',
  'htm',
  'xhtml',
  'txt',
  'text',
]);

/**
 * Low-memory queue entry: never retains full parsed chapter HTML strings or base64 covers
 * in React state so 1,000+ books stay under a few megabytes of JS heap.
 */
export interface BatchQueueItem {
  id: string;
  file: File;
  filename: string;
  extension: string;
  sourceBytes: number;
  status: BatchItemStatus;
  bookTitle?: string;
  chapterCount?: number;
  outputFilename?: string;
  outputBytes?: number;
  /** Stored only for in-memory ZIP mode; omitted when streaming directly to disk folder */
  blob?: Blob;
  savedToDisk?: boolean;
  errorMessage?: string;
}

export interface DirectoryHandleLike {
  name: string;
  getFileHandle(
    name: string,
    options?: { create?: boolean }
  ): Promise<{
    createWritable(): Promise<{
      write(data: Blob): Promise<void>;
      close(): Promise<void>;
    }>;
  }>;
}

export function supportsDirectoryPicker(): boolean {
  return typeof window !== 'undefined' && typeof (window as unknown as { showDirectoryPicker?: unknown }).showDirectoryPicker === 'function';
}

export async function pickOutputDirectory(): Promise<DirectoryHandleLike | null> {
  if (!supportsDirectoryPicker()) return null;
  try {
    const picker = (
      window as unknown as {
        showDirectoryPicker: (opts?: { mode?: 'read' | 'readwrite'; id?: string }) => Promise<DirectoryHandleLike>;
      }
    ).showDirectoryPicker;
    return await picker({ mode: 'readwrite', id: 'neatbook-batch-output' });
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') {
      return null;
    }
    throw err;
  }
}

export function isSupportedBookFile(file: File): boolean {
  if (!file.name || file.name.startsWith('.') || file.name.startsWith('._')) return false;
  const ext = file.name.split('.').pop()?.toLowerCase() ?? '';
  return SUPPORTED_EXTENSION_SET.has(ext);
}

export function filterSupportedBookFiles(files: FileList | File[]): {
  supported: File[];
  skippedCount: number;
} {
  const all = Array.from(files);
  const supported = all.filter(isSupportedBookFile);
  return {
    supported,
    skippedCount: all.length - supported.length,
  };
}

interface WebkitEntryLike {
  isFile: boolean;
  isDirectory: boolean;
  name: string;
  file?: (success: (file: File) => void, error?: (err: unknown) => void) => void;
  createReader?: () => {
    readEntries: (success: (entries: WebkitEntryLike[]) => void, error?: (err: unknown) => void) => void;
  };
}

async function readEntryRecursively(entry: WebkitEntryLike, out: File[]): Promise<void> {
  if (entry.name.startsWith('.')) return;

  if (entry.isFile && entry.file) {
    const file = await new Promise<File | null>((resolve) => {
      entry.file!(
        (f) => resolve(f),
        () => resolve(null)
      );
    });
    if (file) out.push(file);
    return;
  }

  if (entry.isDirectory && entry.createReader) {
    const reader = entry.createReader();
    // readEntries returns at most ~100 entries per call in Chromium; loop until empty!
    while (true) {
      const batch = await new Promise<WebkitEntryLike[]>((resolve) => {
        reader.readEntries(
          (entries) => resolve(entries),
          () => resolve([])
        );
      });
      if (batch.length === 0) break;
      for (const child of batch) {
        await readEntryRecursively(child, out);
      }
    }
  }
}

/**
 * Extracts all dropped files—including recursively walking dropped folders (such as a Calibre library).
 */
export async function extractDroppedFiles(dataTransfer: DataTransfer): Promise<{
  supported: File[];
  skippedCount: number;
  sawFolder: boolean;
}> {
  const items = dataTransfer.items ? Array.from(dataTransfer.items) : [];
  const entries = items
    .map((item) => (item as unknown as { webkitGetAsEntry?: () => WebkitEntryLike | null }).webkitGetAsEntry?.() ?? null)
    .filter((e): e is WebkitEntryLike => e !== null);

  const sawFolder = entries.some((e) => e.isDirectory);

  if (entries.length > 0 && sawFolder) {
    const collected: File[] = [];
    for (const entry of entries) {
      await readEntryRecursively(entry, collected);
    }
    const { supported, skippedCount } = filterSupportedBookFiles(collected);
    return { supported, skippedCount, sawFolder: true };
  }

  const { supported, skippedCount } = filterSupportedBookFiles(dataTransfer.files);
  return { supported, skippedCount, sawFolder: false };
}

export function createBatchQueueItem(file: File): BatchQueueItem {
  const ext = file.name.split('.').pop()?.toLowerCase() ?? '';
  return {
    id: `batch_${Date.now()}_${Math.random().toString(36).slice(2, 9)}`,
    file,
    filename: file.name,
    extension: ext,
    sourceBytes: file.size,
    status: 'queued',
  };
}

export async function parseFileIntoProject(
  file: File,
  themeId: ThemeId,
  typography: TypographySettings
): Promise<BookProject> {
  const result = await parseUploadedFile(file);
  return {
    metadata: {
      title: result.metadata?.title || file.name.replace(/\.[^.]+$/, ''),
      author: result.metadata?.author || 'Unknown Author',
      language: result.metadata?.language || 'en',
      description: result.metadata?.description || '',
      publisher: result.metadata?.publisher || '',
      identifier: `urn:uuid:neatbook-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      ...(result.metadata?.coverImage ? { coverImage: result.metadata.coverImage } : {}),
    },
    chapters: result.chapters,
    themeId,
    typography: { ...typography },
  };
}

export function deduplicateFilename(filename: string, usedNames: Set<string>): string {
  const safeBase = filename.replace(/[<>:"/\\|?*\x00-\x1f]/g, '-').trim() || 'book.epub';
  let candidate = safeBase;
  let suffix = 2;
  while (usedNames.has(candidate.toLowerCase())) {
    candidate = safeBase.replace(/\.epub$/i, `-${suffix}.epub`);
    suffix += 1;
  }
  usedNames.add(candidate.toLowerCase());
  return candidate;
}

export async function writeBlobToDirectory(
  dirHandle: DirectoryHandleLike,
  filename: string,
  blob: Blob,
  usedNames: Set<string>
): Promise<string> {
  const finalName = deduplicateFilename(filename, usedNames);
  const fileHandle = await dirHandle.getFileHandle(finalName, { create: true });
  const writable = await fileHandle.createWritable();
  try {
    await writable.write(blob);
  } finally {
    await writable.close();
  }
  return finalName;
}

export interface ConvertBatchOptions {
  outputDir?: DirectoryHandleLike | null;
  usedNames?: Set<string>;
}

/**
 * Converts a single queued file into an EPUB 3.
 * When `outputDir` is provided, streams the EPUB directly to disk and drops the Blob immediately
 * so memory stays flat across 1,000+ books.
 */
export async function convertBatchItem(
  item: BatchQueueItem,
  themeId: ThemeId,
  typography: TypographySettings,
  options: ConvertBatchOptions = {}
): Promise<BatchQueueItem> {
  try {
    const project = await parseFileIntoProject(item.file, themeId, typography);
    const compiled = await compileEpub(project);

    if (options.outputDir) {
      const used = options.usedNames ?? new Set<string>();
      const savedName = await writeBlobToDirectory(
        options.outputDir,
        compiled.filename,
        compiled.blob,
        used
      );
      return {
        ...item,
        status: 'done',
        bookTitle: project.metadata.title,
        chapterCount: compiled.chapterCount,
        outputFilename: savedName,
        outputBytes: compiled.sizeBytes,
        blob: undefined,
        savedToDisk: true,
        errorMessage: undefined,
      };
    }

    return {
      ...item,
      status: 'done',
      bookTitle: project.metadata.title,
      chapterCount: compiled.chapterCount,
      outputFilename: compiled.filename,
      outputBytes: compiled.sizeBytes,
      blob: compiled.blob,
      savedToDisk: false,
      errorMessage: undefined,
    };
  } catch (err) {
    if (err instanceof DrmProtectedError) {
      return {
        ...item,
        status: 'drm',
        blob: undefined,
        errorMessage: err.message,
      };
    }
    return {
      ...item,
      status: 'error',
      blob: undefined,
      errorMessage: err instanceof Error ? err.message : 'Conversion failed.',
    };
  }
}

export function downloadSingleBatchBlob(item: BatchQueueItem): void {
  if (!item.blob || !item.outputFilename) return;
  const url = URL.createObjectURL(item.blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = item.outputFilename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
}

export interface ZipChunkDescriptor {
  partNumber: number;
  totalParts: number;
  startIndex: number;
  endIndex: number;
  items: BatchQueueItem[];
  totalBytes: number;
}

const DEFAULT_MAX_FILES_PER_ZIP = 1000;
const DEFAULT_MAX_BYTES_PER_ZIP = 400 * 1024 * 1024; // 400 MB safe uncompressed STORE chunk

/**
 * Splits in-memory converted EPUBs into browser-safe ZIP chunks (max 1,000 books or 400 MB per part).
 */
export function planBatchZipChunks(
  items: BatchQueueItem[],
  maxFiles = DEFAULT_MAX_FILES_PER_ZIP,
  maxBytes = DEFAULT_MAX_BYTES_PER_ZIP
): ZipChunkDescriptor[] {
  const ready = items.filter((item) => item.status === 'done' && item.blob);
  if (ready.length === 0) return [];

  const groups: BatchQueueItem[][] = [];
  let current: BatchQueueItem[] = [];
  let currentBytes = 0;

  for (const item of ready) {
    const size = item.outputBytes ?? item.blob!.size;
    if (
      current.length > 0 &&
      (current.length >= maxFiles || currentBytes + size > maxBytes)
    ) {
      groups.push(current);
      current = [];
      currentBytes = 0;
    }
    current.push(item);
    currentBytes += size;
  }
  if (current.length > 0) groups.push(current);

  let offset = 0;
  return groups.map((group, idx) => {
    const startIndex = offset + 1;
    const endIndex = offset + group.length;
    offset = endIndex;
    const totalBytes = group.reduce((acc, i) => acc + (i.outputBytes ?? i.blob?.size ?? 0), 0);
    return {
      partNumber: idx + 1,
      totalParts: groups.length,
      startIndex,
      endIndex,
      items: group,
      totalBytes,
    };
  });
}

/**
 * Builds an uncompressed STORE ZIP archive for a batch chunk.
 *
 * Wraps all EPUBs inside a top-level folder (`neatbook-epubs-.../`) and uses `platform: 'UNIX'`.
 * Putting the folder entry first serves two purposes:
 * 1. Extracting keeps converted books tidy inside one folder instead of cluttering Downloads.
 * 2. It pushes the first nested EPUB's uncompressed `application/epub+zip` mimetype signature
 *    past byte 130 — working around macOS Archive Utility / libmagic's `search/100/b !application/epub+zip`
 *    rule that otherwise misclassifies flat STORE EPUB zips as "unsupported format".
 */
export async function buildBatchZip(
  chunk: ZipChunkDescriptor,
  dateStamp = new Date().toISOString().slice(0, 10)
): Promise<{
  bytes: Uint8Array;
  blob: Blob;
  count: number;
  filename: string;
  folderName: string;
}> {
  if (chunk.items.length === 0) {
    throw new Error('No converted EPUB files in this ZIP part.');
  }

  const folderName =
    chunk.totalParts > 1
      ? `neatbook-epubs-${dateStamp}-part-${chunk.partNumber}-of-${chunk.totalParts}`
      : `neatbook-epubs-${dateStamp}`;
  const filename = `${folderName}.zip`;

  const { default: JSZip } = await import('jszip');
  const zip = new JSZip();
  const folder = zip.folder(folderName)!;
  const usedNames = new Set<string>();

  for (const item of chunk.items) {
    if (!item.blob) continue;
    const finalName = deduplicateFilename(item.outputFilename || `${item.filename}.epub`, usedNames);
    folder.file(finalName, item.blob, { compression: 'STORE' });
  }

  const bytes = await zip.generateAsync({
    type: 'uint8array',
    compression: 'STORE',
    platform: 'UNIX',
  });
  const blob = new Blob([bytes as unknown as BlobPart], { type: 'application/zip' });

  return { bytes, blob, count: chunk.items.length, filename, folderName };
}

/**
 * Compiles and downloads one ZIP chunk using fast uncompressed STORE mode
 * (since `.epub` archives are already ZIP-compressed, STORE is ~10x faster and uses far less RAM).
 */
export async function downloadBatchZipChunk(chunk: ZipChunkDescriptor): Promise<{
  count: number;
  filename: string;
}> {
  const { blob, count, filename } = await buildBatchZip(chunk);

  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10000);

  return { count, filename };
}
