import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ChevronDown,
  ChevronUp,
  Trash2,
  Upload,
  SlidersHorizontal,
  BookOpen,
  ArrowLeft,
  X,
} from 'lucide-react';
import { SITE } from '@/config/site';
import { trackEvent } from '@/lib/analytics';
import { compileEpub, downloadCompiledEpub } from '@/lib/epub/compiler';
import {
  compileChapterContent,
  parseExistingEpub,
  parseHtmlToChapters,
  parseMarkdownToChapters,
  parsePlainTextToChapters,
} from '@/lib/epub/parsers';
import { runPreflight } from '@/lib/epub/preflight';
import { createSampleBook } from '@/lib/epub/sampleBook';
import { THEMES } from '@/lib/epub/themes';
import type {
  BookMetadata,
  BookProject,
  Chapter,
  ContentFormat,
  ImportResult,
  ThemeId,
  TypographySettings,
} from '@/lib/epub/types';
import { getStoredLicense, type LicenseState } from '@/lib/licensing';
import { HeroTransformShowcase } from './HeroTransformShowcase';
import { ImportModal } from './ImportModal';
import { MetadataPanel } from './MetadataPanel';
import { PreflightModal } from './PreflightModal';
import { ReaderPreview } from './ReaderPreview';
import { ThemePickerGrid, TypographyControls } from './ThemePanel';

export type StudioPresetMode = 'default' | 'markdown' | 'clean-epub' | 'html' | 'themes';

interface StudioAppProps {
  initialMode?: StudioPresetMode;
  headlineBefore?: string;
  headlineHighlight?: string;
  headlineAfter?: string;
  subtitle?: string;
  startInStudio?: boolean;
}

type OpenDropdown = 'theme' | 'typography' | 'book' | null;

