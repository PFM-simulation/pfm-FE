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

function readStoredZip(zip) {
  const files = new Map();
  let offset = 0;
  while (zip.readUInt32LE(offset) === 0x04034b50) {
    const length = zip.readUInt32LE(offset + 18), nameLength = zip.readUInt16LE(offset + 26), extra = zip.readUInt16LE(offset + 28);
    const name = zip.subarray(offset + 30, offset + 30 + nameLength).toString();
    const start = offset + 30 + nameLength + extra;
    files.set(name, zip.subarray(start, start + length));
    offset = start + length;
  }
  return files;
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
    for (const [width, height] of [[1366,768], [360,640], [390,844], [430,932], [844,390]]) {
      const page = await browser.newPage({ viewport: { width, height }, hasTouch: width < 640 });
      await page.addInitScript(() => { Object.defineProperty(window, 'showSaveFilePicker', { value: undefined, configurable: true }); });
      const errors = []; page.on('pageerror', error => errors.push(error.message));
      page.setDefaultTimeout(15000);
      await page.goto(`http://127.0.0.1:${server.address().port}`);
      if (width === 1366) {
        await page.locator('h1').click();
        await page.locator('main').evaluate(element => element.requestFullscreen());
      }
      await page.getByRole('button', { name: '데이터 다운로드', exact: true }).click();
      const dialog = page.getByRole('dialog');
      await page.getByText('3개 timestep', { exact: false }).waitFor();
      const start = page.getByRole('combobox', { name: '시작 timestep' }), end = page.getByRole('combobox', { name: '종료 timestep' });
      assert.equal(await start.inputValue(), '100'); assert.equal(await end.inputValue(), '500');
      const startBounds = await start.boundingBox(), endBounds = await end.boundingBox();
      if (width < 640) assert.ok(endBounds.y > startBounds.y + 40); else assert.ok(Math.abs(endBounds.y - startBounds.y) < 2);
      const box = await dialog.boundingBox(); assert.ok(box.x >= 0 && box.y >= 0 && box.x + box.width <= width + 1 && box.y + box.height <= height + 1, JSON.stringify(box));
      assert.equal(await dialog.evaluate(el => el.scrollWidth > el.clientWidth), false);
      await page.waitForTimeout(250); // Capture the completed dialog transition.
      await page.screenshot({ path: `test-results/sidebar-download/${width}-${height}.png` });
      const integratedEvent = page.waitForEvent('download');
      await page.getByRole('button', { name: '다운로드', exact: true }).click();
      const integratedFile = await integratedEvent;
      assert.deepEqual(readFileSync(await integratedFile.path()), csv);
      assert.equal(requests.at(-1).searchParams.get('snapshotId'), 'fixed+snapshot');
      await selectFiles(page, [/probe-1.*JSON/]);
      await page.getByText('VTK output label', { exact: false }).waitFor();
      await start.selectOption('30');
      const localEvent = page.waitForEvent('download');
      await page.getByRole('button', { name: '다운로드', exact: true }).click();
      const localFile = await localEvent;
      const data = JSON.parse(readFileSync(await localFile.path(), 'utf8'));
      assert.deepEqual(data.timesteps, [30, 70]);
      assert.deepEqual(data.frames.map(frame => frame.results['probe-1'].rows[0].value), [34, 74]);
      assert.ok((await page.locator('main').innerText()).includes('현재 화면 timestep: 30'));
      await selectFiles(page, [/Profile \/ Line.*CSV/]);
      const profileEvent = page.waitForEvent('download');
      await page.getByRole('button', { name: '다운로드', exact: true }).click();
      const profileFile = await profileEvent;
      assert.match(profileFile.suggestedFilename(), /^profile_TEMP_result_30_70\.csv$/);
      const profileCsv = readFileSync(await profileFile.path(), 'utf8');
      assert.ok(profileCsv.startsWith('timestep,physicalTime,'));
      assert.ok(profileCsv.includes('"30"') && profileCsv.includes('"70"'));
      for (const name of [/Scalar \/ point data.*CSV/, /probe-1.*CSV/, /statistics-ready.*CSV/]) {
        await selectFiles(page, [name]);
        const csvEvent = page.waitForEvent('download');
        await page.getByRole('button', { name: '다운로드', exact: true }).click();
        const file = await csvEvent;
        const text = readFileSync(await file.path(), 'utf8');
        assert.ok(text.startsWith('timestep,physicalTime,'));
        assert.ok(text.includes('"30"') && text.includes('"70"'));
      }
      if (width === 1366 || width === 390) {
        await selectFiles(page, [/PNG \/ ZIP/]);
        await start.selectOption('30');
        const pngEvent = page.waitForEvent('download');
        await page.getByRole('button', { name: '다운로드', exact: true }).click();
        const pngFile = await pngEvent;
        const zip = readFileSync(await pngFile.path());
        let offset = 0, files = 0;
        while (zip.readUInt32LE(offset) === 0x04034b50) {
          const length = zip.readUInt32LE(offset + 18), nameLength = zip.readUInt16LE(offset + 26), extra = zip.readUInt16LE(offset + 28);
          const name = zip.subarray(offset + 30, offset + 30 + nameLength).toString();
          assert.ok(name.includes(files === 0 ? 'timestep_30' : 'timestep_70'));
          const dataOffset = offset + 30 + nameLength + extra;
          const image = zip.subarray(dataOffset, dataOffset + length);
          assert.equal(image.subarray(0, 8).toString('hex'), '89504e470d0a1a0a');
          assert.equal(image.readUInt32BE(16), 320); assert.equal(image.readUInt32BE(20), 240);
          offset = dataOffset + length; files++;
        }
        assert.equal(files, 2);
      }
      await page.getByRole('button', { name: '전체 선택', exact: true }).click();
      const integratedRange = page.getByRole('group', { name: 'solver step (NNNN)', exact: true });
      const vtkRange = page.getByRole('group', { name: 'VTK output label', exact: true });
      await integratedRange.waitFor(); await vtkRange.waitFor();
      assert.equal(await integratedRange.getByRole('combobox', { name: '시작 timestep' }).inputValue(), '100');
      await vtkRange.getByRole('combobox', { name: '시작 timestep' }).selectOption('30');
      await page.getByRole('button', { name: '다운로드할 파일', exact: true }).click();
      assert.equal(await page.getByRole('menuitemcheckbox', { checked: true }).count(), 12);
      const blocked = page.getByRole('menuitemcheckbox', { name: /statistics-unready.*CSV/ });
      assert.equal(await blocked.getAttribute('aria-disabled'), 'true');
      assert.ok((await blocked.innerText()).includes('입력 field'));
      // Space toggles a checkbox without closing the dropdown; Escape returns to the dialog.
      await page.keyboard.press('Home'); await page.keyboard.press('Space');
      assert.equal(await page.getByRole('menuitemcheckbox', { checked: true }).count(), 11);
      await page.keyboard.press('Space');
      assert.equal(await page.getByRole('menuitemcheckbox', { checked: true }).count(), 12);
      const menu = page.getByRole('menu'), menuBounds = await menu.boundingBox();
      if (width === 1366) assert.equal(await menu.evaluate(element => document.fullscreenElement?.contains(element)), true);
      assert.ok(menuBounds.x >= 0 && menuBounds.y >= 0 && menuBounds.x + menuBounds.width <= width + 1 && menuBounds.y + menuBounds.height <= height + 1, JSON.stringify(menuBounds));
      await page.waitForTimeout(250);
      await page.screenshot({ path: `test-results/sidebar-download/multiselect-${width}-${height}.png` });
      await page.keyboard.press('Escape');
      await dialog.waitFor({ state: 'visible' });
      if (width === 1366 || width === 390) {
        const batchEvent = page.waitForEvent('download');
        await page.getByRole('button', { name: '다운로드', exact: true }).click();
        const batch = await batchEvent;
        assert.equal(batch.suggestedFilename(), 'visualization_data.zip');
        const files = readStoredZip(readFileSync(await batch.path()));
        assert.equal(files.size, 12);
        for (const source of ['scalar', 'probe-1', 'profile']) {
          const entry = [...files.entries()].find(([name]) => name.includes(source) && name.endsWith('.csv'));
          assert.ok(entry, `${source} CSV included in the complete archive`);
          assert.ok(entry[1].toString().startsWith('timestep,physicalTime,'));
          assert.ok(entry[1].toString().includes('"30"'));
          assert.ok(entry[1].toString().includes('"70"'));
        }
        const integrated = [...files.entries()].find(([name]) => name.endsWith('integrated_data_100_500.csv'));
        assert.deepEqual(integrated[1], csv);
        const probe = JSON.parse([...files.entries()].find(([name]) => name.includes('probe-1') && name.endsWith('.json'))[1].toString());
        assert.deepEqual(probe.timesteps, [30, 70]);
        assert.deepEqual(probe.frames.map(frame => frame.results['probe-1'].rows[0].value), [34, 74]);
      }
      await page.getByRole('button', { name: '전체 해제', exact: true }).click();
      assert.equal(await page.getByRole('button', { name: '다운로드', exact: true }).isDisabled(), true);
      await page.getByRole('button', { name: '닫기', exact: true }).click();
      assert.deepEqual(errors, []); console.log(`PASS ${width}x${height}: multi-select, select all/clear, keyboard, ranges, downloads${width === 1366 ? ', fullscreen' : ''}`);
      await page.close();
    }
    for (const [width, height] of [[1366, 768], [390, 844]]) {
      const page = await browser.newPage({ viewport: { width, height }, hasTouch: width < 640 });
      await page.addInitScript(() => { Object.defineProperty(window, 'showSaveFilePicker', { value: undefined, configurable: true }); });
      const errors = []; page.on('pageerror', error => errors.push(error.message));
      await page.goto(`http://127.0.0.1:${server.address().port}/?field=rP2`);
      await page.getByRole('button', { name: '데이터 다운로드', exact: true }).click();
      await page.getByText('선택한 timestep 한 개만 저장합니다.', { exact: true }).waitFor();
      assert.ok((await page.getByRole('dialog').innerText()).includes('rP2 값 / 포인트'));
      assert.equal(await page.getByRole('combobox', { name: '종료 timestep' }).count(), 0);
      await page.getByRole('combobox', { name: 'timestep', exact: true }).selectOption('70');
      const downloadEvent = page.waitForEvent('download');
      await page.getByRole('button', { name: '다운로드', exact: true }).click();
      const file = await downloadEvent;
      assert.match(file.suggestedFilename(), /_70_70\.csv$/);
      const lines = readFileSync(await file.path(), 'utf8').trim().split(/\r?\n/);
      assert.equal(lines.length, 1 + 9);
      assert.ok(lines[0].endsWith('pointIndex,x,y,z,i,j,k,rP2'));
      const rows = lines.slice(1).map(line => JSON.parse(`[${line}]`));
      assert.deepEqual([...new Set(rows.map(row => row[0]))], ['70']);
      assert.equal(Number(rows.find(row => row[0] === '70' && row[7] === '8')[14]), 78);
      await selectFiles(page, [/rP2 값 \/ 포인트.*CSV/, /Scalar \/ point data.*JSON/]);
      await page.getByRole('combobox', { name: '종료 timestep' }).waitFor();
      assert.equal(await page.getByRole('combobox', { name: '종료 timestep' }).count(), 1);
      await page.getByRole('combobox', { name: '시작 timestep' }).selectOption('30');
      const mixedEvent = page.waitForEvent('download');
      await page.getByRole('button', { name: '다운로드', exact: true }).click();
      const mixedFiles = readStoredZip(readFileSync(await (await mixedEvent).path()));
      const mixedCsv = [...mixedFiles.entries()].find(([name]) => name.endsWith('.csv'))[1].toString();
      const mixedRows = mixedCsv.trim().split(/\r?\n/).slice(1).map(line => JSON.parse(`[${line}]`));
      assert.deepEqual([...new Set(mixedRows.map(row => row[0]))], ['30']);
      const mixedJson = JSON.parse([...mixedFiles.entries()].find(([name]) => name.endsWith('.json'))[1].toString());
      assert.deepEqual(mixedJson.timesteps, [30, 70]);
      assert.deepEqual(errors, []);
      console.log(`PASS ${width}x${height}: selected single-timestep rP2 numeric CSV and mixed range`);
      await page.close();
    }
  } finally { await browser.close(); server.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
