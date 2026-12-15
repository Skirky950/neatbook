/**
 * Cookie-free, GDPR-safe anonymous event helper.
 * Automatically forwards anonymous product events to Umami or Plausible when configured
 * via environment variables, and safely no-ops when no analytics script is attached.
 *
 * Never sends filenames, book titles, author names, or manuscript text.
 */

type EventPayload = Record<string, string | number | boolean>;

declare global {
  interface Window {
    umami?: {
      track: (eventName: string, data?: EventPayload) => void;
    };
    plausible?: (eventName: string, options?: { props?: EventPayload }) => void;
  }
}

export function trackEvent(eventName: string, props?: EventPayload): void {
  if (typeof window === 'undefined') return;

  try {
    if (typeof window.umami?.track === 'function') {
      window.umami.track(eventName, props);
    }
    if (typeof window.plausible === 'function') {
      window.plausible(eventName, props ? { props } : undefined);
    }
  } catch {
    // Analytics must never interrupt user workflows
  }
}
