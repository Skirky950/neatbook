import { useEffect, useMemo, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { generateThemeCss, THEMES } from '@/lib/epub/themes';
import type { BookProject } from '@/lib/epub/types';

interface ReaderPreviewProps {
  project: BookProject;
  activeChapterIndex: number;
  onSelectChapter: (index: number) => void;
}

type ViewMode = 'read' | 'stack' | 'cover';
type FrameSize = 'ereader' | 'pocket' | 'wide';

function stripHtmlForExcerpt(html: string): string {
  return html
    .replace(/<[^>]+>/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 140);
}

export function ReaderPreview({
  project,
  activeChapterIndex,
  onSelectChapter,
}: ReaderPreviewProps) {
  const [viewMode, setViewMode] = useState<ViewMode>('read');
  const [frameSize, setFrameSize] = useState<FrameSize>('ereader');
  const [isFlashing, setIsFlashing] = useState(false);
  const [hoveredStackIdx, setHoveredStackIdx] = useState<number | null>(null);
  const [scrubberHoverIdx, setScrubberHoverIdx] = useState<number | null>(null);
  const scrollRef = useRef<HTMLDivElement>(null);

  const theme = THEMES[project.themeId];
  const chapterCount = project.chapters.length;
  const safeIndex = Math.min(Math.max(0, activeChapterIndex), Math.max(0, chapterCount - 1));
  const chapter = project.chapters[safeIndex];
  const isDarkScreen = theme.previewMode === 'dark';

  const scopedCss = useMemo(
    () =>
      generateThemeCss(project.themeId, project.typography, {
        scopeSelector: '.epub-preview-canvas',
      }),
    [project.themeId, project.typography]
  );

  const triggerEinkFlash = () => {
    setIsFlashing(false);
    requestAnimationFrame(() => {
      setIsFlashing(true);
    });
  };

  useEffect(() => {
    if (!isFlashing) return;
    const t = setTimeout(() => setIsFlashing(false), 260);
    return () => clearTimeout(t);
  }, [isFlashing]);

  const goToChapter = (nextIndex: number, flash = true) => {
    const clamped = Math.min(Math.max(0, nextIndex), Math.max(0, chapterCount - 1));
    if (clamped !== safeIndex || viewMode !== 'read') {
      onSelectChapter(clamped);
      setViewMode('read');
      if (scrollRef.current) {
        scrollRef.current.scrollTop = 0;
      }
      if (flash) triggerEinkFlash();
    }
  };

  const frameWidthClass =
    frameSize === 'pocket'
      ? 'max-w-[330px]'
      : frameSize === 'wide'
        ? 'max-w-[530px]'
        : 'max-w-[420px]';

  const totalWords = useMemo(
    () => project.chapters.reduce((acc, ch) => acc + ch.wordCount, 0),
    [project.chapters]
  );

  const scrubberActiveIdx = scrubberHoverIdx ?? safeIndex;
  const scrubberPercent =
    chapterCount <= 1 ? 0 : (scrubberActiveIdx / (chapterCount - 1)) * 100;

  return (
    <div className="relative flex flex-col">
      {/* Ambient Blurred Background Aura (Turquoise + Desert Sand) */}
      <div
        className="pointer-events-none absolute inset-0 -z-10 overflow-visible"
        aria-hidden="true"
      >
        <div
          className="absolute right-4 top-8 h-80 w-80 rounded-full opacity-35 blur-[95px]"
          style={{ background: 'radial-gradient(circle, #48e5c2 0%, transparent 70%)' }}
        />
        <div
          className="absolute bottom-6 left-4 h-80 w-80 rounded-full opacity-65 blur-[100px]"
          style={{ background: 'radial-gradient(circle, #f3d3bd 0%, transparent 72%)' }}
        />
      </div>

      {/* Minimal View & Size Bar (device color swatches removed) */}
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3 px-1">
        <div className="flex items-center gap-5 text-xs">
          {(
            [
              { id: 'read', label: 'Read' },
              { id: 'stack', label: 'Chapter Stack' },
              { id: 'cover', label: 'Cover' },
            ] as Array<{ id: ViewMode; label: string }>
          ).map((mode) => (
            <button
              key={mode.id}
              type="button"
              onClick={() => {
                setViewMode(mode.id);
                if (mode.id === 'read') triggerEinkFlash();
              }}
              className={`pb-1 font-medium transition ${
                viewMode === mode.id
                  ? 'border-b-2 border-[#48e5c2] text-[#333333]'
                  : 'border-b-2 border-transparent text-[#5e5e5e] hover:text-[#333333]'
              }`}
            >
              {mode.label}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-1.5 text-[11px]">
          {(
            [
              { id: 'pocket', label: 'Pocket' },
              { id: 'ereader', label: '6" Reader' },
              { id: 'wide', label: 'Wide' },
            ] as Array<{ id: FrameSize; label: string }>
          ).map((sz) => (
            <button
              key={sz.id}
              type="button"
              onClick={() => setFrameSize(sz.id)}
              className={`rounded px-2 py-0.5 transition ${
                frameSize === sz.id
                  ? 'bg-[#333333] font-medium text-[#fcfaf9]'
                  : 'text-[#5e5e5e] hover:text-[#333333]'
              }`}
            >
              {sz.label}
            </button>
          ))}
        </div>
      </div>

      {/* Open Floating Stage */}
      <div className="relative flex min-h-[480px] flex-1 flex-col items-center justify-center py-2">
        <style dangerouslySetInnerHTML={{ __html: scopedCss }} />

        {viewMode === 'stack' ? (
          /* 3D Perspective Chapter Stack */
          <div className="chapter-stack-stage flex w-full max-w-[460px] flex-col items-center">
            <div className="mb-4 flex w-full items-center justify-between text-xs text-[#5e5e5e]">
              <span>{chapterCount} chapters</span>
              <span>Click any sheet to read</span>
            </div>

            <div className="relative flex w-full flex-col items-center pb-4 pt-2">
              {project.chapters.map((ch, idx) => {
                const isSelected = idx === safeIndex;
                const isHovered = idx === hoveredStackIdx;
                const depthOffset = project.chapters.length - 1 - idx;
                const scale = Math.max(0.86, 1 - depthOffset * 0.032);
                const liftY = isHovered ? -14 : 0;

                return (
                  <button
                    key={ch.id}
                    type="button"
                    onMouseEnter={() => setHoveredStackIdx(idx)}
                    onMouseLeave={() => setHoveredStackIdx(null)}
                    onClick={() => goToChapter(idx, true)}
                    className="group relative -mt-12 w-full rounded-lg text-left transition-all duration-200 ease-out first:mt-0"
                    style={{
                      transform: `translateY(${liftY}px) scale(${isHovered ? Math.min(1.01, scale + 0.03) : scale}) rotateX(${isHovered ? 2 : 7}deg)`,
                      transformOrigin: 'top center',
                      zIndex: isHovered ? 40 : idx + 1,
                      background: isSelected
                        ? 'linear-gradient(180deg, #383838 0%, #2a2a2a 100%)'
                        : 'linear-gradient(180deg, #4b4b4b 0%, #383838 100%)',
                      boxShadow: isSelected
                        ? '0 22px 42px -12px rgba(51,51,51,0.42), inset 0 2px 0 #48e5c2'
                        : isHovered
                          ? '0 22px 42px -12px rgba(51,51,51,0.38), inset 0 1px 0 rgba(255,255,255,0.25)'
                          : '0 14px 28px -10px rgba(51,51,51,0.28), inset 0 1px 0 rgba(255,255,255,0.14)',
                      padding: '18px 20px 26px',
                      minHeight: '132px',
                    }}
                  >
                    <div className="flex items-center justify-between text-[11px]">
                      <span className={isSelected ? 'font-medium text-[#48e5c2]' : 'text-[#f3d3bd]'}>
                        Chapter {idx + 1}
                      </span>
                      <span className="tabular-nums text-white/55">
                        {ch.wordCount.toLocaleString()} words
                      </span>
                    </div>
                    <div className="mt-1.5 text-base font-medium tracking-tight text-[#fcfaf9]">
                      {ch.title || `Chapter ${idx + 1}`}
                    </div>
                    <p className="mt-1.5 line-clamp-2 text-xs leading-relaxed text-white/65">
                      {stripHtmlForExcerpt(ch.xhtmlBody) || 'Empty chapter sheet'}
                    </p>
                  </button>
                );
              })}
            </div>
          </div>
        ) : (
          /* Single Timeless Matte Graphite E-Reader Hardware Unit */
          <div
            className={`w-full ${frameWidthClass} transition-all duration-300`}
            style={{
              background: 'linear-gradient(165deg, #3e3e3e 0%, #2b2b2b 100%)',
              border: '1px solid #242424',
              borderRadius: '14px',
              padding: '14px 14px 16px',
              boxShadow: `
                0 30px 60px -18px rgba(51, 51, 51, 0.28),
                0 8px 20px -6px rgba(51, 51, 51, 0.14),
                inset 0 1px 0 rgba(255, 255, 255, 0.1),
                inset 0 -2px 4px rgba(0, 0, 0, 0.1)
              `,
            }}
          >
            {/* Recessed Optical Display Well */}
            <div
              className="relative overflow-hidden"
              style={{
                borderRadius: '5px',
                border: '1px solid rgba(51,51,51,0.28)',
                boxShadow: 'inset 0 2px 6px rgba(0,0,0,0.24)',
                backgroundColor: viewMode === 'cover' ? '#2c2c2c' : theme.swatch.bg,
              }}
            >
              {/* Running Header */}
              <div
                className={`flex items-center justify-between border-b px-3.5 py-1.5 text-[10px] ${
                  viewMode === 'cover' || isDarkScreen
                    ? 'border-white/10 text-white/55'
                    : 'border-black/10 text-black/50'
                }`}
              >
                <span className="max-w-[65%] truncate">
                  {project.metadata.title || 'Untitled Book'}
                </span>
                <span className="tabular-nums">
                  {viewMode === 'cover'
                    ? 'Cover'
                    : `${String(safeIndex + 1).padStart(2, '0')} / ${String(Math.max(1, chapterCount)).padStart(2, '0')}`}
                </span>
              </div>

              {/* Screen Surface */}
              <div
                ref={scrollRef}
                className={`studio-scroll relative h-[365px] overflow-y-auto sm:h-[395px] ${
                  isFlashing ? 'animate-eink-flash' : ''
                } ${!isDarkScreen && viewMode === 'read' ? 'screen-paper-grain' : ''}`}
              >
                {viewMode === 'cover' ? (
                  project.metadata.coverImage ? (
                    <div className="flex h-full items-center justify-center bg-[#282828] p-5">
                      <img
                        src={project.metadata.coverImage.dataUrl}
                        alt="Book cover"
                        className="max-h-full max-w-full rounded shadow-2xl"
                      />
                    </div>
                  ) : (
                    <div className="flex h-full flex-col items-center justify-center bg-[#2e2e2e] p-8 text-center">
                      <div className="px-6 py-8">
                        <div className="text-xs font-medium text-[#48e5c2]">No cover yet</div>
                        <div className="mt-2.5 text-lg font-medium text-[#fcfaf9]">
                          {project.metadata.title || 'Untitled Book'}
                        </div>
                        <div className="mt-1 text-xs text-[#f3d3bd]">
                          {project.metadata.author || 'Anonymous'}
                        </div>
                        <p className="mt-5 max-w-[210px] text-[11px] leading-relaxed text-white/55">
                          Open Book &amp; Cover in the toolbar to upload or auto-generate a cover.
                        </p>
                      </div>
                    </div>
                  )
                ) : chapter ? (
                  <div className="epub-preview-canvas min-h-full">
                    <header className="chapter-header">
                      <span className="chapter-label">Chapter {safeIndex + 1}</span>
                      <h1 className="chapter-title">
                        {chapter.title || `Chapter ${safeIndex + 1}`}
                      </h1>
                    </header>
                    <div dangerouslySetInnerHTML={{ __html: chapter.xhtmlBody }} />
                  </div>
                ) : (
                  <div className="flex h-full items-center justify-center p-8 text-center text-xs text-[#5e5e5e]">
                    Add or import a chapter to preview your formatted book.
                  </div>
                )}
              </div>
            </div>

            {/* Hardware Chin */}
            <div className="mt-3.5 flex items-center justify-between px-1">
              <div className="flex items-center gap-3">
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    disabled={safeIndex === 0 && viewMode === 'read'}
                    onClick={() => goToChapter(safeIndex - 1, true)}
                    title="Previous chapter"
                    aria-label="Previous chapter"
                    className="flex h-7 w-9 items-center justify-center rounded bg-[#3a3a3a] text-[#fcfaf9] shadow-[0_2px_0_#1c1c1c,inset_0_1px_0_rgba(255,255,255,0.12)] transition active:translate-y-[1px] disabled:opacity-35"
                  >
                    <ChevronLeft className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    disabled={safeIndex >= chapterCount - 1 && viewMode === 'read'}
                    onClick={() => goToChapter(safeIndex + 1, true)}
                    title="Next chapter"
                    aria-label="Next chapter"
                    className="flex h-7 w-9 items-center justify-center rounded bg-[#3a3a3a] text-[#fcfaf9] shadow-[0_2px_0_#1c1c1c,inset_0_1px_0_rgba(255,255,255,0.12)] transition active:translate-y-[1px] disabled:opacity-35"
                  >
                    <ChevronRight className="h-3.5 w-3.5" />
                  </button>
                </div>

                <div className="hidden select-none text-[10px] text-white/45 sm:block">
                  {theme.name}
                </div>
              </div>

              <div className="flex items-center gap-3">
                <div className="hardware-grille h-5 w-8 opacity-70" aria-hidden="true" />
                <button
                  type="button"
                  onClick={() => {
                    if (viewMode === 'cover') setViewMode('read');
                    triggerEinkFlash();
                  }}
                  title="Simulate E-Ink display refresh"
                  className="flex h-7 items-center justify-center rounded bg-[#48e5c2] px-3 text-[10px] font-semibold tracking-wide text-[#333333] shadow-[0_2px_0_#269c82,inset_0_1px_0_rgba(255,255,255,0.45)] transition active:translate-y-[1px]"
                >
                  Refresh
                </button>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Floating Graphite Chapter Scrubber */}
      <div className="mx-auto mt-4 w-full max-w-[540px] rounded-lg bg-[#333333]/92 px-4 py-2.5 text-[#fcfaf9] shadow-[0_14px_32px_-12px_rgba(51,51,51,0.35)] backdrop-blur-md">
        <div className="flex items-center gap-3">
          <div className="flex items-center gap-0.5">
            <button
              type="button"
              disabled={safeIndex === 0}
              onClick={() => goToChapter(safeIndex - 1, true)}
              aria-label="Step to previous chapter"
              className="flex h-6 w-6 items-center justify-center text-white/55 transition hover:text-white disabled:opacity-25"
            >
              <ChevronLeft className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              disabled={safeIndex >= chapterCount - 1}
              onClick={() => goToChapter(safeIndex + 1, true)}
              aria-label="Step to next chapter"
              className="flex h-6 w-6 items-center justify-center text-white/55 transition hover:text-white disabled:opacity-25"
            >
              <ChevronRight className="h-3.5 w-3.5" />
            </button>
          </div>

          <div
            className="relative flex flex-1 items-center py-1"
            onMouseLeave={() => setScrubberHoverIdx(null)}
          >
            {chapterCount > 0 && (
              <div
                className="pointer-events-none absolute bottom-0 top-0 -translate-x-1/2 rounded bg-white/10 transition-all duration-150"
                style={{
                  left: chapterCount === 1 ? '50%' : `${scrubberPercent}%`,
                  width: chapterCount === 1 ? '64px' : '42px',
                }}
              />
            )}

            <div className="pointer-events-none absolute left-0 right-0 top-1/2 h-[1px] bg-white/12" />

            <div className="relative z-10 flex w-full items-center justify-between">
              {project.chapters.map((ch, idx) => {
                const active = idx === safeIndex;
                return (
                  <button
                    key={ch.id}
                    type="button"
                    onMouseEnter={() => setScrubberHoverIdx(idx)}
                    onClick={() => goToChapter(idx, true)}
                    title={`${idx + 1}. ${ch.title}`}
                    className="group flex flex-col items-center px-1.5 py-0.5 focus:outline-none"
                  >
                    <span
                      className={`h-1.5 w-1.5 rounded-full transition ${
                        active ? 'bg-[#48e5c2]' : 'bg-white/30 group-hover:bg-white/80'
                      }`}
                    />
                    <span
                      className={`mt-1 text-[10px] tabular-nums transition ${
                        active ? 'font-medium text-[#48e5c2]' : 'text-white/45 group-hover:text-white/85'
                      }`}
                    >
                      {String(idx + 1).padStart(2, '0')}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="hidden min-w-[130px] text-right text-[11px] sm:block">
            <div className="truncate font-medium text-[#fcfaf9]">
              {project.chapters[scrubberActiveIdx]?.title || '—'}
            </div>
            <div className="tabular-nums text-[#f3d3bd]/85">
              {totalWords.toLocaleString()} words
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
