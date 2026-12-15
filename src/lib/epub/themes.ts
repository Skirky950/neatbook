import { SITE } from '@/config/site';
import type { ThemeDefinition, ThemeId, TypographySettings } from './types';

export const DEFAULT_TYPOGRAPHY: TypographySettings = {
  fontSizeEm: 1.05,
  lineHeight: 1.65,
  marginPercent: 6,
  paragraphStyle: 'book-indent',
  headingStyle: 'classic-centered',
  dropCaps: true,
  sceneBreak: 'asterisks',
  justifyText: true,
  deviceProfile: 'universal',
  customCss: '',
};

export const THEMES: Record<ThemeId, ThemeDefinition> = {
  'classic-serif': {
    id: 'classic-serif',
    name: 'Classic Serif Book',
    tagline: 'Timeless literary typesetting with warm ink and balanced rhythm.',
    isPro: false,
    swatch: { bg: '#FAF7F0', fg: '#1D1B18', accent: '#8B3E23', border: '#E4DACB' },
    fontFamily: '"Iowan Old Style", "Palatino Linotype", "Book Antiqua", Georgia, serif',
    headingFontFamily: '"Iowan Old Style", "Palatino Linotype", Georgia, serif',
    previewMode: 'light',
    baseCss: `
body {
  color: #1d1b18;
  background-color: #faf7f0;
}
h1, h2, h3 {
  color: #161412;
  letter-spacing: 0.01em;
}
blockquote {
  border-left: 3px solid #c9b99e;
  color: #464038;
  font-style: italic;
}
a { color: #8b3e23; text-decoration: underline; }
code, pre { background-color: #f0e9dc; color: #2b2620; }
`,
  },
  'modern-sans': {
    id: 'modern-sans',
    name: 'Modern Sans Editorial',
    tagline: 'Clean humanist sans-serif built for essays, newsletters, and non-fiction.',
    isPro: false,
    swatch: { bg: '#FFFFFF', fg: '#181A1F', accent: '#2563EB', border: '#E5E7EB' },
    fontFamily: '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif',
    headingFontFamily: '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif',
    previewMode: 'light',
    baseCss: `
body {
  color: #181a1f;
  background-color: #ffffff;
}
h1, h2, h3 {
  color: #0f1115;
  font-weight: 700;
  letter-spacing: -0.02em;
}
blockquote {
  border-left: 3px solid #2563eb;
  color: #374151;
  background-color: #f8fafc;
  padding: 0.75em 1em;
}
a { color: #2563eb; text-decoration: underline; }
code, pre { background-color: #f3f4f6; color: #111827; }
`,
  },
  'eink-crisp': {
    id: 'eink-crisp',
    name: 'High-Contrast E-Ink',
    tagline: 'Engineered for Kindle, Kobo, and Boox displays — pure black ink, zero gray wash.',
    isPro: false,
    swatch: { bg: '#FFFFFF', fg: '#000000', accent: '#000000', border: '#D4D4D4' },
    fontFamily: 'Georgia, "Bookerly", "Charis SIL", serif',
    headingFontFamily: 'Georgia, "Bookerly", serif',
    previewMode: 'eink',
    baseCss: `
body {
  color: #000000;
  background-color: transparent;
}
h1, h2, h3 {
  color: #000000;
  font-weight: 700;
}
blockquote {
  border-left: 2px solid #000000;
  color: #000000;
  font-style: italic;
}
a { color: #000000; text-decoration: underline; }
code, pre { border: 1px solid #000000; background-color: transparent; color: #000000; }
`,
  },
  'kanagawa-dark': {
    id: 'kanagawa-dark',
    name: 'Kanagawa Night',
    tagline: 'Low-glare sumi-ink dark palette crafted for OLED tablets and late-night reading.',
    isPro: true,
    swatch: { bg: '#1F1F28', fg: '#DCD7BA', accent: '#7E9CD8', border: '#363646' },
    fontFamily: '"Iowan Old Style", Georgia, serif',
    headingFontFamily: '"Iowan Old Style", Georgia, serif',
    previewMode: 'dark',
    baseCss: `
body {
  color: #dcd7ba;
  background-color: #1f1f28;
}
h1, h2, h3 {
  color: #e6c384;
  letter-spacing: 0.02em;
}
blockquote {
  border-left: 3px solid #957fb8;
  color: #c8c093;
  background-color: #2a2a37;
  padding: 0.7em 1em;
}
a { color: #7e9cd8; text-decoration: underline; }
code, pre { background-color: #16161d; color: #98bb6c; border: 1px solid #363646; }
hr.scene-break { color: #7e9cd8; border-color: #54546d; }
`,
  },
  'sepia-literary': {
    id: 'sepia-literary',
    name: 'Sepia Literary Press',
    tagline: 'Warm archival parchment and terracotta ornaments reminiscent of fine trade paperbacks.',
    isPro: true,
    swatch: { bg: '#F4ECDC', fg: '#2C231A', accent: '#9B4222', border: '#DFD2B9' },
    fontFamily: '"Palatino Linotype", "Book Antiqua", Palatino, Georgia, serif',
    headingFontFamily: '"Palatino Linotype", Georgia, serif',
    previewMode: 'sepia',
    baseCss: `
body {
  color: #2c231a;
  background-color: #f4ecdc;
}
h1, h2, h3 {
  color: #5b2512;
  font-weight: 600;
}
blockquote {
  border-left: 3px solid #9b4222;
  color: #4f3f30;
  font-style: italic;
}
a { color: #9b4222; text-decoration: underline; }
code, pre { background-color: #eadfc8; color: #2c231a; }
hr.scene-break { color: #9b4222; border-color: #cbb896; }
`,
  },
  'technical-code': {
    id: 'technical-code',
    name: 'Technical & Code Manual',
    tagline: 'Crisp sans body paired with structured code blocks, callouts, and readable tables.',
    isPro: true,
    swatch: { bg: '#F8FAFC', fg: '#0F172A', accent: '#0D9488', border: '#CBD5E1' },
    fontFamily: '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif',
    headingFontFamily: '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif',
    previewMode: 'light',
    baseCss: `
body {
  color: #0f172a;
  background-color: #f8fafc;
}
h1, h2, h3 {
  color: #0f172a;
  font-weight: 700;
}
h2 {
  border-bottom: 1px solid #cbd5e1;
  padding-bottom: 0.25em;
}
blockquote {
  border-left: 4px solid #0d9488;
  background-color: #f0fdfa;
  color: #134e4a;
  padding: 0.75em 1em;
}
a { color: #0f766e; text-decoration: underline; }
code, pre {
  background-color: #1e293b;
  color: #e2e8f0;
  border-radius: 4px;
}
p code, li code {
  background-color: #e2e8f0;
  color: #0f172a;
  padding: 0.12em 0.35em;
}
`,
  },
};

