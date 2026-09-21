/* Real VTK/WebGL + production results adapter/cache, with local delayed HTTP fixtures.
 * Requires optional QA tools: npm install --no-save --package-lock=false playwright esbuild
 */
const { build } = require('esbuild');
const { chromium } = require('playwright');
const { createServer } = require('node:http');
const { readFileSync, writeFileSync, existsSync } = require('node:fs');
const assert = require('node:assert/strict');
const postcss = require('postcss');
const tailwindcss = require('tailwindcss');

(async () => {
  const common = { bundle: true, write: false, platform: 'browser', jsx: 'automatic', logLevel: 'silent',
    define: { 'process.env.NODE_ENV': '"production"', 'process.env': '{}' },
    loader: { '.module.css': 'local-css', '.woff': 'dataurl', '.woff2': 'dataurl', '.ttf': 'dataurl' } };
  const worker = await build({ ...common, entryPoints: ['components/simulation/viewer/analysis/analysis.worker.ts'], format: 'esm' });
  const surface = await build({ ...common, entryPoints: ['tests/fixtures/VisualizationEarlyLoadSurface.tsx'], outdir: '/virtual', plugins: [{ name: 'worker-url', setup(builder) {
    builder.onLoad({ filter: /useAnalysisWorkspace\.ts$/ }, ({ path }) => ({ contents: readFileSync(path, 'utf8').replace("new URL('./analysis.worker.ts', import.meta.url)", "new URL('/worker.js', location.href)"), loader: 'ts' }));
  } }] });
  const js = surface.outputFiles.find(file => file.path.endsWith('.js')).text;
  const utility = await postcss([tailwindcss({ config: './tailwind.config.ts', content: ['./components/**/*.{ts,tsx}', './tests/fixtures/VisualizationEarlyLoadSurface.tsx'] })])
    .process(readFileSync('app/globals.css', 'utf8').replace(/^@import.*$/gm, '').replace(/@font-face\s*\{[^}]*\}/g, ''), { from: undefined });
  const css = utility.css + readFileSync('app/ui-preferences.css', 'utf8') + surface.outputFiles.find(file => file.path.endsWith('.css')).text;
  const xml = '<?xml version="1.0"?><VTKFile type="RectilinearGrid" version="0.1" byte_order="LittleEndian"><RectilinearGrid WholeExtent="0 2 0 0 0 2"><Piece Extent="0 2 0 0 0 2"><PointData Scalars="SI"><DataArray type="Float32" Name="SI" format="ascii">0 1 2 3 4 5 6 7 8</DataArray></PointData><Coordinates><DataArray type="Float32" format="ascii">0 1 2</DataArray><DataArray type="Float32" format="ascii">0</DataArray><DataArray type="Float32" format="ascii">0 1 2</DataArray></Coordinates></Piece></RectilinearGrid></VTKFile>';
  const bytes = Buffer.byteLength(xml), version = 'a'.repeat(64);
  const server = createServer((request, response) => {
    if (request.url === '/worker.js') { response.setHeader('Content-Type', 'text/javascript'); response.end(worker.outputFiles[0].text); }
    else if (request.url === '/app.js') { response.setHeader('Content-Type', 'text/javascript'); response.end(js); }
    else response.end(`<html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><style>*{box-sizing:border-box}body{margin:0;font:12px Arial}svg{max-width:100%}${css}</style></head><body><div id="root"></div><script src="/app.js"></script></body></html>`);
  });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const chrome = 'C:/Program Files/Google/Chrome/Application/chrome.exe';
  const browser = await chromium.launch({ headless: true, ...(existsSync(chrome) ? { executablePath: chrome } : {}), args: ['--enable-unsafe-swiftshader'] });
  const report = [];
  try {
    for (const viewport of [{ width: 1366, height: 768 }, { width: 390, height: 844 }]) {
      for (const known of [true, false]) {
        const context = await browser.newContext({ viewport, hasTouch: viewport.width < 1024 });
        const page = await context.newPage();
        const errors = []; page.on('pageerror', error => errors.push(error.message));
        let releaseCount, failSecondPage;
        const countGate = new Promise(resolve => { releaseCount = resolve; });
        const pageGate = new Promise(resolve => { failSecondPage = resolve; });
        await page.route('**/api/v1/**', async route => {
          const url = new URL(route.request().url()), path = url.pathname;
          if (path.endsWith('/timesteps')) {
            if (known) await countGate;
            return route.fulfill({ json: { total_timesteps: 3 } });
          }
          if (path.endsWith('/files')) {
            if (url.searchParams.get('page') === '2') {
              await pageGate;
              return route.fulfill({ status: 502, json: { error: { code: 'UPSTREAM_REQUEST_ERROR', message: 'fixture page 2 unavailable' } } });
            }
            await new Promise(resolve => setTimeout(resolve, 250));
            return route.fulfill({ json: { resultId: 'early-load', fieldName: 'SI', items: [{ fileId: '160', name: 'SI_00000160.pvtr', type: 'output', fieldName: 'SI', timestep: 160, sizeBytes: bytes }], page: 1, size: 100, total: 3, hasNext: true, catalogStatus: 'live' } });
          }
          if (path.endsWith('/content')) return route.fulfill({ json: { field: 'SI', timestep: 160, physical_time: 0.16, physical_time_unit: 's', content_version: version, chunk_size_bytes: 65536, total_size_bytes: bytes, total_chunks: 1, total_files: 1,
            files: [{ file_role: 'pvtr', filename: 'SI_160.vtr', offset_bytes: 0, size_bytes: bytes, content_encoding: 'utf-8', media_type: 'application/xml' }] } });
          if (path.endsWith('/content/1')) return route.fulfill({ body: xml, headers: { 'Content-Type': 'application/octet-stream', 'X-Content-Version': version, 'X-Chunk-Number': '1', 'X-Total-Chunks': '1', 'Content-Range': `bytes 0-${bytes - 1}/${bytes}` } });
          if (path.endsWith('/visualization-preview')) return route.fulfill({ status: 204 });
          throw new Error(`Unexpected fixture request: ${path}`);
        });
        await page.goto(`http://127.0.0.1:${server.address().port}/?${known ? 'known' : 'unknown'}`);
        await page.waitForFunction(() => window.earlyLoadMetrics?.renders.length > 0, null, { timeout: 30000 });
        const atFirstRender = await page.evaluate(() => structuredClone(window.earlyLoadMetrics));
        assert.equal(atFirstRender.renders[0].timestep, 160);
        if (known) {
          assert.equal(atFirstRender.requests.filter(item => item.path.includes('/files?')).length, 0);
          releaseCount();
        }
        await page.waitForFunction(() => window.earlyLoadMetrics.requests.filter(item => item.path.includes('/files?')).length === 2);
        failSecondPage();
        await page.getByText('fixture page 2 unavailable', { exact: false }).first().waitFor();
        assert.equal(await page.locator('[data-vtk-rendered-timestep="160"]').count(), 1);
        const metrics = await page.evaluate(() => window.earlyLoadMetrics);
        const files = metrics.requests.filter(item => item.path.includes('/files?'));
        const manifests = metrics.requests.filter(item => /\/content$/.test(item.path));
        const chunks = metrics.requests.filter(item => /\/content\/1\?/.test(item.path));
        assert.equal(manifests.length, 1); assert.equal(chunks.length, 1);
        assert.deepEqual(errors, []);
        report.push({ viewport: `${viewport.width}x${viewport.height}`, knownTimestep: known,
          firstFilesMs: Math.round(files[0].at), firstManifestMs: Math.round(manifests[0].at), firstRenderMs: Math.round(metrics.renders[0].at),
          filesRequests: files.length, manifestRequests: manifests.length, chunkRequests: chunks.length,
          renderCallbacks: metrics.renders.length, filesRequestsAtFirstRender: atFirstRender.requests.filter(item => item.path.includes('/files?')).length,
          catalogCompleteAtFirstRender: false, retainedAfterPageFailure: true });
        await context.close();
      }
    }
    const output = { measuredAt: new Date().toISOString(), environment: 'Headless Chrome, local HTTP fixtures, actual VTK/WebGL render; no live Lab measurement', clock: 'ms from fixture mount before createRoot; 250 ms artificial files-page-1 delay; count released after render in known case; page 2 fails after render', scenarios: report };
    writeFileSync('docs/architecture/visualization-early-load-measurements.json', JSON.stringify(output, null, 2) + '\n');
    console.log(JSON.stringify(output, null, 2));
  } finally { await browser.close(); server.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
