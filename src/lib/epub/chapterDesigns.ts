import type { HeadingStyle } from './types';

export interface ChapterDesignDefinition {
  id: HeadingStyle;
  name: string;
  tagline: string;
  hasFrame: boolean;
  hasDivider: boolean;
  topSvg?: string;
  bottomSvg?: string;
}

/**
 * Adaptive mid-tone neutral stroke (#8b857c) on a transparent canvas renders cleanly
 * across white e-ink, warm sepia, and dark mode on Kindle, Kobo, Apple Books, and Calibre.
 */
const CIRCUIT_TOP_SVG = `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 600 120" width="600" height="120" fill="none">
  <g stroke="#8b857c" stroke-opacity="0.46" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round">
    <path d="M24 0V46L38 60V82"/>
    <path d="M52 0V28L66 42"/>
    <path d="M84 0V66L98 80V102"/>
    <path d="M116 0V36"/>
    <path d="M148 0V52L134 66V88"/>
    <path d="M180 0V24L196 40V64"/>
    <path d="M218 0V74"/>
    <path d="M250 0V34L236 48V68"/>
    <path d="M284 0V48L296 60"/>
    <path d="M316 0V42L304 54V76"/>
    <path d="M350 0V30L364 44V66"/>
    <path d="M386 0V70"/>
    <path d="M418 0V26L404 40V58"/>
    <path d="M452 0V50L466 64V90"/>
    <path d="M484 0V36"/>
    <path d="M516 0V64L502 78V100"/>
    <path d="M548 0V28L534 42"/>
    <path d="M576 0V46L562 60V84"/>
  </g>
  <g fill="#8b857c" fill-opacity="0.42">
    <circle cx="38" cy="86" r="3.5"/>
    <circle cx="116" cy="40" r="3.2"/>
    <circle cx="196" cy="68" r="3.5"/>
    <circle cx="296" cy="63" r="3.2"/>
    <circle cx="386" cy="74" r="3.5"/>
    <circle cx="484" cy="40" r="3.2"/>
    <circle cx="562" cy="88" r="3.5"/>
  </g>
  <g stroke="#8b857c" stroke-opacity="0.52" stroke-width="1.5" fill="none">
    <circle cx="69" cy="45" r="3.5"/>
    <circle cx="98" cy="106" r="3.8"/>
    <circle cx="134" cy="92" r="3.5"/>
    <circle cx="218" cy="78" r="3.8"/>
    <circle cx="236" cy="72" r="3.3"/>
    <circle cx="304" cy="80" r="3.5"/>
    <circle cx="364" cy="70" r="3.5"/>
    <circle cx="404" cy="62" r="3.3"/>
    <circle cx="466" cy="94" r="3.8"/>
    <circle cx="502" cy="104" r="3.8"/>
    <circle cx="531" cy="45" r="3.5"/>
  </g>
</svg>`;

const CIRCUIT_BOTTOM_SVG = `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 600 136" width="600" height="136" fill="none">
  <g stroke="#8b857c" stroke-opacity="0.46" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round">
    <path d="M28 136V82L44 66V38"/>
    <path d="M58 136V96L74 80"/>
    <path d="M90 136V58L106 42V20"/>
    <path d="M124 136V92"/>
    <path d="M156 136V76L142 62V40"/>
    <path d="M192 136V102L208 86V56"/>
    <path d="M228 136V48"/>
    <path d="M262 136V88L248 74V52"/>
    <path d="M294 136V66L308 52V28"/>
    <path d="M332 136V94L320 82"/>
    <path d="M362 136V62L376 48V24"/>
    <path d="M398 136V84"/>
    <path d="M430 136V100L416 86V60"/>
    <path d="M462 136V72L478 56V32"/>
    <path d="M494 136V92"/>
    <path d="M524 136V56L510 42V18"/>
    <path d="M554 136V96L540 82"/>
    <path d="M578 136V80L564 66V44"/>
  </g>
  <g fill="#8b857c" fill-opacity="0.42">
    <circle cx="44" cy="34" r="3.6"/>
    <circle cx="124" cy="88" r="3.2"/>
    <circle cx="208" cy="52" r="3.6"/>
    <circle cx="308" cy="24" r="3.8"/>
    <circle cx="398" cy="80" r="3.4"/>
    <circle cx="494" cy="88" r="3.2"/>
    <circle cx="564" cy="40" r="3.6"/>
  </g>
  <g stroke="#8b857c" stroke-opacity="0.52" stroke-width="1.5" fill="none">
    <circle cx="77" cy="77" r="3.4"/>
    <circle cx="106" cy="16" r="3.8"/>
    <circle cx="142" cy="36" r="3.5"/>
    <circle cx="228" cy="44" r="3.8"/>
    <circle cx="248" cy="48" r="3.4"/>
    <circle cx="317" cy="79" r="3.4"/>
    <circle cx="376" cy="20" r="3.8"/>
    <circle cx="416" cy="56" r="3.5"/>
    <circle cx="478" cy="28" r="3.8"/>
    <circle cx="510" cy="14" r="3.8"/>
    <circle cx="537" cy="79" r="3.4"/>
  </g>
</svg>`;

