import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  CheckCircle,
  Download,
  Folder,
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
import {
  convertBatchItem,
  createBatchQueueItem,
  downloadBatchZipChunk,
  extractDroppedFiles,
  filterSupportedBookFiles,
  parseFileIntoProject,
  pickOutputDirectory,
  type BatchQueueItem,
  type DirectoryHandleLike,
  type ZipChunkDescriptor,
} from '@/lib/epub/batch';
import { compileEpub, downloadCompiledEpub } from '@/lib/epub/compiler';
import {
  ACCEPTED_FILE_EXTENSIONS,
  SUPPORTED_FORMATS_LABEL,
  compileChapterContent,
  parseUploadedFile,
} from '@/lib/epub/parsers';
import { runPreflight } from '@/lib/epub/preflight';
import { createSampleBook } from '@/lib/epub/sampleBook';
import { formatCleanupSummary } from '@/lib/epub/sanitizer';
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
import { loadSavedReaderPrefs, saveReaderPrefs } from '@/lib/readerPrefs';
import { BatchQueueView } from './BatchQueueView';
import { HeroTransformShowcase } from './HeroTransformShowcase';
import { ImportModal } from './ImportModal';
import { MetadataPanel } from './MetadataPanel';
import { PreflightModal } from './PreflightModal';
import { ReaderPreview } from './ReaderPreview';
import { ThemePickerGrid, TypographyControls } from './ThemePanel';

export type StudioPresetMode =
  | 'default'
  | 'markdown'
  | 'clean-epub'
  | 'html'
  | 'themes'
  | 'mobi'
  | 'azw3'
  | 'docx'
  | 'fb2';

interface StudioAppProps {
  initialMode?: StudioPresetMode;
  headlineBefore?: string;
  headlineHighlight?: string;
  headlineAfter?: string;
  subtitle?: string;
  startInStudio?: boolean;
}

type OpenDropdown = 'theme' | 'typography' | 'book' | null;
type WorkspaceView = 'hero' | 'studio' | 'batch';

