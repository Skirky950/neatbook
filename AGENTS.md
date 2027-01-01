# Neatbook — Project & Agent Instructions

## Overview
**Neatbook** (`https://neatbook.app`) is a 100% browser-local ebook converter, EPUB cleaner, and live typesetter built with **Astro 5**, **React 19**, **Tailwind CSS v4**, and **Cloudflare Workers Static Assets**.

- Supported formats: `.epub`, `.mobi`, `.azw3`, `.azw`, `.kf8`, `.prc`, `.fb2`, `.docx`, `.md`, `.html`, `.txt` (single-book Studio + streaming high-volume Batch Mode with direct-to-folder disk export and macOS-safe folder-wrapped `STORE` ZIPs).
- Zero server uploads for user books; all parsing, sanitization, chapter detection, theming, and EPUB 3 compilation run client-side.

## Branch & Release Workflow
- **Always develop, commit, and push on `staging` first.** Pushing to `staging` triggers a Cloudflare Worker Preview build (with `PUBLIC_ENABLE_PRO=true`, `PUBLIC_IS_STAGING=true`, and `noindex` protection).
- **Never merge or push to `main` until explicitly approved.** `main` deploys directly to `https://neatbook.app` with `PUBLIC_ENABLE_PRO` and `PUBLIC_IS_STAGING` unset (100% free tier, Umami analytics via `PUBLIC_UMAMI_WEBSITE_ID` in Cloudflare Build Variables).
- Before merging `staging` into `main`, run `npm run typecheck && npm test && npm run build` (without staging env vars) and verify zero `noindex` tags or staging banners in `dist/index.html`.
- Switch local checkout back to `staging` after releasing `main`.

## Strict Design, Typography & Icon Rules
- **Fonts (self-hosted only — never link `fonts.googleapis.com`):**
  - Headings: `@fontsource/playfair-display` weight `600`, roman only, `letter-spacing: -0.02em`. Never set one word of a heading in serif italic.
  - Body text: `@fontsource/host-grotesk` (`400`, `500`, `600`), `15px` body scale, `line-height: 1.55–1.6`, max `75ch` line width.
  - Do **not** use `Inter`, `Geist`, `Roboto`, `Arial`, `Space Grotesk`, `Sora`, `Instrument Serif`, `Fraunces`, `Bricolage Grotesque`, `Newsreader`, or `system-ui`.
  - Never use monospace (`font-mono`) for numbers, dates, or labels. Use `font-variant-numeric: tabular-nums` (`tabular-nums`).
- **Editorial restraint:**
  - No uppercase eyebrow labels above headings.
  - No `01/02/03` decorative numbering.
  - No middle dots (`·`) between metadata items.
  - No arrow glyphs or arrow icons (`→` / `←`) after links.
- **Icons:**
  - Use **`iconoir-react`** exclusively — never `lucide-react`.
  - Regular weight (`strokeWidth={1.5}`) for navigation and buttons (`16px` next to `14px` text, `20px` next to `16px` text).
  - Bare duotone SVG highlights only for feature highlights — never put icons inside tinted rounded-square boxes above cards.
  - Decorative icons get `aria-hidden="true"`; icon-only buttons get `aria-label`.
- **Color Palette (Bright Snow Editorial Library):**
  - Page canvas: `#FCFAF9` (Bright Snow)
  - Elevated surfaces/cards: `#FFFFFF`
  - Soft fill: `#F3EEE7` (Linen Wash)
  - Hairline rules/borders: `#E5DDD2` (Sepia Rule)
  - Primary text: `#1F1814` (Espresso Ink)
  - Secondary text: `#5A4D43` (Walnut Umber)
  - Primary accent: `#1B4D3E` (Banker's Emerald, hover `#133A2E`)
  - Error / accent: `#8C3427` (Oxblood Cloth)
  - Warning / highlight: `#A87B32` (Antique Brass, text `#7D5618`)

## Tone & Copywriting
- Keep homepage, converter pages, and Studio/Export UI copy in **warm, understated, plain English** for normal readers and authors (avoid developer jargon like `DOMPurify`, `XMLSerializer`, `Dublin Core`, `dcterms:modified`, `toc.ncx`, `Strict XHTML`, and avoid casual slang like "weird" — use "misplaced", "broken", etc.).
- Keep deep technical EPUB/Kindle specs inside `/guides/...` pages where troubleshooting searchers look for them.

## URLs & SEO
- Canonical URLs have **no trailing slashes** (`trailingSlash: 'never'` in `astro.config.mjs` and `html_handling = "drop-trailing-slash"` in `wrangler.toml`). Keep all `canonicalPath` props and internal links without trailing slashes (except `/`).

## Key Commands
- `npm run dev` — local Astro dev server (`PUBLIC_ENABLE_PRO=true PUBLIC_IS_STAGING=true npm run dev` to preview staging/Pro UI locally)
- `npm run typecheck` — `astro check && tsc --noEmit`
- `npm test` — Vitest unit & E2E suite (35+ tests)
- `npm run build` — production static build + sitemap
- `npm run gsc -- --days=28 --inspect` — live Google Search Console report & URL indexing check (reads Desktop OAuth client JSON from `~/.config/neatbook/gsc-oauth.json`; never commit credentials!)
