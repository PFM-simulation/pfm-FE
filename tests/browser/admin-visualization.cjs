/* Installed Google Chrome, real admin dialog + VTK/WebGL; deterministic local API fixtures. */
const { build } = require('esbuild');
const { chromium } = require('playwright');
const { createServer } = require('node:http');
const { readFileSync, existsSync, mkdtempSync } = require('node:fs');
const { join } = require('node:path');
const { tmpdir } = require('node:os');
const assert = require('node:assert/strict');
const postcss = require('postcss');
const tailwindcss = require('tailwindcss');
const sharp = require('sharp');

(async () => {
  const artifacts = mkdtempSync(join(tmpdir(), 'pfm-admin-visualization-'));
  console.log('Screenshots:', artifacts);
  const common = { bundle: true, write: false, platform: 'browser', jsx: 'automatic', logLevel: 'silent',
    define: { 'process.env.NODE_ENV': '"production"', 'process.env': '{}' },
    loader: { '.module.css': 'local-css', '.woff': 'dataurl', '.woff2': 'dataurl', '.ttf': 'dataurl' } };
  const worker = await build({ ...common, entryPoints: ['components/simulation/viewer/analysis/analysis.worker.ts'], format: 'esm' });
  const surface = await build({ ...common, entryPoints: ['tests/fixtures/AdminVisualizationSurface.tsx'], outdir: '/virtual', plugins: [{ name: 'worker-url', setup(builder) {
    builder.onLoad({ filter: /useAnalysisWorkspace\.ts$/ }, ({ path }) => ({ contents: readFileSync(path, 'utf8').replace("new URL('./analysis.worker.ts', import.meta.url)", "new URL('/worker.js', location.href)"), loader: 'ts' }));
  } }] });
  const utility = await postcss([tailwindcss({ config: './tailwind.config.ts', content: ['./components/**/*.{ts,tsx}', './tests/fixtures/AdminVisualizationSurface.tsx'] })])
    .process(readFileSync('app/globals.css', 'utf8').replace(/^@import.*$/gm, '').replace(/@font-face\s*\{[^}]*\}/g, ''), { from: undefined });
  const css = utility.css + readFileSync('app/ui-preferences.css', 'utf8') + surface.outputFiles.find(file => file.path.endsWith('.css')).text;
  const xml = '<?xml version="1.0"?><VTKFile type="RectilinearGrid" version="0.1" byte_order="LittleEndian"><RectilinearGrid WholeExtent="0 2 0 0 0 2"><Piece Extent="0 2 0 0 0 2"><PointData Scalars="SI"><DataArray type="Float32" Name="SI" format="ascii">0 1 2 3 4 5 6 7 8</DataArray></PointData><Coordinates><DataArray type="Float32" format="ascii">0 1 2</DataArray><DataArray type="Float32" format="ascii">0</DataArray><DataArray type="Float32" format="ascii">0 1 2</DataArray></Coordinates></Piece></RectilinearGrid></VTKFile>';
  const bytes = Buffer.byteLength(xml), version = 'a'.repeat(64);
  const server = createServer((request, response) => {
    if (request.url === '/worker.js') { response.setHeader('Content-Type', 'text/javascript'); response.end(worker.outputFiles[0].text); }
    else if (request.url === '/app.js') { response.setHeader('Content-Type', 'text/javascript'); response.end(surface.outputFiles.find(file => file.path.endsWith('.js')).text); }
    else response.end(`<html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><style>${css}</style></head><body><div id="root"></div><script src="/app.js"></script></body></html>`);
  });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const chrome = ['C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe'].find(existsSync);
  assert.ok(chrome, 'Installed Google Chrome is required');
  let browser;
  try {
    browser = await chromium.launch({ executablePath: chrome, headless: true, args: ['--enable-unsafe-swiftshader'] });
    console.log('Chrome:', await browser.version());
    for (const viewport of [{ width: 1366, height: 768 }, { width: 320, height: 844 }, { width: 390, height: 844 }, { width: 768, height: 1024 }, { width: 844, height: 390 }]) {
      const context = await browser.newContext({ viewport, hasTouch: viewport.width < 1024 });
      const page = await context.newPage();
      const errors = [];
      page.on('pageerror', error => errors.push(error.message));
      await page.route('**/api/v1/**', async route => {
        const url = new URL(route.request().url()), path = url.pathname;
        if (path.endsWith('/jobs/admin-job')) return route.fulfill({ json: { jobId: 'admin-job', simulationId: 'simulation', labJobId: 'lab-job', status: 'completed' } });
        if (path.endsWith('/jobs/admin-job/input')) return route.fulfill({ json: { jobId: 'admin-job', title: 'Historical run', description: null,
          filename: 'AA_PFM_input.TXT', content: '! Saved execution input\nCOOLRATE=-2.500D+01\nIMORI=128\n',
          contentEncoding: 'utf-8', mediaType: 'text/plain', sizeBytes: Buffer.byteLength('! Saved execution input\nCOOLRATE=-2.500D+01\nIMORI=128\n') } });
        if (path.endsWith('/timesteps')) return route.fulfill({ json: { total_timesteps: 2 } });
        if (path.endsWith('/files')) return route.fulfill({ json: { resultId: 'admin-result', fieldName: 'SI', items: [0, 1].map(timestep => ({ fileId: String(timestep), name: `SI_${timestep}.pvtr`, type: 'output', fieldName: 'SI', timestep, sizeBytes: bytes })), page: 1, size: 100, total: 2, hasNext: false, catalogStatus: 'ready' } });
        if (path.endsWith('/content')) return route.fulfill({ json: { field: 'SI', timestep: Number(path.split('/').at(-2)), physical_time: Number(path.split('/').at(-2)), physical_time_unit: 's', content_version: version, chunk_size_bytes: 65536, total_size_bytes: bytes, total_chunks: 1, total_files: 1,
          files: [{ file_role: 'pvtr', filename: 'SI.vtr', offset_bytes: 0, size_bytes: bytes, content_encoding: 'utf-8', media_type: 'application/xml' }] } });
        if (path.endsWith('/content/1')) return route.fulfill({ body: xml, headers: { 'Content-Type': 'application/octet-stream', 'X-Content-Version': version, 'X-Chunk-Number': '1', 'X-Total-Chunks': '1', 'Content-Range': `bytes 0-${bytes - 1}/${bytes}` } });
        if (path.endsWith('/visualization-preview')) return route.fulfill({ status: 204 });
        errors.push(`Unexpected request: ${path}`);
        return route.fulfill({ status: 404, json: {} });
      });
      await page.goto(`http://127.0.0.1:${server.address().port}`);
      await page.getByText('Parameter profile', { exact: true }).click();
      await page.getByText('-2.500D+01', { exact: true }).waitFor();
      assert.equal(await page.locator('pre').count(), 0, 'Current parameter profile must not render raw JSON');
      await page.getByText('-2.500D+01', { exact: true }).scrollIntoViewIfNeeded();
      await page.screenshot({ path: join(artifacts, `${viewport.width}x${viewport.height}-profile.png`) });
      await page.getByRole('tab', { name: 'Jobs', exact: true }).click();
      await page.getByText('Submitted parameter profile', { exact: true }).click();
      await page.getByText('Final parameter profile', { exact: true }).click();
      await page.locator('details').filter({ hasText: 'Submitted parameter profile' }).getByText('-2.500D+01', { exact: true }).waitFor();
      await page.getByText('256', { exact: true }).waitFor();
      const input = page.locator('pre').filter({ hasText: 'COOLRATE=-2.500D+01' });
      await input.waitFor({ timeout: 15000 });
      assert.equal(await page.getByText('must-not-be-displayed', { exact: false }).count(), 0);
      assert.equal(await page.getByText('lab-simulation-request.json', { exact: false }).count(), 0);
      await input.scrollIntoViewIfNeeded();
      await page.screenshot({ path: join(artifacts, `${viewport.width}x${viewport.height}-input.png`) });
      console.log(JSON.stringify({ viewport, markdownProfiles: true, historicalInput: true }));
      await page.getByRole('tab', { name: 'Results & Visualization', exact: true }).click();
      await page.getByRole('tab', { name: 'Visualization', exact: true }).click();
      const workspace = page.getByTestId('admin-result-visualization-workspace');
      await workspace.scrollIntoViewIfNeeded();
      await page.waitForTimeout(2500);
      await page.screenshot({ path: join(artifacts, `${viewport.width}x${viewport.height}.png`) });
      const dimensions = await page.locator('[data-vtk-field-state]').evaluate(element => {
        const rect = element.getBoundingClientRect();
        const canvas = element.querySelector('canvas');
        return { width: rect.width, height: rect.height, state: element.dataset.vtkFieldState, timestep: element.dataset.vtkRenderedTimestep, canvasWidth: canvas?.width, canvasHeight: canvas?.height };
      });
      console.log(JSON.stringify({ viewport, dimensions, errors }));
      assert.ok(dimensions.height >= 180, `Canvas collapsed: ${dimensions.height}px`);
      await page.locator('[data-vtk-field-state="ready"]').waitFor({ timeout: 30000 });
      const canvas = page.locator('[data-vtk-field-state]');
      const beforeTools = await canvas.boundingBox();
      const tools = page.getByRole('complementary', { name: '뷰어 도구' });
      if (viewport.width < 1024) await workspace.getByRole('button', { name: '뷰어 도구', exact: true }).click();
      await tools.waitFor({ state: 'visible' });
      assert.ok(await tools.getByTestId('admin-visualization-tools-portal').locator('.pfm-vtk-tool-surface').count(), 'Analysis tools must render in the external portal');
      const toolsScroller = tools.locator('[data-testid="admin-visualization-tools-portal"]').locator('..');
      const scroll = await toolsScroller.evaluate(element => {
        element.scrollTop = element.scrollHeight;
        return { scrollTop: element.scrollTop, width: element.clientWidth, scrollWidth: element.scrollWidth };
      });
      assert.ok(scroll.scrollTop > 0, 'Tools scroll independently');
      assert.ok(scroll.scrollWidth <= scroll.width + 1, 'Tools must not overflow horizontally');
      assert.equal((await canvas.boundingBox()).height, beforeTools.height, 'Opening/scolling tools must not shrink the canvas');
      await page.screenshot({ path: join(artifacts, `${viewport.width}x${viewport.height}-tools.png`) });
      if (viewport.width < 1024) await tools.getByRole('button', { name: '닫기', exact: true }).click();
      const timestep = workspace.locator('input[name="timestepInput"]');
      await timestep.fill('1');
      await timestep.press('Enter');
      await page.locator('[data-vtk-field-state="ready"][data-vtk-rendered-timestep="1"]').waitFor({ timeout: 30000 });
      // A real WebGL render must contain colored result pixels, not only an allocated canvas.
      // Read compositor pixels: WebGL is allowed to clear its drawing buffer after presentation.
      const screenshot = await canvas.screenshot();
      const { data, info } = await sharp(screenshot).raw().toBuffer({ resolveWithObject: true });
      let pixels = 0;
      for (let i = 0; i < data.length; i += info.channels) {
        if (Math.max(data[i], data[i + 1], data[i + 2]) - Math.min(data[i], data[i + 1], data[i + 2]) > 35) pixels++;
      }
      assert.ok(pixels > 1000, `Expected visible result pixels, got ${pixels}`);
      assert.ok(await page.getByRole('dialog').evaluate(element => element.scrollWidth <= element.clientWidth + 1), 'Dialog must not overflow horizontally');
      await page.screenshot({ path: join(artifacts, `${viewport.width}x${viewport.height}-rendered.png`) });
      console.log(JSON.stringify({ viewport, timestepChanged: true, coloredPixels: pixels, toolsScrollTop: scroll.scrollTop }));
      if (viewport.width >= 1024) {
        await workspace.getByRole('button', { name: '시각화 전체 화면으로 보기', exact: true }).click();
        await page.waitForFunction(() => document.fullscreenElement?.getAttribute('data-testid') === 'admin-result-visualization-workspace');
        const fullscreen = await workspace.boundingBox();
        assert.ok(fullscreen.width >= viewport.width - 2 && fullscreen.height >= viewport.height - 2, 'Fullscreen must fill the viewport');
        await page.screenshot({ path: join(artifacts, 'desktop-fullscreen.png') });
        await page.evaluate(() => document.exitFullscreen());
        await page.waitForFunction(() => !document.fullscreenElement);
      }
      await page.getByRole('tab', { name: 'Summary', exact: true }).click();
      await page.getByRole('tab', { name: 'Visualization', exact: true }).click();
      await page.locator('[data-vtk-field-state="ready"]').waitFor({ timeout: 30000 });
      assert.ok((await page.locator('[data-vtk-field-state]').boundingBox()).height >= 180, 'Canvas remains visible after reopening the tab');
      assert.deepEqual(errors, []);
      await context.close();
    }
  } finally { await browser?.close(); server.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
