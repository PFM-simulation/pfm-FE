/* Production download UI, API adapter, cache, and real export Worker with local read-only fixtures. */
const { build } = require('esbuild');
const { chromium } = require('playwright');
const { createServer } = require('node:http');
const { readFileSync, mkdirSync } = require('node:fs');
const postcss = require('postcss');
const tailwindcss = require('tailwindcss');
const assert = require('node:assert/strict');

async function selectFiles(page, names) {
  await page.getByRole('button', { name: '다운로드할 파일', exact: true }).click();
  const items = page.getByRole('menuitemcheckbox');
  for (let index = 0; index < await items.count(); index++) {
    const item = items.nth(index);
    const label = await item.innerText();
    const selected = names.some(name => name.test(label));
    if ((await item.getAttribute('aria-checked') === 'true') !== selected) await item.click();
  }
  await page.keyboard.press('Escape');
}

(async () => {
  const common = { bundle: true, write: false, platform: 'browser', jsx: 'automatic', logLevel: 'silent', define: { 'process.env.NODE_ENV': '"production"', 'process.env': '{}' } };
  const worker = await build({ ...common, entryPoints: ['components/simulation/viewer/downloads/vtkExport.worker.ts'], format: 'esm', metafile: true });
  assert.ok(!Object.keys(worker.metafile.inputs).some(path => /apiClient|authTokenStorage|downloadTransport/.test(path)), 'Worker must not import browser authentication');
  // Use the real Next production bundle to cover webpack's browser-only substitutions.
  const nextWorker = process.env.NEXT_EXPORT_WORKER;
  const workerUrl = nextWorker ? `/_next/static/chunks/${nextWorker}` : '/worker.js';
  const surface = await build({ ...common, entryPoints: ['tests/fixtures/SidebarDownloadSurface.tsx'], outdir: '/virtual', loader: { '.module.css': 'local-css' }, plugins: [{ name: 'worker-url', setup(builder) {
    builder.onLoad({ filter: /vtkDataSources\.ts$/ }, ({ path }) => ({ contents: readFileSync(path, 'utf8').replace("new URL('./vtkExport.worker.ts', import.meta.url)", `new URL('${workerUrl}', location.href)`).replace("{ type: 'module' }", nextWorker ? "{ type: 'classic' }" : "{ type: 'module' }"), loader: 'ts' }));
  } }] });
  const utility = await postcss([tailwindcss({ config: './tailwind.config.ts', content: ['./components/ui/dialog.tsx', './components/ui/dropdown-menu.tsx', './components/simulation/viewer/downloads/*.tsx'] })]).process('@tailwind base; @tailwind components; @tailwind utilities;', { from: undefined });
  const css = utility.css + surface.outputFiles.find(file => file.path.endsWith('.css')).text;
  const js = surface.outputFiles.find(file => file.path.endsWith('.js')).text;
  const csv = Buffer.from('\ufeffNNNN,Time(s),phase\r\n200,1.2000000000000001E-9,0.25\r\n100,1E-9,0.75\r\n200,1E-9,0.25\r\n500,1E-9,0.75\r\n');
  const requests = [];
  const server = createServer((request, response) => {
    const url = new URL(request.url, 'http://local.test');
    if (/^\/_next\/static\/chunks\/[a-zA-Z0-9._-]+\.js$/.test(url.pathname)) {
      response.setHeader('Content-Type', 'text/javascript'); response.end(readFileSync(`.next${url.pathname.slice(6)}`));
    } else if (url.pathname === '/worker.js') { response.setHeader('Content-Type', 'text/javascript'); response.end(worker.outputFiles[0].text); }
    else if (url.pathname === '/app.js') { response.setHeader('Content-Type', 'text/javascript'); response.end(js); }
    else if (url.pathname.endsWith('/integrated-data/timesteps')) {
      requests.push(url);
      response.setHeader('Content-Type', 'application/json');
      response.end(JSON.stringify({ jobId: 'job-1', filename: 'integrated_data.csv', snapshotId: 'fixed+snapshot', snapshotExpiresAt: '2099-09-12T01:10:00Z', timestepColumn: { name: 'NNNN', valueType: 'integer', meaning: 'solver-step' }, vtkTimestepRelation: 'different-label', totalTimesteps: 3, minTimestep: 100, maxTimestep: 500, timesteps: url.searchParams.has('cursor') ? [500] : [100, 200], nextCursor: url.searchParams.has('cursor') ? null : 'next+cursor' }));
    } else if (url.pathname.endsWith('/integrated-data/download')) {
      requests.push(url);
      response.writeHead(200, { 'Content-Type': 'text/csv;charset=utf-8', 'Content-Length': csv.length, 'Content-Disposition': `attachment; filename="integrated_data_${url.searchParams.get('fromTimestep')}_${url.searchParams.get('toTimestep')}.csv"`, 'X-Integrated-Data-Snapshot': 'fixed+snapshot' }); response.end(csv);
    } else response.end(`<html lang="ko"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover"><style>${css}</style><div id="root"></div><script src="/app.js"></script></html>`);
  });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const browser = await chromium.launch({ headless: true });
  mkdirSync('test-results/sidebar-download', { recursive: true });

  try {
    const page = await browser.newPage(); page.setDefaultTimeout(20000);
    const errors = []; page.on('pageerror', error => errors.push(error.message));
    await page.addInitScript(() => {
      Object.defineProperty(window, 'showSaveFilePicker', { value: undefined, configurable: true, writable: true });
      window.fileWrites = [];
      window.installPicker = () => {
        window.showSaveFilePicker = async ({ suggestedName }) => {
          if (!navigator.userActivation.isActive) throw new Error('Missing click activation');
          if (window.dismissPicker) throw new DOMException('Dismissed', 'AbortError');
          const root = await navigator.storage.getDirectory();
          const handle = await root.getFileHandle('download-fixture', { create: true });
          const record = { name: suggestedName, chunks: [], closed: false, aborted: false, pending: 0, maxPending: 0 };
          window.fileWrites.push(record);
          return { createWritable: async () => {
            const writable = await handle.createWritable();
            return {
              write: async bytes => {
                record.chunks.push(bytes.byteLength); record.pending++;
                record.maxPending = Math.max(record.maxPending, record.pending);
                await new Promise(resolve => setTimeout(resolve, window.writeDelay || 2));
                try {
                  if (window.diskFailure) throw new Error('Fixture disk full');
                  await writable.write(bytes);
                } finally { record.pending--; }
              },
              close: async () => { await writable.close(); record.closed = true; window.savedFile = await handle.getFile(); },
              abort: async reason => { record.aborted = true; await writable.abort(reason); },
            };
          } };
        };
      };
    });
    await page.goto(`http://127.0.0.1:${server.address().port}?gridSize=32`);
    await page.getByRole('button', { name: '데이터 다운로드', exact: true }).click();
    await page.getByText('3개 timestep', { exact: false }).waitFor();
    const download = page.getByRole('button', { name: '다운로드', exact: true });
    const fallback = new Map();
    const cases = [/Integrated data.*CSV/, /Scalar \/ point data.*CSV/, /probe-1.*CSV/, /statistics-ready.*CSV/];
    for (const choice of cases) {
      await selectFiles(page, [choice]);
      const pending = page.waitForEvent('download'); await download.click();
      const file = await pending; fallback.set(String(choice), readFileSync(await file.path()));
    }
    await page.evaluate(() => window.installPicker());
    const save = async () => {
      const index = await page.evaluate(() => window.fileWrites.length);
      await download.click();
      await page.waitForFunction(index => window.fileWrites[index]?.closed, index);
      return Buffer.from(await page.evaluate(async () => Array.from(new Uint8Array(await window.savedFile.arrayBuffer()))));
    };
    for (const choice of cases) {
      await selectFiles(page, [choice]);
      assert.deepEqual(await save(), fallback.get(String(choice)), `streamed and legacy bytes: ${choice}`);
    }
    await selectFiles(page, [cases[0], cases[1], cases[3]]);
    const zip = await save();
    const { spawnSync } = require('node:child_process');
    const check = spawnSync('python3', ['-c', 'import sys,io,zipfile,json,hashlib; z=zipfile.ZipFile(io.BytesIO(sys.stdin.buffer.read())); assert z.testzip() is None; print(json.dumps({n:hashlib.sha256(z.read(n)).hexdigest() for n in z.namelist()}))'], { input: zip, timeout: 10000 });
    assert.equal(check.status, 0, check.stderr.toString());
    const hashes = Object.values(JSON.parse(check.stdout.toString()));
    const { createHash } = require('node:crypto');
    assert.deepEqual(hashes, [cases[0], cases[1], cases[3]].map(choice => createHash('sha256').update(fallback.get(String(choice))).digest('hex')));
    // Picker dismissal must not start new Lab reads or silently fall back to a Blob.
    const requestCount = requests.length;
    await page.evaluate(() => { window.dismissPicker = true; });
    await download.click(); await page.getByRole('status').filter({ hasText: '다운로드를 취소했습니다.' }).waitFor();
    assert.equal(requests.length, requestCount);
    await page.evaluate(() => { window.dismissPicker = false; window.diskFailure = true; });
    await download.click(); await page.getByRole('alert').waitFor();
    assert.ok(await page.evaluate(() => window.fileWrites.at(-1).aborted && !window.fileWrites.at(-1).closed));
    // Cancel while the writer waits: do not commit the partially generated ZIP.
    await page.evaluate(() => { window.diskFailure = false; window.writeDelay = 200; });
    await download.click(); await page.waitForFunction(() => window.fileWrites.at(-1).pending === 1);
    await page.getByRole('button', { name: '작업 취소', exact: true }).click();
    await page.waitForFunction(() => window.fileWrites.at(-1).aborted);
    assert.equal(await page.evaluate(() => window.fileWrites.at(-1).closed), false);
    await page.waitForTimeout(300);
    const records = await page.evaluate(() => window.fileWrites.map(({ name, chunks, closed, aborted, maxPending }) => ({ name, chunks, closed, aborted, maxPending })));
    assert.ok(records.every(record => record.chunks.every(size => size > 0 && size <= 65536) && record.maxPending <= 1));
    assert.ok(records.some(record => record.chunks.includes(65536)), "real Worker crosses 64 KiB boundary");
    assert.deepEqual(errors, []);
    console.log(JSON.stringify({ passed: true, worker: nextWorker || 'esbuild', legacyEqualsStream: cases.length, crcValidatedZipFiles: hashes.length, records }));
    await page.close();
  } finally { await browser.close(); server.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
