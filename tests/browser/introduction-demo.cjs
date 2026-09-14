/* Production demo + Lenis/GSAP with an existing local MP4; no CMS or remote writes. */
const { build } = require('esbuild');
const { chromium } = require('playwright');
const { createServer } = require('node:http');
const { readFileSync, mkdirSync, writeFileSync } = require('node:fs');
const postcss = require('postcss');
const tailwindcss = require('tailwindcss');
const assert = require('node:assert/strict');

(async () => {
  const surface = await build({ bundle: true, write: false, platform: 'browser', jsx: 'automatic', outdir: '/virtual',
    entryPoints: ['tests/fixtures/IntroductionDemoSurface.tsx'], loader: { '.module.css': 'local-css' },
    define: { 'process.env.NODE_ENV': '"production"', 'process.env': '{}' } });
  const utility = await postcss([tailwindcss({ config: './tailwind.config.ts', content: ['./components/**/*.{ts,tsx}'] })])
    .process(readFileSync('app/globals.css', 'utf8').replace(/^@import.*$/gm, '').replace(/@font-face\s*\{[^}]*\}/g, ''), { from: undefined });
  const css = utility.css + surface.outputFiles.find(file => file.path.endsWith('.css')).text;
  const js = surface.outputFiles.find(file => file.path.endsWith('.js')).text;
  const video = readFileSync('public/videos/bg1-optimized.mp4');
  const server = createServer((request, response) => {
    if (request.url === '/app.js') { response.setHeader('Content-Type', 'text/javascript'); response.end(js); }
    else if (request.url.startsWith('/video.mp4')) {
      const send = () => {
        const range = /bytes=(\d+)-(\d*)/.exec(request.headers.range || '');
        const start = range ? Number(range[1]) : 0;
        const end = range?.[2] ? Math.min(Number(range[2]), video.length - 1) : video.length - 1;
        response.writeHead(range ? 206 : 200, { 'Content-Type': 'video/mp4', 'Accept-Ranges': 'bytes', 'Content-Length': end - start + 1,
          ...(range ? { 'Content-Range': `bytes ${start}-${end}/${video.length}` } : {}) });
        response.end(video.subarray(start, end + 1));
      };
      if (request.url.includes('delayed')) setTimeout(send, 500); else send();
    } else if (request.url === '/missing.mp4') { response.writeHead(404); response.end(); }
    else response.end(`<!doctype html><html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><style>${css}</style><div id="root"></div><script src="/app.js"></script></html>`);
  });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const browser = await chromium.launch({ headless: true });
  const base = `http://127.0.0.1:${server.address().port}`;
  const artifacts = 'test-results/introduction-demo'; mkdirSync(artifacts, { recursive: true });
  const results = [];
  try {
    for (const [width, height] of [[1920,1080], [1440,900], [1280,720], [1024,600], [360,640], [390,844], [430,932], [844,390]]) {
      const page = await browser.newPage({ viewport: { width, height }, hasTouch: width < 1024 });
      const errors = []; page.on('pageerror', error => errors.push(error.message));
      await page.goto(base);
      assert.equal(await page.locator('video[autoplay][loop][playsinline]').count(), 3);
      assert.equal(await page.locator('.pin-spacer').count(), 0);
      await page.waitForFunction(() => [...document.querySelectorAll('video')].every(v => v.readyState >= 2));
      await page.waitForTimeout(250);
      for (let index = 0; index < 3; index++) {
        const card = page.locator('[data-demo-card]').nth(index);
        await card.evaluate(card => { const r = card.getBoundingClientRect(); window.scrollTo({top: scrollY + r.top + r.height / 2 - innerHeight / 2, behavior: "instant"}); });
        await page.waitForFunction(index => { const video = document.querySelectorAll('video')[index]; return video.currentTime > .1 && !video.paused && video.muted; }, index, {timeout: 5000}).catch(async error => { console.log(await card.locator('video').evaluate(v => ({scrollY,root:document.scrollingElement?.tagName,html:document.documentElement.style.cssText,body:document.body.style.cssText,paused:v.paused,muted:v.muted,ready:v.readyState,time:v.currentTime,error:v.error?.code,auto:v.autoplay,rect:v.getBoundingClientRect().toJSON()}))); throw error; });
        for (const neighbor of [index - 1, index + 1].filter(i => i >= 0 && i < 3)) {
          const box = await page.locator('[data-demo-card]').nth(neighbor).boundingBox();
          assert.ok(box.y >= height || box.y + box.height <= 0, 'adjacent card outside viewport');
        }
        if (index === 0) await page.screenshot({ path: `${artifacts}/${width}-${height}-autoplay.png` });
        const before = await page.evaluate(() => scrollY);
        await page.mouse.move(width / 2, height / 2); await page.mouse.wheel(0, 120); await page.waitForTimeout(1500);
        assert.ok(await page.evaluate(() => scrollY) > before + 20, 'scroll stays available during playback');
        assert.equal(await page.evaluate(() => document.documentElement.style.overflow), '');
      }
      await page.locator('video').first().scrollIntoViewIfNeeded();
      await page.locator('video').first().evaluate(async video => { await video.play(); video.currentTime = video.duration - .15; });
      await page.waitForFunction(() => { const v = document.querySelector('video'); return v.currentTime < 1 && !v.paused; });
      await page.locator('video').first().evaluate(video => video.pause());
      assert.ok(await page.locator('video').first().evaluate(video => video.paused), 'native pause remains available');
      await page.locator('#toggle-demo').click();
      assert.equal(await page.evaluate(() => window.getDemoTriggers().length), 0);
      assert.deepEqual(errors, []); results.push({ width, height, passed: true }); console.log('PASS', width, height);
      await page.close();
    }
    writeFileSync(`${artifacts}/results.json`, JSON.stringify(results, null, 2));
  } finally { await browser.close(); server.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
