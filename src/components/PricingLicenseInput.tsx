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
      <div className="mt-5 flex items-center justify-between border-t border-[#e5ddd2] pt-4 text-[14px]">
        <span className="tabular-nums font-medium text-[#1b4d3e]">
          Pro active ({license.licenseKey})
        </span>
        <button
          type="button"
          onClick={handleDeactivate}
          className="text-[#5a4d43] underline underline-offset-4 hover:text-[#1f1814]"
        >
          Remove key
        </button>
      </div>
    );
  }

  return (
    <form onSubmit={handleSubmit} className="mt-5 space-y-2 border-t border-[#e5ddd2] pt-4">
      <label
        htmlFor="pricing-license-key"
        className="block text-[13px] font-medium text-[#5a4d43]"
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
          className="min-w-0 flex-1 rounded-[6px] border border-[#e5ddd2] bg-[#fcfaf9] px-3 py-2 tabular-nums text-[14px] text-[#1f1814] outline-none focus:border-[#1b4d3e]"
        />
        <button
          type="submit"
          disabled={busy || !keyInput.trim()}
          className="rounded-[6px] bg-[#1f1814] px-4 py-2 text-[14px] font-medium text-[#fdfbf7] transition hover:bg-[#322821] disabled:opacity-35"
        >
          {busy ? '...' : 'Activate'}
        </button>
      </div>
      {message && (
        <p className={`text-[13px] ${message.ok ? 'text-[#1b4d3e]' : 'text-[#8c3427]'}`}>
          {message.text}
        </p>
      )}
      <p className="tabular-nums text-[12px] text-[#5a4d43]">
        Test key:{' '}
        <button
          type="button"
          onClick={() => setKeyInput(SITE.pricing.demoKeyHint)}
          className="underline hover:text-[#1f1814]"
        >
          {SITE.pricing.demoKeyHint}
        </button>
      </p>
    </form>
  );
}
