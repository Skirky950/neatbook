import { SITE } from '@/config/site';
import { PUBLIC_THEME_LIST } from '@/lib/epub/themes';
import type {
  DeviceProfile,
  HeadingStyle,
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
              className={`group flex flex-col overflow-hidden rounded-[8px] border bg-[#f6f1e7] text-left transition ${
                selected
                  ? 'border-[#1b4d3e] ring-2 ring-[#1b4d3e]/35'
                  : 'border-[#d9cebe] hover:border-[#5a4d43]'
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

      {/* Layout Selectors */}
      <div className="grid grid-cols-2 gap-3 text-[13px]">
        <label className="space-y-1">
          <span className="block text-[#5a4d43]">Paragraphs</span>
          <select
            value={typography.paragraphStyle}
            onChange={(e) =>
              onUpdateTypography({ paragraphStyle: e.target.value as ParagraphStyle })
            }
            className="w-full rounded-[6px] border border-[#d9cebe] bg-[#f6f1e7] px-2.5 py-1.5 text-[13px] text-[#1f1814] outline-none focus:border-[#1b4d3e]"
          >
            <option value="book-indent">Book indent</option>
            <option value="block-spaced">Spaced blocks</option>
          </select>
        </label>

        <label className="space-y-1">
          <span className="block text-[#5a4d43]">Chapter heading</span>
          <select
            value={typography.headingStyle}
            onChange={(e) => onUpdateTypography({ headingStyle: e.target.value as HeadingStyle })}
            className="w-full rounded-[6px] border border-[#d9cebe] bg-[#f6f1e7] px-2.5 py-1.5 text-[13px] text-[#1f1814] outline-none focus:border-[#1b4d3e]"
          >
            <option value="classic-centered">Centered</option>
            <option value="editorial-left">Editorial rule</option>
            <option value="numbered-minimal">Minimal left</option>
          </select>
        </label>

        <label className={`space-y-1 ${!showProControls ? 'col-span-2' : ''}`}>
          <span className="block text-[#5a4d43]">Scene break</span>
          <select
            value={typography.sceneBreak}
            onChange={(e) => onUpdateTypography({ sceneBreak: e.target.value as SceneBreakStyle })}
            className="w-full rounded-[6px] border border-[#d9cebe] bg-[#f6f1e7] px-2.5 py-1.5 text-[13px] text-[#1f1814] outline-none focus:border-[#1b4d3e]"
          >
            <option value="asterisks">* * * Asterisks</option>
            <option value="rule">Hairline rule</option>
            <option value="fleuron">❦ Fleuron</option>
          </select>
        </label>

        {showProControls && (
          <label className="space-y-1">
            <span className="block text-[#5a4d43]">Device tuning</span>
            <select
              value={typography.deviceProfile}
              onChange={(e) =>
                onUpdateTypography({ deviceProfile: e.target.value as DeviceProfile })
              }
              className="w-full rounded-[6px] border border-[#d9cebe] bg-[#f6f1e7] px-2.5 py-1.5 text-[13px] text-[#1f1814] outline-none focus:border-[#1b4d3e]"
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
        <div className="border-t border-[#d9cebe] pt-3.5">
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
            className="w-full rounded-[6px] border border-[#d9cebe] bg-[#f6f1e7] p-2.5 tabular-nums text-[13px] text-[#1f1814] outline-none focus:border-[#1b4d3e]"
          />
        </div>
      )}
    </div>
  );
}
