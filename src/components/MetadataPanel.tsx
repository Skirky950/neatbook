import { useRef } from 'react';
import { Upload } from 'iconoir-react';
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
    ctx.font = '600 84px "Bodoni Moda", Georgia, serif';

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
    ctx.font = '500 38px "Host Grotesk", sans-serif';
    ctx.fillText(metadata.author.trim() || 'Anonymous', 120, 1218);

    ctx.globalAlpha = 0.65;
    ctx.font = '500 24px "Host Grotesk", sans-serif';
    ctx.fillText(metadata.publisher.trim() || 'Neatbook Edition', 120, 1340);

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
          <h3 className="text-[16px] font-semibold text-[#1f1814]">Cover Artwork</h3>
          <span className="tabular-nums text-[12px] text-[#5a4d43]">2:3 portrait</span>
        </div>

        <div className="flex flex-col items-start gap-5 sm:flex-row">
          <div className="relative flex h-40 w-27 shrink-0 items-center justify-center overflow-hidden rounded-[6px] border border-[#d9cebe] bg-[#fdfbf7]">
            {metadata.coverImage?.dataUrl ? (
              <img
                src={metadata.coverImage.dataUrl}
                alt="Book cover preview"
                className="h-full w-full object-cover"
              />
            ) : (
              <span className="px-2 text-center text-[12px] text-[#5a4d43]">
                No cover
              </span>
            )}
          </div>

          <div className="flex-1 space-y-3">
            <p className="text-[14px] leading-relaxed text-[#5a4d43]">
              Upload JPG or PNG artwork, or generate a typographic cover matched to your active
              theme.
            </p>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => fileRef.current?.click()}
                className="inline-flex items-center gap-1.5 rounded-[6px] bg-[#ebe3d5] px-3.5 py-2 text-[14px] font-medium text-[#1f1814] transition hover:bg-[#e1d6c3]"
              >
                <Upload width={16} height={16} strokeWidth={1.5} aria-hidden="true" />
                Upload Image
              </button>
              <button
                type="button"
                onClick={generateTypographicCover}
                className="rounded-[6px] bg-[#1b4d3e] px-3.5 py-2 text-[14px] font-medium text-[#fdfbf7] transition hover:bg-[#133a2e]"
              >
                Generate Cover
              </button>
              {metadata.coverImage && (
                <button
                  type="button"
                  onClick={() => onUpdate({ coverImage: undefined })}
                  className="px-2 py-2 text-[14px] text-[#8c3427] underline underline-offset-4 hover:text-[#1f1814]"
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
      <div className="space-y-4 border-t border-[#d9cebe] pt-5">
        <h3 className="text-[16px] font-semibold text-[#1f1814]">Book Metadata</h3>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <label className="space-y-1.5 text-[13px]">
            <span className="block text-[#5a4d43]">Title</span>
            <input
              type="text"
              value={metadata.title}
              onChange={(e) => onUpdate({ title: e.target.value })}
              placeholder="Book title"
              className="w-full rounded-[6px] border border-[#d9cebe] bg-[#fdfbf7] px-3 py-2 text-[14px] text-[#1f1814] outline-none focus:border-[#1b4d3e]"
            />
          </label>

          <label className="space-y-1.5 text-[13px]">
            <span className="block text-[#5a4d43]">Author</span>
            <input
              type="text"
              value={metadata.author}
              onChange={(e) => onUpdate({ author: e.target.value })}
              placeholder="Author name"
              className="w-full rounded-[6px] border border-[#d9cebe] bg-[#fdfbf7] px-3 py-2 text-[14px] text-[#1f1814] outline-none focus:border-[#1b4d3e]"
            />
          </label>

          <label className="space-y-1.5 text-[13px]">
            <span className="block text-[#5a4d43]">Language</span>
            <select
              value={metadata.language}
              onChange={(e) => onUpdate({ language: e.target.value })}
              className="w-full rounded-[6px] border border-[#d9cebe] bg-[#fdfbf7] px-3 py-2 text-[14px] text-[#1f1814] outline-none focus:border-[#1b4d3e]"
            >
              {LANGUAGES.map((l) => (
                <option key={l.code} value={l.code}>
                  {l.label}
                </option>
              ))}
            </select>
          </label>

          <label className="space-y-1.5 text-[13px]">
            <span className="block text-[#5a4d43]">Publisher / Imprint</span>
            <input
              type="text"
              value={metadata.publisher}
              onChange={(e) => onUpdate({ publisher: e.target.value })}
              placeholder="Optional"
              className="w-full rounded-[6px] border border-[#d9cebe] bg-[#fdfbf7] px-3 py-2 text-[14px] text-[#1f1814] outline-none focus:border-[#1b4d3e]"
            />
          </label>
        </div>

        <label className="block space-y-1.5 text-[13px]">
          <span className="block text-[#5a4d43]">Description</span>
          <textarea
            value={metadata.description}
            onChange={(e) => onUpdate({ description: e.target.value })}
            rows={3}
            placeholder="Short synopsis embedded in content.opf..."
            className="w-full rounded-[6px] border border-[#d9cebe] bg-[#fdfbf7] px-3 py-2 text-[14px] text-[#1f1814] outline-none focus:border-[#1b4d3e]"
          />
        </label>
      </div>
    </div>
  );
}
