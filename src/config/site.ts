/**
 * Central brand, SEO, and monetization configuration.
 * Change these values once to rebrand or update pricing across every page.
 */
export const SITE = {
  name: 'Neatbook',
  tagline: 'Turn messy files into clean modern ebooks — 100% in your browser.',
  description:
    'Convert Markdown, HTML, plain text, or messy EPUBs into clean, validated EPUB 3 ebooks with reader-tested typography and CSS themes. Runs locally in your browser with zero uploads.',
  url: 'https://neatbook.app',
  email: 'hello@neatbook.app',
  twitterHandle: '@neatbookapp',
  pricing: {
    /**
     * Flip to `false` during an initial free validation launch to unlock all Pro themes & CSS tools for everyone.
     */
    enablePaywall: true,
    launchPrice: '$29',
    regularPrice: '$39',
    billingLabel: 'One-time lifetime license',
    /**
     * Replace with your live Lemon Squeezy / Paddle checkout URL once created.
     */
    checkoutUrl: 'https://neatbook.lemonsqueezy.com/checkout/buy/pro-lifetime',
    /**
     * Local demo key accepted when ALLOW_DEMO_LICENSE is enabled or in offline preview.
     */
    demoKeyHint: 'NEATBOOK-PRO-DEMO',
  },
} as const;
