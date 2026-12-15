import { SITE } from '@/config/site';

const STORAGE_KEY = 'neatbook_pro_license_v1';

export interface LicenseState {
  isPro: boolean;
  licenseKey: string | null;
  activatedAt: string | null;
  source: 'paywall-disabled' | 'verified' | 'demo' | 'none';
}

export function getStoredLicense(): LicenseState {
  if (!SITE.pricing.enablePaywall) {
    return {
      isPro: true,
      licenseKey: null,
      activatedAt: null,
      source: 'paywall-disabled',
    };
  }

  if (typeof window === 'undefined') {
    return { isPro: false, licenseKey: null, activatedAt: null, source: 'none' };
  }

  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      return { isPro: false, licenseKey: null, activatedAt: null, source: 'none' };
    }
    const parsed = JSON.parse(raw) as Partial<LicenseState>;
    if (parsed.isPro && parsed.licenseKey) {
      return {
        isPro: true,
        licenseKey: parsed.licenseKey,
        activatedAt: parsed.activatedAt ?? null,
        source: parsed.source === 'demo' ? 'demo' : 'verified',
      };
    }
  } catch {
    // Ignore storage corruption
  }

  return { isPro: false, licenseKey: null, activatedAt: null, source: 'none' };
}

export function clearStoredLicense(): void {
  if (typeof window !== 'undefined') {
    window.localStorage.removeItem(STORAGE_KEY);
  }
}

export async function verifyAndActivateLicense(
  rawKey: string
): Promise<{ ok: boolean; message: string; state?: LicenseState }> {
  const key = rawKey.trim().toUpperCase();
  if (!key || key.length < 6) {
    return { ok: false, message: 'Please enter a valid license key.' };
  }

  // Try live Cloudflare Pages Function endpoint first
  try {
    const response = await fetch('/api/verify-license', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ licenseKey: key }),
    });

    if (response.ok) {
      const data = (await response.json()) as {
        valid: boolean;
        message?: string;
        mode?: 'verified' | 'demo';
      };

      if (data.valid) {
        const state: LicenseState = {
          isPro: true,
          licenseKey: key,
          activatedAt: new Date().toISOString(),
          source: data.mode === 'demo' ? 'demo' : 'verified',
        };
        window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
        return {
          ok: true,
          message: data.message || 'Pro license activated on this browser.',
          state,
        };
      }

      return {
        ok: false,
        message: data.message || 'That license key could not be verified.',
      };
    }
  } catch {
    // Static local preview (astro dev / preview) doesn't mount Cloudflare Pages Functions.
    // Fall back to explicit demo key so the user can test Pro locally.
  }

  if (key === SITE.pricing.demoKeyHint) {
    const state: LicenseState = {
      isPro: true,
      licenseKey: key,
      activatedAt: new Date().toISOString(),
      source: 'demo',
    };
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    return {
      ok: true,
      message: 'Demo Pro key activated locally.',
      state,
    };
  }

  return {
    ok: false,
    message: `Unable to verify key offline. In local preview, try ${SITE.pricing.demoKeyHint}.`,
  };
}
