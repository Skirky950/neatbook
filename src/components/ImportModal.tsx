import { useState, useRef } from 'react';
import { X } from 'lucide-react';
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
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#333333]/40 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-label="Import content into Neatbook"
    >
      <div className="relative w-full max-w-xl overflow-hidden rounded-xl bg-[#fcfaf9] shadow-2xl">
        {/* Soft corner glow */}
        <div
          className="pointer-events-none absolute -right-12 -top-12 h-40 w-40 rounded-full opacity-35 blur-3xl"
          style={{ background: '#48e5c2' }}
          aria-hidden="true"
        />

        <div className="relative flex items-center justify-between px-6 pt-5 pb-3">
          <div>
            <h2 className="text-base font-semibold text-[#333333]">Import Source</h2>
            <p className="text-xs text-[#5e5e5e]">
              Processed locally in your browser — nothing is uploaded
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-md p-1.5 text-[#5e5e5e] hover:bg-[#333333]/5 hover:text-[#333333]"
            aria-label="Close import modal"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Underline Tabs */}
        <div className="flex gap-5 border-b border-[#333333]/8 px-6">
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
              className={`-mb-[1px] border-b-2 py-2.5 text-xs font-medium transition ${
                activeTab === id
                  ? 'border-[#48e5c2] text-[#333333]'
                  : 'border-transparent text-[#5e5e5e] hover:text-[#333333]'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        <div className="space-y-4 p-6">
          <div className="flex items-center gap-5 text-xs">
            <label className="inline-flex cursor-pointer items-center gap-1.5 text-[#333333]">
              <input
                type="radio"
                name="importMode"
                checked={importMode === 'replace'}
                onChange={() => setImportMode('replace')}
                className="accent-[#333333]"
              />
              Replace current book
            </label>
            <label className="inline-flex cursor-pointer items-center gap-1.5 text-[#333333]">
              <input
                type="radio"
                name="importMode"
                checked={importMode === 'append'}
                onChange={() => setImportMode('append')}
                className="accent-[#333333]"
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
              className={`flex cursor-pointer flex-col items-center justify-center rounded-lg border-2 border-dashed px-6 py-12 text-center transition ${
                isDragging
                  ? 'border-[#48e5c2] bg-[#48e5c2]/10'
                  : 'border-[#333333]/15 bg-white/80 hover:border-[#48e5c2]'
              }`}
            >
              <p className="text-sm font-semibold text-[#333333]">
                {busy ? 'Sanitizing file...' : 'Drop your file here, or click to select'}
              </p>
              <p className="mt-1.5 font-mono text-[11px] text-[#5e5e5e]">
                .epub (clean &amp; re-theme) · .md · .html · .txt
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
                className="soft-float w-full rounded-lg bg-white p-3.5 font-mono text-xs text-[#333333] outline-none focus:ring-2 focus:ring-[#48e5c2]"
              />
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={onClose}
                  className="rounded-md px-4 py-2 text-xs text-[#5e5e5e] hover:bg-[#333333]/5 hover:text-[#333333]"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={handlePasteImport}
                  className="rounded-md bg-[#48e5c2] px-4 py-2 text-xs font-semibold text-[#333333] hover:bg-[#3ad8b4]"
                >
                  Import &amp; Clean
                </button>
              </div>
            </div>
          )}

          {error && (
            <div className="rounded-md bg-[#f3d3bd]/50 px-3.5 py-2.5 text-xs text-[#333333]">
              {error}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