const BOOKPLATE_TOP_SVG = `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 600 64" width="600" height="64" fill="none">
  <g stroke="#8b857c" stroke-opacity="0.58" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round">
    <path d="M24 22H256M344 22H576"/>
    <path d="M24 22V44M576 22V44"/>
    <path d="M36 30H120M480 30H564"/>
    <path d="M276 22L300 10L324 22L300 34Z"/>
    <path d="M289 22L300 16L311 22L300 28Z"/>
  </g>
  <circle cx="300" cy="22" r="2.2" fill="#8b857c" fill-opacity="0.62"/>
  <circle cx="264" cy="22" r="2" fill="#8b857c" fill-opacity="0.52"/>
  <circle cx="336" cy="22" r="2" fill="#8b857c" fill-opacity="0.52"/>
</svg>`;

const BOOKPLATE_BOTTOM_SVG = `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 600 64" width="600" height="64" fill="none">
  <g stroke="#8b857c" stroke-opacity="0.58" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round">
    <path d="M24 42H256M344 42H576"/>
    <path d="M24 42V20M576 42V20"/>
    <path d="M36 34H120M480 34H564"/>
    <path d="M276 42L300 30L324 42L300 54Z"/>
    <path d="M289 42L300 36L311 42L300 48Z"/>
  </g>
  <circle cx="300" cy="42" r="2.2" fill="#8b857c" fill-opacity="0.62"/>
  <circle cx="264" cy="42" r="2" fill="#8b857c" fill-opacity="0.52"/>
  <circle cx="336" cy="42" r="2" fill="#8b857c" fill-opacity="0.52"/>
</svg>`;

const CELESTIAL_TOP_SVG = `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 600 72" width="600" height="72" fill="none">
  <g stroke="#8b857c" stroke-opacity="0.5" stroke-width="1.3" stroke-linecap="round">
    <path d="M70 36H264M336 36H530"/>
    <circle cx="300" cy="36" r="14"/>
    <path d="M300 12V60M276 36H324"/>
    <path d="M289 25L311 47M311 25L289 47"/>
    <path d="M188 36L194 30L200 36L194 42Z"/>
    <path d="M400 36L406 30L412 36L406 42Z"/>
  </g>
  <g fill="#8b857c" fill-opacity="0.58">
    <circle cx="300" cy="36" r="3"/>
    <circle cx="132" cy="36" r="2"/>
    <circle cx="468" cy="36" r="2"/>
    <circle cx="242" cy="22" r="1.6"/>
    <circle cx="358" cy="22" r="1.6"/>
  </g>
</svg>`;

const CELESTIAL_BOTTOM_SVG = `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 600 56" width="600" height="56" fill="none">
  <g stroke="#8b857c" stroke-opacity="0.48" stroke-width="1.3" stroke-linecap="round">
    <path d="M140 28H278M322 28H460"/>
    <path d="M290 28L300 18L310 28L300 38Z"/>
  </g>
  <g fill="#8b857c" fill-opacity="0.55">
    <circle cx="300" cy="28" r="2.2"/>
    <circle cx="220" cy="28" r="1.8"/>
    <circle cx="380" cy="28" r="1.8"/>
  </g>
</svg>`;

