import { CheckCircle, Download, WarningTriangle, Xmark, XmarkCircle } from 'iconoir-react';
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
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#1f1814]/45 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-label="EPUB Preflight & Export"
    >
      <div className="w-full max-w-lg overflow-hidden rounded-[10px] border border-[#d9cebe] bg-[#f6f1e7] shadow-2xl">
        <div className="flex items-center justify-between border-b border-[#d9cebe] px-6 py-4">
          <div>
            <h2 className="font-display text-[22px] font-semibold tracking-[-0.02em] text-[#1f1814]">
              EPUB 3 Preflight
            </h2>
            <p className="flex flex-wrap gap-x-3 text-[14px] tabular-nums text-[#5a4d43]">
              <span>{report.chapterCount} chapters</span>
              <span>{report.totalWords.toLocaleString()} words</span>
              <span>About {report.estimatedMinutes} min read</span>
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-[6px] p-1.5 text-[#5a4d43] hover:bg-[#ebe3d5] hover:text-[#1f1814]"
            aria-label="Close export modal"
          >
            <Xmark width={20} height={20} strokeWidth={1.5} aria-hidden="true" />
          </button>
        </div>

        <div className="space-y-2 px-6 py-4">
          {report.checks.map((check) => {
            const isWarn = check.status === 'warn';
            const isFail = check.status === 'fail';

            const rowClasses = isFail
              ? 'rounded-[6px] border border-[#8c3427]/30 bg-[#8c3427]/[0.08] px-3.5 py-3'
              : isWarn
                ? 'rounded-[6px] border border-[#a87b32]/32 bg-[#a87b32]/[0.10] px-3.5 py-3'
                : 'rounded-[6px] border border-[#d9cebe]/75 bg-[#fdfbf7] px-3.5 py-2.5';

            const badgeClasses = isFail
              ? 'text-[#8c3427]'
              : isWarn
                ? 'text-[#7d5618]'
                : 'text-[#1b4d3e]';

            return (
              <div
                key={check.id}
                className={`flex items-start justify-between gap-4 text-[14px] ${rowClasses}`}
              >
                <div className="flex items-start gap-2.5">
                  <span className={`mt-0.5 shrink-0 ${badgeClasses}`} aria-hidden="true">
                    {isFail ? (
                      <XmarkCircle width={16} height={16} strokeWidth={1.5} />
                    ) : isWarn ? (
                      <WarningTriangle width={16} height={16} strokeWidth={1.5} />
                    ) : (
                      <CheckCircle width={16} height={16} strokeWidth={1.5} />
                    )}
                  </span>
                  <div>
                    <div className="font-semibold text-[#1f1814]">{check.label}</div>
                    <div className="mt-0.5 text-[13px] leading-relaxed text-[#5a4d43]">
                      {check.detail}
                    </div>
                  </div>
                </div>
                <span className={`shrink-0 text-[13px] font-semibold ${badgeClasses}`}>
                  {check.status === 'pass' ? 'Passed' : check.status === 'warn' ? 'Note' : 'Error'}
                </span>
              </div>
            );
          })}
        </div>

        {blockedByPro && (
          <div className="mx-6 mb-3 rounded-[8px] border border-[#a87b32]/30 bg-[#ebe3d5] p-4 text-[14px]">
            <div className="font-semibold text-[#1f1814]">
              Active selection includes a Pro feature ({activeTheme.name})
            </div>
            <p className="mt-1 text-[13px] leading-relaxed text-[#5a4d43]">
              Export free right now with Classic Serif, or activate a lifetime license in the
              Pricing section below.
            </p>
            <div className="mt-3 flex flex-wrap items-center gap-4">
              <button
                type="button"
                onClick={onSwitchToFreeAndExport}
                className="rounded-[6px] bg-[#1f1814] px-3.5 py-2 text-[14px] font-medium text-[#fdfbf7] hover:bg-[#322821]"
              >
                Export Free (Classic Serif)
              </button>
              <a
                href="/#pricing"
                onClick={onClose}
                className="text-[14px] font-medium text-[#1b4d3e] underline decoration-[#1b4d3e]/45 underline-offset-4 hover:text-[#133a2e]"
              >
                View Pricing
              </a>
            </div>
          </div>
        )}

        <div className="flex items-center justify-end gap-2 border-t border-[#d9cebe] px-6 py-4">
          <button
            type="button"
            onClick={onClose}
            className="rounded-[6px] px-4 py-2 text-[14px] text-[#5a4d43] hover:bg-[#ebe3d5] hover:text-[#1f1814]"
          >
            Cancel
          </button>
          {!blockedByPro && (
            <button
              type="button"
              disabled={hasFatalError || isExporting}
              onClick={onConfirmExport}
              className="inline-flex items-center gap-2 rounded-[6px] bg-[#1b4d3e] px-5 py-2 text-[14px] font-medium text-[#fdfbf7] transition hover:bg-[#133a2e] disabled:opacity-40"
            >
              <Download width={16} height={16} strokeWidth={1.5} aria-hidden="true" />
              {isExporting ? 'Packaging...' : 'Download .epub'}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
