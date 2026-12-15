import { useEffect, useState, type SyntheticEvent } from 'react';
import { SITE } from '@/config/site';
import { trackEvent } from '@/lib/analytics';
import {
  clearStoredLicense,
  getStoredLicense,
  verifyAndActivateLicense,
  type LicenseState,
} from '@/lib/licensing';

/**
 * Quiet inline license activation widget embedded inside the Pricing section.
 */
export function PricingLicenseInput() {
  const [license, setLicense] = useState<LicenseState>({
    isPro: false,
    licenseKey: null,
    activatedAt: null,
    source: 'none',
  });
  const [keyInput, setKeyInput] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);

  useEffect(() => {
    setLicense(getStoredLicense());
  }, []);

  const handleSubmit = async (e: SyntheticEvent) => {
    e.preventDefault();
    setBusy(true);
    setMessage(null);
    const res = await verifyAndActivateLicense(keyInput);
    setBusy(false);

    if (res.ok && res.state) {
      setLicense(res.state);
      setKeyInput('');
      setMessage({ ok: true, text: res.message });
      trackEvent('pro_license_activated', { source: res.state.source });
      window.dispatchEvent(new CustomEvent('neatbook:license-updated'));
    } else {
      setMessage({ ok: false, text: res.message });
    }
  };

  const handleDeactivate = () => {
    clearStoredLicense();
    setLicense(getStoredLicense());
    setMessage(null);
    window.dispatchEvent(new CustomEvent('neatbook:license-updated'));
  };

  if (license.isPro && license.source !== 'paywall-disabled') {
    return (
      <div className="mt-5 flex items-center justify-between pt-4 text-xs">
        <span className="font-mono text-[#138a72]">Pro active ({license.licenseKey})</span>
        <button
          type="button"
          onClick={handleDeactivate}
          className="text-[#5e5e5e] underline underline-offset-4 hover:text-[#333333]"
        >
          Remove key
        </button>
      </div>
    );
  }

  return (
    <form onSubmit={handleSubmit} className="mt-5 space-y-2 border-t border-[#333333]/8 pt-4">
      <label
        htmlFor="pricing-license-key"
        className="block text-[11px] font-medium text-[#5e5e5e]"
      >
        Already purchased? Enter license key
      </label>
      <div className="flex gap-2">
        <input
          id="pricing-license-key"
          type="text"
          value={keyInput}
          onChange={(e) => setKeyInput(e.target.value)}
          placeholder="XXXX-XXXX-XXXX-XXXX"
          className="min-w-0 flex-1 rounded-md bg-[#fcfaf9] px-3 py-2 font-mono text-xs uppercase text-[#333333] outline-none focus:ring-2 focus:ring-[#48e5c2]"
        />
        <button
          type="submit"
          disabled={busy || !keyInput.trim()}
          className="rounded-md bg-[#333333] px-3.5 py-2 text-xs font-medium text-[#fcfaf9] transition hover:bg-[#4a4a4a] disabled:opacity-35"
        >
          {busy ? '...' : 'Activate'}
        </button>
      </div>
      {message && (
        <p className={`text-xs ${message.ok ? 'text-[#138a72]' : 'text-[#333333]'}`}>
          {message.text}
        </p>
      )}
      <p className="font-mono text-[10px] text-[#5e5e5e]/70">
        Test key:{' '}
        <button
          type="button"
          onClick={() => setKeyInput(SITE.pricing.demoKeyHint)}
          className="underline hover:text-[#333333]"
        >
          {SITE.pricing.demoKeyHint}
        </button>
      </p>
    </form>
  );
}