const MONOGRAPH_TOP_SVG = `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 600 32" width="600" height="32" fill="none">
  <line x1="20" y1="10" x2="580" y2="10" stroke="#8b857c" stroke-opacity="0.65" stroke-width="2.5"/>
  <line x1="20" y1="17" x2="580" y2="17" stroke="#8b857c" stroke-opacity="0.42" stroke-width="1"/>
</svg>`;

const MONOGRAPH_BOTTOM_SVG = `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 600 32" width="600" height="32" fill="none">
  <line x1="20" y1="15" x2="580" y2="15" stroke="#8b857c" stroke-opacity="0.42" stroke-width="1"/>
  <line x1="20" y1="22" x2="580" y2="22" stroke="#8b857c" stroke-opacity="0.65" stroke-width="2.5"/>
</svg>`;

export const CHAPTER_DESIGNS: Record<HeadingStyle, ChapterDesignDefinition> = {
  'classic-centered': {
    id: 'classic-centered',
    name: 'Classic',
    tagline: 'Centered title',
    hasFrame: false,
    hasDivider: false,
  },
  'editorial-left': {
    id: 'editorial-left',
    name: 'Editorial',
    tagline: 'Left with rule',
    hasFrame: false,
    hasDivider: false,
  },
  'numbered-minimal': {
    id: 'numbered-minimal',
    name: 'Minimal',
    tagline: 'Quiet left',
    hasFrame: false,
    hasDivider: false,
  },
  'circuit-frame': {
    id: 'circuit-frame',
    name: 'Circuit Frame',
    tagline: 'Framed sci-fi traces',
    hasFrame: true,
    hasDivider: true,
    topSvg: CIRCUIT_TOP_SVG,
    bottomSvg: CIRCUIT_BOTTOM_SVG,
  },
  'bookplate-frame': {
    id: 'bookplate-frame',
    name: 'Bookplate',
    tagline: 'Double print border',
    hasFrame: true,
    hasDivider: true,
    topSvg: BOOKPLATE_TOP_SVG,
    bottomSvg: BOOKPLATE_BOTTOM_SVG,
  },
  'celestial-line': {
    id: 'celestial-line',
    name: 'Celestial',
    tagline: 'Starline ornament',
    hasFrame: false,
    hasDivider: false,
    topSvg: CELESTIAL_TOP_SVG,
    bottomSvg: CELESTIAL_BOTTOM_SVG,
  },
  'monograph-rule': {
    id: 'monograph-rule',
    name: 'Monograph',
    tagline: 'Double print bars',
    hasFrame: false,
    hasDivider: false,
    topSvg: MONOGRAPH_TOP_SVG,
    bottomSvg: MONOGRAPH_BOTTOM_SVG,
  },
};

export const CHAPTER_DESIGN_LIST: ChapterDesignDefinition[] = [
  CHAPTER_DESIGNS['classic-centered'],
  CHAPTER_DESIGNS['editorial-left'],
  CHAPTER_DESIGNS['circuit-frame'],
  CHAPTER_DESIGNS['bookplate-frame'],
  CHAPTER_DESIGNS['celestial-line'],
  CHAPTER_DESIGNS['monograph-rule'],
];

export function getChapterDesign(style: HeadingStyle): ChapterDesignDefinition {
  return CHAPTER_DESIGNS[style] ?? CHAPTER_DESIGNS['classic-centered'];
}

export function svgToDataUrl(svg: string): string {
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}

/**
 * Generates EPUB-safe CSS rules for the chosen chapter page design.
 */
