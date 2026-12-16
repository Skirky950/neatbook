import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  Download,
  NavArrowDown,
  NavArrowUp,
  OpenBook,
  Plus,
  TextSize,
  Trash,
  Upload,
  Xmark,
} from 'iconoir-react';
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
  headlineAfter = ' editions.',
  subtitle = 'Drop an EPUB, Markdown draft, or raw HTML export. Neatbook strips broken inline styles and typesets a validated EPUB 3 right in your browser.',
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

  const fullHeadline = `${headlineBefore}${headlineHighlight}${headlineAfter}`;

  return (
    <section
      id="studio"
      className="mx-auto w-full max-w-[1380px] scroll-mt-20 px-5 sm:px-8"
      aria-label="Neatbook EPUB Studio"
    >
      {!hasEnteredStudio ? (
        /* STATE 1: 40% Left Intro + Highlighted Upload / 60% Right Animation */
        <div className="grid grid-cols-1 items-center gap-10 py-8 lg:grid-cols-12 lg:gap-12 lg:py-12">
          <div className="space-y-6 lg:col-span-5">
            <div>
              <h1 className="font-display text-balance text-[42px] font-semibold leading-[1.08] tracking-[-0.02em] text-[#1f1814] sm:text-[54px]">
                {fullHeadline}
              </h1>

              <p className="mt-5 max-w-[75ch] text-[17px] leading-[1.5] text-[#5a4d43]">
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
              className={`soft-float group relative cursor-pointer overflow-hidden rounded-[10px] border p-6 transition-all ${
                heroDragging
                  ? 'scale-[1.01] border-[#1b4d3e] bg-[#fdfbf7] ring-2 ring-[#1b4d3e]/30'
                  : 'border-[#d9cebe] bg-[#fdfbf7] hover:border-[#1b4d3e]/60'
              }`}
            >
              <div className="relative flex flex-col items-center rounded-[6px] border border-dashed border-[#d9cebe] px-5 py-8 text-center transition group-hover:border-[#1b4d3e]">
                <Upload
                  width={24}
                  height={24}
                  strokeWidth={1.5}
                  className="mb-3 text-[#1b4d3e]"
                  aria-hidden="true"
                />

                <div className="text-[16px] font-semibold text-[#1f1814]">
                  {heroBusy ? 'Reading and sanitizing file...' : 'Drop your file here to begin'}
                </div>
                <p className="mt-1.5 text-[14px] text-[#5a4d43]">
                  Supports .epub, .md, .html, or .txt, processed locally in your browser
                </p>

                <span className="mt-5 inline-flex items-center gap-2 rounded-[6px] bg-[#1b4d3e] px-5 py-2.5 text-[16px] font-medium text-[#fdfbf7] transition group-hover:bg-[#133a2e]">
                  <Upload width={20} height={20} strokeWidth={1.5} aria-hidden="true" />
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
              <div className="rounded-[6px] border border-[#8c3427]/30 bg-[#8c3427]/[0.08] px-4 py-3 text-[14px] text-[#8c3427]">
                {heroError}
              </div>
            )}

            {/* Quiet Secondary Entry Actions */}
            <div className="flex flex-wrap items-center gap-x-6 gap-y-2 text-[14px] text-[#5a4d43]">
              <button
                type="button"
                onClick={() => {
                  setImportTabOverride(initialMode === 'html' ? 'html' : 'markdown');
                  setImportOpen(true);
                }}
                className="font-medium text-[#1b4d3e] underline decoration-[#1b4d3e]/45 underline-offset-4 transition hover:text-[#133a2e] hover:decoration-[#133a2e]"
              >
                Paste text or Markdown
              </button>
              <button
                type="button"
                onClick={() => {
                  setProject(createSampleBook());
                  setActiveChapterIdx(0);
                  setHasEnteredStudio(true);
                }}
                className="underline decoration-[#d9cebe] underline-offset-4 transition hover:text-[#1f1814] hover:decoration-[#5a4d43]"
              >
                Try sample manuscript
              </button>
            </div>
          </div>

          {/* Right 60% Column: Choreographed Drop -> Transform Showcase */}
          <div className="lg:col-span-7">
            <HeroTransformShowcase />
          </div>
        </div>
      ) : (
        /* STATE 2: Active Studio — Progressive Disclosure via Dropdowns */
        <div className="anim-studio-enter py-5">
          <div
            ref={dropdownContainerRef}
            className="relative z-30 mb-8 flex flex-wrap items-center justify-between gap-4 border-b border-[#d9cebe] pb-5"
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
                aria-label="Back to upload"
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[6px] border border-[#d9cebe] bg-[#fdfbf7] text-[#5a4d43] transition hover:border-[#5a4d43] hover:text-[#1f1814]"
              >
                <ArrowLeft width={16} height={16} strokeWidth={1.5} aria-hidden="true" />
              </button>

              <div className="min-w-0">
                <input
                  type="text"
                  aria-label="Book title"
                  value={project.metadata.title}
                  onChange={(e) => updateMetadata({ title: e.target.value })}
                  placeholder="Untitled Book"
                  className="font-display w-56 bg-transparent text-[22px] font-semibold tracking-[-0.02em] text-[#1f1814] outline-none placeholder:text-[#5a4d43]/50 focus:underline focus:decoration-[#1b4d3e] focus:decoration-2 focus:underline-offset-4 sm:w-72"
                />
                <div className="flex items-center gap-3 text-[14px] tabular-nums text-[#5a4d43]">
                  <span>{preflight.chapterCount} chapters</span>
                  <span>{preflight.totalWords.toLocaleString()} words</span>
                </div>
              </div>
            </div>

            {/* Right: Grouped Dropdown Triggers + Export */}
            <div className="flex flex-wrap items-center gap-2">
              {openDropdown && (
                <div
                  className="fixed inset-0 z-40 bg-[#1f1814]/35 backdrop-blur-[1px] lg:hidden"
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
                  className={`inline-flex items-center gap-2 rounded-[6px] border px-3.5 py-2 text-[14px] font-medium transition ${
                    openDropdown === 'theme'
                      ? 'border-[#1f1814] bg-[#1f1814] text-[#fdfbf7]'
                      : 'border-[#d9cebe] bg-[#fdfbf7] text-[#1f1814] hover:border-[#5a4d43]'
                  }`}
                >
                  <span
                    className="h-3 w-3 rounded-full ring-1 ring-[#1f1814]/20"
                    style={{ backgroundColor: activeTheme.swatch.bg }}
                    aria-hidden="true"
                  />
                  <span>{activeTheme.name}</span>
                  <NavArrowDown width={16} height={16} strokeWidth={1.5} aria-hidden="true" />
                </button>

                {openDropdown === 'theme' && (
                  <div className="soft-float studio-scroll fixed inset-x-4 top-20 z-50 max-h-[78vh] overflow-y-auto rounded-[10px] border border-[#d9cebe] bg-[#fdfbf7] p-4 shadow-2xl lg:absolute lg:inset-x-auto lg:right-0 lg:top-full lg:mt-2 lg:w-80">
                    <div className="mb-2 flex justify-end lg:hidden">
                      <button
                        type="button"
                        onClick={() => setOpenDropdown(null)}
                        aria-label="Close theme picker"
                        className="rounded-[6px] p-1.5 text-[#5a4d43] hover:bg-[#ebe3d5] hover:text-[#1f1814]"
                      >
                        <Xmark width={16} height={16} strokeWidth={1.5} aria-hidden="true" />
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
                  className={`inline-flex items-center gap-2 rounded-[6px] border px-3.5 py-2 text-[14px] font-medium transition ${
                    openDropdown === 'typography'
                      ? 'border-[#1f1814] bg-[#1f1814] text-[#fdfbf7]'
                      : 'border-[#d9cebe] bg-[#fdfbf7] text-[#1f1814] hover:border-[#5a4d43]'
                  }`}
                >
                  <TextSize width={16} height={16} strokeWidth={1.5} aria-hidden="true" />
                  <span>Typography</span>
                  <NavArrowDown width={16} height={16} strokeWidth={1.5} aria-hidden="true" />
                </button>

                {openDropdown === 'typography' && (
                  <div className="soft-float studio-scroll fixed inset-x-4 top-20 z-50 max-h-[78vh] overflow-y-auto rounded-[10px] border border-[#d9cebe] bg-[#fdfbf7] p-4 shadow-2xl lg:absolute lg:inset-x-auto lg:right-0 lg:top-full lg:mt-2 lg:w-80">
                    <div className="mb-2 flex justify-end lg:hidden">
                      <button
                        type="button"
                        onClick={() => setOpenDropdown(null)}
                        aria-label="Close typography settings"
                        className="rounded-[6px] p-1.5 text-[#5a4d43] hover:bg-[#ebe3d5] hover:text-[#1f1814]"
                      >
                        <Xmark width={16} height={16} strokeWidth={1.5} aria-hidden="true" />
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
                  className={`inline-flex items-center gap-2 rounded-[6px] border px-3.5 py-2 text-[14px] font-medium transition ${
                    openDropdown === 'book'
                      ? 'border-[#1f1814] bg-[#1f1814] text-[#fdfbf7]'
                      : 'border-[#d9cebe] bg-[#fdfbf7] text-[#1f1814] hover:border-[#5a4d43]'
                  }`}
                >
                  <OpenBook width={16} height={16} strokeWidth={1.5} aria-hidden="true" />
                  <span>Book &amp; Cover</span>
                  <NavArrowDown width={16} height={16} strokeWidth={1.5} aria-hidden="true" />
                </button>

                {openDropdown === 'book' && (
                  <div className="soft-float studio-scroll fixed inset-x-4 top-20 z-50 max-h-[78vh] overflow-y-auto rounded-[10px] border border-[#d9cebe] bg-[#f6f1e7] p-5 shadow-2xl lg:absolute lg:inset-x-auto lg:right-0 lg:top-full lg:mt-2 lg:w-[420px]">
                    <div className="mb-2 flex justify-end lg:hidden">
                      <button
                        type="button"
                        onClick={() => setOpenDropdown(null)}
                        aria-label="Close book metadata"
                        className="rounded-[6px] p-1.5 text-[#5a4d43] hover:bg-[#ebe3d5] hover:text-[#1f1814]"
                      >
                        <Xmark width={16} height={16} strokeWidth={1.5} aria-hidden="true" />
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
                className="inline-flex items-center gap-2 rounded-[6px] bg-[#ebe3d5] px-3.5 py-2 text-[14px] font-medium text-[#1f1814] transition hover:bg-[#e1d6c3]"
              >
                <Upload width={16} height={16} strokeWidth={1.5} aria-hidden="true" />
                Import
              </button>

              <button
                type="button"
                onClick={() => {
                  setOpenDropdown(null);
                  setPreflightOpen(true);
                }}
                className="inline-flex items-center gap-2 rounded-[6px] bg-[#1b4d3e] px-4 py-2 text-[14px] font-medium text-[#fdfbf7] transition hover:bg-[#133a2e]"
              >
                <Download width={16} height={16} strokeWidth={1.5} aria-hidden="true" />
                Export EPUB
              </button>
            </div>
          </div>

          {/* Focused 2-Pane Workspace: Clean Editor Left / Interactive E-Reader Right */}
          <div className="grid grid-cols-1 gap-10 lg:grid-cols-12 lg:gap-12">
            {/* Left Column: Chapters + Writing Sheet */}
            <div className="space-y-6 lg:col-span-5">
              <div>
                <div className="mb-2 flex items-center justify-between">
                  <span className="text-[14px] font-semibold text-[#1f1814]">Chapters</span>
                  <button
                    type="button"
                    onClick={addChapter}
                    className="inline-flex items-center gap-1.5 text-[14px] font-medium text-[#1b4d3e] transition hover:text-[#133a2e]"
                  >
                    <Plus width={16} height={16} strokeWidth={1.5} aria-hidden="true" />
                    Add chapter
                  </button>
                </div>

                <div className="studio-scroll max-h-44 space-y-1 overflow-y-auto">
                  {project.chapters.map((ch, idx) => {
                    const active = idx === safeChapterIdx;
                    return (
                      <div
                        key={ch.id}
                        onClick={() => setActiveChapterIdx(idx)}
                        className={`group flex cursor-pointer items-center justify-between rounded-[6px] px-3 py-2 text-[14px] transition ${
                          active
                            ? 'bg-[#ebe3d5] font-medium text-[#1f1814]'
                            : 'text-[#5a4d43] hover:bg-[#ebe3d5]/55 hover:text-[#1f1814]'
                        }`}
                      >
                        <div className="flex min-w-0 items-center gap-2.5">
                          <span
                            className={`h-1.5 w-1.5 shrink-0 rounded-full ${
                              active ? 'bg-[#8c3427]' : 'bg-[#d9cebe]'
                            }`}
                            aria-hidden="true"
                          />
                          <span className="tabular-nums text-[#5a4d43]">{idx + 1}</span>
                          <span className="truncate">{ch.title || 'Untitled'}</span>
                        </div>

                        <div
                          className="ml-2 flex items-center gap-1"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <span className="mr-1 text-[13px] tabular-nums text-[#5a4d43]">
                            {ch.wordCount.toLocaleString()}w
                          </span>
                          <button
                            type="button"
                            onClick={() => moveChapter(idx, -1)}
                            disabled={idx === 0}
                            className="p-0.5 opacity-0 transition group-hover:opacity-75 hover:!opacity-100 disabled:opacity-0"
                            aria-label="Move chapter up"
                          >
                            <NavArrowUp width={16} height={16} strokeWidth={1.5} aria-hidden="true" />
                          </button>
                          <button
                            type="button"
                            onClick={() => moveChapter(idx, 1)}
                            disabled={idx === project.chapters.length - 1}
                            className="p-0.5 opacity-0 transition group-hover:opacity-75 hover:!opacity-100 disabled:opacity-0"
                            aria-label="Move chapter down"
                          >
                            <NavArrowDown width={16} height={16} strokeWidth={1.5} aria-hidden="true" />
                          </button>
                          {project.chapters.length > 1 && (
                            <button
                              type="button"
                              onClick={() => deleteChapter(idx)}
                              className="p-0.5 opacity-0 transition group-hover:opacity-75 hover:text-[#8c3427] hover:!opacity-100"
                              aria-label="Delete chapter"
                            >
                              <Trash width={16} height={16} strokeWidth={1.5} aria-hidden="true" />
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              {activeChapter && (
                <div className="soft-float rounded-[10px] border border-[#d9cebe] bg-[#fdfbf7] p-5">
                  <div className="mb-3 flex items-center justify-between gap-3 border-b border-[#d9cebe] pb-3">
                    <input
                      type="text"
                      value={activeChapter.title}
                      onChange={(e) =>
                        updateChapter(safeChapterIdx, { title: e.target.value })
                      }
                      placeholder="Chapter title"
                      className="font-display min-w-0 flex-1 bg-transparent text-[19px] font-semibold tracking-[-0.02em] text-[#1f1814] outline-none placeholder:text-[#5a4d43]/50"
                    />
                    <select
                      value={activeChapter.contentFormat}
                      onChange={(e) =>
                        updateChapter(safeChapterIdx, {
                          contentFormat: e.target.value as ContentFormat,
                        })
                      }
                      aria-label="Chapter source format"
                      className="rounded-[6px] border border-[#d9cebe] bg-[#f6f1e7] px-2.5 py-1 text-[13px] text-[#5a4d43] outline-none hover:text-[#1f1814]"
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
                    rows={15}
                    placeholder="Write or paste chapter prose..."
                    className="studio-scroll w-full resize-none bg-transparent text-[15px] leading-[1.55] text-[#1f1814] outline-none placeholder:text-[#5a4d43]/45"
                  />

                  <div className="mt-2 flex items-center justify-between border-t border-[#d9cebe]/70 pt-2.5 text-[13px] text-[#5a4d43]">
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
        <div className="fixed bottom-5 right-5 z-50 rounded-[6px] bg-[#1f1814] px-4 py-2.5 text-[14px] tabular-nums text-[#fdfbf7] shadow-xl">
          <span
            className="mr-2 inline-block h-2 w-2 rounded-full bg-[#a87b32]"
            aria-hidden="true"
          />
          {notice}
        </div>
      )}
    </section>
  );
}
