/**
 * Central brand, SEO, and feature-flag configuration.
 * - Production (default): PUBLIC_ENABLE_PRO is unset -> clean 100%-free launch.
 * - Staging / Previews: set PUBLIC_ENABLE_PRO=true and PUBLIC_IS_STAGING=true
 *   in Cloudflare Build Variables (Previews) to test Pro themes, Custom CSS,
 *   device profiles, and Pricing without affecting neatbook.app.
 */
const enableProTier = import.meta.env.PUBLIC_ENABLE_PRO === 'true';
const isStaging = import.meta.env.PUBLIC_IS_STAGING === 'true';

export const SITE = {
  name: 'Neatbook',
  tagline: 'Turn messy files into clean modern ebooks — 100% in your browser.',
  description:
    'Convert MOBI, AZW3, DOCX, FB2, Markdown, HTML, or messy EPUBs into clean, validated EPUB 3 ebooks—one file or hundreds at once. Runs 100% locally in your browser with zero uploads or file limits.',
  url: 'https://neatbook.app',
  email: 'hello@neatbook.app',
  twitterHandle: '@neatbookapp',
  features: {
    enableProTier,
    isStaging,
  },
  pricing: {
    enablePaywall: enableProTier,
    launchPrice: '$29',
    regularPrice: '$39',
    billingLabel: 'One-time lifetime license',
    checkoutUrl: 'https://neatbook.lemonsqueezy.com/checkout/buy/pro-lifetime',
    demoKeyHint: 'NEATBOOK-PRO-DEMO',
  },
} as const;
