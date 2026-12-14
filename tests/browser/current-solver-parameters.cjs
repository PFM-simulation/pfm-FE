/* Run against frontend-templates.json produced by the Lab/API contract verifier.
 * Only an isolated local server is used; no production API or solver is called.
 * PFM_PLAYWRIGHT_MODULE and PFM_ESBUILD_MODULE may point to temporary tooling.
 */
const { chromium } = require(process.env.PFM_PLAYWRIGHT_MODULE || 'playwright');
const { build } = require(process.env.PFM_ESBUILD_MODULE || 'esbuild');
const { readFileSync, mkdtempSync, writeFileSync } = require('node:fs');
const { createServer } = require('node:http');
const { join } = require('node:path');
const { tmpdir } = require('node:os');
const assert = require('node:assert/strict');
const postcss = require('postcss');
const tailwindcss = require('tailwindcss');

(async () => {
  const data = readFileSync(process.argv[2], 'utf8');
  const templates = JSON.parse(data);
  const artifacts = mkdtempSync(join(tmpdir(), 'pfm-current-solver-'));
  const bundle = await build({ entryPoints: ['tests/fixtures/CurrentSolverParameterSurface.tsx'], bundle: true, write: false,
    outdir: '/virtual', platform: 'browser', jsx: 'automatic', define: { 'process.env.NODE_ENV': '"production"', 'process.env': '{}' },
    loader: { '.module.css': 'local-css' } });
  const utility = await postcss([tailwindcss({ config: './tailwind.config.ts', content: ['./components/**/*.{ts,tsx}', './tests/fixtures/CurrentSolverParameterSurface.tsx'] })])
    .process(readFileSync('app/globals.css', 'utf8').replace(/^@import.*$/gm, '').replace(/@font-face\s*\{[^}]*\}/g, ''), { from: undefined });
  const css = utility.css + readFileSync('app/ui-preferences.css', 'utf8') + bundle.outputFiles.find(file => file.path.endsWith('.css')).text;
  const server = createServer((request, response) => {
    if (request.url === '/templates.json') { response.setHeader('Content-Type', 'application/json'); response.end(data); }
    else if (request.url === '/app.js') { response.setHeader('Content-Type', 'text/javascript'); response.end(bundle.outputFiles.find(file => file.path.endsWith('.js')).text); }
    else response.end(`<html><head><meta name="viewport" content="width=device-width,initial-scale=1"><style>${css}</style></head><body><div id="root"></div><script src="/app.js"></script></body></html>`);
  });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  let browser;
  const results = [];
  try {
    browser = await chromium.launch({ headless: true, executablePath: process.env.PFM_CHROMIUM_PATH });
    for (const width of [375, 1440]) {
      const context = await browser.newContext({ viewport: { width, height: 900 }, hasTouch: width < 768 });
      const page = await context.newPage();
      const errors = [];
      page.on('pageerror', error => errors.push(error.message));
      for (let index = 0; index < templates.length; index++) {
        const template = templates[index];
        await page.goto(`http://127.0.0.1:${server.address().port}/?case=${index}`);
        await page.waitForSelector('#payload', { state: 'attached' });
        const payload = () => page.locator('#payload').textContent().then(JSON.parse);
        const initial = await payload();
        // Existing composition normalization is intentional; new fields, nulls,
        // exact identities and Fortran literals must survive every template.
        for (const field of template.requestPayload.parameters.filter(row => /^(RNG_|NUCL_|HETERO_|[JK]WALL|TUNDER|VM_ZN|M_PERF|PERF_|EPS|CUSP|PP[GK]|QQ[GK]|ANISO_999|INIT_|INITIAL_|BASE_DIFFUSIVITY|MSTO_|FCT_DIAG|PF_NAN|KIN_)/.test(row.inputName))) {
          for (const body of [initial.preview, initial.saved]) assert.deepEqual(body.parameters.find(row => row.inputName === field.inputName), field);
        }
        const heteroSwitch = page.getByLabel('Heterogeneous nucleation site control switch', { exact: true });
        if (await heteroSwitch.getAttribute('aria-checked') !== 'true') await heteroSwitch.click();
        await page.getByLabel('Heterogeneous nucleation spacing axis', { exact: true }).click();
        await page.getByRole('option', { name: 'Z', exact: true }).click();
        await page.waitForFunction(() => {
          const { preview, saved } = JSON.parse(document.querySelector('#payload').textContent);
          return [preview, saved].every(body => body.parameters.find(row => row.inputName === 'HETERO_NUCL_SPACING_AXIS').value === 'Z');
        });
        const count = Number(template.requestPayload.parameters.find(row => row.inputName === 'NPHAT').value);
        const input = page.getByLabel('Number of nucleation sites for phase 2', { exact: true });
        await input.fill('24');
        await page.waitForFunction(() => JSON.parse(document.querySelector('#payload').textContent).preview.parameters.find(row => row.inputName === 'NUCL_SITES_PH2').value === '24');
        assert.equal(await page.getByLabel(`Number of nucleation sites for phase ${count + 1}`, { exact: true }).count(), 0);
        await page.getByRole('button', { name: 'anisotropy', exact: true }).click();
        await page.getByLabel('EPS4 for phase 2', { exact: true }).fill('0.017D0');
        await page.waitForFunction(() => JSON.parse(document.querySelector('#payload').textContent).saved.parameters.find(row => row.inputName === 'EPS4_PH2').value === '0.017D0');
        await page.getByRole('button', { name: 'phase-field-parameters', exact: true }).click();
        const pair = count >= 3 ? 'PH2–PH3' : 'PH1–PH2';
        const suffix = pair.replace('–', '_');
        await page.getByLabel(`Interface kinetic slowdown (${pair})`, { exact: true }).fill('2.50D+0');
        await page.getByLabel(`Interface kinetic length (m) (${pair})`, { exact: true }).fill('2.0d-7');
        await page.waitForFunction(({ suffix }) => {
          const { preview, saved } = JSON.parse(document.querySelector('#payload').textContent);
          return [preview, saved].every(body => body.parameters.find(row => row.inputName === `KIN_LENGTH_${suffix}`).value === '2.0d-7');
        }, { suffix });
        assert.equal(await page.getByLabel('Interface kinetic length (m) (PH8–PH9)', { exact: true }).count(), 0);
        await page.getByRole('button', { name: 'output-configuration', exact: true }).click();
        await page.getByLabel('Random seed (negative: clock seed)', { exact: true }).fill('+00042');
        await page.getByLabel('Random state for an imported restart', { exact: true }).click();
        await page.getByRole('option', { name: /^1\s/ }).click();
        await page.waitForFunction(() => {
          const { preview, saved } = JSON.parse(document.querySelector('#payload').textContent);
          return [preview, saved].every(body => body.parameters.find(row => row.inputName === 'RNG_SEED').value === '+00042'
            && body.parameters.find(row => row.inputName === 'RNG_RESEED').value === '1');
        });
        const edited = await payload();
        for (const body of [edited.preview, edited.saved]) {
          assert.equal(body.parameters.length, template.parameterCount);
          assert.equal(body.parameters.find(row => row.inputName === `KIN_SLOWDOWN_${suffix}`).value, '2.50D+0');
          assert.equal(body.parameters.find(row => row.inputName === 'KIN_LENGTH_PH8_PH9').value, null);
        }
        const geometry = await page.evaluate(() => ({ width: innerWidth, scroll: document.documentElement.scrollWidth }));
        assert.ok(geometry.scroll <= geometry.width + 1, JSON.stringify(geometry));
        if (index === 1) await page.screenshot({ path: join(artifacts, `${width}-kinetics.png`) });
        results.push({ width, template: template.inputTemplate, parameterCount: initial.preview.parameters.length, passed: true });
      }
      assert.deepEqual(errors, []);
      await context.close();
    }
    writeFileSync(join(artifacts, 'results.json'), JSON.stringify(results, null, 2));
    console.log(JSON.stringify({ artifacts, checks: results.length, results }, null, 2));
  } finally {
    await browser?.close();
    await new Promise(resolve => server.close(resolve));
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
