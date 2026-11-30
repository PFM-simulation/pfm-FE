/* Actual ChatPanel and CSS with synthetic status transitions, not deployed-service validation. */
const { build } = require(process.env.ESBUILD_MODULE || 'esbuild');
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const { createServer } = require('node:http');
const { readFileSync, mkdirSync, writeFileSync } = require('node:fs');
const { join } = require('node:path');
const postcss = require('postcss');
const tailwindcss = require('tailwindcss');
const assert = require('node:assert/strict');

(async () => {
  const artifacts = process.env.PFM_FE_ARTIFACTS || '/tmp/pfm-chat-processing-failure';
  mkdirSync(artifacts, { recursive: true });
  const bundle = await build({ bundle: true, write: false, platform: 'browser', jsx: 'automatic', format: 'iife', logLevel: 'silent', outdir: '/virtual',
    define: { 'process.env.NODE_ENV': '"production"', 'process.env': '{}' }, entryPoints: ['tests/fixtures/ChatProcessingFailureSurface.tsx'],
    loader: { '.module.css': 'local-css', '.woff': 'dataurl', '.woff2': 'dataurl', '.ttf': 'dataurl' } });
  const css = await postcss([tailwindcss({ config: './tailwind.config.ts', content: ['./components/**/*.{ts,tsx}', './tests/fixtures/ChatProcessingFailureSurface.tsx'] })])
    .process(readFileSync('app/globals.css', 'utf8').replace(/^@import.*$/gm, '').replace(/@font-face\s*\{[^}]*\}/g, ''), { from: undefined });
  const server = createServer((request, response) => {
    if (request.url === '/app.js') { response.setHeader('Content-Type', 'text/javascript'); response.end(bundle.outputFiles.find(file => file.path.endsWith('.js')).text); }
    else response.end(`<html lang="ko"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><style>${css.css}${bundle.outputFiles.find(file => file.path.endsWith('.css')).text}</style><div id="root"></div><script src="/app.js"></script></html>`);
  });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const browser = await chromium.launch({ headless: true, executablePath: process.env.CHROMIUM_PATH });
  const results = [];
  try {
    for (const width of [1440, 390, 320]) for (const language of ['ko', 'en']) {
      const context = await browser.newContext({ viewport: { width, height: 900 }, hasTouch: width < 768 });
      const page = await context.newPage();
      const errors = [];
      page.on('pageerror', error => errors.push(error.message));
      await page.goto(`http://127.0.0.1:${server.address().port}/`);
      if (language === 'en') await page.getByRole('button', { name: 'English', exact: true }).click();
      const log = page.getByRole('log');
      const failedLabel = language === 'ko' ? '답변 처리 실패' : 'Response failed';
      const sentLabel = language === 'ko' ? '전송됨' : 'Sent';
      const send = page.getByRole('button', { name: language === 'ko' ? '메시지 전송' : 'Send message', exact: true });
      await log.getByText(failedLabel, { exact: true }).waitFor();
      assert.equal(await log.getByRole('alert').count(), 1);
      assert.equal(await log.getByText(sentLabel, { exact: true }).count(), 0);
      assert.equal(await log.getByRole('button').count(), 0);
      assert.ok(await send.isEnabled());
      await page.screenshot({ path: join(artifacts, `failure-${width}-${language}.png`), fullPage: true });
      await page.getByRole('button', { name: 'Pending fixture' }).click();
      assert.ok(await send.isDisabled());
      assert.equal(await log.getByRole('alert').count(), 0);
      await page.getByRole('button', { name: 'Completed fixture' }).click();
      assert.ok(await send.isEnabled());
      assert.equal(await log.getByText(sentLabel, { exact: true }).count(), 1);
      await page.getByRole('button', { name: 'Failed fixture' }).click();
      assert.equal(await log.getByRole('alert').count(), 1);
      assert.equal(await log.locator('[data-chat-role="user"]').count(), 1);
      assert.equal(await page.getByTestId('send-count').innerText(), '0');
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));
      assert.deepEqual(errors, []);
      results.push({ width, language, result: 'PASS' });
      await context.close();
    }
    writeFileSync(join(artifacts, 'report.json'), JSON.stringify(results, null, 2));
    console.log(JSON.stringify(results));
  } finally { await browser.close(); await new Promise(resolve => server.close(resolve)); }
})().catch(error => { console.error(error); process.exitCode = 1; });
