/* Production quality component and CSS with synthetic source records. No deployed-service assertion. */
const { build } = require(process.env.ESBUILD_MODULE || 'esbuild');
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const { createServer } = require('node:http');
const { readFileSync, mkdirSync, writeFileSync } = require('node:fs');
const { join } = require('node:path');
const postcss = require('postcss');
const tailwindcss = require('tailwindcss');
const assert = require('node:assert/strict');

(async () => {
  const artifacts = process.env.PFM_FE_ARTIFACTS || '/tmp/pfm-result-quality-assessment';
  mkdirSync(artifacts, { recursive: true });
  const bundle = await build({ bundle: true, write: false, platform: 'browser', jsx: 'automatic', format: 'iife', logLevel: 'silent',
    define: { 'process.env.NODE_ENV': '"production"' }, entryPoints: ['tests/fixtures/ResultQualityAssessmentSurface.tsx'] });
  const css = await postcss([tailwindcss({ config: './tailwind.config.ts', content: ['./components/simulation/evidence/ResultQualityDetails.tsx', './tests/fixtures/ResultQualityAssessmentSurface.tsx'] })])
    .process(readFileSync('app/globals.css', 'utf8').replace(/^@import.*$/gm, '').replace(/@font-face\s*\{[^}]*\}/g, ''), { from: undefined });
  const server = createServer((request, response) => {
    if (request.url === '/app.js') { response.setHeader('Content-Type', 'text/javascript'); response.end(bundle.outputFiles[0].text); }
    else response.end(`<html lang="ko"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><style>${css.css}</style><div id="root"></div><script src="/app.js"></script></html>`);
  });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const browser = await chromium.launch({ headless: true, executablePath: process.env.CHROMIUM_PATH });
  const results = [];
  try {
    for (const width of [1440, 390, 320]) {
      const context = await browser.newContext({ viewport: { width, height: 900 }, hasTouch: width < 768 });
      const page = await context.newPage();
      const errors = [];
      page.on('pageerror', error => errors.push(error.message));
      for (const scenario of ['success', 'failure', 'abstain', 'legacy', 'invalid']) {
        await page.goto(`http://127.0.0.1:${server.address().port}/?scenario=${scenario}`);
        await page.getByRole('heading', { name: '수치 품질 관측', exact: true }).waitFor();
        const panel = page.getByRole('region', { name: '선택 프레임 수치 검사', exact: true });
        const status = { success: '통과', failure: '실패', abstain: '판단 보류' }[scenario];
        assert.equal(await panel.count(), status ? 1 : 0);
        if (status) {
          assert.equal(await panel.getByText(`수치 검사: ${status}`, { exact: true }).count(), 1);
          assert.equal(await panel.getByText('물리적 타당성: 판단 보류', { exact: true }).count(), 1);
          assert.equal(await panel.getByRole('listitem').count(), { success: 1, failure: 3, abstain: 2 }[scenario]);
        }
        assert.equal(await page.getByText(scenario === 'failure' ? '75% (3개)' : '60% (3개)', { exact: true }).count(), 1);
        assert.equal(await page.getByRole('button').count(), 0);
        assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), 'Horizontal overflow');
        await page.getByText('측정 한계 원문', { exact: true }).click();
        assert.equal(await page.locator('details[open]').count(), 1);
        assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));
        assert.deepEqual(errors, []);
        if (scenario === 'failure') await page.screenshot({ path: join(artifacts, `quality-${width}.png`), fullPage: true });
        results.push({ width, scenario, result: 'PASS' });
      }
      await context.close();
    }
    writeFileSync(join(artifacts, 'report.json'), JSON.stringify(results, null, 2));
    console.log(JSON.stringify(results));
  } finally { await browser.close(); await new Promise(resolve => server.close(resolve)); }
})().catch(error => { console.error(error); process.exitCode = 1; });
