/* Pass a completed real Lab worker run directory (result.json and four artifacts).
 * Only an isolated local HTTP fixture is used. No production service is called.
 */
const { chromium } = require(process.env.PFM_PLAYWRIGHT_MODULE || 'playwright');
const { build } = require(process.env.PFM_ESBUILD_MODULE || 'esbuild');
const { readFileSync, writeFileSync, mkdtempSync } = require('node:fs');
const { join } = require('node:path');
const { tmpdir } = require('node:os');
const { createServer } = require('node:http');
const assert = require('node:assert/strict');
const postcss = require('postcss');
const tailwindcss = require('tailwindcss');

(async () => {
  const source = process.argv[2];
  const summary = Object.fromEntries(Object.entries(JSON.parse(readFileSync(join(source, 'result.json'), 'utf8')))
    .map(([key, value]) => [key.replace(/_([a-z])/g, (_, letter) => letter.toUpperCase()), value]));
  const artifacts = mkdtempSync(join(tmpdir(), 'pfm-interface-thickness-browser-'));
  const base = '/api/v1/results/fixture/derived-outputs/interface-thickness';
  let started = false, polls = 0, posts = 0, bundle, css;
  const state = status => ({ status, createdAt: '2026-12-16T00:00:00Z', updatedAt: '2026-12-16T00:01:00Z',
    done: status === 'completed' ? summary.nFrames : 0, total: summary.nFrames, frame: null, frameStatus: null,
    errorCode: null, errorMessage: null, summary: status === 'completed' ? summary : null });
  const server = createServer((request, response) => {
    if (request.url.startsWith('/api/')) {
      assert.equal(request.headers.authorization, 'Bearer interface-thickness-browser-test');
      if (request.url === base) {
        response.setHeader('Content-Type', 'application/json');
        if (request.method === 'POST') { started = true; posts++; response.statusCode = 202; response.end(JSON.stringify(state('queued'))); }
        else if (!started) { response.statusCode = 404; response.end(JSON.stringify({ error: { code: 'NOT_FOUND', message: 'No analysis yet', details: { upstreamStatus: 404 } } })); }
        else { polls++; response.end(JSON.stringify(state(polls === 1 ? 'running' : 'completed'))); }
        return;
      }
      const filename = request.url.slice(`${base}/files/`.length);
      assert.ok(['summary.json', 'frames.csv', 'points.csv', 'thickness_vs_frame.png'].includes(filename));
      response.setHeader('Content-Type', filename.endsWith('.png') ? 'image/png' : filename.endsWith('.json') ? 'application/json' : 'text/csv');
      response.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
      response.end(readFileSync(join(source, filename)));
    } else if (request.url === '/app.js') {
      response.setHeader('Content-Type', 'text/javascript'); response.end(bundle);
    } else {
      started = false; polls = 0; posts = 0;
      response.setHeader('Content-Type', 'text/html');
      response.end(`<html lang="ko"><head><meta name="viewport" content="width=device-width,initial-scale=1"><style>${css}</style></head><body><div id="root"></div><script src="/app.js"></script></body></html>`);
    }
  });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const origin = `http://127.0.0.1:${server.address().port}`;
  let browser;
  try {
    const built = await build({ entryPoints: ['tests/fixtures/InterfaceThicknessSurface.tsx'], bundle: true, write: false,
      outdir: '/virtual', platform: 'browser', jsx: 'automatic', define: {
        'process.env.NODE_ENV': '"production"', 'process.env': JSON.stringify({ NEXT_PUBLIC_PFM_API_BASE_URL: origin }),
      }, loader: { '.module.css': 'local-css' } });
    bundle = built.outputFiles.find(file => file.path.endsWith('.js')).text;
    const utility = await postcss([tailwindcss({ config: './tailwind.config.ts',
      content: ['./components/**/*.{ts,tsx}', './tests/fixtures/InterfaceThicknessSurface.tsx'] })])
      .process(readFileSync('app/globals.css', 'utf8').replace(/^@import.*$/gm, '').replace(/@font-face\s*\{[^}]*\}/g, ''), { from: undefined });
    css = utility.css + readFileSync('app/ui-preferences.css', 'utf8')
      + built.outputFiles.find(file => file.path.endsWith('.css')).text;
    browser = await chromium.launch({ headless: true, executablePath: process.env.PFM_CHROMIUM_PATH });
    const results = [];
    for (const width of [320, 375, 1440]) {
      const context = await browser.newContext({ viewport: { width, height: 900 }, hasTouch: width < 768, acceptDownloads: true });
      await context.addInitScript(() => Object.defineProperty(window, 'showSaveFilePicker', {value: undefined, configurable: true}));
      const page = await context.newPage();
      const errors = [];
      page.on('pageerror', error => errors.push(error.message));
      // 운영 서버의 미등록 경로 응답을 재현한 다음 정상 서버로 복구한다.
      await page.route('**' + base, route => route.fulfill({ status: 404, json: { detail: 'Not Found' } }), { times: 1 });
      await page.goto(origin);
      const shortcut = page.getByRole('toolbar', { name: '분석 도구 바로가기' })
        .getByRole('button', { name: '계면 두께 분석' });
      await shortcut.waitFor({ timeout: 5000 });
      if (width < 768) {
        const box = await shortcut.boundingBox();
        assert.ok(box.width >= 44 && box.height >= 44);
        await shortcut.tap();
      } else {
        await shortcut.hover();
        const tooltip = page.getByRole('tooltip', { name: '계면 두께 분석' });
        await tooltip.waitFor({ timeout: 3000 });
        const bounds = await tooltip.boundingBox();
        const icon = await shortcut.boundingBox();
        assert.ok(Math.abs(bounds.x + bounds.width - (icon.x + icon.width)) <= 5);
        assert.ok(bounds.y >= icon.y + icon.height && bounds.y <= icon.y + icon.height + 10);
        await page.screenshot({ path: join(artifacts, 'shortcut.png'), clip: { x: width - 310, y: 40, width: 310, height: 285 } });
        await shortcut.click();
      }
      await page.getByRole('dialog', { name: '계면 두께 분석' }).waitFor({ timeout: 3000 });
      await page.getByText(/API 배포 상태/).waitFor({ timeout: 3000 });
      assert.ok(await page.getByRole('button', { name: '분석 시작' }).isDisabled());
      assert.equal(posts, 0);
      await page.route('**' + base, route => route.fulfill({ status: 502, body: 'Bad gateway' }), { times: 1 });
      await page.getByRole('button', { name: '상태 다시 확인' }).click();
      await page.getByRole('alert').filter({ hasText: /상태를 다시 확인.*502/ }).waitFor({ timeout: 3000 });
      assert.ok(await page.getByRole('button', { name: '분석 시작' }).isDisabled());
      assert.equal(posts, 0);
      await page.getByRole('button', { name: '상태 다시 확인' }).click();
      await page.getByRole('button', { name: '분석 시작', disabled: false }).waitFor();
      assert.equal(posts, 0);
      await page.getByRole('button', { name: '분석 시작' }).click();
      await page.getByText(/분석 완료/).waitFor({ timeout: 10000 });
      await page.waitForFunction(() => document.querySelector('img')?.naturalWidth > 0);
      assert.equal(posts, 1);
      const geometry = await page.evaluate(() => ({ viewport: innerWidth, document: document.documentElement.scrollWidth }));
      assert.ok(geometry.document <= geometry.viewport + 1, JSON.stringify(geometry));
      assert.ok(await page.getByRole('dialog').evaluate(node => node.scrollWidth <= node.clientWidth + 1));
      await page.screenshot({ path: join(artifacts, `${width}.png`), fullPage: true });
      for (const [filename, label] of [['summary.json', '요약 JSON'],
        ['points.csv', '측정점별 계면 두께 CSV'], ['thickness_vs_frame.png', '계면 두께 그래프 PNG']]) {
        const [download] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: label }).click()]);
        assert.equal(download.suggestedFilename(), filename === 'points.csv' ? 'interface_thickness_by_point.csv' : filename);
        assert.deepEqual(readFileSync(await download.path()), readFileSync(join(source, filename)));
      }
      await page.keyboard.press('Escape');
      await page.getByRole('dialog').waitFor({ state: 'hidden' });
      assert.deepEqual(errors, []);
      results.push({ width, passed: true, posts, polls, geometry, downloads: 3 });
      await context.close();
    }
    writeFileSync(join(artifacts, 'results.json'), JSON.stringify(results, null, 2));
    console.log(JSON.stringify({ artifacts, results }, null, 2));
  } finally {
    await browser?.close();
    await new Promise(resolve => server.close(resolve));
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
