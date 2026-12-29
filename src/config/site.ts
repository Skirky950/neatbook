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
  tagline: 'Convert, clean up, and preview ebooks right in your browser.',
  description:
    'Free browser-based ebook converter and cleaner. Turn MOBI, AZW3, Word (DOCX), FB2, Markdown, HTML, or messy EPUB files into clean books for Kindle, Kobo, and Apple Books—one file or a whole folder, with zero uploads.',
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
