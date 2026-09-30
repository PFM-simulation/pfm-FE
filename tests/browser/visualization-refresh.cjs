/* Real VTK/WebGL + production results adapter/cache, with local delayed HTTP fixtures.
 * Requires optional QA tools: npm install --no-save --package-lock=false playwright esbuild
 */
const { build } = require('esbuild');
const { chromium } = require('playwright');
const { createServer } = require('node:http');
const { readFileSync, existsSync } = require('node:fs');
const assert = require('node:assert/strict');
const postcss = require('postcss');
const tailwindcss = require('tailwindcss');

(async () => {
  const common = { bundle: true, write: false, platform: 'browser', jsx: 'automatic', logLevel: 'silent',
    define: { 'process.env.NODE_ENV': '"production"', 'process.env': '{}' },
    loader: { '.module.css': 'local-css', '.woff': 'dataurl', '.woff2': 'dataurl', '.ttf': 'dataurl' } };
  const worker = await build({ ...common, entryPoints: ['components/simulation/viewer/analysis/analysis.worker.ts'], format: 'esm' });
  const surface = await build({ ...common, entryPoints: ['tests/fixtures/VisualizationRefreshSurface.tsx'], outdir: '/virtual', plugins: [{ name: 'worker-url', setup(builder) {
    builder.onLoad({ filter: /useAnalysisWorkspace\.ts$/ }, ({ path }) => ({ contents: readFileSync(path, 'utf8').replace("new URL('./analysis.worker.ts', import.meta.url)", "new URL('/worker.js', location.href)"), loader: 'ts' }));
  } }] });
  const js = surface.outputFiles.find(file => file.path.endsWith('.js')).text;
  const utility = await postcss([tailwindcss({ config: './tailwind.config.ts', content: ['./components/**/*.{ts,tsx}', './tests/fixtures/VisualizationRefreshSurface.tsx'] })])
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
  const chrome = 'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe';
  const browser = await chromium.launch({ headless: true, ...(existsSync(chrome) ? { executablePath: chrome } : {}), args: ['--enable-unsafe-swiftshader'] });
  try {
    for (const width of [390, 1366]) {
      const context = await browser.newContext({ viewport: { width, height: 844 } });
      const page = await context.newPage();
      const errors = []; page.on('pageerror', error => errors.push(error.message));
      let expanded = false;
      await page.route('**/api/v1/**', async route => {
        const url = new URL(route.request().url()), path = url.pathname;
        if (path.endsWith('/timesteps')) return route.fulfill({ json: { total_timesteps: 1 } });
        if (path.endsWith('/fields')) return route.fulfill({ json: { resultId: 'early-load', fields: expanded ? ['SI', 'temperature'] : ['SI'], items: [] } });
        if (path.endsWith('/files')) return route.fulfill({ json: {
          resultId: 'early-load', fieldName: 'SI',
          items: (expanded ? [160,320,480] : [160]).map(timestep => ({ fileId: String(timestep), name: 'SI_' + timestep + '.pvtr', type: 'output', fieldName: 'SI', timestep, sizeBytes: bytes })),
          page: 1, size: 100, total: expanded ? 3 : 1, hasNext: false, catalogStatus: 'ready'
        } });
        if (path.endsWith('/content')) return route.fulfill({ json: { result_id: 'early-load', field: 'SI', timestep: Number(path.split('/').at(-2)), physical_time: 1, physical_time_unit: 's', content_version: version, chunk_size_bytes: 65536, total_size_bytes: bytes, total_chunks: 1, total_files: 1, files: [{ file_role: 'pvtr', filename: 'SI.pvtr', offset_bytes: 0, size_bytes: bytes, content_encoding: 'utf-8', media_type: 'application/xml' }] } });
        if (path.endsWith('/content/1')) return route.fulfill({ body: xml, headers: { 'Content-Type': 'application/octet-stream', 'X-Content-Version': version, 'X-Chunk-Number': '1', 'X-Total-Chunks': '1', 'Content-Range': 'bytes 0-' + (bytes-1) + '/' + bytes } });
        if (path.endsWith('/visualization-preview')) return route.fulfill({ status: 204 });
        throw new Error('Unexpected route: ' + path);
      });
      for (const button of ['viewer', 'site']) {
        expanded = false;
        await page.goto('http://127.0.0.1:' + server.address().port);
        await page.waitForFunction(() => document.querySelector('[data-testid="catalog"]')?.getAttribute('data-steps') === '160');
        await page.locator('[data-vtk-rendered-timestep="160"]').waitFor({ state: 'attached', timeout: 30000 });
        expanded = true;
        if (button === 'site') await page.getByRole('button', { name: 'Site refresh fixture' }).click();
        else await page.locator('button[title="Refresh metadata"],button[title="메타데이터 새로고침"]').filter({ visible: true }).first().click();
        await page.waitForFunction(() => {
          const node = document.querySelector('[data-testid="catalog"]');
          return node?.getAttribute('data-steps') === '160,320,480' && node?.getAttribute('data-fields') === 'SI,temperature';
        });
        assert.equal(await page.locator('[data-vtk-rendered-timestep="160"]').count(), 1);
        console.log('PASS', width, button, 'new timesteps and fields with stale count/summary');
      }
      assert.deepEqual(errors, []);
      await context.close();
    }
  } finally { await browser.close(); server.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
