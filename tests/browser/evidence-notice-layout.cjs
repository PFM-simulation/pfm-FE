/* Production Workbench/notice/toolbar and CSS; no transport, user data, or simulated click dispatch. */
const { build } = require(process.env.ESBUILD_MODULE || 'esbuild');
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const { createServer } = require('node:http');
const { readFileSync, mkdirSync, writeFileSync } = require('node:fs');
const { join } = require('node:path');
const postcss = require('postcss');
const tailwindcss = require('tailwindcss');
const assert = require('node:assert/strict');
const artifacts = process.env.PFM_FE_ARTIFACTS || '/tmp/pfm-evidence-notice-layout';

async function hit(button) {
  await button.scrollIntoViewIfNeeded();
  return button.evaluate(element => {
    const r = element.getBoundingClientRect();
    const top = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2);
    return { x: r.x, y: r.y, width: r.width, height: r.height, hit: top === element || element.contains(top), covering: top?.outerHTML.slice(0, 160) };
  });
}
function overlap(a, b) { return Math.max(0, Math.min(a.x+a.width, b.x+b.width)-Math.max(a.x,b.x)) * Math.max(0, Math.min(a.y+a.height,b.y+b.height)-Math.max(a.y,b.y)); }
(async () => {
  mkdirSync(artifacts, { recursive: true });
  const surface = await build({ bundle: true, write: false, platform: 'browser', jsx: 'automatic', format: 'iife', logLevel: 'silent', outdir: '/virtual',
    define: { 'process.env.NODE_ENV': '"production"', 'process.env': '{}' }, entryPoints: ['tests/fixtures/EvidenceNoticeLayoutSurface.tsx'],
    loader: { '.module.css': 'local-css', '.woff': 'dataurl', '.woff2': 'dataurl', '.ttf': 'dataurl' } });
  const utility = await postcss([tailwindcss({ config: './tailwind.config.ts', content: ['./components/**/*.{ts,tsx}', './tests/fixtures/EvidenceNoticeLayoutSurface.tsx'] })])
    .process(readFileSync('app/globals.css', 'utf8').replace(/^@import.*$/gm, '').replace(/@font-face\s*\{[^}]*\}/g, ''), { from: undefined });
  const css = utility.css + readFileSync('app/ui-preferences.css', 'utf8') + surface.outputFiles.find(file => file.path.endsWith('.css')).text;
  const server = createServer((request, response) => {
    if (request.url === '/app.js') { response.setHeader('Content-Type', 'text/javascript'); response.end(surface.outputFiles.find(file => file.path.endsWith('.js')).text); }
    else response.end(`<html lang="ko" data-ui-preferences="true"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><style>${css}</style><div id="root"></div><script src="/app.js"></script></html>`);
  });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const browser = await chromium.launch({ headless: true, executablePath: process.env.CHROMIUM_PATH });
  const results = [];
  try {
    for (const scenario of [
      { name: 'pc', width: 1440, height: 1000, touch: false },
      { name: 'pc-narrow', width: 1440, height: 1000, touch: false, narrow: true },
      { name: 'tablet-touch', width: 1024, height: 768, touch: true },
      { name: 'mobile', width: 390, height: 844, touch: true },
      { name: 'mobile-landscape', width: 844, height: 390, touch: true },
    ]) {
      const context = await browser.newContext({ viewport: { width: scenario.width, height: scenario.height }, hasTouch: scenario.touch });
      const page = await context.newPage(); page.setDefaultTimeout(5000); const errors = [];
      page.on('pageerror', e => errors.push(e.message));
      try {
        await page.goto(`http://127.0.0.1:${server.address().port}/${scenario.narrow ? '?narrow=1' : ''}`);
        await page.getByTestId('evidence-frame-status').waitFor();
        await page.waitForFunction(() => document.readyState === 'complete');
        const close = page.getByRole('button', { name: '안내 닫기', exact: true });
        const fullscreen = page.getByRole('button', { name: '시각화 전체 화면으로 보기', exact: true });
        const closeRect = await hit(close);
        const mobile = scenario.width < 768 || scenario.name === 'mobile-landscape';
        assert.equal(await fullscreen.count(), mobile ? 0 : 1, 'Preserve existing mobile fullscreen policy');
        const fullRect = mobile ? null : await hit(fullscreen);
        await page.screenshot({ path: join(artifacts, `${scenario.name}-notice.png`) });
        assert.ok(closeRect.hit, `Notice close intercepted: ${JSON.stringify(closeRect)}`);
        if (fullRect) { assert.ok(fullRect.hit); assert.equal(overlap(closeRect, fullRect), 0, 'Close/fullscreen rectangles overlap'); }
        await close.click();
        assert.equal(await page.getByTestId('evidence-frame-status').count(), 0);
        await page.getByRole('button', { name: '안내 다시 표시' }).click();
        if (!mobile) {
          await fullscreen.click();
          assert.equal(await page.getByTestId('fullscreen-clicks').innerText(), '1');
          await page.getByRole('button', { name: '전체 화면 종료', exact: true }).click();
          assert.equal(await page.getByTestId('fullscreen-clicks').innerText(), '2');
        }
        await page.getByRole('button', { name: '맞춤', exact: true }).click();
        assert.equal(await page.getByTestId('toolbar-clicks').innerText(), '1');
        await page.getByRole('button', { name: '보기 UI 전환' }).click();
        assert.equal(await fullscreen.count(), 0);
        assert.ok((await hit(close)).hit);
        await close.click();
        assert.equal(await page.getByTestId('preserved-viewer').count(), 1);
        assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));
        assert.deepEqual(errors, []);
        results.push({ ...scenario, closeRect, fullRect, result: 'PASS' });
      } catch (error) { results.push({ ...scenario, result: 'FAIL', error: error.message }); }
      finally { await context.close(); }
    }
    writeFileSync(join(artifacts, 'report.json'), JSON.stringify(results, null, 2));
    console.log(JSON.stringify(results, null, 2));
    assert.ok(results.every(result => result.result === 'PASS'), 'Layout/pointer regression failed');
  } finally { await browser.close(); await new Promise(resolve => server.close(resolve)); }
})().catch(error => { console.error(error); process.exitCode = 1; });
