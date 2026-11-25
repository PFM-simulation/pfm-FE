/* Real responsive controls and nested dialogs against a local deterministic API. */
const { build } = require('esbuild');
const { chromium } = require('playwright');
const { createServer } = require('node:http');
const { readFileSync, mkdtempSync } = require('node:fs');
const { join } = require('node:path');
const { tmpdir } = require('node:os');
const assert = require('node:assert/strict');
const postcss = require('postcss');
const tailwindcss = require('tailwindcss');
(async () => {
  let js = '', css = '', status = 'running';
  const requests = [];
  const artifacts = mkdtempSync(join(tmpdir(), 'pfm-admin-job-controls-'));
  const server = createServer((req, res) => {
    if (req.url.startsWith('/api/')) {
      requests.push([req.method, req.url]);
      if (req.url.endsWith('/pause-requests')) status = 'paused';
      if (req.url.endsWith('/resume-requests')) status = 'running';
      res.setHeader('Content-Type', 'application/json');
      res.end(JSON.stringify({ jobId: 'job', status, checkpoint: { operationId: 'epoch', snapshot: null, step: 100, time: '1', outputHistory: 'history' }, latest: null, canPause: status === 'running', canResume: status === 'paused', reason: null }));
    } else if (req.url === '/app.js') { res.setHeader('Content-Type', 'text/javascript'); res.end(js); }
    else if (req.url === '/app.css') { res.setHeader('Content-Type', 'text/css'); res.end(css); }
    else { res.setHeader('Content-Type', 'text/html'); res.end('<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="/app.css"><div id="root"></div><script src="/app.js"></script>'); }
  });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const url = `http://127.0.0.1:${server.address().port}`;
  let browser;
  try {
    const bundle = await build({ entryPoints: ['tests/fixtures/AdminJobControlsSurface.tsx'], bundle: true, write: false, platform: 'browser', jsx: 'automatic',
      define: { 'process.env.NODE_ENV': '"production"', 'process.env.NEXT_PUBLIC_PFM_API_URL': JSON.stringify(url), 'process.env': '{}' },
      plugins: [{ name: 'input-preview-fixture', setup(builder) {
        builder.onLoad({ filter: /JobInputPreview\.tsx$/ }, () => ({ contents: 'export const JobInputPreview = () => null;', loader: 'tsx' }));
      } }] });
    js = bundle.outputFiles[0].text;
    css = (await postcss([tailwindcss({ config: './tailwind.config.ts', content: ['./components/**/*.{ts,tsx}', './tests/fixtures/AdminJobControlsSurface.tsx'] })])
      .process(readFileSync('app/globals.css', 'utf8').replace(/^@import.*$/gm, ''), { from: undefined })).css;
    browser = await chromium.launch({ executablePath: process.env.PFM_TEST_CHROME, headless: true, args: ['--no-sandbox'] });
    for (const width of [1440, 390, 320]) {
      status = 'running';
      const page = await browser.newPage({ viewport: { width, height: 900 } });
      const errors = [];
      page.on('pageerror', error => errors.push(error.message));
      await page.goto(url);
      if (width < 768) await page.getByRole('button', { name: 'Show details for Administrator control fixture' }).click();
      assert.ok(await page.getByText('i019, i023', { exact: true }).filter({ visible: true }).count());
      await page.getByRole('button', { name: 'View details for Administrator control fixture' }).filter({ visible: true }).click();
      await page.getByRole('tab', { name: 'Jobs', exact: true }).click();
      await page.getByRole('button', { name: /^(Pause|일시중지)$/ }).click();
      let dialog = page.getByRole('dialog').last();
      await dialog.getByRole('button', { name: /^(Pause|일시중지)$/ }).click();
      await dialog.getByRole('button', { name: /^(Resume|재개)$/ }).waitFor();
      await page.screenshot({ path: join(artifacts, `${width}-paused.png`), fullPage: true });
      await page.keyboard.press('Escape');
      assert.ok(await page.getByRole('button', { name: 'Stop Job' }).isDisabled());
      await page.getByRole('button', { name: /^(Resume|재개)$/ }).click();
      dialog = page.getByRole('dialog').last();
      await dialog.getByRole('button', { name: /^(Resume|재개)$/ }).click();
      await dialog.getByRole('button', { name: /^(Pause|일시중지)$/ }).waitFor();
      await page.keyboard.press('Escape');
      await page.getByRole('button', { name: 'Stop Job' }).click();
      await page.getByText('Stop confirmation requested for job').waitFor();
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false);
      await page.screenshot({ path: join(artifacts, `${width}-resumed.png`), fullPage: true });
      assert.deepEqual(errors, []);
      await page.close();
    }
    assert.equal(requests.filter(([method, path]) => method === 'POST' && path.endsWith('/pause-requests')).length, 3);
    assert.equal(requests.filter(([method, path]) => method === 'POST' && path.endsWith('/resume-requests')).length, 3);
    console.log(JSON.stringify({ passed: true, widths: [1440, 390, 320], artifacts }));
  } finally { await browser?.close(); server.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
