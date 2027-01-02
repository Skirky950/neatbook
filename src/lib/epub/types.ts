export type ThemeId =
  | 'classic-serif'
  | 'modern-sans'
  | 'eink-crisp'
  | 'kanagawa-dark'
  | 'sepia-literary'
  | 'technical-code';

export type ParagraphStyle = 'book-indent' | 'block-spaced';
export type HeadingStyle =
  | 'classic-centered'
  | 'editorial-left'
  | 'numbered-minimal'
  | 'circuit-frame'
  | 'bookplate-frame'
  | 'celestial-line'
  | 'monograph-rule';
export type SceneBreakStyle = 'asterisks' | 'rule' | 'fleuron';
export type DeviceProfile = 'universal' | 'kindle' | 'kobo';
export type ContentFormat = 'markdown' | 'html' | 'text';

export interface TypographySettings {
  fontSizeEm: number;
  lineHeight: number;
  marginPercent: number;
  paragraphStyle: ParagraphStyle;
  headingStyle: HeadingStyle;
  chapterPageBreak?: boolean;
  dropCaps: boolean;
  sceneBreak: SceneBreakStyle;
  justifyText: boolean;
  deviceProfile: DeviceProfile;
  customCss: string;
}

export interface CoverImage {
  filename: string;
  mimeType: string;
  dataUrl: string;
}

export interface BookMetadata {
  title: string;
  author: string;
  language: string;
  description: string;
  publisher: string;
  identifier: string;
  coverImage?: CoverImage;
}

export interface Chapter {
  id: string;
  title: string;
  rawContent: string;
  contentFormat: ContentFormat;
  xhtmlBody: string;
  wordCount: number;
}

export interface BookProject {
  metadata: BookMetadata;
  chapters: Chapter[];
  themeId: ThemeId;
  typography: TypographySettings;
}

export interface ThemeDefinition {
  id: ThemeId;
  name: string;
  tagline: string;
  isPro: boolean;
  swatch: {
    bg: string;
    fg: string;
    accent: string;
    border: string;
  };
  fontFamily: string;
  headingFontFamily: string;
  previewMode: 'light' | 'sepia' | 'dark' | 'eink';
  baseCss: string;
}

export interface PreflightCheck {
  id: string;
  label: string;
  status: 'pass' | 'warn' | 'fail';
  detail: string;
}

export interface PreflightReport {
  totalWords: number;
  estimatedMinutes: number;
  chapterCount: number;
  hasCover: boolean;
  checks: PreflightCheck[];
}

export interface CleanupStats {
  inlineStylesRemoved: number;
  lineBreaksCleaned: number;
  quotesRepaired: number;
}

export interface ImportResult {
  metadata?: Partial<BookMetadata>;
  chapters: Chapter[];
  sourceLabel: string;
  warnings: string[];
  cleanupStats?: CleanupStats;
}
