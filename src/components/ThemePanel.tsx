import { SITE } from '@/config/site';
import { CHAPTER_DESIGN_LIST, svgToDataUrl } from '@/lib/epub/chapterDesigns';
import { PUBLIC_THEME_LIST } from '@/lib/epub/themes';
import type {
  DeviceProfile,
  ParagraphStyle,
  SceneBreakStyle,
  ThemeId,
  TypographySettings,
} from '@/lib/epub/types';

interface ThemePickerGridProps {
  themeId: ThemeId;
  isPro: boolean;
  onSelectTheme: (themeId: ThemeId) => void;
}

export function ThemePickerGrid({ themeId, isPro, onSelectTheme }: ThemePickerGridProps) {
  const showProBadges = SITE.features.enableProTier;

  return (
    <div className="space-y-3">
      <div className="flex items-baseline justify-between">
        <span className="text-[14px] font-semibold text-[#1f1814]">Reading Theme</span>
        <span className="text-[12px] text-[#5a4d43]">Updates preview live</span>
      </div>

      <div className={`grid gap-2.5 ${PUBLIC_THEME_LIST.length <= 3 ? 'grid-cols-1' : 'grid-cols-2'}`}>
        {PUBLIC_THEME_LIST.map((theme) => {
          const selected = theme.id === themeId;
          return (
            <button
              key={theme.id}
              type="button"
              onClick={() => onSelectTheme(theme.id)}
              className={`group flex flex-col overflow-hidden rounded-[8px] border bg-[#fcfaf9] text-left transition ${
                selected
                  ? 'border-[#1b4d3e] ring-2 ring-[#1b4d3e]/35'
                  : 'border-[#e5ddd2] hover:border-[#5a4d43]'
              }`}
            >
              <div
                className="flex h-12 w-full items-center justify-between px-3"
                style={{
                  backgroundColor: theme.swatch.bg,
                  color: theme.swatch.fg,
                }}
              >
                <span className="font-display text-[17px] font-semibold">Aa</span>
                <span
                  className="h-2 w-2 rounded-full"
                  style={{ backgroundColor: theme.swatch.accent }}
                />
              </div>
              <div className="flex items-center justify-between gap-2 px-3 py-2">
                <div className="min-w-0">
                  <div className="truncate text-[13px] font-medium text-[#1f1814]">{theme.name}</div>
                  {PUBLIC_THEME_LIST.length <= 3 && (
                    <div className="mt-0.5 truncate text-[12px] text-[#5a4d43]">{theme.tagline}</div>
                  )}
                </div>
                {showProBadges && theme.isPro && !isPro && (
                  <span className="shrink-0 text-[12px] font-medium text-[#1b4d3e]">Pro</span>
                )}
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
}

interface TypographyControlsProps {
  typography: TypographySettings;
  isPro: boolean;
  onUpdateTypography: (patch: Partial<TypographySettings>) => void;
}

export function TypographyControls({
  typography,
  isPro,
  onUpdateTypography,
}: TypographyControlsProps) {
  const showProControls = SITE.features.enableProTier;

  return (
    <div className="space-y-5">
      <div className="text-[14px] font-semibold text-[#1f1814]">Typography &amp; Layout</div>

      {/* Sliders */}
      <div className="space-y-3.5">
        <label className="block space-y-1.5">
          <div className="flex justify-between text-[13px]">
            <span className="text-[#5a4d43]">Font scale</span>
            <span className="tabular-nums text-[#1f1814]">{typography.fontSizeEm.toFixed(2)}em</span>
          </div>
          <input
            type="range"
            min="0.85"
            max="1.35"
            step="0.05"
            value={typography.fontSizeEm}
            onChange={(e) => onUpdateTypography({ fontSizeEm: parseFloat(e.target.value) })}
            className="fp-slider"
          />
        </label>

        <label className="block space-y-1.5">
          <div className="flex justify-between text-[13px]">
            <span className="text-[#5a4d43]">Line height</span>
            <span className="tabular-nums text-[#1f1814]">{typography.lineHeight.toFixed(2)}</span>
          </div>
          <input
            type="range"
            min="1.3"
            max="2.0"
            step="0.05"
            value={typography.lineHeight}
            onChange={(e) => onUpdateTypography({ lineHeight: parseFloat(e.target.value) })}
            className="fp-slider"
          />
        </label>

        <label className="block space-y-1.5">
          <div className="flex justify-between text-[13px]">
            <span className="text-[#5a4d43]">Page margins</span>
            <span className="tabular-nums text-[#1f1814]">{typography.marginPercent}%</span>
          </div>
          <input
            type="range"
            min="3"
            max="12"
            step="1"
            value={typography.marginPercent}
            onChange={(e) => onUpdateTypography({ marginPercent: parseInt(e.target.value, 10) })}
            className="fp-slider"
          />
        </label>
      </div>

      {/* Chapter Page Design Visual Picker */}
      <div className="space-y-2 border-t border-[#e5ddd2] pt-3.5">
        <div className="flex items-baseline justify-between">
          <span className="text-[13px] font-medium text-[#1f1814]">Chapter page design</span>
          <span className="text-[12px] text-[#5a4d43]">Preview updates live</span>
        </div>

        <div className="grid grid-cols-2 gap-2">
          {CHAPTER_DESIGN_LIST.map((design) => {
            const selected = typography.headingStyle === design.id;
            const isCircuit = design.id === 'circuit-frame';
            const isBookplate = design.id === 'bookplate-frame';
            const isLeft = design.id === 'editorial-left' || design.id === 'monograph-rule';
            return (
              <button
                key={design.id}
                type="button"
                onClick={() => onUpdateTypography({ headingStyle: design.id })}
                className={`group flex flex-col overflow-hidden rounded-[8px] border bg-[#fcfaf9] text-left transition ${
                  selected
                    ? 'border-[#1b4d3e] ring-2 ring-[#1b4d3e]/35'
                    : 'border-[#e5ddd2] hover:border-[#5a4d43]'
                }`}
              >
                <div
                  className={`flex h-16 w-full flex-col justify-center px-2.5 py-1.5 ${
                    isCircuit ? 'bg-[#262320] text-[#f3eee7]' : 'bg-[#faf7f1] text-[#1f1814]'
                  }`}
                >
                  <div
                    className={`flex h-full w-full flex-col justify-center overflow-hidden ${
                      isCircuit
                        ? 'border border-[#f3eee7]/75 px-1.5'
                        : isBookplate
                          ? 'border border-[#1f1814]/55 px-1.5 outline outline-1 outline-offset-1 outline-[#1f1814]/35'
                          : isLeft
                            ? 'items-start px-1'
                            : 'items-center px-1'
                    }`}
                  >
                    {design.topSvg && (
                      <img
                        src={svgToDataUrl(design.topSvg)}
                        alt=""
                        aria-hidden="true"
                        className={`w-full object-cover ${isCircuit ? 'h-3' : 'h-2.5'}`}
                      />
                    )}
                    <div
                      className={`w-full leading-none ${
                        isLeft ? 'text-left' : 'text-center'
                      } ${design.topSvg ? 'py-0.5' : ''}`}
                    >
                      <div
                        className={`text-[7px] uppercase tracking-[0.18em] opacity-65 ${
                          isCircuit ? 'text-[#f3eee7]' : 'text-[#5a4d43]'
                        }`}
                      >
                        Chapter 1
                      </div>
                      <div
                        className={`font-display mt-0.5 truncate text-[10px] font-semibold ${
                          isCircuit ? 'tracking-[0.1em] uppercase text-[#fdfbf7]' : ''
                        }`}
                      >
                        The Opening
                      </div>
                      {design.id === 'editorial-left' && (
                        <div className="mt-1 h-px w-full bg-[#1f1814]/45" />
                      )}
                      {design.hasDivider && (
                        <div className="mx-auto mt-1 h-px w-6 bg-current opacity-55" />
                      )}
                    </div>
                    {design.bottomSvg && (
                      <img
                        src={svgToDataUrl(design.bottomSvg)}
                        alt=""
                        aria-hidden="true"
                        className={`w-full object-cover ${isCircuit ? 'h-3' : 'h-2.5'}`}
                      />
                    )}
                  </div>
                </div>
                <div className="px-2.5 py-1.5">
                  <div className="truncate text-[12.5px] font-medium text-[#1f1814]">
                    {design.name}
                  </div>
                  <div className="truncate text-[11px] text-[#5a4d43]">{design.tagline}</div>
                </div>
              </button>
            );
          })}
        </div>

        <label className="inline-flex cursor-pointer items-center gap-2 pt-1 text-[13px] text-[#1f1814]">
          <input
            type="checkbox"
            checked={Boolean(typography.chapterPageBreak)}
            onChange={(e) => onUpdateTypography({ chapterPageBreak: e.target.checked })}
            className="h-4 w-4 accent-[#1b4d3e]"
          />
          Start chapter text on a new page
        </label>
      </div>

      {/* Layout Selectors */}
      <div className="grid grid-cols-2 gap-3 border-t border-[#e5ddd2] pt-3.5 text-[13px]">
        <label className="space-y-1">
          <span className="block text-[#5a4d43]">Paragraphs</span>
          <select
            value={typography.paragraphStyle}
            onChange={(e) =>
              onUpdateTypography({ paragraphStyle: e.target.value as ParagraphStyle })
            }
            className="w-full rounded-[6px] border border-[#e5ddd2] bg-[#fcfaf9] px-2.5 py-1.5 text-[13px] text-[#1f1814] outline-none focus:border-[#1b4d3e]"
          >
            <option value="book-indent">Book indent</option>
            <option value="block-spaced">Spaced blocks</option>
          </select>
        </label>

        <label className="space-y-1">
          <span className="block text-[#5a4d43]">Scene break</span>
          <select
            value={typography.sceneBreak}
            onChange={(e) => onUpdateTypography({ sceneBreak: e.target.value as SceneBreakStyle })}
            className="w-full rounded-[6px] border border-[#e5ddd2] bg-[#fcfaf9] px-2.5 py-1.5 text-[13px] text-[#1f1814] outline-none focus:border-[#1b4d3e]"
          >
            <option value="asterisks">* * * Asterisks</option>
            <option value="rule">Hairline rule</option>
            <option value="fleuron">❦ Fleuron</option>
          </select>
        </label>

        {showProControls && (
          <label className="col-span-2 space-y-1">
            <span className="block text-[#5a4d43]">Device tuning</span>
            <select
              value={typography.deviceProfile}
              onChange={(e) =>
                onUpdateTypography({ deviceProfile: e.target.value as DeviceProfile })
              }
              className="w-full rounded-[6px] border border-[#e5ddd2] bg-[#fcfaf9] px-2.5 py-1.5 text-[13px] text-[#1f1814] outline-none focus:border-[#1b4d3e]"
            >
              <option value="universal">Universal EPUB 3</option>
              <option value="kindle">Kindle{!isPro ? ' (Pro)' : ''}</option>
              <option value="kobo">Kobo{!isPro ? ' (Pro)' : ''}</option>
            </select>
          </label>
        )}
      </div>

      {/* Toggles */}
      <div className="flex items-center gap-5 text-[14px]">
        <label className="inline-flex cursor-pointer items-center gap-2 text-[#1f1814]">
          <input
            type="checkbox"
            checked={typography.dropCaps}
            onChange={(e) => onUpdateTypography({ dropCaps: e.target.checked })}
            className="h-4 w-4 accent-[#1b4d3e]"
          />
          Drop caps
        </label>
        <label className="inline-flex cursor-pointer items-center gap-2 text-[#1f1814]">
          <input
            type="checkbox"
            checked={typography.justifyText}
            onChange={(e) => onUpdateTypography({ justifyText: e.target.checked })}
            className="h-4 w-4 accent-[#1b4d3e]"
          />
          Justify text
        </label>
      </div>

      {/* Custom CSS (Pro tier) */}
      {showProControls && (
        <div className="border-t border-[#e5ddd2] pt-3.5">
          <div className="mb-1.5 flex items-baseline justify-between text-[13px]">
            <label htmlFor="custom-css-popover" className="text-[#5a4d43]">
              Custom CSS
            </label>
            {!isPro && <span className="text-[12px] font-medium text-[#1b4d3e]">Pro export</span>}
          </div>
          <textarea
            id="custom-css-popover"
            value={typography.customCss}
            onChange={(e) => onUpdateTypography({ customCss: e.target.value })}
            rows={3}
            placeholder="blockquote { font-size: 0.94em; }"
            className="w-full rounded-[6px] border border-[#e5ddd2] bg-[#fcfaf9] p-2.5 tabular-nums text-[13px] text-[#1f1814] outline-none focus:border-[#1b4d3e]"
          />
        </div>
      )}
    </div>
  );
}
