import { X } from 'lucide-react';
import { SITE } from '@/config/site';
import { THEMES } from '@/lib/epub/themes';
import type { BookProject, PreflightReport } from '@/lib/epub/types';

interface PreflightModalProps {
  isOpen: boolean;
  project: BookProject;
  report: PreflightReport;
  isPro: boolean;
  isExporting: boolean;
  onClose: () => void;
  onConfirmExport: () => void;
  onSwitchToFreeAndExport: () => void;
}

export function PreflightModal({
  isOpen,
  project,
  report,
  isPro,
  isExporting,
  onClose,
  onConfirmExport,
  onSwitchToFreeAndExport,
}: PreflightModalProps) {
  if (!isOpen) return null;

  const activeTheme = THEMES[project.themeId];
  const usesProTheme = activeTheme.isPro;
  const usesProCss = project.typography.customCss.trim().length > 0;
  const usesProDevice = project.typography.deviceProfile !== 'universal';
  const blockedByPro =
    SITE.features.enableProTier && !isPro && (usesProTheme || usesProCss || usesProDevice);
  const hasFatalError = report.checks.some((c) => c.status === 'fail');

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#333333]/40 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-label="EPUB Preflight & Export"
    >
      <div className="w-full max-w-lg overflow-hidden rounded-xl bg-[#fcfaf9] shadow-2xl">
        <div className="flex items-center justify-between px-6 pt-5 pb-3">
          <div>
            <h2 className="font-display text-base font-semibold text-[#333333]">EPUB 3 Preflight</h2>
            <p className="text-xs tabular-nums text-[#5e5e5e]">
              {report.chapterCount} chapters · {report.totalWords.toLocaleString()} words · ~
              {report.estimatedMinutes} min read
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-md p-1.5 text-[#5e5e5e] hover:bg-[#333333]/5 hover:text-[#333333]"
            aria-label="Close export modal"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="space-y-2 px-6 py-2">
          {report.checks.map((check) => {
            const isWarn = check.status === 'warn';
            const isFail = check.status === 'fail';

            const rowClasses = isFail
              ? 'rounded-lg border border-red-500/25 bg-red-500/[0.07] px-3.5 py-3'
              : isWarn
                ? 'rounded-lg border border-amber-500/25 bg-amber-500/[0.08] px-3.5 py-3'
                : 'px-3.5 py-2.5';

            const badgeClasses = isFail
              ? 'text-red-700'
              : isWarn
                ? 'text-amber-700'
                : 'text-[#138a72]';

            return (
              <div
                key={check.id}
                className={`flex items-baseline justify-between gap-4 text-xs ${rowClasses}`}
              >
                <div>
                  <div className="font-semibold text-[#333333]">{check.label}</div>
                  <div className="mt-0.5 text-[11.5px] leading-relaxed text-[#5e5e5e]">
                    {check.detail}
                  </div>
                </div>
                <span
                  className={`shrink-0 text-[11px] font-semibold uppercase tracking-wide ${badgeClasses}`}
                >
                  {check.status === 'pass' ? 'OK' : check.status === 'warn' ? 'Note' : 'Error'}
                </span>
              </div>
            );
          })}
        </div>

        {blockedByPro && (
          <div className="mx-6 my-3 rounded-lg bg-[#f3d3bd]/45 p-4 text-xs">
            <div className="font-semibold text-[#333333]">
              Active selection includes a Pro feature ({activeTheme.name})
            </div>
            <p className="mt-1 text-[11px] leading-relaxed text-[#5e5e5e]">
              Export free right now with Classic Serif, or activate a lifetime license in the
              Pricing section below.
            </p>
            <div className="mt-3 flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={onSwitchToFreeAndExport}
                className="rounded-md bg-[#333333] px-3.5 py-1.5 text-xs font-medium text-[#fcfaf9] hover:bg-[#4a4a4a]"
              >
                Export Free (Classic Serif)
              </button>
              <a
                href="/#pricing"
                onClick={onClose}
                className="text-xs font-medium text-[#333333] underline decoration-[#48e5c2] decoration-2 underline-offset-4"
              >
                View Pricing →
              </a>
            </div>
          </div>
        )}

        <div className="flex items-center justify-end gap-2 px-6 py-4">
          <button
            type="button"
            onClick={onClose}
            className="rounded-md px-4 py-2 text-xs text-[#5e5e5e] hover:bg-[#333333]/5 hover:text-[#333333]"
          >
            Cancel
          </button>
          {!blockedByPro && (
            <button
              type="button"
              disabled={hasFatalError || isExporting}
              onClick={onConfirmExport}
              className="rounded-md bg-[#48e5c2] px-5 py-2 text-xs font-semibold text-[#333333] shadow-[0_6px_18px_-6px_rgba(72,229,194,0.75)] transition hover:bg-[#3ad8b4] disabled:opacity-40"
            >
              {isExporting ? 'Packaging...' : 'Download .epub'}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
