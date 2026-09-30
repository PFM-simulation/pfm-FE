/* Local HTTP gzip + production adapters/settings at desktop/mobile widths.
 * Requires optional QA tools: playwright and esbuild.
 */
const { build } = require('esbuild');
const { chromium } = require('playwright');
const { createServer } = require('node:http');
const { gzipSync } = require('node:zlib');
const { readFileSync, existsSync } = require('node:fs');
const assert = require('node:assert/strict');
const postcss = require('postcss');
const tailwindcss = require('tailwindcss');

(async () => {
  const bundle = await build({ bundle: true, write: false, platform: 'browser', jsx: 'automatic',
    logLevel: 'silent', outdir: '/virtual', entryPoints: ['tests/fixtures/VisualizationTransferSurface.tsx'],
    define: { 'process.env.NODE_ENV': '"production"', 'process.env': '{}' },
    plugins: [{ name: 'fixture-route', setup(builder) {
      builder.onResolve({ filter: /^next\/navigation$/ }, () => ({ path: 'navigation', namespace: 'fixture' }));
      builder.onLoad({ filter: /.*/, namespace: 'fixture' }, () => ({ contents: "export const usePathname = () => '/simulation2';", loader: 'js' }));
    } }], loader: { '.woff2': 'dataurl', '.woff': 'dataurl' } });
  const js = bundle.outputFiles.find(file => file.path.endsWith('.js')).text;
  const utilities = await postcss([tailwindcss({ config: './tailwind.config.ts', content: ['./components/**/*.{ts,tsx}'] })])
    .process(readFileSync('app/globals.css', 'utf8').replace(/^@import.*$/gm, '').replace(/@font-face\s*\{[^}]*\}/g, ''), { from: undefined });
  const css = utilities.css + readFileSync('app/ui-preferences.css', 'utf8') + bundle.outputFiles.find(file => file.path.endsWith('.css')).text;
  const xml = '<VTKFile>' + 'gzip visualization 가나다 '.repeat(100) + '</VTKFile>';
  const body = Buffer.from(xml), compressed = gzipSync(body), version = 'a'.repeat(64);
  const chunkRequests = [];
  const server = createServer((request, response) => {
    const url = new URL(request.url, 'http://localhost');
    if (url.pathname === '/app.js') { response.setHeader('Content-Type', 'text/javascript'); return response.end(js); }
    if (url.pathname.endsWith('/content')) {
      response.setHeader('Content-Type', 'application/json');
      const common = { filename: 'root.pvtr' };
      return response.end(JSON.stringify(url.pathname.includes('/dohyen/') ? {
        tool: 'dohyen', sourceTimestep: 0, field: 'ElectricPotential_V', physicalTime: 0,
        contentVersion: version, chunkSizeBytes: 65536, totalSizeBytes: body.length, totalChunks: 1, totalFiles: 1,
        files: [{ ...common, fileRole: 'pvtr', offsetBytes: 0, sizeBytes: body.length, contentEncoding: 'utf-8', mediaType: 'application/xml' }],
      } : { field: 'SI', timestep: 0, physical_time: 0, content_version: version, chunk_size_bytes: 65536,
        total_size_bytes: body.length, total_chunks: 1, total_files: 1,
        files: [{ ...common, file_role: 'pvtr', offset_bytes: 0, size_bytes: body.length, content_encoding: 'utf-8', media_type: 'application/xml' }],
      }));
    }
    if (url.pathname.endsWith('/content/1')) {
      chunkRequests.push(url);
      const gzip = url.searchParams.get('gzip') === 'true', wire = gzip ? compressed : body;
      response.writeHead(200, { 'Content-Type': 'application/octet-stream', 'Content-Length': wire.length,
        ...(gzip ? { 'Content-Encoding': 'gzip' } : {}), 'Content-Range': `bytes 0-${body.length - 1}/${body.length}`,
        'X-Content-Version': version, 'X-Chunk-Number': '1', 'X-Total-Chunks': '1' });
      return response.end(wire);
    }
    response.end(`<html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><style>${css}body{margin:0}output{display:none}</style></head><body><div id="root"></div><script src="/app.js"></script></body></html>`);
  });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const chrome = 'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe';
  let browser;
  try {
    browser = await chromium.launch({ headless: true, ...(existsSync(chrome) ? { executablePath: chrome } : {}) });
    for (const width of [320, 390, 1366]) {
      const context = await browser.newContext({ viewport: { width, height: 844 }, hasTouch: width < 768 });
      const page = await context.newPage(), errors = [];
      page.on('pageerror', error => errors.push(error.message));
      await page.goto(`http://127.0.0.1:${server.address().port}/simulation2`);
      const select = page.getByRole('combobox', { name: 'gzip 압축 다운로드' });
      await select.waitFor();
      assert.equal(await select.inputValue(), 'gzip');
      for (const mode of ['gzip', 'original']) {
        await select.selectOption(mode);
        if (mode === 'original') {
          const warning = page.getByRole('alert');
          await warning.scrollIntoViewIfNeeded();
          assert.match(await warning.textContent(), /매우 오래 걸릴 수/);
          const bounds = await warning.boundingBox();
          assert(bounds && bounds.x >= 0 && bounds.x + bounds.width <= width + 1);
        }
        const before = chunkRequests.length;
        await page.getByRole('button', { name: 'Download fixture' }).click();
        await page.waitForFunction(expected => document.querySelector('[data-testid="download"]')?.textContent === expected, xml);
        assert.equal(chunkRequests.length - before, 2);
        for (const request of chunkRequests.slice(before)) {
          assert.equal(request.searchParams.get('gzip'), String(mode === 'gzip'));
          assert.equal(request.searchParams.get('content_version'), version);
        }
      }
      await page.reload();
      await select.waitFor();
      assert.equal(await select.inputValue(), 'original');
      await page.getByRole('alert').waitFor();
      await select.selectOption('gzip');
      assert.equal(await page.getByRole('alert').count(), 0);
      assert.deepEqual(errors, []);
      console.log('PASS', width, 'gzip default, original warning, persisted choice, normal/Dohyen real gzip');
      await context.close();
    }
  } finally { await browser?.close(); server.closeAllConnections(); await new Promise(resolve => server.close(resolve)); }
})().catch(error => { console.error(error); process.exitCode = 1; });
