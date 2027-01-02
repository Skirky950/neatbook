import { useEffect, useMemo, useRef, useState } from 'react';
import { HalfMoon, NavArrowLeft, NavArrowRight, Refresh, SunLight } from 'iconoir-react';
import { getChapterDesign, svgToDataUrl } from '@/lib/epub/chapterDesigns';
import { needsChapterNumberLabel } from '@/lib/epub/parsers';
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
  const [previewDarkMode, setPreviewDarkMode] = useState(false);
  const [isFlashing, setIsFlashing] = useState(false);
  const [hoveredStackIdx, setHoveredStackIdx] = useState<number | null>(null);
  const [scrubberHoverIdx, setScrubberHoverIdx] = useState<number | null>(null);
  const scrollRef = useRef<HTMLDivElement>(null);

  const theme = THEMES[project.themeId];
  const chapterCount = project.chapters.length;
  const safeIndex = Math.min(Math.max(0, activeChapterIndex), Math.max(0, chapterCount - 1));
  const chapter = project.chapters[safeIndex];
  const isDarkScreen = theme.previewMode === 'dark' || previewDarkMode;

  const scopedCss = useMemo(() => {
    const base = generateThemeCss(project.themeId, project.typography, {
      scopeSelector: '.epub-preview-canvas',
    });
    if (!previewDarkMode || theme.previewMode === 'dark') return base;
    return `${base}
.epub-preview-canvas {
  background-color: #1c1b19 !important;
  color: #e6e1d8 !important;
}
.epub-preview-canvas h1,
.epub-preview-canvas h2,
.epub-preview-canvas h3,
.epub-preview-canvas .chapter-header,
.epub-preview-canvas .chapter-label {
  color: #f3eee7 !important;
}
.epub-preview-canvas a {
  color: #d7b278 !important;
}
.epub-preview-canvas blockquote {
  color: #cfc7ba !important;
  background-color: rgba(255, 255, 255, 0.04) !important;
  border-left-color: rgba(230, 225, 216, 0.35) !important;
}
.epub-preview-canvas code,
.epub-preview-canvas pre {
  background-color: #272522 !important;
  color: #e6e1d8 !important;
  border-color: rgba(230, 225, 216, 0.18) !important;
}`;
  }, [project.themeId, project.typography, previewDarkMode, theme.previewMode]);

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
      {/* Subtle reading-room ambient aura */}
      <div
        className="pointer-events-none absolute inset-0 -z-10 overflow-visible"
        aria-hidden="true"
      >
        <div
          className="absolute right-4 top-8 h-80 w-80 rounded-full opacity-16 blur-[95px]"
          style={{ background: 'radial-gradient(circle, #1b4d3e 0%, transparent 72%)' }}
        />
        <div
          className="absolute bottom-6 left-4 h-80 w-80 rounded-full opacity-22 blur-[100px]"
          style={{ background: 'radial-gradient(circle, #a87b32 0%, transparent 74%)' }}
        />
      </div>

      {/* Minimal View & Size Bar */}
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3 px-1">
        <div className="flex items-center gap-5 text-[14px]">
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
                  ? 'border-b-2 border-[#1b4d3e] text-[#1b4d3e]'
                  : 'border-b-2 border-transparent text-[#5a4d43] hover:text-[#1f1814]'
              }`}
            >
              {mode.label}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-1.5 text-[13px]">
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
              className={`rounded-[6px] px-2.5 py-1 transition ${
                frameSize === sz.id
                  ? 'bg-[#1f1814] font-medium text-[#fdfbf7]'
                  : 'text-[#5a4d43] hover:bg-[#f3eee7] hover:text-[#1f1814]'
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
          <div className="chapter-stack-stage flex w-full max-w-[460px] flex-col items-center">
            <div className="mb-4 flex w-full items-center justify-between text-[14px] tabular-nums text-[#5a4d43]">
              <span>
                {chapterCount} {chapterCount === 1 ? 'chapter' : 'chapters'}
              </span>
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
                    className="group relative -mt-12 w-full rounded-[8px] text-left transition-all duration-200 ease-out first:mt-0"
                    style={{
                      transform: `translateY(${liftY}px) scale(${isHovered ? Math.min(1.01, scale + 0.03) : scale}) rotateX(${isHovered ? 2 : 7}deg)`,
                      transformOrigin: 'top center',
                      zIndex: isHovered ? 40 : idx + 1,
                      background: isSelected
                        ? 'linear-gradient(180deg, #271e19 0%, #1b1410 100%)'
                        : 'linear-gradient(180deg, #362a23 0%, #271e19 100%)',
                      boxShadow: isSelected
                        ? '0 22px 42px -12px rgba(31,24,20,0.44), inset 0 2px 0 #a87b32'
                        : isHovered
                          ? '0 22px 42px -12px rgba(31,24,20,0.38), inset 0 1px 0 rgba(253,251,247,0.25)'
                          : '0 14px 28px -10px rgba(31,24,20,0.3), inset 0 1px 0 rgba(253,251,247,0.12)',
                      padding: '18px 20px 26px',
                      minHeight: '132px',
                    }}
                  >
                    <div className="flex items-center justify-between text-[13px]">
                      <span className={isSelected ? 'font-medium text-[#a87b32]' : 'text-[#f3eee7]'}>
                        {needsChapterNumberLabel(ch.title || '')
                          ? `Chapter ${idx + 1}`
                          : `Section ${idx + 1}`}
                      </span>
                      <span className="tabular-nums text-[#fcfaf9]/65">
                        {ch.wordCount.toLocaleString()} words
                      </span>
                    </div>
                    <div className="font-display mt-1.5 text-[19px] font-semibold tracking-[-0.02em] text-[#fdfbf7]">
                      {ch.title || `Chapter ${idx + 1}`}
                    </div>
                    <p className="mt-1.5 line-clamp-2 text-[13px] leading-relaxed text-[#fcfaf9]/70">
                      {stripHtmlForExcerpt(ch.xhtmlBody) || 'Empty chapter sheet'}
                    </p>
                  </button>
                );
              })}
            </div>
          </div>
        ) : (
          /* Matte Espresso E-Reader Hardware Unit */
          <div
            className={`w-full ${frameWidthClass} transition-all duration-300`}
            style={{
              background: 'linear-gradient(165deg, #2b221c 0%, #1a1411 100%)',
              border: '1px solid #140f0c',
              borderRadius: '14px',
              padding: '14px 14px 16px',
              boxShadow: `
                0 30px 60px -18px rgba(31, 24, 20, 0.32),
                0 8px 20px -6px rgba(31, 24, 20, 0.16),
                inset 0 1px 0 rgba(253, 251, 247, 0.1),
                inset 0 -2px 4px rgba(0, 0, 0, 0.15)
              `,
            }}
          >
            {/* Recessed Optical Display Well */}
            <div
              className="relative overflow-hidden"
              style={{
                borderRadius: '5px',
                border: '1px solid rgba(31,24,20,0.34)',
                boxShadow: 'inset 0 2px 6px rgba(0,0,0,0.24)',
                backgroundColor:
                  viewMode === 'cover'
                    ? '#241c17'
                    : previewDarkMode && theme.previewMode !== 'dark'
                      ? '#1c1b19'
                      : theme.swatch.bg,
              }}
            >
              {/* Running Header */}
              <div
                className={`flex items-center justify-between border-b px-3.5 py-1.5 text-[11px] ${
                  viewMode === 'cover' || isDarkScreen
                    ? 'border-white/10 text-white/60'
                    : 'border-black/10 text-black/55'
                }`}
              >
                <span className="max-w-[65%] truncate">
                  {project.metadata.title || 'Untitled Book'}
                </span>
                <span className="tabular-nums">
                  {viewMode === 'cover'
                    ? 'Cover'
                    : `Chapter ${safeIndex + 1} of ${Math.max(1, chapterCount)}`}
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
                    <div className="flex h-full items-center justify-center bg-[#211a15] p-5">
                      <img
                        src={project.metadata.coverImage.dataUrl}
                        alt="Book cover"
                        className="max-h-full max-w-full rounded shadow-2xl"
                      />
                    </div>
                  ) : (
                    <div className="flex h-full flex-col items-center justify-center bg-[#241c17] p-8 text-center">
                      <div className="px-6 py-8">
                        <div className="text-[13px] font-medium text-[#a87b32]">No cover yet</div>
                        <div className="font-display mt-2.5 text-[22px] font-semibold tracking-[-0.02em] text-[#fdfbf7]">
                          {project.metadata.title || 'Untitled Book'}
                        </div>
                        <div className="mt-1 text-[14px] text-[#f3eee7]">
                          {project.metadata.author || 'Anonymous'}
                        </div>
                        <p className="mt-5 max-w-[220px] text-[13px] leading-relaxed text-[#fcfaf9]/65">
                          Open Book &amp; Cover in the toolbar to upload or auto-generate a cover.
                        </p>
                      </div>
                    </div>
                  )
                ) : chapter ? (
                  <div className="epub-preview-canvas min-h-full">
                    {(() => {
                      const design = getChapterDesign(project.typography.headingStyle);
                      const hasDecor = Boolean(design.topSvg || design.bottomSvg || design.hasFrame);
                      return (
                        <>
                          <header className={`chapter-header chapter-style-${design.id}`}>
                            {design.topSvg && (
                              <img
                                className="chapter-ornament chapter-ornament-top"
                                src={svgToDataUrl(design.topSvg)}
                                alt=""
                                aria-hidden="true"
                              />
                            )}
                            {hasDecor ? (
                              <div className="chapter-header-inner">
                                {needsChapterNumberLabel(chapter.title || '') && (
                                  <span className="chapter-label">Chapter {safeIndex + 1}</span>
                                )}
                                <h1 className="chapter-title">
                                  {chapter.title || `Chapter ${safeIndex + 1}`}
                                </h1>
                                {design.hasDivider && (
                                  <span className="chapter-divider" aria-hidden="true" />
                                )}
                              </div>
                            ) : (
                              <>
                                {needsChapterNumberLabel(chapter.title || '') && (
                                  <span className="chapter-label">Chapter {safeIndex + 1}</span>
                                )}
                                <h1 className="chapter-title">
                                  {chapter.title || `Chapter ${safeIndex + 1}`}
                                </h1>
                              </>
                            )}
                            {design.bottomSvg && (
                              <img
                                className="chapter-ornament chapter-ornament-bottom"
                                src={svgToDataUrl(design.bottomSvg)}
                                alt=""
                                aria-hidden="true"
                              />
                            )}
                          </header>
                          {project.typography.chapterPageBreak && (
                            <div
                              className="my-4 flex items-center gap-2 text-[10px] opacity-45"
                              aria-hidden="true"
                            >
                              <span className="h-px flex-1 border-t border-dashed border-current" />
                              <span>New page on e-reader</span>
                              <span className="h-px flex-1 border-t border-dashed border-current" />
                            </div>
                          )}
                        </>
                      );
                    })()}
                    <div dangerouslySetInnerHTML={{ __html: chapter.xhtmlBody }} />
                  </div>
                ) : (
                  <div className="flex h-full items-center justify-center p-8 text-center text-[14px] text-[#5a4d43]">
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
                    className="flex h-7 w-9 items-center justify-center rounded bg-[#322821] text-[#fdfbf7] shadow-[0_2px_0_#140f0c,inset_0_1px_0_rgba(253,251,247,0.12)] transition active:translate-y-[1px] disabled:opacity-35"
                  >
                    <NavArrowLeft width={16} height={16} strokeWidth={1.5} aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    disabled={safeIndex >= chapterCount - 1 && viewMode === 'read'}
                    onClick={() => goToChapter(safeIndex + 1, true)}
                    title="Next chapter"
                    aria-label="Next chapter"
                    className="flex h-7 w-9 items-center justify-center rounded bg-[#322821] text-[#fdfbf7] shadow-[0_2px_0_#140f0c,inset_0_1px_0_rgba(253,251,247,0.12)] transition active:translate-y-[1px] disabled:opacity-35"
                  >
                    <NavArrowRight width={16} height={16} strokeWidth={1.5} aria-hidden="true" />
                  </button>
                </div>

                <div className="hidden select-none text-[12px] text-[#fcfaf9]/50 sm:block">
                  {theme.name}
                </div>
              </div>

              <div className="flex items-center gap-2">
                <div className="hardware-grille mr-1 h-5 w-8 opacity-70" aria-hidden="true" />
                {theme.previewMode !== 'dark' && (
                  <button
                    type="button"
                    onClick={() => {
                      setPreviewDarkMode((prev) => !prev);
                      if (viewMode === 'cover') setViewMode('read');
                      triggerEinkFlash();
                    }}
                    aria-pressed={previewDarkMode}
                    aria-label={
                      previewDarkMode ? 'Switch preview to light mode' : 'Preview Kindle dark mode'
                    }
                    title={
                      previewDarkMode ? 'Switch preview to light mode' : 'Preview Kindle dark mode'
                    }
                    className={`flex h-7 w-8 items-center justify-center rounded shadow-[0_2px_0_#140f0c,inset_0_1px_0_rgba(253,251,247,0.12)] transition active:translate-y-[1px] ${
                      previewDarkMode
                        ? 'bg-[#a87b32] text-[#1f1814]'
                        : 'bg-[#322821] text-[#fdfbf7] hover:bg-[#3f332a]'
                    }`}
                  >
                    {previewDarkMode ? (
                      <SunLight width={15} height={15} strokeWidth={1.5} aria-hidden="true" />
                    ) : (
                      <HalfMoon width={15} height={15} strokeWidth={1.5} aria-hidden="true" />
                    )}
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    if (viewMode === 'cover') setViewMode('read');
                    triggerEinkFlash();
                  }}
                  title="Simulate E-Ink display refresh"
                  className="inline-flex h-7 items-center gap-1.5 rounded bg-[#1b4d3e] px-3 text-[13px] font-medium text-[#fdfbf7] shadow-[0_2px_0_#0f2d24,inset_0_1px_0_rgba(253,251,247,0.18)] transition hover:bg-[#133a2e] active:translate-y-[1px]"
                >
                  <Refresh width={14} height={14} strokeWidth={1.5} aria-hidden="true" />
                  Refresh
                </button>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Floating Espresso Chapter Scrubber */}
      <div className="mx-auto mt-4 w-full max-w-[540px] rounded-[8px] bg-[#1f1814] px-4 py-2.5 text-[#fdfbf7] shadow-[0_14px_32px_-12px_rgba(31,24,20,0.38)]">
        <div className="flex items-center gap-3">
          <div className="flex items-center gap-0.5">
            <button
              type="button"
              disabled={safeIndex === 0}
              onClick={() => goToChapter(safeIndex - 1, true)}
              aria-label="Step to previous chapter"
              className="flex h-7 w-7 items-center justify-center text-[#fcfaf9]/60 transition hover:text-[#fdfbf7] disabled:opacity-25"
            >
              <NavArrowLeft width={16} height={16} strokeWidth={1.5} aria-hidden="true" />
            </button>
            <button
              type="button"
              disabled={safeIndex >= chapterCount - 1}
              onClick={() => goToChapter(safeIndex + 1, true)}
              aria-label="Step to next chapter"
              className="flex h-7 w-7 items-center justify-center text-[#fcfaf9]/60 transition hover:text-[#fdfbf7] disabled:opacity-25"
            >
              <NavArrowRight width={16} height={16} strokeWidth={1.5} aria-hidden="true" />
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

            <div className="pointer-events-none absolute left-0 right-0 top-1/2 h-[1px] bg-white/15" />

            <div className="relative z-10 flex w-full items-center justify-between">
              {project.chapters.map((ch, idx) => {
                const active = idx === safeIndex;
                return (
                  <button
                    key={ch.id}
                    type="button"
                    onMouseEnter={() => setScrubberHoverIdx(idx)}
                    onClick={() => goToChapter(idx, true)}
                    title={`Chapter ${idx + 1}: ${ch.title}`}
                    className="group flex flex-col items-center px-1.5 py-0.5 focus:outline-none"
                  >
                    <span
                      className={`h-1.5 w-1.5 rounded-full transition ${
                        active ? 'bg-[#a87b32]' : 'bg-white/30 group-hover:bg-white/80'
                      }`}
                    />
                    <span
                      className={`mt-1 text-[11px] tabular-nums transition ${
                        active ? 'font-medium text-[#a87b32]' : 'text-white/50 group-hover:text-white/90'
                      }`}
                    >
                      {idx + 1}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="hidden min-w-[130px] text-right text-[12px] sm:block">
            <div className="truncate font-medium text-[#fdfbf7]">
              {project.chapters[scrubberActiveIdx]?.title || '—'}
            </div>
            <div className="tabular-nums text-[#f3eee7]/80">
              {totalWords.toLocaleString()} words
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
