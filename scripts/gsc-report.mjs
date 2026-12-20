#!/usr/bin/env node
/**
 * Zero-dependency Google Search Console (GSC) analytics & indexing report for neatbook.app.
 *
 * Supports two auth modes automatically:
 *   1. OAuth Desktop Client (recommended — uses your own Google login, no "Add user" in GSC):
 *        ~/.config/neatbook/gsc-oauth.json  (downloaded from GCP Credentials -> OAuth Client ID -> Desktop app)
 *        Tokens cached at ~/.config/neatbook/gsc-token.json (chmod 600)
 *   2. Service Account JSON:
 *        $GSC_KEY_PATH or ~/.config/neatbook/gsc-key.json or ./.gsc-key.json
 *
 * Usage:
 *   node scripts/gsc-report.mjs [--days=28] [--inspect] [--site=sc-domain:neatbook.app] [--json]
 *   node scripts/gsc-report.mjs --auth   (run interactive OAuth login only)
 */

import { execFile } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';

const SCOPES = ['https://www.googleapis.com/auth/webmasters.readonly'];
const CONFIG_DIR = path.join(os.homedir(), '.config', 'neatbook');
const OAUTH_CLIENT_PATH = process.env.GSC_OAUTH_PATH || path.join(CONFIG_DIR, 'gsc-oauth.json');
const OAUTH_TOKEN_PATH = path.join(CONFIG_DIR, 'gsc-token.json');
const SERVICE_KEY_CANDIDATES = [
  process.env.GSC_KEY_PATH,
  path.join(CONFIG_DIR, 'gsc-key.json'),
  path.join(process.cwd(), '.gsc-key.json'),
].filter(Boolean);

const KEY_URLS_TO_INSPECT = [
  'https://neatbook.app/',
  'https://neatbook.app/mobi-to-epub',
  'https://neatbook.app/azw3-to-epub',
  'https://neatbook.app/docx-to-epub',
  'https://neatbook.app/fb2-to-epub',
  'https://neatbook.app/clean-epub',
  'https://neatbook.app/html-to-epub',
  'https://neatbook.app/markdown-to-epub',
  'https://neatbook.app/epub-themes',
  'https://neatbook.app/guides',
  'https://neatbook.app/guides/fix-send-to-kindle-epub-errors',
  'https://neatbook.app/guides/epub3-typography-guide',
  'https://neatbook.app/guides/fix-kindle-epub-formatting',
];

function parseArgs(argv) {
  const args = { days: 28, inspect: false, site: null, json: false, authOnly: false };
  for (const arg of argv) {
    if (arg.startsWith('--days=')) args.days = Math.max(1, Number(arg.slice(7)) || 28);
    else if (arg === '--inspect') args.inspect = true;
    else if (arg === '--json') args.json = true;
    else if (arg === '--auth') args.authOnly = true;
    else if (arg.startsWith('--site=')) args.site = arg.slice(7);
  }
  return args;
}

