import { SITE } from '@/config/site';
import { CHAPTER_DESIGNS } from '@/lib/epub/chapterDesigns';
import { DEFAULT_TYPOGRAPHY, THEMES } from '@/lib/epub/themes';
import type {
  DeviceProfile,
  HeadingStyle,
  ParagraphStyle,
  SceneBreakStyle,
  ThemeId,
  TypographySettings,
} from '@/lib/epub/types';

const STORAGE_KEY = 'neatbook:reader-prefs:v1';

export interface SavedReaderPrefs {
  themeId: ThemeId;
  typography: TypographySettings;
}

const VALID_PARAGRAPH_STYLES = new Set<ParagraphStyle>(['book-indent', 'block-spaced']);
const VALID_SCENE_BREAKS = new Set<SceneBreakStyle>(['asterisks', 'rule', 'fleuron']);
const VALID_DEVICE_PROFILES = new Set<DeviceProfile>(['universal', 'kindle', 'kobo']);

function clamp(value: unknown, min: number, max: number, fallback: number): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) return fallback;
  return Math.min(max, Math.max(min, value));
}

export function loadSavedReaderPrefs(): SavedReaderPrefs | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<SavedReaderPrefs>;
    const rawThemeId = parsed.themeId as ThemeId | undefined;
    const themeDef = rawThemeId ? THEMES[rawThemeId] : undefined;
    const allowedTheme =
      themeDef && (!themeDef.isPro || SITE.features.enableProTier) ? rawThemeId! : 'classic-serif';

    const t = parsed.typography ?? ({} as Partial<TypographySettings>);
    const headingStyle =
      t.headingStyle && t.headingStyle in CHAPTER_DESIGNS
        ? (t.headingStyle as HeadingStyle)
        : DEFAULT_TYPOGRAPHY.headingStyle;

    const typography: TypographySettings = {
      fontSizeEm: clamp(t.fontSizeEm, 0.85, 1.35, DEFAULT_TYPOGRAPHY.fontSizeEm),
      lineHeight: clamp(t.lineHeight, 1.3, 2.0, DEFAULT_TYPOGRAPHY.lineHeight),
      marginPercent: Math.round(clamp(t.marginPercent, 3, 12, DEFAULT_TYPOGRAPHY.marginPercent)),
      paragraphStyle:
        t.paragraphStyle && VALID_PARAGRAPH_STYLES.has(t.paragraphStyle)
          ? t.paragraphStyle
          : DEFAULT_TYPOGRAPHY.paragraphStyle,
      headingStyle,
      chapterPageBreak:
        typeof t.chapterPageBreak === 'boolean'
          ? t.chapterPageBreak
          : Boolean(DEFAULT_TYPOGRAPHY.chapterPageBreak),
      dropCaps: typeof t.dropCaps === 'boolean' ? t.dropCaps : DEFAULT_TYPOGRAPHY.dropCaps,
      sceneBreak:
        t.sceneBreak && VALID_SCENE_BREAKS.has(t.sceneBreak)
          ? t.sceneBreak
          : DEFAULT_TYPOGRAPHY.sceneBreak,
      justifyText:
        typeof t.justifyText === 'boolean' ? t.justifyText : DEFAULT_TYPOGRAPHY.justifyText,
      deviceProfile:
        SITE.features.enableProTier &&
        t.deviceProfile &&
        VALID_DEVICE_PROFILES.has(t.deviceProfile)
          ? t.deviceProfile
          : 'universal',
      customCss:
        SITE.features.enableProTier && typeof t.customCss === 'string' ? t.customCss : '',
    };

    return { themeId: allowedTheme, typography };
  } catch {
    return null;
  }
}

export function saveReaderPrefs(prefs: SavedReaderPrefs): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(prefs));
  } catch {
    // Ignore storage quota or private-mode restrictions
  }
}
