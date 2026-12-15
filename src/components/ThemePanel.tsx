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
        <span className="text-xs font-semibold text-[#333333]">Reading Theme</span>
        <span className="text-[11px] text-[#5e5e5e]">Updates preview live</span>
      </div>

      <div className={`grid gap-2.5 ${PUBLIC_THEME_LIST.length <= 3 ? 'grid-cols-1' : 'grid-cols-2'}`}>
        {PUBLIC_THEME_LIST.map((theme) => {
          const selected = theme.id === themeId;
          return (
            <button
              key={theme.id}
              type="button"
              onClick={() => onSelectTheme(theme.id)}
              className={`group flex flex-col overflow-hidden rounded-lg bg-[#fcfaf9] text-left transition ${
                selected ? 'ring-2 ring-[#48e5c2]' : 'hover:bg-[#f3d3bd]/25'
              }`}
            >
              <div
                className="flex h-12 w-full items-center justify-between px-3"
                style={{
                  backgroundColor: theme.swatch.bg,
                  color: theme.swatch.fg,
                }}
              >
                <span
                  className="text-sm font-semibold"
                  style={{ fontFamily: theme.fontFamily }}
                >
                  Aa
                </span>
                <span
                  className="h-2 w-2 rounded-full"
                  style={{ backgroundColor: theme.swatch.accent }}
                />
              </div>
              <div className="flex items-center justify-between gap-2 px-3 py-2">
                <div className="min-w-0">
                  <div className="truncate text-xs font-medium text-[#333333]">{theme.name}</div>
                  {PUBLIC_THEME_LIST.length <= 3 && (
                    <div className="mt-0.5 truncate text-[11px] text-[#5e5e5e]">{theme.tagline}</div>
                  )}
                </div>
                {showProBadges && theme.isPro && !isPro && (
                  <span className="shrink-0 text-[10px] font-medium text-[#138a72]">Pro</span>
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
      <div className="text-xs font-semibold text-[#333333]">Typography &amp; Layout</div>

      {/* Sliders */}
      <div className="space-y-3.5">
        <label className="block space-y-1.5">
          <div className="flex justify-between text-xs">
            <span className="text-[#5e5e5e]">Font scale</span>
            <span className="tabular-nums text-[#333333]">{typography.fontSizeEm.toFixed(2)}em</span>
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
          <div className="flex justify-between text-xs">
            <span className="text-[#5e5e5e]">Line height</span>
            <span className="tabular-nums text-[#333333]">{typography.lineHeight.toFixed(2)}</span>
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
          <div className="flex justify-between text-xs">
            <span className="text-[#5e5e5e]">Page margins</span>
            <span className="tabular-nums text-[#333333]">{typography.marginPercent}%</span>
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
      <div className="grid grid-cols-2 gap-3 text-xs">
        <label className="space-y-1">
          <span className="block text-[#5e5e5e]">Paragraphs</span>
          <select
            value={typography.paragraphStyle}
            onChange={(e) =>
              onUpdateTypography({ paragraphStyle: e.target.value as ParagraphStyle })
            }
            className="w-full rounded-md bg-[#fcfaf9] px-2.5 py-1.5 text-xs text-[#333333] outline-none ring-1 ring-[#333333]/10 focus:ring-2 focus:ring-[#48e5c2]"
          >
            <option value="book-indent">Book indent</option>
            <option value="block-spaced">Spaced blocks</option>
          </select>
        </label>

        <label className="space-y-1">
          <span className="block text-[#5e5e5e]">Chapter heading</span>
          <select
            value={typography.headingStyle}
            onChange={(e) => onUpdateTypography({ headingStyle: e.target.value as HeadingStyle })}
            className="w-full rounded-md bg-[#fcfaf9] px-2.5 py-1.5 text-xs text-[#333333] outline-none ring-1 ring-[#333333]/10 focus:ring-2 focus:ring-[#48e5c2]"
          >
            <option value="classic-centered">Centered</option>
            <option value="editorial-left">Editorial rule</option>
            <option value="numbered-minimal">Minimal left</option>
          </select>
        </label>

        <label className={`space-y-1 ${!showProControls ? 'col-span-2' : ''}`}>
          <span className="block text-[#5e5e5e]">Scene break</span>
          <select
            value={typography.sceneBreak}
            onChange={(e) => onUpdateTypography({ sceneBreak: e.target.value as SceneBreakStyle })}
            className="w-full rounded-md bg-[#fcfaf9] px-2.5 py-1.5 text-xs text-[#333333] outline-none ring-1 ring-[#333333]/10 focus:ring-2 focus:ring-[#48e5c2]"
          >
            <option value="asterisks">* * * Asterisks</option>
            <option value="rule">Hairline rule</option>
            <option value="fleuron">❦ Fleuron</option>
          </select>
        </label>

        {showProControls && (
          <label className="space-y-1">
            <span className="block text-[#5e5e5e]">Device tuning</span>
            <select
              value={typography.deviceProfile}
              onChange={(e) =>
                onUpdateTypography({ deviceProfile: e.target.value as DeviceProfile })
              }
              className="w-full rounded-md bg-[#fcfaf9] px-2.5 py-1.5 text-xs text-[#333333] outline-none ring-1 ring-[#333333]/10 focus:ring-2 focus:ring-[#48e5c2]"
            >
              <option value="universal">Universal EPUB 3</option>
              <option value="kindle">Kindle{!isPro ? ' (Pro)' : ''}</option>
              <option value="kobo">Kobo{!isPro ? ' (Pro)' : ''}</option>
            </select>
          </label>
        )}
      </div>

      {/* Toggles */}
      <div className="flex items-center gap-5 text-xs">
        <label className="inline-flex cursor-pointer items-center gap-2 text-[#333333]">
          <input
            type="checkbox"
            checked={typography.dropCaps}
            onChange={(e) => onUpdateTypography({ dropCaps: e.target.checked })}
            className="h-3.5 w-3.5 accent-[#333333]"
          />
          Drop caps
        </label>
        <label className="inline-flex cursor-pointer items-center gap-2 text-[#333333]">
          <input
            type="checkbox"
            checked={typography.justifyText}
            onChange={(e) => onUpdateTypography({ justifyText: e.target.checked })}
            className="h-3.5 w-3.5 accent-[#333333]"
          />
          Justify text
        </label>
      </div>

      {/* Custom CSS (Parked for Pro tier) */}
      {showProControls && (
        <div className="border-t border-[#333333]/8 pt-3.5">
          <div className="mb-1.5 flex items-baseline justify-between text-xs">
            <label htmlFor="custom-css-popover" className="text-[#5e5e5e]">
              Custom CSS
            </label>
            {!isPro && <span className="text-[10px] font-medium text-[#138a72]">Pro export</span>}
          </div>
          <textarea
            id="custom-css-popover"
            value={typography.customCss}
            onChange={(e) => onUpdateTypography({ customCss: e.target.value })}
            rows={3}
            placeholder="blockquote { font-size: 0.94em; }"
            className="w-full rounded-md bg-[#fcfaf9] p-2.5 font-mono text-[11px] text-[#333333] outline-none ring-1 ring-[#333333]/10 focus:ring-2 focus:ring-[#48e5c2]"
          />
        </div>
      )}
    </div>
  );
}
