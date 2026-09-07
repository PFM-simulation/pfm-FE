/* Real provider + Run/analysis UI and generated Tailwind CSS; no API or account required. */
const { build } = require('esbuild');
const { chromium } = require('playwright');
const { createServer } = require('node:http');
const { readFileSync } = require('node:fs');
const postcss = require('postcss');
const tailwindcss = require('tailwindcss');
const assert = require('node:assert/strict');

(async () => {
  const bundle = await build({ bundle: true, write: false, outdir: '/virtual', platform: 'browser', jsx: 'automatic',
    entryPoints: ['tests/fixtures/UIPreferenceBrowserSurface.tsx'], loader: { '.module.css': 'local-css' },
    define: { 'process.env.NODE_ENV': '"production"', 'process.env': '{}' }, plugins: [{ name: 'fixture-navigation', setup(builder) {
      builder.onResolve({ filter: /^next\/navigation$/ }, () => ({ path: 'navigation', namespace: 'fixture' }));
      builder.onLoad({ filter: /.*/, namespace: 'fixture' }, () => ({ contents: 'export const usePathname = () => location.pathname;' }));
    } }] });
  const utility = await postcss([tailwindcss({ config: './tailwind.config.ts', content: ['./components/**/*.{ts,tsx}', './tests/fixtures/UIPreferenceBrowserSurface.tsx'] })])
    .process('@tailwind base; @tailwind components; @tailwind utilities;', { from: undefined });
  const css = utility.css + readFileSync('app/ui-preferences.css', 'utf8') + bundle.outputFiles.find(file => file.path.endsWith('.css')).text;
  const js = bundle.outputFiles.find(file => file.path.endsWith('.js')).text;
  const server = createServer((request, response) => {
    if (request.url === '/app.js') { response.setHeader('Content-Type', 'text/javascript'); response.end(js); }
    else response.end(`<html><meta charset="utf-8"><style>${css}</style><div id="root"></div><script src="/app.js"></script></html>`);
  });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const browser = await chromium.launch({ headless: true });
  try {
    for (const width of [1366, 390]) {
      const context = await browser.newContext({ viewport: { width, height: 768 } });
      const page = await context.newPage();
      const errors = []; page.on('pageerror', error => { errors.push(error.message); console.error(error.message); });
      const base = `http://127.0.0.1:${server.address().port}`;
      await page.goto(`${base}/simulation2`);
      await page.waitForSelector('html[data-ui-preferences="true"]');
      const measure = () => page.evaluate(() => {
        const style = selector => getComputedStyle(document.querySelector(selector));
        return { text: parseFloat(style('span[title="Ready"]').fontSize),
          icon: parseFloat(style('main svg.lucide').width), mono: parseFloat(style('#mono').fontSize),
          font: style('main').fontFamily, monoFont: style('#mono').fontFamily,
          padding: parseFloat(style('#analysis-body').paddingTop), control: parseFloat(style('#analysis-input').minHeight),
          target: parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--click-target')) };
      });
      const before = await measure();
      await page.locator('#enlarge').click();
      await page.waitForFunction(() => document.documentElement.style.getPropertyValue('--font-size-ui') === '25px');
      const after = await measure();
      assert.ok(after.text > before.text, JSON.stringify({ before, after }));
      assert.ok(after.icon > before.icon);
      assert.ok(after.mono > before.mono);
      assert.ok(after.padding > before.padding);
      assert.ok(after.control >= 40 && after.control > before.control);
      assert.equal(after.target, 44); // The visible surface and the hit target are separate.
      assert.ok(after.font.includes('Arial'));
      assert.ok(after.monoFont.includes('Courier'));
      await page.goto(`${base}/public`);
      assert.equal(await page.locator('html').getAttribute('data-ui-preferences'), null);
      assert.equal(await page.locator('html').evaluate(el => el.style.getPropertyValue('--font-size-ui')), '');
      assert.deepEqual(errors, []);
      console.log(`PASS ${width}px: Run text, font, icon, mono, density, controls and public isolation`);
      await context.close();
    }
  } finally { await browser.close(); server.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
