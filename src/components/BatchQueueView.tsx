import { useRef, useState } from 'react';
import {
  Archive,
  CheckCircle,
  Copy,
  Download,
  Eye,
  Lock,
  Plus,
  Refresh,
  Trash,
  WarningTriangle,
  XmarkCircle,
} from 'iconoir-react';
import { downloadCompiledEpub } from '@/lib/epub/compiler';
import {
  ACCEPTED_FILE_EXTENSIONS,
  SUPPORTED_FORMATS_LABEL,
} from '@/lib/epub/parsers';
import type { BatchQueueItem } from '@/lib/epub/batch';
import { THEMES } from '@/lib/epub/themes';
import type { ThemeId } from '@/lib/epub/types';

interface BatchQueueViewProps {
  items: BatchQueueItem[];
  activeThemeId: ThemeId;
  isConverting: boolean;
  isZipping: boolean;
  settingsChangedSinceConvert: boolean;
  onAddFiles: (files: FileList | File[]) => void;
  onConvertAll: (reconvertDone?: boolean) => void;
  onDownloadZip: () => void;
  onPreviewItem: (item: BatchQueueItem) => void;
  onRemoveItem: (id: string) => void;
  onClearAll: () => void;
}

function formatKb(bytes: number): string {
  return `${Math.max(1, Math.round(bytes / 1024)).toLocaleString()} KB`;
}

