/**
 * Central brand, SEO, and feature-flag configuration.
 * Pro monetization is intentionally parked for the initial free launch (see PRO_ROADMAP.md).
 */
export const SITE = {
  name: 'Neatbook',
  tagline: 'Turn messy files into clean modern ebooks — 100% in your browser.',
  description:
    'Convert Markdown, HTML, plain text, or messy EPUBs into clean, validated EPUB 3 ebooks with reader-tested typography and CSS themes. Runs locally in your browser with zero uploads.',
  url: 'https://neatbook.app',
  email: 'hello@neatbook.app',
  twitterHandle: '@neatbookapp',
  features: {
    /**
     * Parked for initial free launch. Flip to `true` (and restore the #pricing section)
     * once traffic is validated to re-enable Pro themes, Custom CSS, device tuning, and licensing.
     */
    enableProTier: false,
  },
  pricing: {
    enablePaywall: false,
    launchPrice: '$29',
    regularPrice: '$39',
    billingLabel: 'One-time lifetime license',
    checkoutUrl: 'https://neatbook.lemonsqueezy.com/checkout/buy/pro-lifetime',
    demoKeyHint: 'NEATBOOK-PRO-DEMO',
  },
} as const;
