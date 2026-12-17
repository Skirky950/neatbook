import { useMemo, useRef, useState } from 'react';
import {
  Archive,
  CheckCircle,
  Copy,
  Download,
  Eye,
  Folder,
  Lock,
  NavArrowLeft,
  NavArrowRight,
  Pause,
  Plus,
  Refresh,
  Search,
  Trash,
  WarningTriangle,
  XmarkCircle,
} from 'iconoir-react';
import {
  downloadSingleBatchBlob,
  extractDroppedFiles,
  planBatchZipChunks,
  supportsDirectoryPicker,
  type BatchQueueItem,
  type ZipChunkDescriptor,
} from '@/lib/epub/batch';
import {
  ACCEPTED_FILE_EXTENSIONS,
  SUPPORTED_FORMATS_LABEL,
} from '@/lib/epub/parsers';
import { THEMES } from '@/lib/epub/themes';
import type { ThemeId } from '@/lib/epub/types';

interface BatchQueueViewProps {
  items: BatchQueueItem[];
  activeThemeId: ThemeId;
  isConverting: boolean;
  isStopping: boolean;
  isZippingPart: number | null;
  isDownloadingAllZips: boolean;
  previewBusyId: string | null;
  activeOutputFolderName: string | null;
  currentFileName: string | null;
  estimatedSecondsLeft: number | null;
  settingsChangedSinceConvert: boolean;
  onAddFiles: (files: FileList | File[], skippedCount?: number) => void;
  onConvertToFolder: (reconvertDone?: boolean) => void;
  onConvertInMemory: (reconvertDone?: boolean) => void;
  onStopConverting: () => void;
  onDownloadZipChunk: (chunk: ZipChunkDescriptor) => void;
  onDownloadAllZipChunks: (chunks: ZipChunkDescriptor[]) => void;
  onPreviewItem: (item: BatchQueueItem) => void;
  onRemoveItem: (id: string) => void;
  onClearAll: () => void;
}

type QueueFilter = 'all' | 'done' | 'queued' | 'issues';

const PAGE_SIZE = 50;

function formatKb(bytes: number): string {
  if (bytes >= 1024 * 1024) {
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  }
  return `${Math.max(1, Math.round(bytes / 1024)).toLocaleString()} KB`;
}

function formatDuration(seconds: number): string {
  if (seconds < 60) return `${Math.max(1, Math.round(seconds))}s`;
  const mins = Math.floor(seconds / 60);
  const secs = Math.round(seconds % 60);
  return secs > 0 ? `${mins}m ${secs}s` : `${mins}m`;
}

