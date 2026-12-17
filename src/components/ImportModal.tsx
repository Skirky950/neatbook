import { useState, useRef } from 'react';
import { Upload, Xmark } from 'iconoir-react';
import { extractDroppedFiles, filterSupportedBookFiles } from '@/lib/epub/batch';
import {
  ACCEPTED_FILE_EXTENSIONS,
  SUPPORTED_FORMATS_LABEL,
  parseHtmlToChapters,
  parseMarkdownToChapters,
  parsePlainTextToChapters,
  parseUploadedFile,
} from '@/lib/epub/parsers';
import type { ImportResult } from '@/lib/epub/types';

interface ImportModalProps {
  isOpen: boolean;
  defaultTab?: 'file' | 'markdown' | 'html' | 'text';
  onClose: () => void;
  onImport: (result: ImportResult, mode: 'replace' | 'append') => void;
  onBatchFiles?: (files: File[], skippedCount?: number) => void;
}

export function ImportModal({
  isOpen,
  defaultTab = 'file',
  onClose,
  onImport,
  onBatchFiles,
}: ImportModalProps) {
  const [activeTab, setActiveTab] = useState<'file' | 'markdown' | 'html' | 'text'>(defaultTab);
  const [pasteText, setPasteText] = useState('');
  const [importMode, setImportMode] = useState<'replace' | 'append'>('replace');
  const [isDragging, setIsDragging] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  if (!isOpen) return null;

  const handleFileList = async (supported: File[], skippedCount: number, forceBatch = false) => {
    if (supported.length === 0) {
      setError(`No supported files found. Supported formats: ${SUPPORTED_FORMATS_LABEL}.`);
      return;
    }

    if ((supported.length > 1 || forceBatch) && onBatchFiles) {
      onBatchFiles(supported, skippedCount);
      onClose();
      return;
    }

    setError(null);
    setBusy(true);

    try {
      const result = await parseUploadedFile(supported[0]);
      onImport(result, importMode);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to import file.');
    } finally {
      setBusy(false);
    }
  };

  const handleFiles = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    const { supported, skippedCount } = filterSupportedBookFiles(files);
    await handleFileList(supported, skippedCount);
  };

  const handlePasteImport = () => {
    setError(null);
    if (!pasteText.trim()) {
      setError('Paste some content first.');
      return;
    }

    let result: ImportResult;
    if (activeTab === 'markdown') {
      result = parseMarkdownToChapters(pasteText);
    } else if (activeTab === 'html') {
      result = parseHtmlToChapters(pasteText);
    } else {
      result = parsePlainTextToChapters(pasteText);
    }

    if (result.chapters.length === 0) {
      setError('No readable content found.');
      return;
    }

    onImport(result, importMode);
    setPasteText('');
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#1f1814]/45 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-label="Import content into Neatbook"
    >
      <div className="relative w-full max-w-xl overflow-hidden rounded-[10px] border border-[#e5ddd2] bg-[#fcfaf9] shadow-2xl">
        <div className="relative flex items-center justify-between px-6 pt-5 pb-3">
          <div>
            <h2 className="font-display text-[22px] font-semibold tracking-[-0.02em] text-[#1f1814]">
              Import Source
            </h2>
            <p className="text-[14px] text-[#5a4d43]">
              Processed locally in your browser, nothing is uploaded
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-[6px] p-1.5 text-[#5a4d43] hover:bg-[#f3eee7] hover:text-[#1f1814]"
            aria-label="Close import modal"
          >
            <Xmark width={20} height={20} strokeWidth={1.5} aria-hidden="true" />
          </button>
        </div>

        {/* Underline Tabs */}
        <div className="flex gap-5 border-b border-[#e5ddd2] px-6">
          {[
            { id: 'file', label: 'Drop Files' },
            { id: 'markdown', label: 'Markdown' },
            { id: 'html', label: 'HTML' },
            { id: 'text', label: 'Plain Text' },
          ].map(({ id, label }) => (
            <button
              key={id}
              type="button"
              onClick={() => {
                setActiveTab(id as typeof activeTab);
                setError(null);
              }}
              className={`-mb-[1px] border-b-2 py-2.5 text-[14px] font-medium transition ${
                activeTab === id
                  ? 'border-[#1b4d3e] text-[#1b4d3e]'
                  : 'border-transparent text-[#5a4d43] hover:text-[#1f1814]'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        <div className="space-y-4 p-6">
          <div className="flex items-center gap-5 text-[14px]">
            <label className="inline-flex cursor-pointer items-center gap-2 text-[#1f1814]">
              <input
                type="radio"
                name="importMode"
                checked={importMode === 'replace'}
                onChange={() => setImportMode('replace')}
                className="accent-[#1b4d3e]"
              />
              Replace current book
            </label>
            <label className="inline-flex cursor-pointer items-center gap-2 text-[#1f1814]">
              <input
                type="radio"
                name="importMode"
                checked={importMode === 'append'}
                onChange={() => setImportMode('append')}
                className="accent-[#1b4d3e]"
              />
              Append chapters
            </label>
          </div>

          {activeTab === 'file' ? (
            <div
              onDragOver={(e) => {
                e.preventDefault();
                setIsDragging(true);
              }}
              onDragLeave={() => setIsDragging(false)}
              onDrop={(e) => {
                e.preventDefault();
                setIsDragging(false);
                void extractDroppedFiles(e.dataTransfer).then(
                  ({ supported, skippedCount, sawFolder }) =>
                    handleFileList(supported, skippedCount, sawFolder)
                );
              }}
              onClick={() => fileInputRef.current?.click()}
              className={`flex cursor-pointer flex-col items-center justify-center rounded-[8px] border-2 border-dashed px-6 py-12 text-center transition ${
                isDragging
                  ? 'border-[#1b4d3e] bg-[#1b4d3e]/10'
                  : 'border-[#e5ddd2] bg-white hover:border-[#1b4d3e]'
              }`}
            >
              <Upload
                width={24}
                height={24}
                strokeWidth={1.5}
                className="mb-3 text-[#1b4d3e]"
                aria-hidden="true"
              />
              <p className="text-[16px] font-semibold text-[#1f1814]">
                {busy
                  ? 'Sanitizing file...'
                  : 'Drop one file to edit, or multiple files to batch convert'}
              </p>
              <p className="mt-1.5 text-[14px] text-[#5a4d43]">
                Accepts {SUPPORTED_FORMATS_LABEL}
              </p>
              <input
                ref={fileInputRef}
                type="file"
                multiple
                accept={ACCEPTED_FILE_EXTENSIONS}
                className="hidden"
                onChange={(e) => void handleFiles(e.target.files)}
              />
            </div>
          ) : (
            <div className="space-y-3">
              <textarea
                value={pasteText}
                onChange={(e) => setPasteText(e.target.value)}
                rows={10}
                placeholder={
                  activeTab === 'markdown'
                    ? '# Chapter 1\n\nPaste Markdown here. Top-level # headings split automatically into chapters.'
                    : activeTab === 'html'
                      ? '<article><h1>Title</h1><p>Paste HTML from a webpage or export. Inline styles are stripped.</p></article>'
                      : 'Chapter 1\n\nPaste plain text. Blank lines create paragraphs; Chapter headers split automatically.'
                }
                className="w-full rounded-[8px] border border-[#e5ddd2] bg-white p-3.5 text-[14px] text-[#1f1814] outline-none focus:border-[#1b4d3e]"
              />
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={onClose}
                  className="rounded-[6px] px-4 py-2 text-[14px] text-[#5a4d43] hover:bg-[#f3eee7] hover:text-[#1f1814]"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={handlePasteImport}
                  className="rounded-[6px] bg-[#1b4d3e] px-4 py-2 text-[14px] font-medium text-[#fdfbf7] hover:bg-[#133a2e]"
                >
                  Import &amp; Clean
                </button>
              </div>
            </div>
          )}

          {error && (
            <div className="rounded-[6px] border border-[#8c3427]/30 bg-[#8c3427]/[0.08] px-3.5 py-2.5 text-[14px] text-[#8c3427]">
              {error}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