function base64Url(input) {
  const buf = typeof input === 'string' ? Buffer.from(input, 'utf8') : input;
  return buf.toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

function openBrowser(url) {
  const cmd = process.platform === 'darwin' ? 'open' : process.platform === 'win32' ? 'cmd' : 'xdg-open';
  const args = process.platform === 'win32' ? ['/c', 'start', '', url] : [url];
  execFile(cmd, args, () => {});
}

async function getOAuthAccessToken(clientPath) {
  const raw = JSON.parse(fs.readFileSync(clientPath, 'utf8'));
  const cfg = raw.installed || raw.web;
  if (!cfg?.client_id || !cfg?.client_secret) {
    throw new Error(`Invalid OAuth client JSON at ${clientPath}`);
  }

  // Try cached refresh token first
  if (fs.existsSync(OAUTH_TOKEN_PATH)) {
    try {
      const saved = JSON.parse(fs.readFileSync(OAUTH_TOKEN_PATH, 'utf8'));
      if (saved.access_token && saved.expiry_ms && Date.now() < saved.expiry_ms - 60_000) {
        return { token: saved.access_token, identity: 'OAuth (cached)', authSource: clientPath };
      }
      if (saved.refresh_token) {
        const resp = await fetch('https://oauth2.googleapis.com/token', {
          method: 'POST',
          headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
          body: new URLSearchParams({
            client_id: cfg.client_id,
            client_secret: cfg.client_secret,
            refresh_token: saved.refresh_token,
            grant_type: 'refresh_token',
          }),
        });
        const data = await resp.json();
        if (resp.ok && data.access_token) {
          const updated = {
            ...saved,
            access_token: data.access_token,
            expiry_ms: Date.now() + (data.expires_in || 3600) * 1000,
          };
          fs.writeFileSync(OAUTH_TOKEN_PATH, JSON.stringify(updated, null, 2), { mode: 0o600 });
          return { token: data.access_token, identity: 'OAuth (Google account)', authSource: clientPath };
        }
      }
    } catch {
      // Fall through to interactive login
    }
  }

  // Interactive one-time Desktop OAuth loopback login
  const verifier = base64Url(crypto.randomBytes(32));
  const challenge = base64Url(crypto.createHash('sha256').update(verifier).digest());
  const state = base64Url(crypto.randomBytes(16));

  const code = await new Promise((resolve, reject) => {
    let redirectUri = '';
    const server = http.createServer((req, res) => {
      const reqUrl = new URL(req.url || '/', 'http://127.0.0.1');
      if (reqUrl.pathname !== '/callback') {
        res.writeHead(404);
        res.end('Not found');
        return;
      }
      const returnedState = reqUrl.searchParams.get('state');
      const authCode = reqUrl.searchParams.get('code');
      const error = reqUrl.searchParams.get('error');
      if (error || !authCode || returnedState !== state) {
        res.writeHead(400, { 'Content-Type': 'text/html; charset=utf-8' });
        res.end('<h2>Google Search Console sign-in failed.</h2><p>You can close this tab.</p>');
        server.close();
        reject(new Error(`OAuth callback failed: ${error || 'missing code or state mismatch'}`));
        return;
      }
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
      res.end(
        '<h2 style="font-family:system-ui">Connected to Google Search Console!</h2><p style="font-family:system-ui">You can close this tab and return to Antigravity.</p>'
      );
      server.close();
      resolve({ authCode, redirectUri });
    });

    server.listen(0, '127.0.0.1', () => {
      const { port } = server.address();
      redirectUri = `http://127.0.0.1:${port}/callback`;
      const authUrl = new URL('https://accounts.google.com/o/oauth2/v2/auth');
      authUrl.searchParams.set('client_id', cfg.client_id);
      authUrl.searchParams.set('redirect_uri', redirectUri);
      authUrl.searchParams.set('response_type', 'code');
      authUrl.searchParams.set('scope', SCOPES.join(' '));
      authUrl.searchParams.set('access_type', 'offline');
      authUrl.searchParams.set('prompt', 'consent');
      authUrl.searchParams.set('state', state);
      authUrl.searchParams.set('code_challenge', challenge);
      authUrl.searchParams.set('code_challenge_method', 'S256');

      console.error(`\n[gsc-report] Opening Google sign-in in your browser...\nIf it does not open automatically, visit:\n${authUrl.toString()}\n`);
      openBrowser(authUrl.toString());
    });

    server.on('error', reject);
    setTimeout(() => {
      server.close();
      reject(new Error('Timed out waiting for Google OAuth sign-in (180s).'));
    }, 180_000).unref();
  });

  const tokenResp = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      client_id: cfg.client_id,
      client_secret: cfg.client_secret,
      code: code.authCode,
      code_verifier: verifier,
      grant_type: 'authorization_code',
      redirect_uri: code.redirectUri,
    }),
  });
  const tokenData = await tokenResp.json();
  if (!tokenResp.ok || !tokenData.access_token) {
    throw new Error(`OAuth code exchange failed (${tokenResp.status}): ${JSON.stringify(tokenData)}`);
  }

  fs.mkdirSync(CONFIG_DIR, { recursive: true, mode: 0o700 });
  fs.writeFileSync(
    OAUTH_TOKEN_PATH,
    JSON.stringify(
      {
        access_token: tokenData.access_token,
        refresh_token: tokenData.refresh_token,
        expiry_ms: Date.now() + (tokenData.expires_in || 3600) * 1000,
      },
      null,
      2
    ),
    { mode: 0o600 }
  );

  return { token: tokenData.access_token, identity: 'OAuth (Google account)', authSource: clientPath };
}

async function getServiceAccountAccessToken(keyPath) {
  const key = JSON.parse(fs.readFileSync(keyPath, 'utf8'));
  if (!key.client_email || !key.private_key) {
    throw new Error(`Invalid Google service account key file at ${keyPath}`);
  }
  const now = Math.floor(Date.now() / 1000);
  const header = base64Url(JSON.stringify({ alg: 'RS256', typ: 'JWT' }));
  const payload = base64Url(
    JSON.stringify({
      iss: key.client_email,
      scope: SCOPES.join(' '),
      aud: 'https://oauth2.googleapis.com/token',
      iat: now,
      exp: now + 3600,
    })
  );
  const signingInput = `${header}.${payload}`;
  const signer = crypto.createSign('RSA-SHA256');
  signer.update(signingInput);
  const signature = base64Url(signer.sign(key.private_key));
  const assertion = `${signingInput}.${signature}`;

  const resp = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer',
      assertion,
    }),
  });
  const data = await resp.json();
  if (!resp.ok || !data.access_token) {
    throw new Error(`Service account token exchange failed (${resp.status}): ${JSON.stringify(data)}`);
  }
  return { token: data.access_token, identity: key.client_email, authSource: keyPath };
}