export function BatchQueueView({
  items,
  activeThemeId,
  isConverting,
  isZipping,
  settingsChangedSinceConvert,
  onAddFiles,
  onConvertAll,
  onDownloadZip,
  onPreviewItem,
  onRemoveItem,
  onClearAll,
}: BatchQueueViewProps) {
  const [dragging, setDragging] = useState(false);
  const [copiedErrors, setCopiedErrors] = useState(false);
  const addInputRef = useRef<HTMLInputElement>(null);

  const activeTheme = THEMES[activeThemeId];
  const totalCount = items.length;
  const doneCount = items.filter((i) => i.status === 'done').length;
  const drmCount = items.filter((i) => i.status === 'drm').length;
  const errorCount = items.filter((i) => i.status === 'error').length;
  const queuedCount = items.filter((i) => i.status === 'queued').length;
  const completedOrFailed = doneCount + drmCount + errorCount;
  const progressPercent = totalCount > 0 ? Math.round((completedOrFailed / totalCount) * 100) : 0;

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
        <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-center">
          <div>
            <h2 className="font-display text-[26px] font-semibold tracking-[-0.02em] text-[#1f1814]">
              Batch EPUB conversion
            </h2>
            <div className="mt-1 flex flex-wrap items-center gap-x-4 gap-y-1 text-[14px] tabular-nums text-[#5a4d43]">
              <span>{totalCount} files in queue</span>
              <span>Theme: {activeTheme.name}</span>
              {errorCount + drmCount > 0 && !isConverting && (
              <button
                type="button"
                onClick={handleCopyErrorSummary}
                className="inline-flex items-center gap-1.5 rounded-[6px] border border-[#e5ddd2] bg-[#fcfaf9] px-3.5 py-2 text-[14px] font-medium text-[#5a4d43] transition hover:border-[#5a4d43] hover:text-[#1f1814]"
              >
                <Copy width={16} height={16} strokeWidth={1.5} aria-hidden="true" />
                {copiedErrors ? 'Copied error log' : 'Copy error log'}
              </button>
            )}

            {doneCount > 0 && (
                <span className="font-medium text-[#1b4d3e]">{doneCount} converted</span>
              )}
              {drmCount > 0 && (
                <span className="font-medium text-[#7d5618]">{drmCount} DRM-protected</span>
              )}
              {errorCount > 0 && (
                <span className="font-medium text-[#8c3427]">{errorCount} failed</span>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={() => addInputRef.current?.click()}
              disabled={isConverting}
              className="inline-flex items-center gap-1.5 rounded-[6px] border border-[#e5ddd2] bg-[#fcfaf9] px-3.5 py-2 text-[14px] font-medium text-[#1f1814] transition hover:border-[#5a4d43] disabled:opacity-45"
            >
              <Plus width={16} height={16} strokeWidth={1.5} aria-hidden="true" />
              Add files
            </button>

            <input
              ref={addInputRef}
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

            {settingsChangedSinceConvert && doneCount > 0 ? (
              <button
                type="button"
                disabled={isConverting}
                onClick={() => onConvertAll(true)}
                className="inline-flex items-center gap-1.5 rounded-[6px] bg-[#1f1814] px-4 py-2 text-[14px] font-medium text-[#fdfbf7] transition hover:bg-[#322821] disabled:opacity-45"
              >
                <Refresh width={16} height={16} strokeWidth={1.5} aria-hidden="true" />
                {isConverting ? 'Re-converting...' : 'Re-convert with new theme'}
              </button>
            ) : (
              <button
                type="button"
                disabled={isConverting || (queuedCount === 0 && doneCount === totalCount)}
                onClick={() => onConvertAll(false)}
                className="inline-flex items-center gap-1.5 rounded-[6px] bg-[#1b4d3e] px-4 py-2 text-[14px] font-medium text-[#fdfbf7] transition hover:bg-[#133a2e] disabled:opacity-45"
              >
                <Refresh width={16} height={16} strokeWidth={1.5} aria-hidden="true" />
                {isConverting
                  ? 'Converting...'
                  : queuedCount > 0
                    ? `Convert ${queuedCount} ${queuedCount === 1 ? 'book' : 'books'}`
                    : 'All converted'}
              </button>
            )}

            {errorCount + drmCount > 0 && !isConverting && (
              <button
                type="button"
                onClick={handleCopyErrorSummary}
                className="inline-flex items-center gap-1.5 rounded-[6px] border border-[#e5ddd2] bg-[#fcfaf9] px-3.5 py-2 text-[14px] font-medium text-[#5a4d43] transition hover:border-[#5a4d43] hover:text-[#1f1814]"
              >
                <Copy width={16} height={16} strokeWidth={1.5} aria-hidden="true" />
                {copiedErrors ? 'Copied error log' : 'Copy error log'}
              </button>
            )}

            {doneCount > 0 && (
              <button
                type="button"
                disabled={isConverting || isZipping}
                onClick={onDownloadZip}
                className="inline-flex items-center gap-1.5 rounded-[6px] bg-[#1b4d3e] px-4 py-2 text-[14px] font-medium text-[#fdfbf7] transition hover:bg-[#133a2e] disabled:opacity-45"
              >
                <Archive width={16} height={16} strokeWidth={1.5} aria-hidden="true" />
                {isZipping ? 'Zipping...' : `Download all (${doneCount} EPUBs)`}
              </button>
            )}
          </div>
        </div>

        {/* Progress Bar */}
        {(isConverting || completedOrFailed > 0) && (
          <div className="mt-5">
            <div className="mb-1.5 flex items-center justify-between text-[13px] tabular-nums text-[#5a4d43]">
              <span>
                {isConverting
                  ? 'Sanitizing and compiling books locally in browser memory...'
                  : 'Batch run finished'}
              </span>
              <span>{progressPercent}%</span>
            </div>
            <div className="h-2 w-full overflow-hidden rounded-full bg-[#f3eee7]">
              <div
                className="h-full rounded-full bg-[#1b4d3e] transition-all duration-300"
                style={{ width: `${progressPercent}%` }}
              />
            </div>
          </div>
        )}
      </div>

      {/* Drop More Area + File Queue */}
      <div
        onDragOver={(e) => {
          e.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDragging(false);
          if (e.dataTransfer.files.length > 0) {
            onAddFiles(e.dataTransfer.files);
          }
        }}
        className={`rounded-[10px] border transition ${
          dragging ? 'border-[#1b4d3e] bg-[#1b4d3e]/[0.04]' : 'border-[#e5ddd2] bg-white'
        }`}
      >
        <div className="flex items-center justify-between border-b border-[#e5ddd2] px-5 py-3 text-[13px] text-[#5a4d43]">
          <span>Drop additional files anywhere on this list ({SUPPORTED_FORMATS_LABEL})</span>
          <button
            type="button"
            disabled={isConverting}
            onClick={onClearAll}
            className="text-[#5a4d43] underline underline-offset-4 hover:text-[#8c3427] disabled:opacity-40"
          >
            Clear queue
          </button>
        </div>

        <ul className="divide-y divide-[#e5ddd2]">
          {items.map((item) => {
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
                className={`flex flex-col justify-between gap-3 px-5 py-3.5 sm:flex-row sm:items-center ${rowTint}`}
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
                      <WarningTriangle width={16} height={16} strokeWidth={1.5} className="text-[#5a4d43]/40" />
                    )}
                  </span>

                  <div className="min-w-0">
                    <div className="truncate text-[14px] font-semibold text-[#1f1814]">
                      {item.project?.metadata.title || item.filename}
                    </div>
                    <div className="mt-0.5 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[13px] tabular-nums text-[#5a4d43]">
                      <span>.{item.extension || 'file'}</span>
                      <span>{formatKb(item.sourceBytes)}</span>
                      {item.compiled && (
                        <>
                          <span>{item.compiled.chapterCount} chapters</span>
                          <span className="text-[#1b4d3e]">
                            EPUB {formatKb(item.compiled.sizeBytes)}
                          </span>
                        </>
                      )}
                      {isRunning && <span className="text-[#1b4d3e]">Converting...</span>}
                      {item.status === 'queued' && <span>Waiting to convert</span>}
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
                  {isDone && item.project && (
                    <button
                      type="button"
                      onClick={() => onPreviewItem(item)}
                      className="inline-flex items-center gap-1.5 rounded-[6px] border border-[#e5ddd2] bg-[#fcfaf9] px-3 py-1.5 text-[14px] font-medium text-[#1f1814] transition hover:border-[#5a4d43]"
                    >
                      <Eye width={16} height={16} strokeWidth={1.5} aria-hidden="true" />
                      Preview
                    </button>
                  )}

                  {isDone && item.compiled && (
                    <button
                      type="button"
                      onClick={() => downloadCompiledEpub(item.compiled!)}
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
      </div>
    </div>
  );
}
