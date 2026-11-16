/* Actual chat/source/evidence UI with mocked authenticated HTTP; no LLM or solver run. */
const { build } = require(process.env.ESBUILD_MODULE || 'esbuild');
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const { createServer } = require('node:http');
const { readFileSync, mkdirSync, writeFileSync } = require('node:fs');
const { join } = require('node:path');
const postcss = require('postcss');
const tailwindcss = require('tailwindcss');
const loadConfig = require('tailwindcss/loadConfig');
const assert = require('node:assert/strict');
const artifacts = process.env.PFM_FE_ARTIFACTS || '/tmp/pfm-research-inputs-browser';
const alfe = JSON.parse(readFileSync('tests/fixtures/researchInputAlfe.json', 'utf8'));
const alsi = JSON.parse(readFileSync('tests/fixtures/researchInputAlsi.json', 'utf8'));
const review = JSON.parse(readFileSync('tests/fixtures/researchEvidenceReview.json', 'utf8'));
const summary = packet => ({ analysisId: packet.analysis_id, contentSha256: 'a'.repeat(64), analysisVersion: packet.analysis_version,
  sourcesCount: packet.sources.length, casesCount: packet.cases.length, claimsCount: packet.claims.length, createdAt: '2026-11-15T01:00:00Z' });
(async () => {
  mkdirSync(artifacts, { recursive: true });
  const surface = await build({ bundle: true, write: false, platform: 'browser', jsx: 'automatic', format: 'iife', logLevel: 'silent', outdir: '/virtual',
    define: { 'process.env.NODE_ENV': '"production"', 'process.env.NEXT_PUBLIC_PFM_API_URL': '"https://fixture-api.invalid"', 'process.env': '{}' },
    entryPoints: ['tests/fixtures/ParameterEvidenceBrowserSurface.tsx'],
    loader: { '.module.css': 'local-css', '.woff': 'dataurl', '.woff2': 'dataurl', '.ttf': 'dataurl' } });
  const utility = await postcss([tailwindcss({ ...loadConfig(join(process.cwd(), 'tailwind.config.ts')), content: ['./components/**/*.{ts,tsx}', './tests/fixtures/ParameterEvidenceBrowserSurface.tsx'] })])
    .process(readFileSync('app/globals.css', 'utf8').replace(/^@import.*$/gm, '').replace(/@font-face\s*\{[^}]*\}/g, ''), { from: undefined });
  const css = utility.css + readFileSync('app/ui-preferences.css', 'utf8') + (surface.outputFiles.find(file => file.path.endsWith('.css'))?.text ?? '');
  const server = createServer((request, response) => {
    if (request.url === '/app.js') { response.setHeader('Content-Type', 'text/javascript'); response.end(surface.outputFiles.find(file => file.path.endsWith('.js')).text); }
    else response.end(`<html lang="en" data-ui-preferences="true"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><style>${css}</style><div id="root"></div><script src="/app.js"></script></html>`);
  });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const browser = await chromium.launch({ headless: true, executablePath: process.env.CHROMIUM_PATH }).catch(async error => { await new Promise(resolve => server.close(resolve)); throw error; });
  const results = [];
  try {
    for (const scenario of [{ name: 'pc', width: 1440, height: 1000 }, { name: 'mobile', width: 390, height: 844 }, { name: 'mobile-narrow', width: 320, height: 740 }]) {
      const context = await browser.newContext({ viewport: scenario, hasTouch: scenario.width < 768 });
      await context.addInitScript(() => { localStorage.setItem('app-language', 'en'); sessionStorage.setItem('access_token', 'browser-fixture-token'); });
      const page = await context.newPage(); page.setDefaultTimeout(10000);
      const packets = new Map(), posts = [], errors = [];
      page.on('pageerror', error => errors.push(error.message));
      await page.route('**/api/v1/**', async route => {
        const request = route.request(), url = new URL(request.url());
        assert.equal(request.headers().authorization, 'Bearer browser-fixture-token');
        if (url.pathname.endsWith('/research-inputs')) {
          if (request.method() === 'POST') {
            const packet = request.postDataJSON(); packets.set(packet.analysis_id, packet);
            await route.fulfill({ json: summary(packet) });
          } else await route.fulfill({ json: { items: [...packets.values()].map(summary) } });
        } else if (url.pathname.includes('/research-inputs/')) {
          const packet = packets.get(decodeURIComponent(url.pathname.split('/').pop()));
          assert.ok(packet); await route.fulfill({ json: { summary: summary(packet), package: packet } });
        } else if (url.pathname.endsWith('/research-evidence')) {
          await route.fulfill({ json: { status: 'available', review } });
        } else if (request.method() === 'POST' && url.pathname.endsWith('/messages')) {
          const body = request.postDataJSON(); posts.push(body); const index = posts.length;
          const base = { createdAt: '2026-11-15T01:00:00Z', status: 'completed' };
          await route.fulfill({ json: { userMessage: { ...base, messageId: `u${index}`, role: 'user', content: body.content },
            assistantMessage: { ...base, messageId: `m${index}`, role: 'assistant', content: body.researchSelection ? 'Source-linked draft review prepared.' : 'Independent equilibrium question received.',
              ...(body.researchSelection ? { researchEvidence: { status: 'recorded' } } : {}) }, simulationDraft: null } });
        } else throw new Error(`Unexpected route ${request.method()} ${url.pathname}`);
      });
      try {
        await page.goto(`http://127.0.0.1:${server.address().port}/`);
        const control = page.getByTestId('reviewed-reference-control');
        await control.locator(':scope > summary').click();
        await page.getByLabel('Import analysis JSON').setInputFiles({ name: 'analysis-alfe.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(alfe)) });
        await page.getByLabel('Source condition').selectOption('case-1');
        await page.getByRole('checkbox', { name: /Composition/ }).check();
        await page.getByRole('button', { name: 'Use selected values for the next message' }).click();
        assert.match(await control.locator(':scope > summary').innerText(), /fixture-alfe/);
        await page.screenshot({ path: join(artifacts, `${scenario.name}-selected.png`) });
        await control.locator(':scope > summary').click();
        await page.getByRole('textbox', { name: 'Simulation request message' }).fill('Complete a simulation draft from these source values.');
        const geometry = await page.locator('[data-workbench-chat-send]').evaluate(button => {
          const bounds = button.getBoundingClientRect(), hit = document.elementFromPoint(bounds.x + bounds.width / 2, bounds.y + bounds.height / 2);
          return { overflow: document.documentElement.scrollWidth > innerWidth + 1, inside: bounds.bottom <= innerHeight && bounds.right <= innerWidth, hit: hit === button || button.contains(hit) };
        });
        assert.deepEqual(geometry, { overflow: false, inside: true, hit: true });
        await page.locator('[data-workbench-chat-send]').click();
        await page.getByTestId('research-evidence-entry').locator(':scope > summary').click();
        await page.getByText('Draft mapping checked · Selected case').waitFor();
        await page.getByTestId('research-evidence-content').getByText('Composition (mass basis) · 1.6 wt% · Proposed for the draft').click();
        await page.getByTestId('research-evidence-content').getByText('Fe content was 1.6 wt%.', { exact: true }).waitFor();
        assert.deepEqual(posts[0].researchSelection, { analysisId: 'fixture-alfe', contentSha256: 'a'.repeat(64), caseId: 'case-1', claimIds: ['composition'] });
        assert.match(await page.getByTestId('research-evidence-content').innerText(), /Imported source claim/);
        assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));
        await page.screenshot({ path: join(artifacts, `${scenario.name}-review.png`) });
        await page.getByRole('textbox', { name: 'Simulation request message' }).fill('Plot equilibrium fractions for this composition.');
        await page.locator('[data-workbench-chat-send]').click();
        await page.getByText('Independent equilibrium question received.').waitFor();
        assert.equal('researchSelection' in posts[1], false);
        await page.reload();
        await control.locator(':scope > summary').click();
        await page.getByRole('option', { name: /Imported analysis.*fixture-alfe/ }).waitFor({ state: 'attached' });
        assert.equal(await page.getByLabel('Reference context (optional)').inputValue(), '');
        await page.getByLabel('Import analysis JSON').setInputFiles({ name: 'analysis-alsi.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(alsi)) });
        await page.getByRole('option', { name: /Imported analysis.*fixture-alsi/ }).waitFor({ state: 'attached' });
        await page.getByLabel('Source condition').selectOption('case-1');
        await page.getByRole('checkbox', { name: /Composition/ }).check();
        await page.getByRole('button', { name: 'Use selected values for the next message' }).click();
        assert.match(await control.locator(':scope > summary').innerText(), /fixture-alsi/);
        assert.deepEqual(errors, []);
        results.push({ ...scenario, result: 'PASS', importedPackages: packets.size, posts: posts.length, geometry });
      } catch (error) {
        await page.screenshot({ path: join(artifacts, `${scenario.name}-failure.png`) });
        results.push({ ...scenario, result: 'FAIL', error: error.message, errors });
      } finally { await context.close(); }
    }
    writeFileSync(join(artifacts, 'report.json'), JSON.stringify(results, null, 2));
    console.log(JSON.stringify(results, null, 2));
    assert.ok(results.every(result => result.result === 'PASS'), 'Research input browser verification failed');
  } finally { await browser.close(); await new Promise(resolve => server.close(resolve)); }
})().catch(error => { console.error(error); process.exitCode = 1; });
