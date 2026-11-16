/* Production chat and evidence components/HTTP adapters. No live user data or model calls. */
const { build } = require(process.env.ESBUILD_MODULE || 'esbuild');
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const { createServer } = require('node:http');
const { readFileSync, mkdirSync, writeFileSync } = require('node:fs');
const { join } = require('node:path');
const postcss = require('postcss');
const tailwindcss = require('tailwindcss');
const loadConfig = require('tailwindcss/loadConfig');
const assert = require('node:assert/strict');
const artifacts = process.env.PFM_FE_ARTIFACTS || '/tmp/pfm-parameter-evidence-browser';
const fixture = JSON.parse(readFileSync('tests/fixtures/parameterEvidence.json', 'utf8'));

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
      const errors = [], posts = [], reads = [];
      let composerGeometry = null;
      let status = 'current', fail = false;
      page.on('pageerror', error => errors.push(error.message));
      await page.route('**/api/v1/**', async route => {
        const request = route.request();
        assert.equal(request.headers().authorization, 'Bearer browser-fixture-token');
        if (request.url().endsWith('/research-inputs')) { await route.fulfill({ json: { items: [] } }); return; }
        if (request.method() === 'POST') {
          const body = request.postDataJSON(); posts.push(body);
          const suffix = posts.length;
          const message = { createdAt: '2026-10-26T12:00:00Z', status: 'completed' };
          await route.fulfill({ json: { userMessage: { ...message, messageId: `u${suffix}`, role: 'user', content: body.content },
            assistantMessage: { ...message, messageId: `m${suffix}`, role: 'assistant', content: body.referenceSelection ? 'Prepared a parameter draft from the selected paper and saved reference settings. No simulation was started.' : 'This is a separate equilibrium calculation.', ...(body.referenceSelection ? { parameterEvidence: { status: 'recorded' } } : {}) }, simulationDraft: null } });
        } else {
          assert.equal(request.method(), 'GET'); assert.ok(request.url().endsWith('/messages/m1/parameter-evidence')); reads.push(request.url());
          await route.fulfill(fail ? { status: 403, json: { error: { code: 'FORBIDDEN', message: 'Fixture access check' } } }
            : { json: { ...fixture, messageId: 'm1', status, evidence: ['current', 'stale'].includes(status) ? fixture.evidence : null } });
        }
      });
      try {
        await page.goto(`http://127.0.0.1:${server.address().port}/`);
        await page.getByTestId('reviewed-reference-control').locator('summary').click();
        await page.getByRole('combobox').selectOption('alfe-1p6-reference-v1');
        await page.getByRole('textbox', { name: 'Simulation request message' }).fill('Prepare the input using this paper and the selected reference setup.');
        composerGeometry = await page.locator('[data-workbench-chat-send]').evaluate(button => {
          const r = button.getBoundingClientRect();
          const input = document.querySelector('textarea').getBoundingClientRect();
          const top = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2);
          return { button: { x: r.x, y: r.y, width: r.width, height: r.height }, input: { x: input.x, y: input.y, width: input.width, height: input.height }, hit: top === button || button.contains(top), overflow: document.documentElement.scrollWidth > innerWidth + 1, insideViewport: r.bottom <= innerHeight && r.right <= innerWidth && input.left >= 0 };
        });
        assert.equal(composerGeometry.overflow, false); assert.equal(composerGeometry.insideViewport, true); assert.equal(composerGeometry.hit, true);
        await page.screenshot({ path: join(artifacts, `${scenario.name}-selected.png`) });
        await page.locator('[data-workbench-chat-send]').click();
        await page.getByRole('button', { name: 'View Parameter Evidence' }).waitFor();
        assert.equal(posts[0].referenceSelection.inputSha256, fixture.evidence.selection.inputSha256);
        assert.equal(await page.getByRole('combobox').inputValue(), '');
        await page.getByRole('button', { name: 'View Parameter Evidence' }).click();
        await page.getByText('Matches the saved input state', { exact: true }).waitFor();
        if (scenario.width < 768) {
          await page.getByRole('dialog').evaluate(async sheet => { await Promise.all(sheet.getAnimations().map(animation => animation.finished.catch(() => undefined))); });
          const bounds = await page.getByRole('dialog').boundingBox();
          assert.ok(bounds.y > 0 && bounds.y < scenario.height * 0.2 && bounds.y + bounds.height <= scenario.height + 1, 'Sheet must fit within the viewport');
        }
        assert.equal(await page.getByTestId('evidence-parameters').locator('details').count(), 103);
        await page.screenshot({ path: join(artifacts, `${scenario.name}-sources.png`) });
        await page.getByRole('searchbox').fill('WF2');
        await page.getByTestId('evidence-parameters').locator('summary').scrollIntoViewIfNeeded();
        const geometry = await page.evaluate(() => Object.fromEntries(['[role=dialog]', '[data-testid=parameter-evidence-panel]', '[data-testid=parameter-evidence-panel] header', '[data-testid=parameter-evidence-panel] > div', '[data-testid=evidence-parameters] summary'].map(selector => { const e = document.querySelector(selector); const r = e?.getBoundingClientRect(); const c = e && getComputedStyle(e); return [selector, { rect: r?.toJSON(), css: c && { position: c.position, display: c.display, height: c.height, overflow: c.overflow, transform: c.transform, flex: c.flex, animation: c.animation }, hit: r && document.elementFromPoint(r.x+r.width/2, r.y+r.height/2)?.outerHTML.slice(0,180) }]; })));
        writeFileSync(join(artifacts, `${scenario.name}-geometry.json`), JSON.stringify(geometry, null, 2));
        await page.getByTestId('evidence-parameters').locator('summary').click();
        assert.match(await page.getByTestId('evidence-parameters').innerText(), /1.6 mass% \/ 100 = 0.016 mass fraction/);
        await page.getByTestId('evidence-parameters').locator('details[open]').scrollIntoViewIfNeeded();
        await page.screenshot({ path: join(artifacts, `${scenario.name}-mapping.png`) });
        assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));
        await page.getByRole('button', { name: 'Close Parameter Evidence' }).click();
        await page.getByRole('textbox', { name: 'Simulation request message' }).fill('Plot equilibrium phase fractions for this composition.');
        await page.locator('[data-workbench-chat-send]').click();
        await page.getByText('This is a separate equilibrium calculation.', { exact: true }).waitFor();
        assert.equal(posts.length, 2); assert.equal('referenceSelection' in posts[1], false);
        status = 'stale';
        await page.getByRole('button', { name: 'View Parameter Evidence' }).click();
        await page.getByText('Historical record — input state changed', { exact: true }).waitFor();
        await page.getByRole('button', { name: 'Close Parameter Evidence' }).click();
        fail = true;
        await page.getByRole('button', { name: 'View Parameter Evidence' }).click();
        await page.getByRole('button', { name: 'Try again' }).waitFor(); fail = false; status = 'unavailable';
        await page.getByRole('button', { name: 'Try again' }).click();
        await page.getByText('Evidence connection needs verification', { exact: true }).waitFor();
        assert.equal(await page.getByTestId('evidence-parameters').count(), 0);
        assert.equal(reads.length, 4); assert.equal(posts.length, 2); assert.deepEqual(errors, []);
        results.push({ ...scenario, result: 'PASS', posts: posts.length, evidenceReads: reads.length, rows: 103, composerGeometry });
      } catch (error) { await page.screenshot({ path: join(artifacts, `${scenario.name}-failure.png`) }); results.push({ ...scenario, result: 'FAIL', error: error.message, errors }); }
      finally { await context.close(); }
    }
    writeFileSync(join(artifacts, 'report.json'), JSON.stringify(results, null, 2));
    console.log(JSON.stringify(results, null, 2));
    assert.ok(results.every(result => result.result === 'PASS'), 'Parameter evidence browser verification failed');
  } finally { await browser.close(); await new Promise(resolve => server.close(resolve)); }
})().catch(error => { console.error(error); process.exitCode = 1; });
