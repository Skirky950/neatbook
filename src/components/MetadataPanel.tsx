import { useRef } from 'react';
import { THEMES } from '@/lib/epub/themes';
import type { BookMetadata, ThemeId } from '@/lib/epub/types';

interface MetadataPanelProps {
  metadata: BookMetadata;
  themeId: ThemeId;
  onUpdate: (patch: Partial<BookMetadata>) => void;
}

const LANGUAGES = [
  { code: 'en', label: 'English (en)' },
  { code: 'es', label: 'Spanish (es)' },
  { code: 'fr', label: 'French (fr)' },
  { code: 'de', label: 'German (de)' },
  { code: 'pt', label: 'Portuguese (pt)' },
  { code: 'it', label: 'Italian (it)' },
  { code: 'nl', label: 'Dutch (nl)' },
  { code: 'sv', label: 'Swedish (sv)' },
  { code: 'ja', label: 'Japanese (ja)' },
];

export function MetadataPanel({ metadata, themeId, onUpdate }: MetadataPanelProps) {
  const fileRef = useRef<HTMLInputElement>(null);

  const handleCoverUpload = (file: File | null) => {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        onUpdate({
          coverImage: {
            filename: file.name,
            mimeType: file.type || 'image/jpeg',
            dataUrl: reader.result,
          },
        });
      }
    };
    reader.readAsDataURL(file);
  };

  const generateTypographicCover = () => {
    const theme = THEMES[themeId];
    const canvas = document.createElement('canvas');
    canvas.width = 1000;
    canvas.height = 1500;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.fillStyle = theme.swatch.bg;
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    ctx.fillStyle = theme.swatch.accent;
    ctx.fillRect(120, 150, 120, 8);

    ctx.fillStyle = theme.swatch.fg;
    ctx.textAlign = 'left';
    ctx.font = 'bold 84px Georgia, serif';

    const title = metadata.title.trim() || 'Untitled Book';
    const words = title.split(/\s+/);
    const lines: string[] = [];
    let currentLine = '';
    for (const word of words) {
      const test = currentLine ? `${currentLine} ${word}` : word;
      if (ctx.measureText(test).width > 740 && currentLine) {
        lines.push(currentLine);
        currentLine = word;
      } else {
        currentLine = test;
      }
    }
    if (currentLine) lines.push(currentLine);

    lines.slice(0, 5).forEach((line, idx) => {
      ctx.fillText(line, 120, 320 + idx * 102);
    });

    ctx.fillStyle = theme.swatch.border;
    ctx.fillRect(120, 1140, 760, 2);

    ctx.fillStyle = theme.swatch.fg;
    ctx.font = '500 38px -apple-system, BlinkMacSystemFont, sans-serif';
    ctx.fillText(metadata.author.trim() || 'Anonymous', 120, 1218);

    ctx.globalAlpha = 0.55;
    ctx.font = '500 22px monospace';
    ctx.fillText((metadata.publisher.trim() || 'NEATBOOK EDITION').toUpperCase(), 120, 1340);

    const dataUrl = canvas.toDataURL('image/png');
    onUpdate({
      coverImage: {
        filename: 'cover.png',
        mimeType: 'image/png',
        dataUrl,
      },
    });
  };

  return (
    <div className="space-y-8">
      {/* Cover Artwork */}
      <div>
        <div className="mb-3 flex items-baseline justify-between">
          <h3 className="text-xs font-semibold text-[#333333]">Cover Artwork</h3>
          <span className="text-[11px] text-[#5e5e5e]/75">2:3 portrait</span>
        </div>

        <div className="flex flex-col items-start gap-5 sm:flex-row">
          <div className="soft-float relative flex h-40 w-27 shrink-0 items-center justify-center overflow-hidden rounded-md bg-white">
            {metadata.coverImage?.dataUrl ? (
              <img
                src={metadata.coverImage.dataUrl}
                alt="Book cover preview"
                className="h-full w-full object-cover"
              />
            ) : (
              <span className="px-2 text-center font-mono text-[10px] uppercase text-[#5e5e5e]/60">
                No Cover
              </span>
            )}
          </div>

          <div className="flex-1 space-y-3">
            <p className="text-xs leading-relaxed text-[#5e5e5e]">
              Upload JPG/PNG artwork or generate a typographic cover matched to your active theme.
            </p>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => fileRef.current?.click()}
                className="rounded-md bg-[#f3d3bd]/45 px-3.5 py-2 text-xs font-medium text-[#333333] transition hover:bg-[#f3d3bd]/75"
              >
                Upload Image
              </button>
              <button
                type="button"
                onClick={generateTypographicCover}
                className="rounded-md bg-[#333333] px-3.5 py-2 text-xs font-medium text-[#fcfaf9] transition hover:bg-[#4a4a4a]"
              >
                Generate Cover
              </button>
              {metadata.coverImage && (
                <button
                  type="button"
                  onClick={() => onUpdate({ coverImage: undefined })}
                  className="px-2 py-2 text-xs text-[#5e5e5e] underline underline-offset-4 hover:text-[#333333]"
                >
                  Remove
                </button>
              )}
            </div>
            <input
              ref={fileRef}
              type="file"
              accept="image/png,image/jpeg,image/webp"
              className="hidden"
              onChange={(e) => handleCoverUpload(e.target.files?.[0] ?? null)}
            />
          </div>
        </div>
      </div>

      {/* Dublin Core Metadata */}
      <div className="space-y-4">
        <h3 className="text-xs font-semibold text-[#333333]">Book Metadata</h3>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <label className="space-y-1.5 text-xs">
            <span className="block text-[#5e5e5e]">Title</span>
            <input
              type="text"
              value={metadata.title}
              onChange={(e) => onUpdate({ title: e.target.value })}
              placeholder="Book title"
              className="soft-float w-full rounded-md bg-white px-3 py-2 text-xs text-[#333333] outline-none focus:ring-2 focus:ring-[#48e5c2]"
            />
          </label>

          <label className="space-y-1.5 text-xs">
            <span className="block text-[#5e5e5e]">Author</span>
            <input
              type="text"
              value={metadata.author}
              onChange={(e) => onUpdate({ author: e.target.value })}
              placeholder="Author name"
              className="soft-float w-full rounded-md bg-white px-3 py-2 text-xs text-[#333333] outline-none focus:ring-2 focus:ring-[#48e5c2]"
            />
          </label>

          <label className="space-y-1.5 text-xs">
            <span className="block text-[#5e5e5e]">Language</span>
            <select
              value={metadata.language}
              onChange={(e) => onUpdate({ language: e.target.value })}
              className="soft-float w-full rounded-md bg-white px-3 py-2 text-xs text-[#333333] outline-none focus:ring-2 focus:ring-[#48e5c2]"
            >
              {LANGUAGES.map((l) => (
                <option key={l.code} value={l.code}>
                  {l.label}
                </option>
              ))}
            </select>
          </label>

          <label className="space-y-1.5 text-xs">
            <span className="block text-[#5e5e5e]">Publisher / Imprint</span>
            <input
              type="text"
              value={metadata.publisher}
              onChange={(e) => onUpdate({ publisher: e.target.value })}
              placeholder="Optional"
              className="soft-float w-full rounded-md bg-white px-3 py-2 text-xs text-[#333333] outline-none focus:ring-2 focus:ring-[#48e5c2]"
            />
          </label>
        </div>

        <label className="block space-y-1.5 text-xs">
          <span className="block text-[#5e5e5e]">Description</span>
          <textarea
            value={metadata.description}
            onChange={(e) => onUpdate({ description: e.target.value })}
            rows={3}
            placeholder="Short synopsis embedded in content.opf..."
            className="soft-float w-full rounded-md bg-white px-3 py-2 text-xs text-[#333333] outline-none focus:ring-2 focus:ring-[#48e5c2]"
          />
        </label>
      </div>
    </div>
  );
}