export function StudioApp({
  initialMode = 'default',
  headlineBefore = 'Turn messy files into ',
  headlineHighlight = 'clean',
  headlineAfter = ' modern ebooks.',
  subtitle = 'Drop an EPUB, Markdown draft, or raw HTML. Neatbook strips broken inline styles and typesets a validated EPUB 3 right in your browser.',
  startInStudio = false,
}: StudioAppProps) {
  const [hasEnteredStudio, setHasEnteredStudio] = useState(startInStudio);
  const [project, setProject] = useState<BookProject>(() => createSampleBook());
  const [activeChapterIdx, setActiveChapterIdx] = useState(0);
  const [openDropdown, setOpenDropdown] = useState<OpenDropdown>(null);
  const [importOpen, setImportOpen] = useState(false);
  const [importTabOverride, setImportTabOverride] = useState<'file' | 'markdown' | 'html' | 'text'>(
    initialMode === 'markdown' ? 'markdown' : initialMode === 'html' ? 'html' : 'file'
  );
  const [preflightOpen, setPreflightOpen] = useState(false);
  const [heroDragging, setHeroDragging] = useState(false);
  const [heroBusy, setHeroBusy] = useState(false);
  const [heroError, setHeroError] = useState<string | null>(null);
  const [license, setLicense] = useState<LicenseState>({
    isPro: !SITE.pricing.enablePaywall,
    licenseKey: null,
    activatedAt: null,
    source: SITE.pricing.enablePaywall ? 'none' : 'paywall-disabled',
  });
  const [isExporting, setIsExporting] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  const heroFileInputRef = useRef<HTMLInputElement>(null);
  const dropdownContainerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const syncLicense = () => setLicense(getStoredLicense());
    syncLicense();
    window.addEventListener('neatbook:license-updated', syncLicense);
    return () => window.removeEventListener('neatbook:license-updated', syncLicense);
  }, []);

  // Close open toolbar popover when clicking outside or pressing Escape
  useEffect(() => {
    if (!openDropdown) return;
    const onPointerDown = (e: MouseEvent) => {
      if (
        dropdownContainerRef.current &&
        !dropdownContainerRef.current.contains(e.target as Node)
      ) {
        setOpenDropdown(null);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpenDropdown(null);
    };
    document.addEventListener('mousedown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [openDropdown]);

  const showNotice = (msg: string) => {
    setNotice(msg);
    setTimeout(() => {
      setNotice((curr) => (curr === msg ? null : curr));
    }, 3400);
  };

  const preflight = useMemo(() => runPreflight(project), [project]);
  const safeChapterIdx = Math.min(
    Math.max(0, activeChapterIdx),
    Math.max(0, project.chapters.length - 1)
  );
  const activeChapter = project.chapters[safeChapterIdx];
  const activeTheme = THEMES[project.themeId];

  const handleImport = (result: ImportResult, mode: 'replace' | 'append') => {
    setProject((prev) => {
      const nextChapters =
        mode === 'replace' ? result.chapters : [...prev.chapters, ...result.chapters];
      const nextMetadata =
        mode === 'replace' && result.metadata
          ? { ...prev.metadata, ...result.metadata }
          : prev.metadata;
      return { ...prev, metadata: nextMetadata, chapters: nextChapters };
    });
    if (mode === 'replace') setActiveChapterIdx(0);
    setHasEnteredStudio(true);
    trackEvent('file_imported', {
      format: result.chapters[0]?.contentFormat ?? 'unknown',
      chapters: result.chapters.length,
      mode,
    });
    showNotice(
      `Loaded ${result.chapters.length} ${result.chapters.length === 1 ? 'chapter' : 'chapters'} from ${result.sourceLabel}`
    );
  };

  const handleHeroFiles = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    setHeroError(null);
    setHeroBusy(true);
    try {
      const file = files[0];
      const ext = file.name.split('.').pop()?.toLowerCase() ?? '';
      let result: ImportResult;

      if (ext === 'epub') {
        const buffer = await file.arrayBuffer();
        result = await parseExistingEpub(buffer, file.name);
      } else if (ext === 'md' || ext === 'markdown') {
        result = parseMarkdownToChapters(await file.text(), file.name);
      } else if (ext === 'html' || ext === 'htm' || ext === 'xhtml') {
        result = parseHtmlToChapters(await file.text(), file.name);
      } else if (ext === 'txt' || ext === 'text') {
        result = parsePlainTextToChapters(await file.text(), file.name);
      } else {
        throw new Error(`Unsupported file ".${ext}". Drop an .epub, .md, .html, or .txt file.`);
      }

      if (result.chapters.length === 0) {
        throw new Error(result.warnings[0] || 'No readable text found in that file.');
      }

      handleImport(result, 'replace');
    } catch (err) {
      setHeroError(err instanceof Error ? err.message : 'Could not read that file.');
    } finally {
      setHeroBusy(false);
    }
  };

  const updateChapter = (index: number, patch: Partial<Chapter>) => {
    setProject((prev) => {
      const chapters = [...prev.chapters];
      const current = chapters[index];
      if (!current) return prev;
      const updated: Chapter = { ...current, ...patch };
      if (patch.rawContent !== undefined || patch.contentFormat !== undefined) {
        const compiled = compileChapterContent(updated.rawContent, updated.contentFormat);
        updated.xhtmlBody = compiled.xhtmlBody;
        updated.wordCount = compiled.wordCount;
      }
      chapters[index] = updated;
      return { ...prev, chapters };
    });
  };

  const addChapter = () => {
    const nextNum = project.chapters.length + 1;
    const starterText = 'Write or paste chapter prose here.';
    const compiled = compileChapterContent(starterText, 'markdown');
    const newChapter: Chapter = {
      id: `ch_${Date.now()}`,
      title: `Chapter ${nextNum}`,
      rawContent: starterText,
      contentFormat: 'markdown',
      xhtmlBody: compiled.xhtmlBody,
      wordCount: compiled.wordCount,
    };
    setProject((prev) => ({ ...prev, chapters: [...prev.chapters, newChapter] }));
    setActiveChapterIdx(project.chapters.length);
  };

  const moveChapter = (index: number, delta: -1 | 1) => {
    const target = index + delta;
    if (target < 0 || target >= project.chapters.length) return;
    setProject((prev) => {
      const chapters = [...prev.chapters];
      const [moved] = chapters.splice(index, 1);
      chapters.splice(target, 0, moved);
      return { ...prev, chapters };
    });
    setActiveChapterIdx(target);
  };

  const deleteChapter = (index: number) => {
    if (project.chapters.length <= 1) return;
    setProject((prev) => ({
      ...prev,
      chapters: prev.chapters.filter((_, i) => i !== index),
    }));
    setActiveChapterIdx((prev) => Math.max(0, Math.min(prev, project.chapters.length - 2)));
  };

  const updateMetadata = (patch: Partial<BookMetadata>) => {
    setProject((prev) => ({ ...prev, metadata: { ...prev.metadata, ...patch } }));
  };

  const updateTypography = (patch: Partial<TypographySettings>) => {
    setProject((prev) => ({ ...prev, typography: { ...prev.typography, ...patch } }));
  };

  const executeExport = async (overrideProject?: BookProject) => {
    setIsExporting(true);
    try {
      const target = overrideProject ?? project;
      const compiled = await compileEpub(target);
      downloadCompiledEpub(compiled);
      setPreflightOpen(false);
      trackEvent('epub_exported', {
        theme: target.themeId,
        chapters: compiled.chapterCount,
        hasCover: Boolean(target.metadata.coverImage),
      });
      showNotice(
        `Exported ${compiled.filename} (${Math.max(1, Math.round(compiled.sizeBytes / 1024))} KB)`
      );
    } catch (err) {
      showNotice(err instanceof Error ? err.message : 'Export failed.');
    } finally {
      setIsExporting(false);
    }
  };

  const handleSwitchToFreeAndExport = () => {
    const freeProject: BookProject = {
      ...project,
      themeId: 'classic-serif',
      typography: {
        ...project.typography,
        deviceProfile: 'universal',
        customCss: '',
      },
    };
    setProject(freeProject);
    void executeExport(freeProject);
  };

  return (
    <section
      id="studio"
      className="mx-auto w-full max-w-[1380px] scroll-mt-20 px-5 sm:px-8"
      aria-label="Neatbook EPUB Studio"
    >
      {!hasEnteredStudio ? (
        /* ==============================================================
           STATE 1: 40% Left Intro + Highlighted Upload / 60% Right Animation
           ============================================================== */
        <div className="grid grid-cols-1 items-center gap-10 py-6 lg:grid-cols-12 lg:gap-12 lg:py-10">
          {/* Left 40% Column: Stylized Heading + Short Intro + Highlighted Upload Area */}
          <div className="space-y-6 lg:col-span-5">
            <div>
              <h1 className="font-display text-balance text-[40px] font-semibold leading-[1.03] tracking-[-0.035em] text-[#333333] sm:text-[52px]">
                {headlineBefore}
                <span className="relative inline-block">
                  <span className="relative z-10">{headlineHighlight}</span>
                  <span
                    className="absolute bottom-1 left-0 right-0 -z-0 h-3 rounded-xs bg-[#48e5c2]/45 sm:bottom-1.5 sm:h-3.5"
                    aria-hidden="true"
                  />
                </span>
                {headlineAfter}
              </h1>

              <p className="mt-5 max-w-md text-[15px] leading-relaxed text-[#5e5e5e]">
                {subtitle}
              </p>
            </div>

            {/* Highlighted Drop / Select File Area */}
            <div
              onDragOver={(e) => {
                e.preventDefault();
                setHeroDragging(true);
              }}
              onDragLeave={() => setHeroDragging(false)}
              onDrop={(e) => {
                e.preventDefault();
                setHeroDragging(false);
                void handleHeroFiles(e.dataTransfer.files);
              }}
              onClick={() => heroFileInputRef.current?.click()}
              className={`soft-float group relative cursor-pointer overflow-hidden rounded-xl p-6 transition-all ${
                heroDragging
                  ? 'scale-[1.01] bg-white ring-2 ring-[#48e5c2]'
                  : 'bg-white/92 hover:bg-white'
              }`}
            >
              {/* Soft warm corner highlight inside drop area */}
              <div
                className="pointer-events-none absolute -right-10 -top-10 h-32 w-32 rounded-full opacity-45 blur-2xl transition group-hover:opacity-70"
                style={{ background: 'radial-gradient(circle, #48e5c2 0%, transparent 70%)' }}
                aria-hidden="true"
              />
              <div
                className="pointer-events-none absolute -bottom-10 -left-10 h-32 w-32 rounded-full opacity-55 blur-2xl"
                style={{ background: 'radial-gradient(circle, #f3d3bd 0%, transparent 70%)' }}
                aria-hidden="true"
              />

              <div className="relative flex flex-col items-center rounded-lg border-2 border-dashed border-[#333333]/14 px-5 py-8 text-center transition group-hover:border-[#48e5c2]">
                <div className="mb-3 flex h-11 w-11 items-center justify-center rounded-lg bg-[#f3d3bd]/55 text-[#333333] transition group-hover:bg-[#48e5c2]">
                  <Upload className="h-5 w-5" />
                </div>

                <div className="text-[15px] font-semibold text-[#333333]">
                  {heroBusy ? 'Reading & sanitizing file...' : 'Drop your file here to begin'}
                </div>
                <p className="mt-1 text-xs text-[#5e5e5e]">
                  Supports .epub, .md, .html, or .txt · Runs locally in your browser
                </p>

                <span className="mt-4 inline-flex items-center rounded-md bg-[#48e5c2] px-4 py-2 text-xs font-semibold text-[#333333] shadow-[0_6px_18px_-6px_rgba(72,229,194,0.8)] transition group-hover:bg-[#3ad8b4]">
                  Select file
                </span>

                <input
                  ref={heroFileInputRef}
                  type="file"
                  accept=".epub,.md,.markdown,.html,.htm,.xhtml,.txt"
                  className="hidden"
                  onChange={(e) => void handleHeroFiles(e.target.files)}
                />
              </div>
            </div>

            {heroError && (
              <div className="rounded-md bg-[#f3d3bd]/55 px-3.5 py-2.5 text-xs text-[#333333]">
                {heroError}
              </div>
            )}

            {/* Quiet Secondary Entry Actions */}
            <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-xs text-[#5e5e5e]">
              <button
                type="button"
                onClick={() => {
                  setImportTabOverride(
                    initialMode === 'html' ? 'html' : 'markdown'
                  );
                  setImportOpen(true);
                }}
                className="font-medium text-[#333333] underline decoration-[#48e5c2] decoration-2 underline-offset-4 transition hover:text-[#138a72]"
              >
                Paste text or Markdown
              </button>
              <span className="text-[#333333]/20">·</span>
              <button
                type="button"
                onClick={() => {
                  setProject(createSampleBook());
                  setActiveChapterIdx(0);
                  setHasEnteredStudio(true);
                }}
                className="transition hover:text-[#333333]"
              >
                Try sample manuscript
              </button>
            </div>
          </div>

          {/* Right 60% Column: Framer-Style Animated Drop → Transform Showcase */}
          <div className="lg:col-span-7">
            <HeroTransformShowcase />
          </div>
        </div>
      ) : (
        /* ==============================================================
           STATE 2: Active Studio — Progressive Disclosure via Dropdowns
           ============================================================== */
        <div className="anim-studio-enter py-4">
          {/* Streamlined Top Studio Bar with Grouped Dropdown Popovers */}
          <div
            ref={dropdownContainerRef}
            className="relative z-30 mb-8 flex flex-wrap items-center justify-between gap-4"
          >
            {/* Left: Back + Editable Book Title */}
            <div className="flex min-w-0 items-center gap-3">
              <button
                type="button"
                onClick={() => {
                  setOpenDropdown(null);
                  setHasEnteredStudio(false);
                }}
                title="Back to upload"
                className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md text-[#5e5e5e] transition hover:bg-[#f3d3bd]/45 hover:text-[#333333]"
              >
                <ArrowLeft className="h-4 w-4" />
              </button>

              <div className="min-w-0">
                <input
                  type="text"
                  aria-label="Book title"
                  value={project.metadata.title}
                  onChange={(e) => updateMetadata({ title: e.target.value })}
                  placeholder="Untitled Book"
                  className="font-display w-56 bg-transparent text-lg font-semibold tracking-tight text-[#333333] outline-none placeholder:text-[#5e5e5e]/50 focus:underline focus:decoration-[#48e5c2] focus:decoration-2 focus:underline-offset-4 sm:w-72"
                />
                <div className="text-xs tabular-nums text-[#5e5e5e]">
                  {preflight.chapterCount} chapters · {preflight.totalWords.toLocaleString()} words
                </div>
              </div>
            </div>

            {/* Right: Compact Grouped Dropdown Triggers + Export */}
            <div className="flex flex-wrap items-center gap-2">
              {/* Mobile Backdrop when any popover is open */}
              {openDropdown && (
                <div
                  className="fixed inset-0 z-40 bg-[#333333]/30 backdrop-blur-[1px] lg:hidden"
                  onClick={() => setOpenDropdown(null)}
                  aria-hidden="true"
                />
              )}

              {/* Theme Dropdown */}
              <div className="relative">
                <button
                  type="button"
                  onClick={() =>
                    setOpenDropdown((curr) => (curr === 'theme' ? null : 'theme'))
                  }
                  className={`inline-flex items-center gap-2 rounded-md px-3 py-2 text-xs font-medium transition ${
                    openDropdown === 'theme'
                      ? 'bg-[#333333] text-[#fcfaf9]'
                      : 'bg-white/90 text-[#333333] shadow-2xs hover:bg-[#f3d3bd]/45'
                  }`}
                >
                  <span
                    className="h-3 w-3 rounded-full ring-1 ring-black/15"
                    style={{ backgroundColor: activeTheme.swatch.bg }}
                  />
                  <span>{activeTheme.name}</span>
                  <ChevronDown className="h-3.5 w-3.5 opacity-60" />
                </button>

                {openDropdown === 'theme' && (
                  <div className="soft-float studio-scroll fixed inset-x-4 top-20 z-50 max-h-[78vh] overflow-y-auto rounded-xl bg-white p-4 shadow-2xl lg:absolute lg:inset-x-auto lg:right-0 lg:top-full lg:mt-2 lg:w-80">
                    <div className="mb-2 flex justify-end lg:hidden">
                      <button
                        type="button"
                        onClick={() => setOpenDropdown(null)}
                        aria-label="Close theme picker"
                        className="rounded-md p-1 text-[#5e5e5e] hover:bg-[#333333]/5 hover:text-[#333333]"
                      >
                        <X className="h-4 w-4" />
                      </button>
                    </div>
                    <ThemePickerGrid
                      themeId={project.themeId}
                      isPro={license.isPro}
                      onSelectTheme={(id: ThemeId) =>
                        setProject((prev) => ({ ...prev, themeId: id }))
                      }
                    />
                  </div>
                )}
              </div>

              {/* Typography Dropdown */}
              <div className="relative">
                <button
                  type="button"
                  onClick={() =>
                    setOpenDropdown((curr) => (curr === 'typography' ? null : 'typography'))
                  }
                  className={`inline-flex items-center gap-1.5 rounded-md px-3 py-2 text-xs font-medium transition ${
                    openDropdown === 'typography'
                      ? 'bg-[#333333] text-[#fcfaf9]'
                      : 'bg-white/90 text-[#333333] shadow-2xs hover:bg-[#f3d3bd]/45'
                  }`}
                >
                  <SlidersHorizontal className="h-3.5 w-3.5 opacity-75" />
                  <span>Typography</span>
                  <ChevronDown className="h-3.5 w-3.5 opacity-60" />
                </button>

                {openDropdown === 'typography' && (
                  <div className="soft-float studio-scroll fixed inset-x-4 top-20 z-50 max-h-[78vh] overflow-y-auto rounded-xl bg-white p-4 shadow-2xl lg:absolute lg:inset-x-auto lg:right-0 lg:top-full lg:mt-2 lg:w-80">
                    <div className="mb-2 flex justify-end lg:hidden">
                      <button
                        type="button"
                        onClick={() => setOpenDropdown(null)}
                        aria-label="Close typography settings"
                        className="rounded-md p-1 text-[#5e5e5e] hover:bg-[#333333]/5 hover:text-[#333333]"
                      >
                        <X className="h-4 w-4" />
                      </button>
                    </div>
                    <TypographyControls
                      typography={project.typography}
                      isPro={license.isPro}
                      onUpdateTypography={updateTypography}
                    />
                  </div>
                )}
              </div>

              {/* Book & Cover Dropdown */}
              <div className="relative">
                <button
                  type="button"
                  onClick={() =>
                    setOpenDropdown((curr) => (curr === 'book' ? null : 'book'))
                  }
                  className={`inline-flex items-center gap-1.5 rounded-md px-3 py-2 text-xs font-medium transition ${
                    openDropdown === 'book'
                      ? 'bg-[#333333] text-[#fcfaf9]'
                      : 'bg-white/90 text-[#333333] shadow-2xs hover:bg-[#f3d3bd]/45'
                  }`}
                >
                  <BookOpen className="h-3.5 w-3.5 opacity-75" />
                  <span>Book &amp; Cover</span>
                  <ChevronDown className="h-3.5 w-3.5 opacity-60" />
                </button>

                {openDropdown === 'book' && (
                  <div className="soft-float studio-scroll fixed inset-x-4 top-20 z-50 max-h-[78vh] overflow-y-auto rounded-xl bg-[#fcfaf9] p-5 shadow-2xl lg:absolute lg:inset-x-auto lg:right-0 lg:top-full lg:mt-2 lg:w-[420px]">
                    <div className="mb-2 flex justify-end lg:hidden">
                      <button
                        type="button"
                        onClick={() => setOpenDropdown(null)}
                        aria-label="Close book metadata"
                        className="rounded-md p-1 text-[#5e5e5e] hover:bg-[#333333]/5 hover:text-[#333333]"
                      >
                        <X className="h-4 w-4" />
                      </button>
                    </div>
                    <MetadataPanel
                      metadata={project.metadata}
                      themeId={project.themeId}
                      onUpdate={updateMetadata}
                    />
                  </div>
                )}
              </div>

              <button
                type="button"
                onClick={() => {
                  setOpenDropdown(null);
                  setImportTabOverride('file');
                  setImportOpen(true);
                }}
                className="rounded-md bg-[#f3d3bd]/45 px-3 py-2 text-xs font-medium text-[#333333] transition hover:bg-[#f3d3bd]/75"
              >
                Import
              </button>

              <button
                type="button"
                onClick={() => {
                  setOpenDropdown(null);
                  setPreflightOpen(true);
                }}
                className="rounded-md bg-[#48e5c2] px-4 py-2 text-xs font-semibold text-[#333333] shadow-[0_6px_18px_-6px_rgba(72,229,194,0.8)] transition hover:bg-[#3ad8b4]"
              >
                Export EPUB
              </button>
            </div>
          </div>

          {/* Focused 2-Pane Workspace: Clean Editor Left / Interactive E-Reader Right */}
          <div className="grid grid-cols-1 gap-10 lg:grid-cols-12 lg:gap-12">
            {/* Left Column: Chapters + Floating Writing Sheet */}
            <div className="space-y-6 lg:col-span-5">
              <div>
                <div className="mb-2 flex items-center justify-between">
                  <span className="text-xs font-medium text-[#5e5e5e]">Chapters</span>
                  <button
                    type="button"
                    onClick={addChapter}
                    className="text-xs font-medium text-[#138a72] transition hover:text-[#333333]"
                  >
                    + Add chapter
                  </button>
                </div>

                <div className="studio-scroll max-h-40 space-y-1 overflow-y-auto">
                  {project.chapters.map((ch, idx) => {
                    const active = idx === safeChapterIdx;
                    return (
                      <div
                        key={ch.id}
                        onClick={() => setActiveChapterIdx(idx)}
                        className={`group flex cursor-pointer items-center justify-between rounded-md px-3 py-2 text-xs transition ${
                          active
                            ? 'bg-[#f3d3bd]/45 font-medium text-[#333333]'
                            : 'text-[#5e5e5e] hover:bg-[#333333]/[0.035] hover:text-[#333333]'
                        }`}
                      >
                        <div className="flex min-w-0 items-center gap-2.5">
                          <span
                            className={`h-1.5 w-1.5 shrink-0 rounded-full ${
                              active ? 'bg-[#48e5c2]' : 'bg-[#333333]/15'
                            }`}
                          />
                          <span className="tabular-nums text-[#5e5e5e]">
                            {String(idx + 1).padStart(2, '0')}
                          </span>
                          <span className="truncate">{ch.title || 'Untitled'}</span>
                        </div>

                        <div
                          className="ml-2 flex items-center gap-1"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <span className="mr-1 text-[11px] tabular-nums text-[#5e5e5e]/75">
                            {ch.wordCount}w
                          </span>
                          <button
                            type="button"
                            onClick={() => moveChapter(idx, -1)}
                            disabled={idx === 0}
                            className="p-0.5 opacity-0 transition group-hover:opacity-70 hover:!opacity-100 disabled:opacity-0"
                            aria-label="Move chapter up"
                          >
                            <ChevronUp className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => moveChapter(idx, 1)}
                            disabled={idx === project.chapters.length - 1}
                            className="p-0.5 opacity-0 transition group-hover:opacity-70 hover:!opacity-100 disabled:opacity-0"
                            aria-label="Move chapter down"
                          >
                            <ChevronDown className="h-3.5 w-3.5" />
                          </button>
                          {project.chapters.length > 1 && (
                            <button
                              type="button"
                              onClick={() => deleteChapter(idx)}
                              className="p-0.5 opacity-0 transition group-hover:opacity-70 hover:text-[#333333] hover:!opacity-100"
                              aria-label="Delete chapter"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              {activeChapter && (
                <div className="soft-float rounded-xl bg-white/92 p-4 backdrop-blur-xs">
                  <div className="mb-3 flex items-center justify-between gap-3 border-b border-[#333333]/6 pb-2.5">
                    <input
                      type="text"
                      value={activeChapter.title}
                      onChange={(e) =>
                        updateChapter(safeChapterIdx, { title: e.target.value })
                      }
                      placeholder="Chapter title"
                      className="min-w-0 flex-1 bg-transparent text-sm font-semibold text-[#333333] outline-none placeholder:text-[#5e5e5e]/50"
                    />
                    <select
                      value={activeChapter.contentFormat}
                      onChange={(e) =>
                        updateChapter(safeChapterIdx, {
                          contentFormat: e.target.value as ContentFormat,
                        })
                      }
                      aria-label="Chapter source format"
                      className="rounded bg-[#fcfaf9] px-2 py-1 text-xs text-[#5e5e5e] outline-none hover:text-[#333333]"
                    >
                      <option value="markdown">Markdown</option>
                      <option value="html">HTML</option>
                      <option value="text">Text</option>
                    </select>
                  </div>

                  <textarea
                    value={activeChapter.rawContent}
                    onChange={(e) =>
                      updateChapter(safeChapterIdx, { rawContent: e.target.value })
                    }
                    rows={16}
                    placeholder="Write or paste chapter prose..."
                    className="studio-scroll w-full resize-none bg-transparent text-[13px] leading-relaxed text-[#333333] outline-none placeholder:text-[#5e5e5e]/45"
                  />

                  <div className="mt-2 flex items-center justify-between text-[11px] text-[#5e5e5e]/75">
                    <span>Use *** on its own line for scene breaks</span>
                    <span className="tabular-nums">
                      {activeChapter.wordCount.toLocaleString()} words
                    </span>
                  </div>
                </div>
              )}
            </div>

            {/* Right Column: Clean Interactive E-Reader Preview */}
            <div className="lg:col-span-7">
              <ReaderPreview
                project={project}
                activeChapterIndex={safeChapterIdx}
                onSelectChapter={setActiveChapterIdx}
              />
            </div>
          </div>
        </div>
      )}

      {/* Modals */}
      <ImportModal
        isOpen={importOpen}
        defaultTab={importTabOverride}
        onClose={() => setImportOpen(false)}
        onImport={handleImport}
      />

      <PreflightModal
        isOpen={preflightOpen}
        project={project}
        report={preflight}
        isPro={license.isPro}
        isExporting={isExporting}
        onClose={() => setPreflightOpen(false)}
        onConfirmExport={() => void executeExport()}
        onSwitchToFreeAndExport={handleSwitchToFreeAndExport}
      />

      {/* Quiet Floating Notice */}
      {notice && (
        <div className="fixed bottom-5 right-5 z-50 rounded-md bg-[#333333] px-4 py-2.5 text-xs text-[#fcfaf9] shadow-xl">
          <span className="mr-2 inline-block h-1.5 w-1.5 rounded-full bg-[#48e5c2]" />
          {notice}
        </div>
      )}
    </section>
  );
}