export function BatchQueueView({
  items,
  activeThemeId,
  isConverting,
  isStopping,
  isZippingPart,
  isDownloadingAllZips,
  previewBusyId,
  activeOutputFolderName,
  currentFileName,
  estimatedSecondsLeft,
  settingsChangedSinceConvert,
  onAddFiles,
  onConvertToFolder,
  onConvertInMemory,
  onStopConverting,
  onDownloadZipChunk,
  onDownloadAllZipChunks,
  onPreviewItem,
  onRemoveItem,
  onClearAll,
}: BatchQueueViewProps) {
  const [dragging, setDragging] = useState(false);
  const [copiedErrors, setCopiedErrors] = useState(false);
  const [filter, setFilter] = useState<QueueFilter>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [page, setPage] = useState(0);

  const addFilesInputRef = useRef<HTMLInputElement>(null);
  const addFolderInputRef = useRef<HTMLInputElement>(null);

  const canPickFolder = supportsDirectoryPicker();
  const activeTheme = THEMES[activeThemeId];

  const counts = useMemo(() => {
    let done = 0;
    let savedToDisk = 0;
    let drm = 0;
    let error = 0;
    let queued = 0;
    for (const item of items) {
      if (item.status === 'done') {
        done += 1;
        if (item.savedToDisk) savedToDisk += 1;
      } else if (item.status === 'drm') drm += 1;
      else if (item.status === 'error') error += 1;
      else if (item.status === 'queued') queued += 1;
    }
    return {
      total: items.length,
      done,
      savedToDisk,
      drm,
      error,
      issues: drm + error,
      queued,
      completedOrFailed: done + drm + error,
    };
  }, [items]);

  const zipChunks = useMemo(() => planBatchZipChunks(items), [items]);

  const filteredItems = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return items.filter((item) => {
      if (filter === 'done' && item.status !== 'done') return false;
      if (filter === 'queued' && item.status !== 'queued' && item.status !== 'converting') {
        return false;
      }
      if (filter === 'issues' && item.status !== 'error' && item.status !== 'drm') return false;
      if (q) {
        const hay = `${item.filename} ${item.bookTitle ?? ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [items, filter, searchQuery]);

  const totalPages = Math.max(1, Math.ceil(filteredItems.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages - 1);
  const pageStart = safePage * PAGE_SIZE;
  const visibleItems = filteredItems.slice(pageStart, pageStart + PAGE_SIZE);

  const progressPercent =
    counts.total > 0 ? Math.round((counts.completedOrFailed / counts.total) * 100) : 0;

  const isLargeBatch = counts.total >= 100;

  const handleCopyErrorSummary = () => {
    const failed = items.filter((i) => i.status === 'error' || i.status === 'drm');
    if (failed.length === 0) return;
    const lines = failed.map(
      (f, idx) =>
        `File ${idx + 1} (.${f.extension || 'unknown'}, ${formatKb(f.sourceBytes)}): [${f.status}] ${f.errorMessage || 'Unknown error'}`
    );
    navigator.clipboard?.writeText(lines.join('\n'));
    setCopiedErrors(true);
    setTimeout(() => setCopiedErrors(false), 2200);
  };

  return (
    <div className="space-y-6">
      {/* Batch Summary & Actions Bar */}
      <div className="soft-float rounded-[10px] border border-[#e5ddd2] bg-white p-6">
        <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-start">
          <div>
            <h2 className="font-display text-[26px] font-semibold tracking-[-0.02em] text-[#1f1814]">
              Batch EPUB conversion
            </h2>
            <div className="mt-1 flex flex-wrap items-center gap-x-4 gap-y-1 text-[14px] tabular-nums text-[#5a4d43]">
              <span>
                {counts.total.toLocaleString()} {counts.total === 1 ? 'book' : 'books'} in queue
              </span>
              <span>Theme: {activeTheme.name}</span>
              {counts.done > 0 && (
                <span className="font-medium text-[#1b4d3e]">
                  {counts.done.toLocaleString()} converted
                </span>
              )}
              {counts.drm > 0 && (
                <span className="font-medium text-[#7d5618]">
                  {counts.drm.toLocaleString()} DRM-protected
                </span>
              )}
              {counts.error > 0 && (
                <span className="font-medium text-[#8c3427]">
                  {counts.error.toLocaleString()} failed
                </span>
              )}
            </div>

            {activeOutputFolderName && (
              <p className="mt-2 inline-flex items-center gap-1.5 text-[13px] text-[#1b4d3e]">
                <Folder width={16} height={16} strokeWidth={1.5} aria-hidden="true" />
                Streaming EPUBs directly to folder: <strong>{activeOutputFolderName}</strong>
              </p>
            )}

            {isLargeBatch && canPickFolder && !activeOutputFolderName && !isConverting && (
              <p className="mt-2 text-[13px] text-[#5a4d43]">
                Large library detected: choose <strong>Convert to folder</strong> to write each
                EPUB directly to disk and keep browser memory low.
              </p>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            {!isConverting && (
              <>
                <button
                  type="button"
                  onClick={() => addFilesInputRef.current?.click()}
                  className="inline-flex items-center gap-1.5 rounded-[6px] border border-[#e5ddd2] bg-[#fcfaf9] px-3.5 py-2 text-[14px] font-medium text-[#1f1814] transition hover:border-[#5a4d43]"
                >
                  <Plus width={16} height={16} strokeWidth={1.5} aria-hidden="true" />
                  Add files
                </button>

                <button
                  type="button"
                  onClick={() => addFolderInputRef.current?.click()}
                  className="inline-flex items-center gap-1.5 rounded-[6px] border border-[#e5ddd2] bg-[#fcfaf9] px-3.5 py-2 text-[14px] font-medium text-[#1f1814] transition hover:border-[#5a4d43]"
                >
                  <Folder width={16} height={16} strokeWidth={1.5} aria-hidden="true" />
                  Add folder
                </button>
              </>
            )}

            <input
              ref={addFilesInputRef}
              type="file"
              multiple
              accept={ACCEPTED_FILE_EXTENSIONS}
              className="hidden"
              onChange={(e) => {
                if (e.target.files && e.target.files.length > 0) {
                  onAddFiles(e.target.files);
                  e.target.value = '';
                }
              }}
            />

            <input
              ref={addFolderInputRef}
              type="file"
              multiple
              webkitdirectory=""
              className="hidden"
              onChange={(e) => {
                if (e.target.files && e.target.files.length > 0) {
                  onAddFiles(e.target.files);
                  e.target.value = '';
                }
              }}
            />

            {isConverting ? (
              <button
                type="button"
                disabled={isStopping}
                onClick={onStopConverting}
                className="inline-flex items-center gap-1.5 rounded-[6px] bg-[#8c3427] px-4 py-2 text-[14px] font-medium text-[#fdfbf7] transition hover:bg-[#70281d] disabled:opacity-50"
              >
                <Pause width={16} height={16} strokeWidth={1.5} aria-hidden="true" />
                {isStopping ? 'Stopping after current book...' : 'Stop batch'}
              </button>
            ) : (
              <>
                {canPickFolder && (
                  <button
                    type="button"
                    disabled={
                      !settingsChangedSinceConvert &&
                      counts.queued === 0 &&
                      counts.done === counts.total
                    }
                    onClick={() =>
                      onConvertToFolder(settingsChangedSinceConvert && counts.done > 0)
                    }
                    className="inline-flex items-center gap-1.5 rounded-[6px] bg-[#1b4d3e] px-4 py-2 text-[14px] font-medium text-[#fdfbf7] transition hover:bg-[#133a2e] disabled:opacity-45"
                  >
                    <Folder width={16} height={16} strokeWidth={1.5} aria-hidden="true" />
                    {settingsChangedSinceConvert && counts.done > 0
                      ? 'Re-convert to folder'
                      : counts.queued > 0 && counts.done > 0
                        ? `Resume to folder (${counts.queued.toLocaleString()} left)`
                        : 'Convert to folder'}
                  </button>
                )}

                <button
                  type="button"
                  disabled={
                    !settingsChangedSinceConvert &&
                    counts.queued === 0 &&
                    counts.done === counts.total
                  }
                  onClick={() =>
                    onConvertInMemory(settingsChangedSinceConvert && counts.done > 0)
                  }
                  className={`inline-flex items-center gap-1.5 rounded-[6px] px-4 py-2 text-[14px] font-medium transition disabled:opacity-45 ${
                    canPickFolder
                      ? 'bg-[#f3eee7] text-[#1f1814] hover:bg-[#e8e0d4]'
                      : 'bg-[#1b4d3e] text-[#fdfbf7] hover:bg-[#133a2e]'
                  }`}
                >
                  <Refresh width={16} height={16} strokeWidth={1.5} aria-hidden="true" />
                  {settingsChangedSinceConvert && counts.done > 0
                    ? 'Re-convert for ZIP'
                    : counts.queued > 0 && counts.done > 0
                      ? `Resume (${counts.queued.toLocaleString()} left)`
                      : canPickFolder
                        ? 'Convert for ZIP'
                        : `Convert ${counts.queued.toLocaleString()} ${counts.queued === 1 ? 'book' : 'books'}`}
                </button>
              </>
            )}

            {counts.issues > 0 && !isConverting && (
              <button
                type="button"
                onClick={handleCopyErrorSummary}
                className="inline-flex items-center gap-1.5 rounded-[6px] border border-[#e5ddd2] bg-[#fcfaf9] px-3.5 py-2 text-[14px] font-medium text-[#5a4d43] transition hover:border-[#5a4d43] hover:text-[#1f1814]"
              >
                <Copy width={16} height={16} strokeWidth={1.5} aria-hidden="true" />
                {copiedErrors ? 'Copied error log' : 'Copy error log'}
              </button>
            )}
          </div>
        </div>

        {/* Live Progress Bar + Current Book + ETA */}
        {(isConverting || counts.completedOrFailed > 0) && (
          <div className="mt-5">
            <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2 text-[13px] tabular-nums text-[#5a4d43]">
              <span className="truncate">
                {isConverting
                  ? currentFileName
                    ? `Converting: ${currentFileName}`
                    : 'Converting books locally...'
                  : counts.queued > 0
                    ? `Paused (${counts.queued.toLocaleString()} remaining)`
                    : counts.savedToDisk > 0
                      ? `Saved ${counts.savedToDisk.toLocaleString()} EPUBs directly to ${activeOutputFolderName || 'selected folder'}`
                      : 'Batch run finished'}
              </span>
              <span className="shrink-0">
                {counts.completedOrFailed.toLocaleString()} / {counts.total.toLocaleString()} (
                {progressPercent}%)
                {isConverting && estimatedSecondsLeft !== null && estimatedSecondsLeft > 1
                  ? ` — about ${formatDuration(estimatedSecondsLeft)} left`
                  : ''}
              </span>
            </div>
            <div className="h-2 w-full overflow-hidden rounded-full bg-[#f3eee7]">
              <div
                className="h-full rounded-full bg-[#1b4d3e] transition-all duration-200"
                style={{ width: `${progressPercent}%` }}
              />
            </div>
          </div>
        )}

        {/* Fast STORE ZIP Downloads (single ZIP up to 400 MB / 1,000 books, or multi-part with Download All) */}
        {zipChunks.length > 0 && !isConverting && (
          <div className="mt-5 flex flex-wrap items-center gap-2 border-t border-[#e5ddd2] pt-4">
            <span className="mr-1 text-[13px] font-medium text-[#5a4d43]">
              {zipChunks.length === 1
                ? 'Download converted EPUBs:'
                : `Download ZIP archive (${zipChunks.length} parts):`}
            </span>

            {zipChunks.length > 1 && (
              <button
                type="button"
                disabled={isZippingPart !== null || isDownloadingAllZips}
                onClick={() => onDownloadAllZipChunks(zipChunks)}
                className="inline-flex items-center gap-1.5 rounded-[6px] bg-[#1b4d3e] px-4 py-2 text-[14px] font-medium text-[#fdfbf7] transition hover:bg-[#133a2e] disabled:opacity-45"
              >
                <Download width={16} height={16} strokeWidth={1.5} aria-hidden="true" />
                {isDownloadingAllZips
                  ? `Downloading part ${isZippingPart ?? 1} of ${zipChunks.length}...`
                  : `Download all ${zipChunks.length} ZIPs`}
              </button>
            )}

            {zipChunks.map((chunk) => (
              <button
                key={chunk.partNumber}
                type="button"
                disabled={isZippingPart !== null || isDownloadingAllZips}
                onClick={() => onDownloadZipChunk(chunk)}
                className={`inline-flex items-center gap-1.5 rounded-[6px] px-3.5 py-2 text-[14px] font-medium transition disabled:opacity-45 ${
                  zipChunks.length === 1
                    ? 'bg-[#1b4d3e] text-[#fdfbf7] hover:bg-[#133a2e]'
                    : 'bg-[#f3eee7] text-[#1f1814] hover:bg-[#e8e0d4]'
                }`}
              >
                <Archive width={16} height={16} strokeWidth={1.5} aria-hidden="true" />
                {isZippingPart === chunk.partNumber
                  ? 'Creating ZIP...'
                  : chunk.totalParts === 1
                    ? `Download ZIP (${chunk.items.length.toLocaleString()} EPUBs, ${formatKb(chunk.totalBytes)})`
                    : `Part ${chunk.partNumber} (${chunk.startIndex}–${chunk.endIndex}, ${formatKb(chunk.totalBytes)})`}
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Filter, Search & Paginated Queue */}
      <div
        onDragOver={(e) => {
          e.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDragging(false);
          void extractDroppedFiles(e.dataTransfer).then(({ supported, skippedCount }) => {
            if (supported.length > 0) {
              onAddFiles(supported, skippedCount);
            }
          });
        }}
        className={`rounded-[10px] border transition ${
          dragging ? 'border-[#1b4d3e] bg-[#1b4d3e]/[0.04]' : 'border-[#e5ddd2] bg-white'
        }`}
      >
        {/* Filter Tabs + Search + Clear */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#e5ddd2] px-5 py-3">
          <div className="flex flex-wrap items-center gap-1.5 text-[13px] tabular-nums">
            {(
              [
                { id: 'all', label: `All (${counts.total.toLocaleString()})` },
                { id: 'done', label: `Converted (${counts.done.toLocaleString()})` },
                { id: 'queued', label: `Waiting (${counts.queued.toLocaleString()})` },
                { id: 'issues', label: `Issues (${counts.issues.toLocaleString()})` },
              ] as Array<{ id: QueueFilter; label: string }>
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => {
                  setFilter(tab.id);
                  setPage(0);
                }}
                className={`rounded-[6px] px-2.5 py-1 font-medium transition ${
                  filter === tab.id
                    ? 'bg-[#1f1814] text-[#fdfbf7]'
                    : 'text-[#5a4d43] hover:bg-[#f3eee7] hover:text-[#1f1814]'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-3">
            {counts.total > 12 && (
              <div className="relative">
                <Search
                  width={16}
                  height={16}
                  strokeWidth={1.5}
                  className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-[#5a4d43]"
                  aria-hidden="true"
                />
                <input
                  type="search"
                  value={searchQuery}
                  onChange={(e) => {
                    setSearchQuery(e.target.value);
                    setPage(0);
                  }}
                  placeholder="Filter books..."
                  aria-label="Filter queued books"
                  className="w-44 rounded-[6px] border border-[#e5ddd2] bg-[#fcfaf9] py-1 pl-8 pr-2.5 text-[13px] text-[#1f1814] outline-none focus:border-[#1b4d3e] sm:w-56"
                />
              </div>
            )}

            <button
              type="button"
              disabled={isConverting}
              onClick={onClearAll}
              className="text-[13px] text-[#5a4d43] underline underline-offset-4 hover:text-[#8c3427] disabled:opacity-40"
            >
              Clear queue
            </button>
          </div>
        </div>

        {/* Quiet Drop Hint */}
        <div className="border-b border-[#e5ddd2]/60 bg-[#fcfaf9] px-5 py-2 text-[12px] text-[#5a4d43]">
          Drop additional files or whole folders anywhere on this list ({SUPPORTED_FORMATS_LABEL})
        </div>

        {visibleItems.length === 0 ? (
          <div className="px-5 py-10 text-center text-[14px] text-[#5a4d43]">
            No books match this filter.
          </div>
        ) : (
          <ul className="divide-y divide-[#e5ddd2]">
            {visibleItems.map((item) => {
              const isDone = item.status === 'done';
              const isDrm = item.status === 'drm';
              const isError = item.status === 'error';
              const isRunning = item.status === 'converting';

              const rowTint = isError
                ? 'bg-[#8c3427]/[0.05]'
                : isDrm
                  ? 'bg-[#a87b32]/[0.08]'
                  : '';

              return (
                <li
                  key={item.id}
                  className={`flex flex-col justify-between gap-3 px-5 py-3 sm:flex-row sm:items-center ${rowTint}`}
                >
                  <div className="flex min-w-0 items-start gap-3">
                    <span className="mt-0.5 shrink-0" aria-hidden="true">
                      {isDone ? (
                        <CheckCircle width={16} height={16} strokeWidth={1.5} className="text-[#1b4d3e]" />
                      ) : isDrm ? (
                        <Lock width={16} height={16} strokeWidth={1.5} className="text-[#7d5618]" />
                      ) : isError ? (
                        <XmarkCircle width={16} height={16} strokeWidth={1.5} className="text-[#8c3427]" />
                      ) : isRunning ? (
                        <Refresh width={16} height={16} strokeWidth={1.5} className="animate-spin text-[#1b4d3e]" />
                      ) : (
                        <WarningTriangle width={16} height={16} strokeWidth={1.5} className="text-[#5a4d43]/35" />
                      )}
                    </span>

                    <div className="min-w-0">
                      <div className="truncate text-[14px] font-semibold text-[#1f1814]">
                        {item.bookTitle || item.filename}
                      </div>
                      <div className="mt-0.5 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[13px] tabular-nums text-[#5a4d43]">
                        <span>.{item.extension || 'file'}</span>
                        <span>{formatKb(item.sourceBytes)}</span>
                        {isDone && item.chapterCount !== undefined && (
                          <span>
                            {item.chapterCount}{' '}
                            {item.chapterCount === 1 ? 'chapter' : 'chapters'}
                          </span>
                        )}
                        {isDone && item.outputBytes !== undefined && (
                          <span className="text-[#1b4d3e]">
                            {item.savedToDisk ? 'Saved to folder' : 'EPUB'}{' '}
                            {formatKb(item.outputBytes)}
                          </span>
                        )}
                        {isRunning && <span className="text-[#1b4d3e]">Converting...</span>}
                        {item.status === 'queued' && <span>Waiting</span>}
                      </div>
                      {item.errorMessage && (
                        <p
                          className={`mt-1 text-[13px] ${
                            isDrm ? 'text-[#7d5618]' : 'text-[#8c3427]'
                          }`}
                        >
                          {item.errorMessage}
                        </p>
                      )}
                    </div>
                  </div>

                  <div className="flex shrink-0 items-center gap-2">
                    {!isDrm && !isRunning && (
                      <button
                        type="button"
                        disabled={previewBusyId !== null}
                        onClick={() => onPreviewItem(item)}
                        className="inline-flex items-center gap-1.5 rounded-[6px] border border-[#e5ddd2] bg-[#fcfaf9] px-3 py-1.5 text-[14px] font-medium text-[#1f1814] transition hover:border-[#5a4d43] disabled:opacity-45"
                      >
                        <Eye width={16} height={16} strokeWidth={1.5} aria-hidden="true" />
                        {previewBusyId === item.id ? 'Opening...' : 'Preview'}
                      </button>
                    )}

                    {isDone && item.blob && (
                      <button
                        type="button"
                        onClick={() => downloadSingleBatchBlob(item)}
                        className="inline-flex items-center gap-1.5 rounded-[6px] bg-[#f3eee7] px-3 py-1.5 text-[14px] font-medium text-[#1f1814] transition hover:bg-[#e8e0d4]"
                      >
                        <Download width={16} height={16} strokeWidth={1.5} aria-hidden="true" />
                        Download
                      </button>
                    )}

                    <button
                      type="button"
                      disabled={isConverting}
                      onClick={() => onRemoveItem(item.id)}
                      aria-label={`Remove ${item.filename} from batch queue`}
                      className="rounded-[6px] p-1.5 text-[#5a4d43] transition hover:bg-[#f3eee7] hover:text-[#8c3427] disabled:opacity-35"
                    >
                      <Trash width={16} height={16} strokeWidth={1.5} aria-hidden="true" />
                    </button>
                  </div>
                </li>
              );
            })}
          </ul>
        )}

        {/* Pagination Footer (keeps 900+ book queues 60fps smooth) */}
        {totalPages > 1 && (
          <div className="flex items-center justify-between border-t border-[#e5ddd2] px-5 py-3 text-[13px] tabular-nums text-[#5a4d43]">
            <span>
              Showing {(pageStart + 1).toLocaleString()}–
              {Math.min(pageStart + PAGE_SIZE, filteredItems.length).toLocaleString()} of{' '}
              {filteredItems.length.toLocaleString()}
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={safePage === 0}
                onClick={() => setPage((p) => Math.max(0, p - 1))}
                className="inline-flex items-center gap-1 rounded-[6px] border border-[#e5ddd2] bg-[#fcfaf9] px-3 py-1.5 text-[14px] font-medium text-[#1f1814] transition hover:border-[#5a4d43] disabled:opacity-35"
              >
                <NavArrowLeft width={16} height={16} strokeWidth={1.5} aria-hidden="true" />
                Previous
              </button>
              <span className="px-1">
                Page {safePage + 1} of {totalPages}
              </span>
              <button
                type="button"
                disabled={safePage >= totalPages - 1}
                onClick={() => setPage((p) => Math.min(totalPages - 1, p + 1))}
                className="inline-flex items-center gap-1 rounded-[6px] border border-[#e5ddd2] bg-[#fcfaf9] px-3 py-1.5 text-[14px] font-medium text-[#1f1814] transition hover:border-[#5a4d43] disabled:opacity-35"
              >
                Next
                <NavArrowRight width={16} height={16} strokeWidth={1.5} aria-hidden="true" />
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