async function authenticate() {
  if (fs.existsSync(OAUTH_CLIENT_PATH)) {
    return getOAuthAccessToken(OAUTH_CLIENT_PATH);
  }
  for (const candidate of SERVICE_KEY_CANDIDATES) {
    if (fs.existsSync(candidate)) {
      return getServiceAccountAccessToken(candidate);
    }
  }
  throw new Error(
    `No GSC credentials found. Place either:\n` +
      `  - OAuth Desktop client JSON at ${OAUTH_CLIENT_PATH}\n` +
      `  - Or Service Account JSON at ${SERVICE_KEY_CANDIDATES[0]}`
  );
}

async function gscFetch(token, url, init = {}) {
  const resp = await fetch(url, {
    ...init,
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
      ...(init.headers || {}),
    },
  });
  const text = await resp.text();
  let data;
  try {
    data = text ? JSON.parse(text) : {};
  } catch {
    data = { raw: text };
  }
  if (!resp.ok) {
    throw new Error(`GSC API error ${resp.status} for ${url}: ${JSON.stringify(data)}`);
  }
  return data;
}

function isoDateDaysAgo(daysAgo) {
  const d = new Date();
  d.setUTCDate(d.getUTCDate() - daysAgo);
  return d.toISOString().slice(0, 10);
}

async function queryAnalytics(token, siteUrl, body) {
  const encoded = encodeURIComponent(siteUrl);
  return gscFetch(
    token,
    `https://www.googleapis.com/webmasters/v3/sites/${encoded}/searchAnalytics/query`,
    { method: 'POST', body: JSON.stringify(body) }
  );
}

