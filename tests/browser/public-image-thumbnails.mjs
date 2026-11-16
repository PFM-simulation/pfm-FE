/* Run against a local Next server. Only reads public pages; no login or mutations. */
import { chromium } from 'playwright';
import assert from 'node:assert/strict';
import { mkdtemp, readFile, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';

const base = process.argv[2] || 'http://127.0.0.1:3108';
const artifactDir = await mkdtemp(path.join(os.tmpdir(), 'pfm-public-thumbnails-browser-'));
const routes = ['/', '/introduction', '/people/professor', '/people/emeritus', '/people/members',
  '/people/alumni', '/research/pfm', '/research/films', '/research/biodegradable', '/publications',
  '/board/gallery', '/board/news', '/contact', '/pfm_chat/login'];
const browser = await chromium.launch({ headless: true });
const report = [];
const manifest = JSON.parse(await readFile('lib/publicImageThumbnails.json', 'utf8'));
const originalOnlyUrls = new Set(manifest.filter(item => !item.variants.some(variant => variant.src === item.sourceUrl))
  .map(item => item.sourceUrl));

try {
  // Include a real public detail record when the configured CMS has one.
  for (const [resource, route] of [['gallery', '/board/gallery'], ['notices', '/board/news']]) {
    const response = await fetch(`${base}/api/v1/cms/${resource}?page=1&size=1`);
    assert.ok(response.ok, `${resource} public query: ${response.status}`);
    const data = await response.json();
    if (data.items[0]) routes.push(`${route}/${data.items[0].id}`);
  }
  for (const width of [390, 1440]) {
    const context = await browser.newContext({ viewport: { width, height: 900 }, deviceScaleFactor: 2,
      reducedMotion: 'reduce' });
    const page = await context.newPage();
    page.setDefaultTimeout(15000);
    for (const route of routes) {
      const errors = [];
      const recordError = error => errors.push(error.message);
      page.on('pageerror', recordError);
      const response = await page.goto(base + route, { waitUntil: 'domcontentloaded', timeout: 60000 });
      assert.ok(response.ok(), `${route}: HTTP ${response.status()}`);
      await page.waitForLoadState('networkidle', { timeout: 12000 }).catch(() => {});
      const firstPopup = page.getByRole('dialog').filter({ has: page.locator('img') });
      if (await firstPopup.count()) await page.keyboard.press('Escape');
      // Visit each rendered image so native lazy loading actually runs.
      const images = page.locator('img');
      for (let i = 0; i < await images.count(); i += 1) {
        const image = images.nth(i);
        if (!await image.isVisible()) continue;
        await image.scrollIntoViewIfNeeded();
        await image.evaluate(element => Promise.race([
          element.decode().catch(() => {}), new Promise(resolve => setTimeout(resolve, 5000)),
        ]));
      }
      const state = await page.locator('img').evaluateAll(elements => elements.map(image => ({
        src: image.currentSrc || image.src, loaded: image.complete && image.naturalWidth > 0,
        visible: image.getBoundingClientRect().width > 0 && image.getBoundingClientRect().height > 0,
        responsive: image.hasAttribute('srcset'),
      })));
      const optimized = state.filter(image => /\/images\/(thumbnails|home-papers)\//.test(image.src));
      assert.ok(optimized.length > 0, `${route}: no static derivative selected`);
      assert.ok(optimized.every(image => image.loaded || !image.visible), `${route}: failed derivative`);
      const unexpectedOriginals = state.filter(image => image.visible && originalOnlyUrls.has(
        image.src.startsWith(base + '/') ? new URL(image.src).pathname : image.src,
      ));
      assert.deepEqual(unexpectedOriginals, [], `${route}: known images still download originals`);
      assert.deepEqual(errors, [], `${route}: browser errors`);
      await page.evaluate(() => window.scrollTo(0, 0));
      await page.screenshot({ path: path.join(artifactDir, `${width}-${route.replace(/\W/g, '_') || 'home'}.png`) });
      report.push({ width, route, optimized: optimized.length, images: state });
      page.off('pageerror', recordError);
      console.log(`PASS ${width}px ${route}: ${optimized.length} static images`);
    }
    await context.close();
  }
  await writeFile(path.join(artifactDir, 'report.json'), JSON.stringify(report, null, 2));
  console.log(artifactDir);
} finally {
  await browser.close();
}
