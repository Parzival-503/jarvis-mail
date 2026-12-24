#!/usr/bin/env node
/**
 * Static website check: serves a folder, opens every .html page in Chromium
 * (desktop and phone), and fails on page crashes, console errors, missing files
 * (images, CSS, scripts) and internal links that point nowhere. Screenshots go to
 * verify-output/ next to this script's repo root (gitignored).
 *
 *   node tools/verify-site.cjs                 # the default site folder
 *   node tools/verify-site.cjs path/to/site    # another folder
 *   node tools/verify-site.cjs --pages index.html pricing.html
 *
 * Outside requests (fonts, analytics, CDNs) are ignored: only this site's own
 * files are judged.
 */
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');

let chromium;
try {
  ({ chromium } = require('playwright'));
} catch {
  console.error('Playwright is not installed here. Once: npx playwright install chromium && npm i --no-save playwright');
  process.exit(2);
}

const REPO = path.resolve(__dirname, '..');
const DEFAULT_SITE = '.';
// Files that are known to be missing on purpose (say why). They print as "known"
// instead of failing the check. Remove an entry once the file exists.
const KNOWN_MISSING = [];
const TYPES = { '.html': 'text/html', '.css': 'text/css', '.js': 'text/javascript', '.mjs': 'text/javascript', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.gif': 'image/gif', '.ico': 'image/x-icon', '.woff2': 'font/woff2', '.woff': 'font/woff', '.txt': 'text/plain', '.xml': 'application/xml', '.mp4': 'video/mp4', '.webm': 'video/webm', '.pdf': 'application/pdf', '.webmanifest': 'application/manifest+json' };

function listPages(root) {
  const out = [];
  const walk = (dir) => {
    for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
      if (e.name.startsWith('.') || e.name === 'node_modules') continue;
      const p = path.join(dir, e.name);
      if (e.isDirectory()) walk(p);
      else if (e.name.endsWith('.html')) out.push(path.relative(root, p).split(path.sep).join('/'));
    }
  };
  walk(root);
  return out.sort();
}

function resolveFile(root, urlPath) {
  let p = decodeURIComponent(urlPath.split('?')[0].split('#')[0]);
  let f = path.join(root, p);
  if (!f.startsWith(root)) return null;
  if (fs.existsSync(f) && fs.statSync(f).isDirectory()) f = path.join(f, 'index.html');
  if (!fs.existsSync(f) && fs.existsSync(f + '.html')) f += '.html'; // clean URLs (Cloudflare/Vercel style)
  return fs.existsSync(f) && fs.statSync(f).isFile() ? f : null;
}

function serve(root) {
  const server = http.createServer((req, res) => {
    const f = resolveFile(root, new URL(req.url, 'http://x').pathname);
    if (!f) { res.writeHead(404); res.end('not found'); return; }
    res.writeHead(200, { 'content-type': TYPES[path.extname(f).toLowerCase()] || 'application/octet-stream' });
    fs.createReadStream(f).pipe(res);
  });
  return new Promise((ok) => server.listen(0, '127.0.0.1', () => ok(server)));
}

async function main() {
  const args = process.argv.slice(2);
  const pi = args.indexOf('--pages');
  const pagesArg = pi >= 0 ? args.slice(pi + 1) : [];
  const siteArg = (pi >= 0 ? args.slice(0, pi) : args)[0];
  const root = path.resolve(REPO, siteArg || DEFAULT_SITE);
  const pages = pagesArg.length ? pagesArg : listPages(root).filter((p) => !p.includes('/'));
  const out = path.join(REPO, 'verify-output');
  fs.mkdirSync(out, { recursive: true });
  const server = await serve(root);
  const base = `http://127.0.0.1:${server.address().port}`;
  const browser = await chromium.launch();
  let failed = 0;
  try {
    for (const page of pages) {
      const problems = new Set();
      for (const size of [{ n: 'desktop', w: 1440, h: 900 }, { n: 'phone', w: 390, h: 844 }]) {
        const tab = await browser.newPage({ viewport: { width: size.w, height: size.h } });
        tab.on('pageerror', (e) => problems.add(`crash: ${String(e.message || e).slice(0, 200)}`));
        tab.on('console', (m) => {
          if (m.type() === 'error' && !m.text().startsWith('Failed to load resource')) problems.add(`console: ${m.text().slice(0, 200)}`);
        });
        tab.on('response', (r) => { if (r.url().startsWith(base) && r.status() >= 400) problems.add(`missing file: ${r.url().slice(base.length)}`); });
        await tab.goto(`${base}/${page}`, { waitUntil: 'load', timeout: 30000 }).catch((e) => problems.add(`load: ${e.message}`));
        await tab.waitForTimeout(500);
        if (size.n === 'desktop') {
          const links = await tab.$$eval('a[href]', (as) => as.map((a) => a.getAttribute('href')));
          for (const href of links) {
            if (!href || /^(https?:|mailto:|tel:|#|javascript:|data:|sms:|[a-z]+:)/i.test(href)) continue;
            const target = new URL(href, `${base}/${page}`);
            if (!resolveFile(root, target.pathname)) {
              const rel = target.pathname.replace(/^\//, '');
              if (KNOWN_MISSING.some((k) => rel.startsWith(k))) console.log(`        (known missing: ${href})`);
              else problems.add(`broken link: ${href}`);
            }
          }
        }
        await tab.screenshot({ path: path.join(out, `${page.replace(/\//g, '__').replace(/\.html$/, '')}-${size.n}.png`) });
        await tab.close();
      }
      if (problems.size) failed += 1;
      console.log(`${problems.size ? 'FAIL' : 'PASS'}  ${page}`);
      for (const p of problems) console.log(`        - ${p}`);
    }
  } finally {
    await browser.close();
    server.close();
  }
  console.log(`\n${pages.length - failed}/${pages.length} pages clean. Screenshots: verify-output/`);
  process.exit(failed ? 1 : 0);
}

main().catch((e) => { console.error(e); process.exit(1); });
