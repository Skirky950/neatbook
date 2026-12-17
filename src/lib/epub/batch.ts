import { compileEpub, type CompiledEpub } from './compiler';
import { DrmProtectedError, parseUploadedFile } from './parsers';
import type { BookProject, ThemeId, TypographySettings } from './types';

export type BatchItemStatus = 'queued' | 'converting' | 'done' | 'drm' | 'error';

export interface BatchQueueItem {
  id: string;
  file: File;
  filename: string;
  extension: string;
  sourceBytes: number;
  status: BatchItemStatus;
  project?: BookProject;
  compiled?: CompiledEpub;
  errorMessage?: string;
}

export function createBatchQueueItem(file: File): BatchQueueItem {
  const ext = file.name.split('.').pop()?.toLowerCase() ?? '';
  return {
    id: `batch_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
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

export async function convertBatchItem(
  item: BatchQueueItem,
  themeId: ThemeId,
  typography: TypographySettings
): Promise<BatchQueueItem> {
  try {
    const project =
      item.project
        ? { ...item.project, themeId, typography: { ...typography } }
        : await parseFileIntoProject(item.file, themeId, typography);
    const compiled = await compileEpub(project);
    return {
      ...item,
      status: 'done',
      project,
      compiled,
      errorMessage: undefined,
    };
  } catch (err) {
    if (err instanceof DrmProtectedError) {
      return {
        ...item,
        status: 'drm',
        errorMessage: err.message,
      };
    }
    return {
      ...item,
      status: 'error',
      errorMessage: err instanceof Error ? err.message : 'Conversion failed.',
    };
  }
}

export async function downloadBatchZip(items: BatchQueueItem[]): Promise<{
  count: number;
  filename: string;
}> {
  const converted = items.filter((item) => item.status === 'done' && item.compiled);
  if (converted.length === 0) {
    throw new Error('No converted EPUB files to archive.');
  }

  const { default: JSZip } = await import('jszip');
  const zip = new JSZip();
  const usedNames = new Set<string>();

  for (const item of converted) {
    const baseName = item.compiled!.filename;
    let finalName = baseName;
    let suffix = 2;
    while (usedNames.has(finalName.toLowerCase())) {
      finalName = baseName.replace(/\.epub$/i, `-${suffix}.epub`);
      suffix += 1;
    }
    usedNames.add(finalName.toLowerCase());
    zip.file(finalName, item.compiled!.uint8Array);
  }

  const zipBytes = await zip.generateAsync({
    type: 'uint8array',
    compression: 'DEFLATE',
    compressionOptions: { level: 6 },
  });

  const dateStamp = new Date().toISOString().slice(0, 10);
  const filename = `neatbook-epubs-${dateStamp}.zip`;
  const blob = new Blob([new Uint8Array(zipBytes)], { type: 'application/zip' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 5000);

  return { count: converted.length, filename };
}