export const THEME_LIST: ThemeDefinition[] = Object.values(THEMES);

/**
 * Themes currently exposed in the public UI (hides parked Pro themes while enableProTier is false).
 */
export const PUBLIC_THEME_LIST: ThemeDefinition[] = SITE.features.enableProTier
  ? THEME_LIST
  : THEME_LIST.filter((t) => !t.isPro);

/**
 * Generates the final EPUB stylesheet (or preview-scoped stylesheet) from theme + typography settings.
 */
export function generateThemeCss(
  themeId: ThemeId,
  typography: TypographySettings,
  options?: { scopeSelector?: string }
): string {
  const theme = THEMES[themeId] ?? THEMES['classic-serif'];
  const scope = options?.scopeSelector ? `${options.scopeSelector} ` : '';

  const paragraphRules =
    typography.paragraphStyle === 'book-indent'
      ? `
p {
  margin: 0;
  text-indent: 1.5em;
}
h1 + p, h2 + p, h3 + p, hr + p, blockquote + p, .chapter-header + p, .chapter-header + div > p:first-child {
  text-indent: 0;
}`
      : `
p {
  margin: 0 0 0.95em 0;
  text-indent: 0;
}`;

  const headingRules =
    typography.headingStyle === 'classic-centered'
      ? `
.chapter-header {
  text-align: center;
  margin: 1.8em 0 1.6em 0;
}
.chapter-label {
  font-size: 0.72em;
  text-transform: uppercase;
  letter-spacing: 0.18em;
  opacity: 0.65;
  margin-bottom: 0.45em;
  display: block;
}
h1.chapter-title {
  font-size: 1.8em;
  line-height: 1.2;
  margin: 0;
}`
      : typography.headingStyle === 'editorial-left'
        ? `
.chapter-header {
  text-align: left;
  margin: 1.4em 0 1.5em 0;
  padding-bottom: 0.7em;
  border-bottom: 1px solid currentColor;
}
.chapter-label {
  font-size: 0.74em;
  text-transform: uppercase;
  letter-spacing: 0.14em;
  opacity: 0.65;
  margin-bottom: 0.35em;
  display: block;
}
h1.chapter-title {
  font-size: 1.85em;
  line-height: 1.15;
  margin: 0;
}`
        : `
.chapter-header {
  text-align: left;
  margin: 1.5em 0 1.4em 0;
}
.chapter-label {
  font-size: 0.9em;
  font-weight: 700;
  opacity: 0.55;
  margin-bottom: 0.25em;
  display: block;
}
h1.chapter-title {
  font-size: 1.65em;
  line-height: 1.25;
  margin: 0;
}`;

  const dropCapRules = typography.dropCaps
    ? `
.chapter-header + p::first-letter,
.chapter-header + div > p:first-child::first-letter {
  float: left;
  font-size: 3.1em;
  line-height: 0.86;
  padding-right: 0.12em;
  padding-top: 0.06em;
  font-weight: 700;
}`
    : '';

  const sceneBreakRules =
    typography.sceneBreak === 'rule'
      ? `
hr.scene-break {
  border: 0;
  border-top: 1px solid currentColor;
  opacity: 0.35;
  width: 36%;
  margin: 1.8em auto;
}`
      : typography.sceneBreak === 'fleuron'
        ? `
hr.scene-break {
  border: 0;
  text-align: center;
  margin: 1.8em 0;
  height: auto;
  overflow: visible;
}
hr.scene-break::after {
  content: "❦";
  font-size: 1.15em;
  opacity: 0.7;
}`
        : `
hr.scene-break {
  border: 0;
  text-align: center;
  margin: 1.8em 0;
  height: auto;
  overflow: visible;
}
hr.scene-break::after {
  content: "*   *   *";
  letter-spacing: 0.35em;
  font-size: 0.95em;
  opacity: 0.65;
}`;

  const deviceRules =
    typography.deviceProfile === 'kindle'
      ? `
/* Kindle-safe reflow adjustments */
body {
  -webkit-hyphens: auto;
  hyphens: auto;
}
p {
  orphans: 2;
  widows: 2;
}`
      : typography.deviceProfile === 'kobo'
        ? `
/* Kobo KePub / EPUB rendering hints */
body {
  text-rendering: optimizeLegibility;
}
p {
  orphans: 2;
  widows: 2;
}`
        : `
p {
  orphans: 2;
  widows: 2;
}`;

  const rawCss = `/* Generated by Neatbook — Theme: ${theme.name} */
@charset "UTF-8";

body {
  font-family: ${theme.fontFamily};
  font-size: ${typography.fontSizeEm}em;
  line-height: ${typography.lineHeight};
  margin: 0;
  padding: ${typography.marginPercent}%;
  text-align: ${typography.justifyText ? 'justify' : 'left'};
}

h1, h2, h3, h4, h5, h6 {
  font-family: ${theme.headingFontFamily};
  page-break-after: avoid;
  break-after: avoid;
}

h2 { font-size: 1.35em; margin: 1.6em 0 0.6em 0; line-height: 1.25; }
h3 { font-size: 1.15em; margin: 1.3em 0 0.5em 0; line-height: 1.3; }

${paragraphRules}
${headingRules}
${dropCapRules}
${sceneBreakRules}

blockquote {
  margin: 1.2em 1.2em;
  padding-left: 1em;
}

ul {
  margin: 0.8em 0 1em 1.5em;
  padding: 0;
  list-style: disc;
}

ol {
  margin: 0.8em 0 1em 1.5em;
  padding: 0;
  list-style: decimal;
}

li {
  margin-bottom: 0.35em;
}

pre {
  font-family: "JetBrains Mono", "Fira Code", Menlo, Consolas, monospace;
  font-size: 0.84em;
  line-height: 1.5;
  padding: 0.85em 1em;
  overflow-x: auto;
  white-space: pre-wrap;
  word-break: break-word;
  margin: 1.1em 0;
}

code {
  font-family: "JetBrains Mono", "Fira Code", Menlo, Consolas, monospace;
  font-size: 0.88em;
}

img {
  max-width: 100%;
  height: auto;
  display: block;
  margin: 1.2em auto;
}

figure {
  margin: 1.2em 0;
  text-align: center;
}

figcaption {
  font-size: 0.85em;
  opacity: 0.75;
  margin-top: 0.4em;
}

table {
  width: 100%;
  border-collapse: collapse;
  margin: 1.2em 0;
  font-size: 0.9em;
}

th, td {
  border: 1px solid currentColor;
  padding: 0.45em 0.6em;
  text-align: left;
}

${theme.baseCss}
${deviceRules}
${typography.customCss.trim() ? `\n/* Custom CSS */\n${typography.customCss.trim()}\n` : ''}
`;

  if (!scope) {
    return rawCss;
  }

  // Scope CSS rules cleanly for live preview isolation inside a container selector
  // Strip @charset and /* ... */ comments first so leading comments never break selector matching!
  return rawCss
    .replace(/@charset[^;]+;/g, '')
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/(^|\})\s*([^{}@]+)\{/g, (_match, prefix: string, selectors: string) => {
      const scopedSelectors = selectors
        .split(',')
        .map((sel) => {
          const trimmed = sel.trim();
          if (!trimmed) return '';
          if (trimmed === 'body') return options!.scopeSelector!;
          if (trimmed.startsWith('body ')) {
            return `${options!.scopeSelector!} ${trimmed.slice(5)}`;
          }
          return `${scope}${trimmed}`;
        })
        .filter(Boolean)
        .join(', ');
      return `${prefix}\n${scopedSelectors} {`;
    });
}
