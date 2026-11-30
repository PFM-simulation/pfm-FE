/* 실제 PC·모바일 IDE 컴포넌트/실행 hook 검증. API 응답은 fixture이며 클러스터 E2E 검증과 별도다. */
const { build } = require('esbuild');
const { chromium } = require('playwright');
const { createServer } = require('node:http');
const { readFileSync, mkdirSync } = require('node:fs');
const assert = require('node:assert/strict');
const postcss = require('postcss');
const tailwind = require('tailwindcss');

(async () => {
  const bundle = await build({ entryPoints: ['tests/fixtures/PythonIdeBrowserSurface.tsx'], bundle: true,
    write: false, outdir: '/virtual', jsx: 'automatic', format: 'iife', platform: 'browser',
    define: { 'process.env.NODE_ENV': '"production"', 'process.env': '{}' }, plugins: [{ name: 'navigation-fixture', setup(builder) {
      builder.onResolve({ filter: /^next\/navigation$/ }, () => ({ path: 'next-navigation-fixture', namespace: 'fixture' }));
      builder.onLoad({ filter: /.*/, namespace: 'fixture' }, () => ({ contents: 'export const usePathname = () => "/pfm-ide";' }));
    } }] });
  const css = await postcss([tailwind({ content: ['components/pages/pfm-ide/**/*.{tsx,ts}'] })]).process(readFileSync('tests/fixtures/PythonIdeBrowserSurface.css', 'utf8'), { from: undefined });
  const js = bundle.outputFiles.find(file => file.path.endsWith('.js')).text;
  const editorCss = bundle.outputFiles.find(file => file.path.endsWith('.css'))?.text || '';
  const server = createServer((request, response) => {
    if (request.url === '/app.js') { response.setHeader('content-type', 'text/javascript'); response.end(js); }
    else response.end(`<html><meta name="viewport" content="width=device-width, initial-scale=1"><meta charset="utf-8"><style>${css.css}${editorCss}</style><div id="root"></div><script src="/app.js"></script></html>`);
  });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  server.unref();
  const browser = await chromium.launch({ headless: true, ...(process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH ? { executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH } : {}) });
  try {
    mkdirSync('docs/development/reviews/ide-lab-execution-20261201', { recursive: true });
    for (const [name, width, height] of [['desktop', 1366, 900], ['mobile', 390, 844]]) {
      const page = await browser.newPage({ viewport: { width, height } });
      const errors = []; page.on('pageerror', error => { errors.push(error.message); console.error(error.message); });
      await page.goto(`http://127.0.0.1:${server.address().port}`);
      await page.waitForTimeout(300);
      if (errors.length) throw new Error(errors.join('\n'));
      await page.getByRole('button', { name: '실행', exact: true }).click();
      await page.getByText('실행 중 · i001', { exact: true }).waitFor();
      await page.getByRole('button', { name: '중지', exact: true }).click();
      await page.getByText('중단됨 · i001', { exact: true }).waitFor();
      assert.match(await page.locator('pre').innerText(), /hello cluster/);
      await page.getByRole('button', { name: '문법 검사', exact: true }).click();
      await page.getByText('완료 · i001', { exact: true }).waitFor();
      assert.match(await page.locator('pre').innerText(), /syntax check passed/);
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
      assert.deepEqual(errors, []);
      await page.screenshot({ path: `docs/development/reviews/ide-lab-execution-20261201/${name}.png`, fullPage: true });
      await page.close();
    }
    console.log('PASS: real IDE view and hooks run, stop, retain output and compile at 1366px / 390px without horizontal overflow. API fixture only.');
  } finally { await browser.close(); server.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