export function generateChapterDesignCss(
  style: HeadingStyle,
  chapterPageBreak = false
): string {
  const pageBreakCss = chapterPageBreak
    ? `
  page-break-after: always;
  break-after: page;`
    : '';

  if (style === 'circuit-frame') {
    return `
.chapter-header {
  text-align: center;
  margin: ${chapterPageBreak ? '2.4em' : '1.4em'} 0 ${chapterPageBreak ? '2.4em' : '1.8em'} 0;
  padding: 0;
  border: 1.5px solid currentColor;
  overflow: hidden;${pageBreakCss}
}
.chapter-ornament {
  display: block;
  width: 100%;
  height: auto;
  margin: 0;
  padding: 0;
}
.chapter-header-inner {
  padding: ${chapterPageBreak ? '2.2em' : '1.15em'} 1.1em ${chapterPageBreak ? '2.2em' : '1.15em'} 1.1em;
}
.chapter-label {
  font-size: 0.72em;
  text-transform: uppercase;
  letter-spacing: 0.28em;
  opacity: 0.78;
  margin-bottom: 0.65em;
  display: block;
}
h1.chapter-title {
  font-size: 1.48em;
  font-weight: 400;
  text-transform: uppercase;
  letter-spacing: 0.14em;
  line-height: 1.3;
  margin: 0;
}
.chapter-divider {
  display: block;
  width: 28%;
  height: 1px;
  border-top: 1px solid currentColor;
  opacity: 0.65;
  margin: 1.05em auto 0 auto;
}`;
  }

  if (style === 'bookplate-frame') {
    return `
.chapter-header {
  text-align: center;
  margin: ${chapterPageBreak ? '2.2em' : '1.4em'} 0 ${chapterPageBreak ? '2.2em' : '1.8em'} 0;
  padding: 0.45em 0.55em;
  border: 1px solid currentColor;
  outline: 1px solid currentColor;
  outline-offset: 3px;${pageBreakCss}
}
.chapter-ornament {
  display: block;
  width: 100%;
  height: auto;
  margin: 0;
}
.chapter-header-inner {
  padding: ${chapterPageBreak ? '2.0em' : '0.9em'} 0.9em;
}
.chapter-label {
  font-size: 0.72em;
  text-transform: uppercase;
  letter-spacing: 0.22em;
  opacity: 0.68;
  margin-bottom: 0.55em;
  display: block;
}
h1.chapter-title {
  font-size: 1.65em;
  line-height: 1.22;
  margin: 0;
}
.chapter-divider {
  display: block;
  width: 20%;
  height: 1px;
  border-top: 1px solid currentColor;
  opacity: 0.45;
  margin: 0.85em auto 0 auto;
}`;
  }

  if (style === 'celestial-line') {
    return `
.chapter-header {
  text-align: center;
  margin: ${chapterPageBreak ? '2.4em' : '1.5em'} 0 ${chapterPageBreak ? '2.4em' : '1.8em'} 0;${pageBreakCss}
}
.chapter-ornament {
  display: block;
  width: 92%;
  max-width: 100%;
  height: auto;
  margin: 0 auto;
}
.chapter-header-inner {
  padding: ${chapterPageBreak ? '1.8em' : '0.85em'} 0.5em;
}
.chapter-label {
  font-size: 0.72em;
  text-transform: uppercase;
  letter-spacing: 0.24em;
  opacity: 0.68;
  margin-bottom: 0.5em;
  display: block;
}
h1.chapter-title {
  font-size: 1.72em;
  line-height: 1.2;
  letter-spacing: 0.03em;
  margin: 0;
}`;
  }

  if (style === 'monograph-rule') {
    return `
.chapter-header {
  text-align: left;
  margin: ${chapterPageBreak ? '2.2em' : '1.4em'} 0 ${chapterPageBreak ? '2.2em' : '1.7em'} 0;${pageBreakCss}
}
.chapter-ornament {
  display: block;
  width: 100%;
  height: auto;
  margin: 0;
}
.chapter-header-inner {
  padding: ${chapterPageBreak ? '1.6em' : '0.9em'} 0.2em;
}
.chapter-label {
  font-size: 0.76em;
  text-transform: uppercase;
  letter-spacing: 0.2em;
  opacity: 0.62;
  margin-bottom: 0.45em;
  display: block;
}
h1.chapter-title {
  font-size: 1.85em;
  line-height: 1.16;
  margin: 0;
}`;
  }

  if (style === 'editorial-left') {
    return `
.chapter-header {
  text-align: left;
  margin: 1.4em 0 1.5em 0;
  padding-bottom: 0.7em;
  border-bottom: 1px solid currentColor;${pageBreakCss}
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
}`;
  }

  if (style === 'numbered-minimal') {
    return `
.chapter-header {
  text-align: left;
  margin: 1.5em 0 1.4em 0;${pageBreakCss}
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
  }

  return `
.chapter-header {
  text-align: center;
  margin: 1.8em 0 1.6em 0;${pageBreakCss}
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
}`;
}
