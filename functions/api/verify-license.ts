/**
 * Cloudflare Pages Function: POST /api/verify-license
 * Validates a Lemon Squeezy lifetime Pro license key without exposing secrets to the browser.
 *
 * Environment variables to configure in Cloudflare Pages Dashboard:
 * - LEMONSQUEEZY_API_KEY (optional if using public validate endpoint, recommended)
 * - LEMONSQUEEZY_STORE_ID (optional: enforce key belongs to your store)
 * - ALLOW_DEMO_LICENSE ("true" in staging, "false" in production)
 */

interface Env {
  LEMONSQUEEZY_API_KEY?: string;
  LEMONSQUEEZY_STORE_ID?: string;
  ALLOW_DEMO_LICENSE?: string;
}

interface LemonSqueezyValidateResponse {
  valid?: boolean;
  error?: string | null;
  license_key?: {
    status?: string;
  };
  meta?: {
    store_id?: number;
  };
}

export const onRequestPost = async (context: { request: Request; env: Env }): Promise<Response> => {
  const headers = {
    'Content-Type': 'application/json',
    'Cache-Control': 'no-store',
  };

  try {
    const body = (await context.request.json()) as { licenseKey?: string };
    const licenseKey = (body.licenseKey ?? '').trim().toUpperCase();

    if (!licenseKey || licenseKey.length < 6) {
      return new Response(
        JSON.stringify({ valid: false, message: 'Please provide a valid license key.' }),
        { status: 400, headers }
      );
    }

    // Optional staging/demo bypass
    if (context.env.ALLOW_DEMO_LICENSE === 'true' && licenseKey === 'NEATBOOK-PRO-DEMO') {
      return new Response(
        JSON.stringify({
          valid: true,
          mode: 'demo',
          message: 'Demo Pro license activated.',
        }),
        { status: 200, headers }
      );
    }

    // Validate against Lemon Squeezy License API
    const lsHeaders: Record<string, string> = {
      Accept: 'application/json',
      'Content-Type': 'application/x-www-form-urlencoded',
    };
    if (context.env.LEMONSQUEEZY_API_KEY) {
      lsHeaders.Authorization = `Bearer ${context.env.LEMONSQUEEZY_API_KEY}`;
    }

    const lsResp = await fetch('https://api.lemonsqueezy.com/v1/licenses/validate', {
      method: 'POST',
      headers: lsHeaders,
      body: new URLSearchParams({ license_key: licenseKey }).toString(),
    });

    if (!lsResp.ok) {
      return new Response(
        JSON.stringify({
          valid: false,
          message: 'License key not recognized. Double-check your receipt email.',
        }),
        { status: 200, headers }
      );
    }

    const data = (await lsResp.json()) as LemonSqueezyValidateResponse;
    const storeMatches =
      !context.env.LEMONSQUEEZY_STORE_ID ||
      String(data.meta?.store_id ?? '') === String(context.env.LEMONSQUEEZY_STORE_ID);

    if (data.valid && storeMatches && data.license_key?.status !== 'disabled') {
      return new Response(
        JSON.stringify({
          valid: true,
          mode: 'verified',
          message: 'Neatbook Pro license verified!',
        }),
        { status: 200, headers }
      );
    }

    return new Response(
      JSON.stringify({
        valid: false,
        message: data.error || 'License key is invalid or inactive.',
      }),
      { status: 200, headers }
    );
  } catch {
    return new Response(
      JSON.stringify({ valid: false, message: 'Unexpected error verifying license key.' }),
      { status: 500, headers }
    );
  }
};