export function StudioApp({
  initialMode = 'default',
  headlineBefore = 'Turn messy files into ',
  headlineHighlight = 'clean',
  headlineAfter = ' editions.',
  subtitle = 'Drop an EPUB, MOBI, AZW3, DOCX, FB2, Markdown, or HTML file—or a whole folder of books. Neatbook cleans formatting and compiles validated EPUB 3 locally in your browser.',
  startInStudio = false,
}: StudioAppProps) {
  const [workspaceView, setWorkspaceView] = useState<WorkspaceView>(
    startInStudio ? 'studio' : 'hero'
  );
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
  const [cleanupSummary, setCleanupSummary] = useState<string | null>(null);
  const prefsHydratedRef = useRef(false);

  // Batch conversion state
  const [batchItems, setBatchItems] = useState<BatchQueueItem[]>([]);
  const [isBatchConverting, setIsBatchConverting] = useState(false);
  const [isBatchStopping, setIsBatchStopping] = useState(false);
  const [zippingPart, setZippingPart] = useState<number | null>(null);
  const [isDownloadingAllZips, setIsDownloadingAllZips] = useState(false);
  const [previewBusyId, setPreviewBusyId] = useState<string | null>(null);
  const [batchSettingsDirty, setBatchSettingsDirty] = useState(false);
  const [previewingBatchTitle, setPreviewingBatchTitle] = useState<string | null>(null);
  const [activeOutputFolderName, setActiveOutputFolderName] = useState<string | null>(null);
  const [currentBatchFileName, setCurrentBatchFileName] = useState<string | null>(null);
  const [batchEtaSeconds, setBatchEtaSeconds] = useState<number | null>(null);

  const heroFileInputRef = useRef<HTMLInputElement>(null);
  const heroFolderInputRef = useRef<HTMLInputElement>(null);
  const dropdownContainerRef = useRef<HTMLDivElement>(null);
  const stopBatchRef = useRef(false);
  const outputDirRef = useRef<DirectoryHandleLike | null>(null);
  const usedDirNamesRef = useRef<Set<string>>(new Set());

  useEffect(() => {
    const syncLicense = () => setLicense(getStoredLicense());
    syncLicense();
    window.addEventListener('neatbook:license-updated', syncLicense);
    return () => window.removeEventListener('neatbook:license-updated', syncLicense);
  }, []);

  // Restore saved reading theme & typography settings across visits
  useEffect(() => {
    const saved = loadSavedReaderPrefs();
    if (saved) {
      setProject((prev) => ({
        ...prev,
        themeId: saved.themeId,
        typography: saved.typography,
      }));
    }
    prefsHydratedRef.current = true;
  }, []);

  useEffect(() => {
    if (!prefsHydratedRef.current) return;
    saveReaderPrefs({
      themeId: project.themeId,
      typography: project.typography,
    });
  }, [project.themeId, project.typography]);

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
    setPreviewingBatchTitle(null);
    setCleanupSummary(formatCleanupSummary(result.cleanupStats, result.chapters.length));
    setWorkspaceView('studio');
    trackEvent('file_imported', {
      format: result.chapters[0]?.contentFormat ?? 'unknown',
      chapters: result.chapters.length,
      mode,
    });
    showNotice(
      `Loaded ${result.chapters.length} ${result.chapters.length === 1 ? 'chapter' : 'chapters'} from ${result.sourceLabel}`
    );
  };

  const enqueueBatchFiles = (files: FileList | File[], precomputedSkipped?: number) => {
    const { supported, skippedCount } =
      precomputedSkipped !== undefined
        ? { supported: Array.from(files), skippedCount: precomputedSkipped }
        : filterSupportedBookFiles(files);

    if (supported.length === 0) {
      showNotice('No supported ebook files were found in that selection.');
      return;
    }

    const newItems = supported.map((f) => createBatchQueueItem(f));
    setBatchItems((prev) => [...prev, ...newItems]);
    setPreviewingBatchTitle(null);
    setWorkspaceView('batch');
    showNotice(
      skippedCount > 0
        ? `Added ${newItems.length.toLocaleString()} books (skipped ${skippedCount.toLocaleString()} non-ebook files)`
        : `Added ${newItems.length.toLocaleString()} ${newItems.length === 1 ? 'book' : 'books'} to batch queue`
    );
  };

  const handleHeroFileArray = async (supported: File[], skippedCount: number, forceBatch = false) => {
    setHeroError(null);
    if (supported.length === 0) {
      setHeroError(
        `No supported files found. Supported formats: ${SUPPORTED_FORMATS_LABEL}.`
      );
      return;
    }

    if (supported.length > 1 || forceBatch) {
      const initialItems = supported.map((f) => createBatchQueueItem(f));
      setBatchItems(initialItems);
      setBatchSettingsDirty(false);
      setPreviewingBatchTitle(null);
      setActiveOutputFolderName(null);
      outputDirRef.current = null;
      usedDirNamesRef.current = new Set();
      setWorkspaceView('batch');
      trackEvent('batch_queued', { count: initialItems.length });
      if (skippedCount > 0) {
        showNotice(
          `Loaded ${initialItems.length.toLocaleString()} books (skipped ${skippedCount.toLocaleString()} cover/metadata files)`
        );
      }
      return;
    }

    setHeroBusy(true);
    try {
      const result = await parseUploadedFile(supported[0]);
      handleImport(result, 'replace');
    } catch (err) {
      setHeroError(err instanceof Error ? err.message : 'Could not read that file.');
    } finally {
      setHeroBusy(false);
    }
  };

  const handleHeroFiles = async (files: FileList | null, forceBatch = false) => {
    if (!files || files.length === 0) return;
    const { supported, skippedCount } = filterSupportedBookFiles(files);
    await handleHeroFileArray(supported, skippedCount, forceBatch);
  };

  const runBatchConversion = async (mode: 'folder' | 'memory', reconvertDone = false) => {
    if (isBatchConverting || batchItems.length === 0) return;

    let targetDir: DirectoryHandleLike | null = null;
    if (mode === 'folder') {
      try {
        // Reuse existing folder handle on Resume unless starting fresh or re-converting
        targetDir =
          !reconvertDone && outputDirRef.current
            ? outputDirRef.current
            : await pickOutputDirectory();
      } catch (err) {
        showNotice(err instanceof Error ? err.message : 'Could not open output folder.');
        return;
      }
      if (!targetDir) return; // User canceled folder dialog
      outputDirRef.current = targetDir;
      setActiveOutputFolderName(targetDir.name);
      if (reconvertDone) {
        usedDirNamesRef.current = new Set();
      }
    }

    stopBatchRef.current = false;
    setIsBatchStopping(false);
    setIsBatchConverting(true);
    setBatchSettingsDirty(false);
    setBatchEtaSeconds(null);

    const snapshot = [...batchItems];
    const toProcessIndices: number[] = [];
    for (let i = 0; i < snapshot.length; i += 1) {
      const item = snapshot[i];
      if (item.status === 'drm') continue;
      if (!reconvertDone && item.status === 'done') continue;
      toProcessIndices.push(i);
    }

    let convertedNow = 0;
    let processedNow = 0;
    const startedAt = Date.now();

    for (const idx of toProcessIndices) {
      if (stopBatchRef.current) break;

      const item = snapshot[idx];
      setCurrentBatchFileName(item.bookTitle || item.filename);

      setBatchItems((prev) =>
        prev.map((row) => (row.id === item.id ? { ...row, status: 'converting' } : row))
      );

      // Yield a tick so the browser paints progress and handles Stop clicks immediately
      await new Promise((resolve) => setTimeout(resolve, 0));
      if (stopBatchRef.current) {
        setBatchItems((prev) =>
          prev.map((row) => (row.id === item.id ? { ...row, status: 'queued' } : row))
        );
        break;
      }

      const updated = await convertBatchItem(item, project.themeId, project.typography, {
        outputDir: targetDir,
        usedNames: usedDirNamesRef.current,
      });

      if (updated.status === 'done') convertedNow += 1;
      processedNow += 1;

      const remaining = toProcessIndices.length - processedNow;
      if (processedNow >= 2 && remaining > 0) {
        const elapsedSec = (Date.now() - startedAt) / 1000;
        setBatchEtaSeconds((elapsedSec / processedNow) * remaining);
      } else if (remaining === 0) {
        setBatchEtaSeconds(0);
      }

      setBatchItems((prev) => prev.map((row) => (row.id === item.id ? updated : row)));
    }

    const wasStopped = stopBatchRef.current;
    setIsBatchConverting(false);
    setIsBatchStopping(false);
    setCurrentBatchFileName(null);
    setBatchEtaSeconds(null);

    trackEvent('batch_converted', {
      total: snapshot.length,
      converted: convertedNow,
      mode,
      stopped: wasStopped,
      theme: project.themeId,
    });

    if (wasStopped) {
      showNotice(
        `Paused after converting ${convertedNow.toLocaleString()} ${convertedNow === 1 ? 'book' : 'books'}`
      );
    } else if (targetDir && convertedNow > 0) {
      showNotice(
        `Saved ${convertedNow.toLocaleString()} EPUBs directly to "${targetDir.name}"`
      );
    } else if (convertedNow > 0) {
      showNotice(
        `Converted ${convertedNow.toLocaleString()} ${convertedNow === 1 ? 'book' : 'books'} to EPUB 3`
      );
    }
  };

  const handleBatchDownloadZipChunk = async (chunk: ZipChunkDescriptor) => {
    setZippingPart(chunk.partNumber);
    try {
      const { count, filename } = await downloadBatchZipChunk(chunk);
      trackEvent('batch_zip_downloaded', { count, part: chunk.partNumber });
      showNotice(`Downloaded ${filename} (${count} EPUBs)`);
    } catch (err) {
      showNotice(err instanceof Error ? err.message : 'Could not create ZIP archive.');
    } finally {
      setZippingPart(null);
    }
  };

  const handleBatchDownloadAllZipChunks = async (chunks: ZipChunkDescriptor[]) => {
    if (chunks.length === 0 || isDownloadingAllZips) return;
    setIsDownloadingAllZips(true);
    let totalBooks = 0;
    try {
      for (let i = 0; i < chunks.length; i += 1) {
        const chunk = chunks[i];
        setZippingPart(chunk.partNumber);
        const { count } = await downloadBatchZipChunk(chunk);
        totalBooks += count;
        if (i + 1 < chunks.length) {
          // Brief pause so browsers queue sequential downloads cleanly
          await new Promise((resolve) => setTimeout(resolve, 900));
        }
      }
      trackEvent('batch_zip_downloaded', { count: totalBooks, parts: chunks.length });
      showNotice(`Started ${chunks.length} ZIP downloads (${totalBooks.toLocaleString()} EPUBs)`);
    } catch (err) {
      showNotice(err instanceof Error ? err.message : 'Could not create ZIP archive.');
    } finally {
      setZippingPart(null);
      setIsDownloadingAllZips(false);
    }
  };

  const handlePreviewBatchItem = async (item: BatchQueueItem) => {
    setPreviewBusyId(item.id);
    try {
      const parsedProject = await parseFileIntoProject(
        item.file,
        project.themeId,
        project.typography
      );
      setProject(parsedProject);
      setActiveChapterIdx(0);
      setCleanupSummary(null);
      setPreviewingBatchTitle(parsedProject.metadata.title || item.filename);
      setWorkspaceView('studio');
    } catch (err) {
      showNotice(err instanceof Error ? err.message : 'Could not open preview.');
    } finally {
      setPreviewBusyId(null);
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
    if (batchItems.some((b) => b.status === 'done')) {
      setBatchSettingsDirty(true);
    }
  };

  const handleSelectTheme = (id: ThemeId) => {
    setProject((prev) => ({ ...prev, themeId: id }));
    if (batchItems.some((b) => b.status === 'done')) {
      setBatchSettingsDirty(true);
    }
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
      {workspaceView === 'hero' ? (
        /* STATE 1: 40% Left Intro + Multi-File Upload / 60% Right Animation */
        <div className="grid grid-cols-1 items-center gap-10 py-8 lg:grid-cols-12 lg:gap-12 lg:py-12">
          <div className="space-y-6 lg:col-span-5">
            <div>
              <h1 className="font-display text-balance text-[42px] font-semibold leading-[1.08] tracking-[-0.02em] text-[#1f1814] sm:text-[54px]">
                {fullHeadline}
              </h1>

              <p className="mt-5 max-w-[75ch] text-[15px] leading-[1.6] text-[#5a4d43]">
                {subtitle}
              </p>
            </div>

            {/* Highlighted Multi-File Drop / Select Area */}
            <div
              onDragOver={(e) => {
                e.preventDefault();
                setHeroDragging(true);
              }}
              onDragLeave={() => setHeroDragging(false)}
              onDrop={(e) => {
                e.preventDefault();
                setHeroDragging(false);
                void extractDroppedFiles(e.dataTransfer).then(
                  ({ supported, skippedCount, sawFolder }) =>
                    handleHeroFileArray(supported, skippedCount, sawFolder)
                );
              }}
              onClick={() => heroFileInputRef.current?.click()}
              className={`soft-float group relative cursor-pointer overflow-hidden rounded-[10px] border p-6 transition-all ${
                heroDragging
                  ? 'scale-[1.01] border-[#1b4d3e] bg-white ring-2 ring-[#1b4d3e]/30'
                  : 'border-[#e5ddd2] bg-white hover:border-[#1b4d3e]/60'
              }`}
            >
              <div className="relative flex flex-col items-center rounded-[6px] border border-dashed border-[#e5ddd2] px-5 py-8 text-center transition group-hover:border-[#1b4d3e]">
                <Upload
                  width={24}
                  height={24}
                  strokeWidth={1.5}
                  className="mb-3 text-[#1b4d3e]"
                  aria-hidden="true"
                />

                <div className="text-[16px] font-semibold text-[#1f1814]">
                  {heroBusy
                    ? 'Opening and cleaning your file...'
                    : 'Drop one book or a whole folder'}
                </div>
                <p className="mt-1.5 text-[14px] text-[#5a4d43]">
                  Supports {SUPPORTED_FORMATS_LABEL}
                </p>

                <span className="mt-5 inline-flex items-center gap-2 rounded-[6px] bg-[#1b4d3e] px-5 py-2.5 text-[16px] font-medium text-[#fdfbf7] transition group-hover:bg-[#133a2e]">
                  <Upload width={20} height={20} strokeWidth={1.5} aria-hidden="true" />
                  Select files
                </span>

                <input
                  ref={heroFileInputRef}
                  type="file"
                  multiple
                  accept={ACCEPTED_FILE_EXTENSIONS}
                  className="hidden"
                  onChange={(e) => {
                    void handleHeroFiles(e.target.files);
                    e.target.value = '';
                  }}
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
                onClick={() => heroFolderInputRef.current?.click()}
                className="inline-flex items-center gap-1.5 font-medium text-[#1b4d3e] underline decoration-[#1b4d3e]/45 underline-offset-4 transition hover:text-[#133a2e] hover:decoration-[#133a2e]"
              >
                <Folder width={16} height={16} strokeWidth={1.5} aria-hidden="true" />
                Select folder
              </button>
              <button
                type="button"
                onClick={() => {
                  setImportTabOverride(initialMode === 'html' ? 'html' : 'markdown');
                  setImportOpen(true);
                }}
                className="underline decoration-[#e5ddd2] underline-offset-4 transition hover:text-[#1f1814] hover:decoration-[#5a4d43]"
              >
                Paste text or Markdown
              </button>
              <button
                type="button"
                onClick={() => {
                  setProject((prev) => ({
                    ...createSampleBook(),
                    themeId: prev.themeId,
                    typography: prev.typography,
                  }));
                  setActiveChapterIdx(0);
                  setCleanupSummary(null);
                  setPreviewingBatchTitle(null);
                  setWorkspaceView('studio');
                }}
                className="underline decoration-[#e5ddd2] underline-offset-4 transition hover:text-[#1f1814] hover:decoration-[#5a4d43]"
              >
                Try sample manuscript
              </button>
              <input
                ref={heroFolderInputRef}
                type="file"
                multiple
                webkitdirectory=""
                className="hidden"
                onChange={(e) => {
                  void handleHeroFiles(e.target.files, true);
                  e.target.value = '';
                }}
              />
            </div>
          </div>

          {/* Right 60% Column: Choreographed Drop -> Transform Showcase */}
          <div className="lg:col-span-7">
            <HeroTransformShowcase />
          </div>
        </div>
      ) : (
        /* STATE 2: Active Studio or Batch Queue */
        <div className="anim-studio-enter py-5">
          {previewingBatchTitle && workspaceView === 'studio' && (
            <div className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-[8px] border border-[#e5ddd2] bg-[#f3eee7] px-4 py-2.5 text-[14px]">
              <span className="text-[#1f1814]">
                Previewing <strong>{previewingBatchTitle}</strong> from your batch queue
              </span>
              <button
                type="button"
                onClick={() => {
                  setPreviewingBatchTitle(null);
                  setWorkspaceView('batch');
                }}
                className="inline-flex items-center gap-1.5 font-medium text-[#1b4d3e] underline decoration-[#1b4d3e]/45 underline-offset-4 hover:text-[#133a2e]"
              >
                <ArrowLeft width={16} height={16} strokeWidth={1.5} aria-hidden="true" />
                Return to batch queue ({batchItems.length})
              </button>
            </div>
          )}

          {/* Top Studio Toolbar (shared between Single Studio and Batch Mode!) */}
          <div
            ref={dropdownContainerRef}
            className="relative z-30 mb-8 flex flex-wrap items-center justify-between gap-4 border-b border-[#e5ddd2] pb-5"
          >
            {/* Left: Back + Editable Book Title (or Batch Header) */}
            <div className="flex min-w-0 items-center gap-3">
              <button
                type="button"
                onClick={() => {
                  setOpenDropdown(null);
                  if (previewingBatchTitle && workspaceView === 'studio') {
                    setPreviewingBatchTitle(null);
                    setWorkspaceView('batch');
                  } else {
                    setWorkspaceView('hero');
                  }
                }}
                title="Back"
                aria-label={previewingBatchTitle ? 'Return to batch queue' : 'Back to upload'}
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[6px] border border-[#e5ddd2] bg-white text-[#5a4d43] transition hover:border-[#5a4d43] hover:text-[#1f1814]"
              >
                <ArrowLeft width={16} height={16} strokeWidth={1.5} aria-hidden="true" />
              </button>

              {workspaceView === 'batch' ? (
                <div className="min-w-0">
                  <div className="font-display text-[22px] font-semibold tracking-[-0.02em] text-[#1f1814]">
                    Batch Converter
                  </div>
                  <div className="text-[14px] tabular-nums text-[#5a4d43]">
                    Choose a shared theme and typography preset for all {batchItems.length} books
                  </div>
                </div>
              ) : (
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
                    <span>
                      {preflight.chapterCount}{' '}
                      {preflight.chapterCount === 1 ? 'chapter' : 'chapters'}
                    </span>
                    <span>{preflight.totalWords.toLocaleString()} words</span>
                  </div>
                </div>
              )}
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
                      : 'border-[#e5ddd2] bg-white text-[#1f1814] hover:border-[#5a4d43]'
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
                  <div className="soft-float studio-scroll fixed inset-x-4 top-20 z-50 max-h-[78vh] overflow-y-auto rounded-[10px] border border-[#e5ddd2] bg-white p-4 shadow-2xl lg:absolute lg:inset-x-auto lg:right-0 lg:top-full lg:mt-2 lg:w-80">
                    <div className="mb-2 flex justify-end lg:hidden">
                      <button
                        type="button"
                        onClick={() => setOpenDropdown(null)}
                        aria-label="Close theme picker"
                        className="rounded-[6px] p-1.5 text-[#5a4d43] hover:bg-[#f3eee7] hover:text-[#1f1814]"
                      >
                        <Xmark width={16} height={16} strokeWidth={1.5} aria-hidden="true" />
                      </button>
                    </div>
                    <ThemePickerGrid
                      themeId={project.themeId}
                      isPro={license.isPro}
                      onSelectTheme={handleSelectTheme}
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
                      : 'border-[#e5ddd2] bg-white text-[#1f1814] hover:border-[#5a4d43]'
                  }`}
                >
                  <TextSize width={16} height={16} strokeWidth={1.5} aria-hidden="true" />
                  <span>Typography</span>
                  <NavArrowDown width={16} height={16} strokeWidth={1.5} aria-hidden="true" />
                </button>

                {openDropdown === 'typography' && (
                  <div className="soft-float studio-scroll fixed inset-x-4 top-20 z-50 max-h-[78vh] overflow-y-auto rounded-[10px] border border-[#e5ddd2] bg-white p-4 shadow-2xl lg:absolute lg:inset-x-auto lg:right-0 lg:top-full lg:mt-2 lg:w-[348px]">
                    <div className="mb-2 flex justify-end lg:hidden">
                      <button
                        type="button"
                        onClick={() => setOpenDropdown(null)}
                        aria-label="Close typography settings"
                        className="rounded-[6px] p-1.5 text-[#5a4d43] hover:bg-[#f3eee7] hover:text-[#1f1814]"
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

              {workspaceView === 'studio' && (
                <>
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
                          : 'border-[#e5ddd2] bg-white text-[#1f1814] hover:border-[#5a4d43]'
                      }`}
                    >
                      <OpenBook width={16} height={16} strokeWidth={1.5} aria-hidden="true" />
                      <span>Book &amp; Cover</span>
                      <NavArrowDown width={16} height={16} strokeWidth={1.5} aria-hidden="true" />
                    </button>

                    {openDropdown === 'book' && (
                      <div className="soft-float studio-scroll fixed inset-x-4 top-20 z-50 max-h-[78vh] overflow-y-auto rounded-[10px] border border-[#e5ddd2] bg-[#fcfaf9] p-5 shadow-2xl lg:absolute lg:inset-x-auto lg:right-0 lg:top-full lg:mt-2 lg:w-[420px]">
                        <div className="mb-2 flex justify-end lg:hidden">
                          <button
                            type="button"
                            onClick={() => setOpenDropdown(null)}
                            aria-label="Close book metadata"
                            className="rounded-[6px] p-1.5 text-[#5a4d43] hover:bg-[#f3eee7] hover:text-[#1f1814]"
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
                    className="inline-flex items-center gap-2 rounded-[6px] bg-[#f3eee7] px-3.5 py-2 text-[14px] font-medium text-[#1f1814] transition hover:bg-[#e8e0d4]"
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
                </>
              )}
            </div>
          </div>

          {workspaceView === 'studio' && cleanupSummary && (
            <div className="mb-5 flex items-center justify-between gap-3 rounded-[8px] border border-[#1b4d3e]/28 bg-[#1b4d3e]/[0.08] px-4 py-2.5 text-[14px] text-[#133a2e]">
              <div className="flex items-center gap-2.5">
                <CheckCircle
                  width={16}
                  height={16}
                  strokeWidth={1.5}
                  className="shrink-0 text-[#1b4d3e]"
                  aria-hidden="true"
                />
                <span className="font-medium">{cleanupSummary}</span>
              </div>
              <button
                type="button"
                onClick={() => setCleanupSummary(null)}
                aria-label="Dismiss cleanup summary"
                className="rounded-[6px] p-1 text-[#1b4d3e]/75 transition hover:bg-[#1b4d3e]/12 hover:text-[#133a2e]"
              >
                <Xmark width={16} height={16} strokeWidth={1.5} aria-hidden="true" />
              </button>
            </div>
          )}

          {workspaceView === 'batch' ? (
            <BatchQueueView
              items={batchItems}
              activeThemeId={project.themeId}
              isConverting={isBatchConverting}
              isStopping={isBatchStopping}
              isZippingPart={zippingPart}
              isDownloadingAllZips={isDownloadingAllZips}
              previewBusyId={previewBusyId}
              activeOutputFolderName={activeOutputFolderName}
              currentFileName={currentBatchFileName}
              estimatedSecondsLeft={batchEtaSeconds}
              settingsChangedSinceConvert={batchSettingsDirty}
              onAddFiles={(files, skipped) => enqueueBatchFiles(files, skipped)}
              onConvertToFolder={(reconvert) => void runBatchConversion('folder', reconvert)}
              onConvertInMemory={(reconvert) => void runBatchConversion('memory', reconvert)}
              onStopConverting={() => {
                stopBatchRef.current = true;
                setIsBatchStopping(true);
              }}
              onDownloadZipChunk={(chunk) => void handleBatchDownloadZipChunk(chunk)}
              onDownloadAllZipChunks={(chunks) => void handleBatchDownloadAllZipChunks(chunks)}
              onPreviewItem={(item) => void handlePreviewBatchItem(item)}
              onRemoveItem={(id) => {
                setBatchItems((prev) => {
                  const next = prev.filter((item) => item.id !== id);
                  if (next.length === 0) setWorkspaceView('hero');
                  return next;
                });
              }}
              onClearAll={() => {
                setBatchItems([]);
                setBatchSettingsDirty(false);
                setActiveOutputFolderName(null);
                outputDirRef.current = null;
                usedDirNamesRef.current = new Set();
                setWorkspaceView('hero');
              }}
            />
          ) : (
            /* Focused 2-Pane Workspace: Clean Editor Left / Interactive E-Reader Right */
            <div className="grid grid-cols-1 gap-10 lg:grid-cols-12 lg:gap-12">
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
                              ? 'bg-[#f3eee7] font-medium text-[#1f1814]'
                              : 'text-[#5a4d43] hover:bg-[#f3eee7]/55 hover:text-[#1f1814]'
                          }`}
                        >
                          <div className="flex min-w-0 items-center gap-2.5">
                            <span
                              className={`h-1.5 w-1.5 shrink-0 rounded-full ${
                                active ? 'bg-[#8c3427]' : 'bg-[#e5ddd2]'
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
                  <div className="soft-float rounded-[10px] border border-[#e5ddd2] bg-white p-5">
                    <div className="mb-3 flex items-center justify-between gap-3 border-b border-[#e5ddd2] pb-3">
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
                        className="rounded-[6px] border border-[#e5ddd2] bg-[#fcfaf9] px-2.5 py-1 text-[13px] text-[#5a4d43] outline-none hover:text-[#1f1814]"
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

                    <div className="mt-2 flex items-center justify-between border-t border-[#e5ddd2]/70 pt-2.5 text-[13px] text-[#5a4d43]">
                      <span>Use *** on its own line for scene breaks</span>
                      <span className="tabular-nums">
                        {activeChapter.wordCount.toLocaleString()} words
                      </span>
                    </div>
                  </div>
                )}
              </div>

              <div className="lg:col-span-7">
                <ReaderPreview
                  project={project}
                  activeChapterIndex={safeChapterIdx}
                  onSelectChapter={setActiveChapterIdx}
                />
              </div>
            </div>
          )}
        </div>
      )}

      {/* Modals */}
      <ImportModal
        isOpen={importOpen}
        defaultTab={importTabOverride}
        onClose={() => setImportOpen(false)}
        onImport={handleImport}
        onBatchFiles={(files, skipped) => enqueueBatchFiles(files, skipped)}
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
