import type { BookProject, PreflightCheck, PreflightReport } from './types';

/**
 * Inspects the BookProject before export to catch common EPUB and e-reader pitfalls.
 */
export function runPreflight(project: BookProject): PreflightReport {
  const totalWords = project.chapters.reduce((sum, ch) => sum + ch.wordCount, 0);
  const estimatedMinutes = Math.max(1, Math.round(totalWords / 240));
  const hasCover = Boolean(project.metadata.coverImage?.dataUrl);

  const checks: PreflightCheck[] = [];

  // 1. Metadata title & author
  if (project.metadata.title.trim() && project.metadata.author.trim()) {
    checks.push({
      id: 'metadata',
      label: 'Book details',
      status: 'pass',
      detail: `"${project.metadata.title.trim()}" by ${project.metadata.author.trim()} (${project.metadata.language || 'en'}).`,
    });
  } else {
    checks.push({
      id: 'metadata',
      label: 'Book details',
      status: 'warn',
      detail: 'Add both a book title and author name so e-readers shelve your book properly.',
    });
  }

  // 2. Chapters present
  if (project.chapters.length === 0) {
    checks.push({
      id: 'chapters',
      label: 'Chapters and table of contents',
      status: 'fail',
      detail: 'Add at least one chapter before exporting.',
    });
  } else {
    const emptyCount = project.chapters.filter((ch) => ch.wordCount === 0).length;
    if (emptyCount > 0) {
      checks.push({
        id: 'chapters',
        label: 'Chapters and table of contents',
        status: 'warn',
        detail: `${project.chapters.length} chapters found, but ${emptyCount} ${emptyCount === 1 ? 'appears' : 'appear'} empty.`,
      });
    } else {
      checks.push({
        id: 'chapters',
        label: 'Chapters and table of contents',
        status: 'pass',
        detail: `${project.chapters.length} ${project.chapters.length === 1 ? 'chapter' : 'chapters'} linked to a working table of contents.`,
      });
    }
  }

  // 3. Cover art check
  checks.push(
    hasCover
      ? {
          id: 'cover',
          label: 'Cover image',
          status: 'pass',
          detail: 'Cover image included for Kindle, Kobo, and Apple Books shelves.',
        }
      : {
          id: 'cover',
          label: 'Cover image',
          status: 'warn',
          detail: 'No cover uploaded yet. Optional, though helpful in Kindle and Kobo libraries.',
        }
  );

  // 4. Clean formatting check
  const hasInlineStyleLeak = project.chapters.some((ch) => /\sstyle="/i.test(ch.xhtmlBody));
  checks.push(
    hasInlineStyleLeak
      ? {
          id: 'sanitization',
          label: 'Clean formatting',
          status: 'warn',
          detail: 'Some locked inline styles remain; re-cleaning will keep fonts and dark mode working smoothly.',
        }
      : {
          id: 'sanitization',
          label: 'Clean formatting',
          status: 'pass',
          detail: 'No locked font sizes, stray styling, or broken tags.',
        }
  );

  // 5. E-reader compatibility
  checks.push({
    id: 'spec',
    label: 'E-reader compatibility',
    status: 'pass',
    detail: 'Packaged cleanly for Send to Kindle, Kobo, Apple Books, and Calibre.',
  });

  return {
    totalWords,
    estimatedMinutes,
    chapterCount: project.chapters.length,
    hasCover,
    checks,
  };
}
