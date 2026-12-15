# Neatbook — Launch, Monetization & SEO Playbook

This project is ready to deploy as a zero-server-cost static site on **Cloudflare Pages** with an optional Edge Function (`/api/verify-license`) for Pro license keys.

---

## 1. Local Development & Verification

```bash
npm install
npm run test       # Runs Vitest suite (sanitizer, parsers, EPUB 3 compiler, XML validity)
npm run dev        # Starts Astro dev server on http://localhost:4321
npm run build      # Builds static HTML + sitemap into dist/
```

---

## 2. Rebranding & Configuration (5 Minutes)

Edit `src/config/site.ts` and `astro.config.mjs`:
1. Set your chosen domain in `astro.config.mjs` (`site: 'https://yourdomain.com'`) and `public/robots.txt`.
2. Update `SITE.name`, `SITE.url`, `SITE.email`, and `SITE.pricing.checkoutUrl` in `src/config/site.ts`.
3. **Validation tip:** Want to launch 100% free for the first 2 weeks to maximize Reddit/HN word-of-mouth? Set `enablePaywall: false` in `src/config/site.ts`, then flip it to `true` once traffic stabilizes.

---

## 3. Deploy Free to Cloudflare Pages (10 Minutes)

1. Push this directory to a GitHub repository.
2. In **Cloudflare Dashboard → Workers & Pages → Create → Pages → Connect to Git**:
   - **Framework preset:** Astro
   - **Build command:** `npm run build`
   - **Build output directory:** `dist`
   - **Node version:** `NODE_VERSION=22`
3. Attach your custom domain (Cloudflare provides free SSL + global CDN + automatic `/api/verify-license` Pages Function routing).
4. Enable **Cloudflare Web Analytics** (free, cookie-free, no GDPR cookie banner needed).

---

## 4. Monetization via Lemon Squeezy (Zero VAT Headaches)

1. Create a **Lemon Squeezy** (or Paddle) store and add a single product: **Neatbook Pro — Lifetime License ($29 launch / $39 regular)**.
2. Enable **Generate License Keys** on the product.
3. Copy your checkout link into `SITE.pricing.checkoutUrl` in `src/config/site.ts`.
4. In **Cloudflare Pages → Settings → Environment Variables**, set:
   - `LEMONSQUEEZY_STORE_ID` = your numeric store ID
   - `LEMONSQUEEZY_API_KEY` = your API key (secret)
   - `ALLOW_DEMO_LICENSE` = `false` (for production)

---

## 5. SEO Indexing Checklist (Day 1)

1. Verify your domain in **Google Search Console** and **Bing Webmaster Tools**.
2. Submit `https://yourdomain.com/sitemap-index.xml`.
3. Request indexing for all 7 core routes:
   - `/`
   - `/markdown-to-epub`
   - `/clean-epub`
   - `/html-to-epub`
   - `/epub-themes`
   - `/guides/fix-kindle-epub-formatting`
   - `/guides/epub3-typography-guide`
4. Run **EPUBCheck** on an exported `.epub` file and test sideloading to **Calibre**, **Apple Books**, **Send to Kindle**, and **KOReader**. Capture 2 crisp before/after screenshots (ugly online converter vs. Neatbook output) to include in launch posts.

---

## 6. Ready-to-Use Launch Copy (Zero Ad Spend)

### A. Show HN (Hacker News)
**Title:** `Show HN: Neatbook – 100% client-side EPUB 3 formatter, sanitizer, and re-themer`

**Body:**
> I got frustrated converting Markdown drafts and fixing messy web-converted EPUBs for my e-reader. Generic web converters preserve inline `style="font-size: 12px"` spans that break Kindle/Kobo dark mode, while desktop tools like Vellum cost $200+.
>
> So I built Neatbook: a browser-only EPUB 3 compiler and re-themer (Astro + React + JSZip + DOMPurify + native DOMParser/XMLSerializer).
>
> - Accepts `.md` (auto-splits `# H1` chapters), `.html`, `.txt`, or existing DRM-free `.epub` files to strip inline CSS and re-theme.
> - Enforces strict XHTML self-closing tags, escapes XML entities, keeps `mimetype` uncompressed as the first ZIP entry, adds `dcterms:modified`, and bundles both EPUB 3 `toc.xhtml` and legacy `toc.ncx`.
> - Zero uploads — everything runs locally in your browser.
>
> Live preview + free export at https://yourdomain.com — would love feedback on edge cases in EPUB files you throw at it!

### B. Reddit (`r/ereader`, `r/Calibre`, `r/kobo`, `r/ObsidianMD`, `r/selfpublish`)
**Title:** `I built a free, browser-only tool to clean messy EPUBs and convert Markdown into Kindle/Kobo-ready EPUB 3s (no uploads, no signup)`

**Post:**
> If you've ever downloaded a web serial or exported a Markdown/Google Doc to EPUB only to find locked fonts, broken dark mode, or giant blank spacing on your e-reader, I built a small tool to fix that cleanly.
>
> It runs 100% locally in your browser (nothing is uploaded to a server):
> - Drop in an existing DRM-free `.epub` to strip messy inline CSS and re-theme it (keeps your chapters & cover)
> - Or import `.md` / `.html` / `.txt` with automatic chapter splitting
> - Live 6" e-reader preview with E-Ink, Serif, Sans, and Dark themes + drop caps & scene breaks
> - Exports valid EPUB 3 + legacy NCX for Send to Kindle, Kobo, Calibre, and KOReader
>
> Core formatter + 3 themes are completely free with no account required: https://yourdomain.com
> Happy to take requests for themes or device quirks!

### C. Directories (Week 2)
- **AlternativeTo:** List as an alternative to *Vellum*, *Atticus*, *Zamzar*, and *Calibre* (tag: `Web`, `Privacy-Focused`, `EPUB`).
- **Product Hunt:** Launch on Tuesday–Thursday with a 30-second screen recording showing a messy EPUB dropped in → re-themed in Kanagawa Night / High-Contrast E-Ink → exported in 1 click.
