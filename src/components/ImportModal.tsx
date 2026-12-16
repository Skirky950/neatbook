import { useState, useRef } from 'react';
import { Upload, Xmark } from 'iconoir-react';
import {
  parseExistingEpub,
  parseHtmlToChapters,
  parseMarkdownToChapters,
  parsePlainTextToChapters,
} from '@/lib/epub/parsers';
import type { ImportResult } from '@/lib/epub/types';

interface ImportModalProps {
  isOpen: boolean;
  defaultTab?: 'file' | 'markdown' | 'html' | 'text';
  onClose: () => void;
  onImport: (result: ImportResult, mode: 'replace' | 'append') => void;
}

export function ImportModal({
  isOpen,
  defaultTab = 'file',
  onClose,
  onImport,
}: ImportModalProps) {
  const [activeTab, setActiveTab] = useState<'file' | 'markdown' | 'html' | 'text'>(defaultTab);
  const [pasteText, setPasteText] = useState('');
  const [importMode, setImportMode] = useState<'replace' | 'append'>('replace');
  const [isDragging, setIsDragging] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  if (!isOpen) return null;

  const handleFiles = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    setError(null);
    setBusy(true);

    try {
      const file = files[0];
      const ext = file.name.split('.').pop()?.toLowerCase() ?? '';
      let result: ImportResult;

      if (ext === 'epub') {
        const buffer = await file.arrayBuffer();
        result = await parseExistingEpub(buffer, file.name);
      } else if (ext === 'md' || ext === 'markdown') {
        const text = await file.text();
        result = parseMarkdownToChapters(text, file.name);
      } else if (ext === 'html' || ext === 'htm' || ext === 'xhtml') {
        const text = await file.text();
        result = parseHtmlToChapters(text, file.name);
      } else if (ext === 'txt' || ext === 'text') {
        const text = await file.text();
        result = parsePlainTextToChapters(text, file.name);
      } else {
        throw new Error(`Unsupported file ".${ext}". Use .epub, .md, .html, or .txt.`);
      }

      if (result.chapters.length === 0) {
        throw new Error(result.warnings[0] || 'No readable text was found in this file.');
      }

      onImport(result, importMode);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to import file.');
    } finally {
      setBusy(false);
    }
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
      <div className="relative w-full max-w-xl overflow-hidden rounded-[10px] border border-[#d9cebe] bg-[#f6f1e7] shadow-2xl">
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
            className="rounded-[6px] p-1.5 text-[#5a4d43] hover:bg-[#ebe3d5] hover:text-[#1f1814]"
            aria-label="Close import modal"
          >
            <Xmark width={20} height={20} strokeWidth={1.5} aria-hidden="true" />
          </button>
        </div>

        {/* Underline Tabs */}
        <div className="flex gap-5 border-b border-[#d9cebe] px-6">
          {[
            { id: 'file', label: 'Drop File' },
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
                void handleFiles(e.dataTransfer.files);
              }}
              onClick={() => fileInputRef.current?.click()}
              className={`flex cursor-pointer flex-col items-center justify-center rounded-[8px] border-2 border-dashed px-6 py-12 text-center transition ${
                isDragging
                  ? 'border-[#1b4d3e] bg-[#1b4d3e]/10'
                  : 'border-[#d9cebe] bg-[#fdfbf7] hover:border-[#1b4d3e]'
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
                {busy ? 'Sanitizing file...' : 'Drop your file here, or click to select'}
              </p>
              <p className="mt-1.5 text-[14px] text-[#5a4d43]">
                Accepts .epub, .md, .html, or .txt
              </p>
              <input
                ref={fileInputRef}
                type="file"
                accept=".epub,.md,.markdown,.html,.htm,.xhtml,.txt"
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
                className="w-full rounded-[8px] border border-[#d9cebe] bg-[#fdfbf7] p-3.5 text-[14px] text-[#1f1814] outline-none focus:border-[#1b4d3e]"
              />
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={onClose}
                  className="rounded-[6px] px-4 py-2 text-[14px] text-[#5a4d43] hover:bg-[#ebe3d5] hover:text-[#1f1814]"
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
