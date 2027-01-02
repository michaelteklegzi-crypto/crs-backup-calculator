import { describe, it, expect, beforeAll } from 'vitest';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { join } from 'node:path';

const pub = join(__dirname, '..', 'public');
const vercel = JSON.parse(readFileSync(join(__dirname, '..', 'vercel.json'), 'utf8'));
let pages = [];

// The file an address is served from, following vercel.json the way crs-worldwide.com does
const fileFor = (path) => {
  if (path === '/calculator') return 'app';
  if (path === '/') return 'site/index.html';
  for (const { source, destination, has } of vercel.rewrites) {
    if (has || source === '/') continue;
    const m = path.match(new RegExp(`^${source.replace(/:path\*/, '.*').replace(/:slug/, '([^/]+)')}$`));
    if (m) return destination.replace(':slug', m[1]).slice(1);
  }
  return path.slice(1);
};

describe('company site', () => {
  beforeAll(() => {
    execFileSync('node', [join(__dirname, '..', 'site-src', 'build.mjs')]);
    pages = readdirSync(join(pub, 'site'), { recursive: true }).filter((f) => f.endsWith('.html')).map((f) => join('site', f)).concat('404.html')
      .map((f) => [f, readFileSync(join(pub, f), 'utf8')]);
  });

  it('links only to pages, anchors and files that exist', () => {
    const missing = [];
    for (const [file, html] of pages) {
      for (const [, url] of html.matchAll(/(?:href|src)="([^"]+)"/g)) {
        if (/^(https?:|mailto:|tel:)/.test(url)) continue;
        const [path, hash] = url.split('#');
        const target = path ? fileFor(path.split('?')[0]) : file;
        if (target === 'app') continue;
        if (!existsSync(join(pub, target))) missing.push(`${file}: ${url}`);
        else if (hash && !readFileSync(join(pub, target), 'utf8').includes(`id="${hash}"`)) missing.push(`${file}: ${url}`);
      }
    }
    expect(missing).toEqual([]);
  });

  it('gives every page one h1, its own title and description, and alt text', () => {
    const titles = new Set();
    for (const [file, html] of pages) {
      expect(html.match(/<h1/g), file).toHaveLength(1);
      expect(html, file).toMatch(/<meta name="description" content="[^"]{20,170}">/);
      // An empty alt is only for a client logo with the name written beside it
      expect(html.replace(/<img[^>]* alt=""[^>]*><span>[^<]+<\/span>/g, '').match(/<img(?![^>]* alt="[^"]+")/g), file).toBeNull();
      expect(html, file).not.toMatch(/undefined|NaN|\[object/);
      titles.add(html.match(/<title>(.*?)<\/title>/)[1]);
    }
    expect(titles.size).toBe(pages.length);
  });

  it('loads scripts only from our own address', () => {
    for (const [file, html] of pages) {
      for (const [, src] of html.matchAll(/<script[^>]* src="([^"]+)"/g)) expect(src, file).toBe('/site/site.js');
    }
  });

  it('lists every public page in the sitemap', () => {
    const map = readFileSync(join(pub, 'sitemap.xml'), 'utf8');
    for (const [, html] of pages) {
      const url = html.match(/rel="canonical" href="([^"]+)"/)?.[1];
      if (url) expect(map).toContain(`<loc>${url}</loc>`);
    }
  });
});