function formatPct(value) {
  return `${(value * 100).toFixed(1)}%`;
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  const { token, identity, authSource } = await authenticate();

  if (args.authOnly) {
    console.log(`Authenticated cleanly via ${identity} (${authSource}).`);
    return;
  }

  const sitesRes = await gscFetch(token, 'https://www.googleapis.com/webmasters/v3/sites');
  const sites = sitesRes.siteEntry || [];
  if (sites.length === 0) {
    throw new Error(
      `Authenticated as ${identity}, but no Search Console properties are visible to this account yet.`
    );
  }

  const chosenSite =
    args.site ||
    sites.find((s) => s.siteUrl.includes('neatbook.app'))?.siteUrl ||
    sites[0].siteUrl;
  const siteEntry = sites.find((s) => s.siteUrl === chosenSite);

  const endDate = isoDateDaysAgo(0);
  const startDate = isoDateDaysAgo(args.days);

  const [sitemapsRes, totalsRes, queriesRes, pagesRes, devicesRes, countriesRes, dailyRes] =
    await Promise.all([
      gscFetch(
        token,
        `https://www.googleapis.com/webmasters/v3/sites/${encodeURIComponent(chosenSite)}/sitemaps`
      ),
      queryAnalytics(token, chosenSite, { startDate, endDate }),
      queryAnalytics(token, chosenSite, { startDate, endDate, dimensions: ['query'], rowLimit: 25 }),
      queryAnalytics(token, chosenSite, { startDate, endDate, dimensions: ['page'], rowLimit: 25 }),
      queryAnalytics(token, chosenSite, { startDate, endDate, dimensions: ['device'], rowLimit: 10 }),
      queryAnalytics(token, chosenSite, { startDate, endDate, dimensions: ['country'], rowLimit: 10 }),
      queryAnalytics(token, chosenSite, { startDate, endDate, dimensions: ['date'], rowLimit: 90 }),
    ]);

  const inspections = [];
  if (args.inspect) {
    for (const inspectionUrl of KEY_URLS_TO_INSPECT) {
      try {
        const res = await gscFetch(
          token,
          'https://searchconsole.googleapis.com/v1/urlInspection/index:inspect',
          {
            method: 'POST',
            body: JSON.stringify({ inspectionUrl, siteUrl: chosenSite }),
          }
        );
        const idx = res.inspectionResult?.indexStatusResult || {};
        inspections.push({
          url: inspectionUrl,
          verdict: idx.verdict || 'UNKNOWN',
          coverageState: idx.coverageState || 'Unknown',
          indexingState: idx.indexingState || 'Unknown',
          lastCrawlTime: idx.lastCrawlTime || 'Never',
          googleCanonical: idx.googleCanonical || null,
          crawledAs: idx.crawledAs || null,
        });
      } catch (err) {
        inspections.push({
          url: inspectionUrl,
          verdict: 'ERROR',
          coverageState: err instanceof Error ? err.message : String(err),
        });
      }
    }
  }

  const report = {
    property: chosenSite,
    permissionLevel: siteEntry?.permissionLevel || 'unknown',
    identity,
    authSource,
    dateRange: { startDate, endDate, days: args.days },
    totals: totalsRes.rows?.[0] || { clicks: 0, impressions: 0, ctr: 0, position: 0 },
    sitemaps: sitemapsRes.sitemap || [],
    queries: queriesRes.rows || [],
    pages: pagesRes.rows || [],
    devices: devicesRes.rows || [],
    countries: countriesRes.rows || [],
    daily: dailyRes.rows || [],
    inspections,
  };

  if (args.json) {
    console.log(JSON.stringify(report, null, 2));
    return;
  }

  console.log(`\n=== Google Search Console Report: ${report.property} ===`);
  console.log(`Access: ${report.permissionLevel} (${report.identity})`);
  console.log(`Window: ${startDate} to ${endDate} (last ${args.days} days)\n`);

  const t = report.totals;
  console.log(
    `Totals: ${t.clicks} clicks | ${t.impressions} impressions | CTR ${formatPct(t.ctr)} | Avg pos ${t.position ? t.position.toFixed(1) : 'n/a'}`
  );

  console.log('\n--- Sitemaps ---');
  if (report.sitemaps.length === 0) {
    console.log('No sitemaps submitted.');
  } else {
    for (const sm of report.sitemaps) {
      const counts = (sm.contents || [])
        .map((c) => `${c.type}: ${c.submitted} submitted, ${c.indexed ?? 0} indexed`)
        .join('; ');
      console.log(
        `• ${sm.path} | errors=${sm.errors ?? 0} warnings=${sm.warnings ?? 0} | lastDownloaded=${sm.lastDownloaded || 'n/a'}${counts ? ` | ${counts}` : ''}`
      );
    }
  }

  console.log('\n--- Top Queries ---');
  if (report.queries.length === 0) {
    console.log('No query data yet.');
  } else {
    for (const r of report.queries) {
      console.log(
        `• "${r.keys[0]}" — ${r.clicks} clicks, ${r.impressions} impr, CTR ${formatPct(r.ctr)}, pos ${r.position.toFixed(1)}`
      );
    }
  }

  console.log('\n--- Top Pages ---');
  if (report.pages.length === 0) {
    console.log('No page data yet.');
  } else {
    for (const r of report.pages) {
      console.log(
        `• ${r.keys[0]} — ${r.clicks} clicks, ${r.impressions} impr, CTR ${formatPct(r.ctr)}, pos ${r.position.toFixed(1)}`
      );
    }
  }

  if (report.devices.length > 0) {
    console.log('\n--- Devices ---');
    for (const r of report.devices) {
      console.log(`• ${r.keys[0]}: ${r.clicks} clicks, ${r.impressions} impr, pos ${r.position.toFixed(1)}`);
    }
  }

  if (report.countries.length > 0) {
    console.log('\n--- Countries ---');
    for (const r of report.countries) {
      console.log(`• ${r.keys[0].toUpperCase()}: ${r.clicks} clicks, ${r.impressions} impr, pos ${r.position.toFixed(1)}`);
    }
  }

  if (report.daily.length > 0) {
    console.log('\n--- Daily Trend ---');
    for (const r of report.daily) {
      console.log(`• ${r.keys[0]}: ${r.clicks} clicks, ${r.impressions} impr, pos ${r.position.toFixed(1)}`);
    }
  }

  if (args.inspect) {
    console.log('\n--- Live URL Inspection ---');
    for (const item of report.inspections) {
      const canonicalNote = item.googleCanonical ? ` | googleCanonical=${item.googleCanonical}` : '';
      console.log(
        `• ${item.url}\n    verdict=${item.verdict} | state=${item.coverageState} | lastCrawl=${item.lastCrawlTime || 'Never'}${canonicalNote}`
      );
    }
  }
  console.log('');
}

main().catch((err) => {
  console.error(`\n[gsc-report] ${err instanceof Error ? err.message : String(err)}\n`);
  process.exit(1);
});
