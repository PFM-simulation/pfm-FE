const { build } = require('esbuild');
const { chromium } = require('playwright');
const { createServer } = require('node:http');
const { readFileSync } = require('node:fs');
const assert = require('node:assert/strict');
const postcss = require('postcss');
const tailwindcss = require('tailwindcss');
(async () => {
  const options = { bundle: true, write: false, platform: 'browser', jsx: 'automatic', logLevel: 'silent',
    define: { 'process.env.NODE_ENV': '"production"', 'process.env': '{}' }, loader: { '.module.css': 'local-css' } };
  const worker = await build({ ...options, entryPoints: ['components/simulation/viewer/vtkModel.worker.ts'], format: 'esm' });
  const surface = await build({ ...options, entryPoints: ['tests/fixtures/VtkPlaybackSurface.tsx'], outdir: '/virtual', plugins: [{ name: 'worker-url', setup(builder) {
    builder.onLoad({ filter: /vtkModelPreparation\.ts$/ }, ({ path }) => ({ contents: readFileSync(path, 'utf8').replace("new URL('./vtkModel.worker.ts', import.meta.url)", "new URL('/model-worker.js', location.href)"), loader: 'ts' }));
  } }] });
  const utility = await postcss([tailwindcss({ config: './tailwind.config.ts', content: ['./components/simulation/viewer/**/*.{ts,tsx}', './components/ui/*.tsx'] })])
    .process('@tailwind base; @tailwind components; @tailwind utilities;', { from: undefined });
  const css = utility.css + (surface.outputFiles.find(file => file.path.endsWith('.css'))?.text ?? '');
  const server = createServer((request, response) => {
    if (request.url === '/model-worker.js') { response.setHeader('Content-Type', 'text/javascript'); response.end(worker.outputFiles[0].text); }
    else if (request.url === '/app.js') { response.setHeader('Content-Type', 'text/javascript'); response.end(surface.outputFiles.find(file => file.path.endsWith('.js')).text); }
    else if (request.url === '/frame.json') { response.setHeader('Content-Type', 'application/json'); response.end(readFileSync(process.env.VTK_BENCHMARK_FRAME)); }
    else response.end(`<html><meta name="viewport" content="width=device-width,initial-scale=1"><style>${css}body{margin:0}</style><div id="root"></div><script src="/app.js"></script></html>`);
  });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const browser = await chromium.launch({ headless: true, executablePath: process.env.CHROME_PATH, args: ['--no-sandbox', '--disable-dev-shm-usage', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  try {
    const page = await browser.newPage({ viewport: { width: 1280, height: 900 } }); const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.route('**/api/v1/**', route => route.fulfill({ status: 404, json: {} }));
    await page.goto(`http://127.0.0.1:${server.address().port}`);
    await page.getByRole('button', { name: '재생', exact: true }).click();
    await page.getByRole('button', { name: '플레이어 열기' }).click();
    await page.evaluate(() => {
      window.framesRendered = [];
      const observer = new MutationObserver(() => {
        const value = document.querySelector('[data-vtk-rendered-timestep]')?.getAttribute('data-vtk-rendered-timestep');
        if (value != null && window.framesRendered.at(-1)?.value !== value) window.framesRendered.push({ value, at: performance.now() });
      });
      observer.observe(document.body, { attributes: true, subtree: true, attributeFilter: ['data-vtk-rendered-timestep'] });
    });
    await page.locator('[data-vtk-rendered-timestep="30"]').waitFor({ timeout: 60000 });
    const first = await page.evaluate(() => ({ frames: window.framesRendered, requests: window.requests }));
    assert.deepEqual(first.frames.map(frame => Number(frame.value)), [0, 10, 20, 30]);
    assert.deepEqual([...new Set(first.requests)].sort((a, b) => a - b), [0, 10, 20, 30]);
    await page.getByRole('button', { name: '처음부터 재생', exact: true }).click();
    await page.locator('[data-vtk-rendered-timestep="0"]').waitFor();
    await page.locator('[data-vtk-rendered-timestep="30"]').waitFor({ timeout: 30000 });
    assert.equal(await page.evaluate(() => window.requests.length), first.requests.length);
    assert.deepEqual(errors, []);
    console.log(JSON.stringify({ firstPass: first, secondPass: await page.evaluate(() => window.framesRendered.slice(4)), repeatedNetworkRequests: 0, pageErrors: errors }, null, 2));
    await page.getByRole('button', { name: 'Close', exact: true }).click();
  } finally { await browser.close(); server.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
