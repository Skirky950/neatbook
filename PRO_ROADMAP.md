# Neatbook — Parked Pro Features & Monetization Roadmap

Neatbook is launching **100% free** first (no pricing page, no locked features, no upsells) to validate organic SEO traffic, Reddit/HN adoption, and user feedback before introducing paid tiers.

All Pro infrastructure has been **built, tested, and cleanly preserved** in the codebase behind `SITE.features.enableProTier = false` in `src/config/site.ts`.

---

## Parked Pro Features (Already Built & Ready to Re-Enable)

| Feature | Where It Lives in Code | Current Status |
| :--- | :--- | :--- |
| **Kanagawa Night Theme** (low-glare OLED dark palette) | `src/lib/epub/themes.ts` (`THEMES['kanagawa-dark']`) | Hidden via `PUBLIC_THEME_LIST` filter |
| **Sepia Literary Press Theme** (parchment + terracotta ornaments) | `src/lib/epub/themes.ts` (`THEMES['sepia-literary']`) | Hidden via `PUBLIC_THEME_LIST` filter |
| **Technical & Code Manual Theme** (styled code blocks & tables) | `src/lib/epub/themes.ts` (`THEMES['technical-code']`) | Hidden via `PUBLIC_THEME_LIST` filter |
| **Custom CSS Injection** (`OEBPS/Styles/theme.css` overrides) | `src/components/ThemePanel.tsx` + `src/lib/epub/themes.ts` | Hidden behind `SITE.features.enableProTier` |
| **Device Tuning Profiles** (Send-to-Kindle / Kobo KePub CSS hints) | `src/components/ThemePanel.tsx` + `src/lib/epub/themes.ts` | Hidden behind `SITE.features.enableProTier` |
| **License Key Verification API** (`POST /api/verify-license` for Lemon Squeezy) | `worker/index.ts` + `src/lib/licensing.ts` | Deployed & tested; unused while paywall is off |
| **Inline License Activation UI** | `src/components/PricingLicenseInput.tsx` | Preserved in repo; removed from homepage |
| **Preflight Pro Gate Notice** | `src/components/PreflightModal.tsx` | Guarded by `SITE.features.enableProTier` |
| **14-Day Refund Policy Page** | `src/pages/refunds.astro` | Preserved in repo; unlinked from footer |

---

## Future Pro Ideas to Consider Based on User Demand
- Custom `.woff2` / `.ttf` font embedding inside `OEBPS/Fonts/`
- Batch multi-file conversion (convert a folder of `.md` files into an EPUB in one drop)
- Saved typography & theme presets (export/import JSON preset files)
- Companion Chrome/Firefox bookmarklet or extension ("Send article/chapters to Neatbook")
- Dedicated EPUBCheck-grade detailed validator view

---

## How to Re-Enable Pro Later (10-Minute Checklist)
1. In `src/config/site.ts`, set `features.enableProTier = true` and `pricing.enablePaywall = true`, and paste your live Lemon Squeezy / Paddle checkout URL into `pricing.checkoutUrl`.
2. Restore the `#pricing` section (using `<PricingLicenseInput client:load />`) in `src/pages/index.astro`, add `Pricing` back to `navLinks` in `src/layouts/BaseLayout.astro`, and re-link `/refunds` in the footer.
3. Update `src/pages/privacy.astro` and `src/pages/terms.astro` to mention Lemon Squeezy Merchant of Record checkout & license verification.
4. In Cloudflare Dashboard → `neatbook` Worker → **Variables and Secrets**, set:
   - `LEMONSQUEEZY_API_KEY` (Secret)
   - `LEMONSQUEEZY_STORE_ID`
   - `ALLOW_DEMO_LICENSE` = `false`
5. Run `npm test && npm run build && git push`.
