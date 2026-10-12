/* Desktop-only Integrated CSV entry with local read-only API fixtures. */
const { build } = require('esbuild');
const { chromium } = require('playwright');
const { createServer } = require('node:http');
const { readFileSync } = require('node:fs');
const postcss = require('postcss');
const tailwindcss = require('tailwindcss');
const assert = require('node:assert/strict');

(async () => {
  const surface = await build({
    bundle: true,
    write: false,
    platform: 'browser',
    jsx: 'automatic',
    logLevel: 'silent',
    define: { 'process.env.NODE_ENV': '"production"', 'process.env': '{}' },
    entryPoints: ['tests/fixtures/DesktopIntegratedDownloadSurface.tsx'],
    outdir: '/virtual',
    loader: { '.module.css': 'local-css' },
  });
  const utility = await postcss([tailwindcss({
    config: './tailwind.config.ts',
    content: [
      './components/ui/dialog.tsx',
      './components/ui/dropdown-menu.tsx',
      './components/simulation/viewer/downloads/*.tsx',
      './tests/fixtures/DesktopIntegratedDownloadSurface.tsx',
    ],
  })]).process('@tailwind base; @tailwind components; @tailwind utilities;', { from: undefined });
  const css = utility.css + surface.outputFiles.find(file => file.path.endsWith('.css')).text;
  const js = surface.outputFiles.find(file => file.path.endsWith('.js')).text;
  const csv = Buffer.from('\ufeffNNNN,Time(s),phase\r\n100,1E-9,0.25\r\n200,2E-9,0.5\r\n500,5E-9,0.75\r\n');
  const requests = [];
  const server = createServer((request, response) => {
    const url = new URL(request.url, 'http://local.test');
    if (url.pathname === '/app.js') {
      response.setHeader('Content-Type', 'text/javascript');
      response.end(js);
    } else if (url.pathname.endsWith('/integrated-data/timesteps')) {
      requests.push(url);
      response.setHeader('Content-Type', 'application/json');
      response.end(JSON.stringify({
        jobId: 'job-1', filename: 'integrated_data.csv', snapshotId: 'fixed-snapshot',
        snapshotExpiresAt: '2099-09-29T01:10:00Z',
        timestepColumn: { name: 'NNNN', valueType: 'integer', meaning: 'solver-step' },
        vtkTimestepRelation: 'different-label', totalTimesteps: 3, minTimestep: 100,
        maxTimestep: 500, timesteps: [100, 200, 500], nextCursor: null,
      }));
    } else if (url.pathname.endsWith('/integrated-data/download')) {
      requests.push(url);
      response.writeHead(200, {
        'Content-Type': 'text/csv;charset=utf-8',
        'Content-Length': csv.length,
        'Content-Disposition': 'attachment; filename="integrated_data_100_500.csv"',
        'X-Integrated-Data-Snapshot': 'fixed-snapshot',
      });
      response.end(csv);
    } else {
      response.end(`<html lang="ko"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>PFM CSV Download QA</title><style>${css}</style></head><body><div id="root"></div><script src="/app.js"></script></body></html>`);
    }
  });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const browser = await chromium.launch({ headless: true });
  try {
    const page = await browser.newPage({ viewport: { width: 1366, height: 768 } });
    await page.addInitScript(() => {
      Object.defineProperty(window, 'showSaveFilePicker', { value: undefined, configurable: true });
    });
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    page.on('console', message => { if (message.type() === 'error') errors.push(message.text()); });
    page.setDefaultTimeout(15000);
    await page.goto(`http://127.0.0.1:${server.address().port}`);
    assert.equal(await page.title(), 'PFM CSV Download QA');
    await page.getByRole('heading', { name: '데스크톱 시뮬레이션 도구' }).waitFor();
    assert.equal(await page.getByRole('button', { name: '데이터 다운로드', exact: true }).count(), 0);
    await page.getByRole('button', { name: 'Integrated CSV 다운로드', exact: true }).click();
    const dialog = page.getByRole('dialog');
    await dialog.getByText('3개 timestep', { exact: false }).waitFor();
    assert.equal(await dialog.getByText('CSV timestep 간격', { exact: false }).count(), 0);
    await dialog.getByRole('button', { name: '다운로드할 파일', exact: true }).click();
    const options = page.getByRole('menuitemcheckbox');
    assert.equal(await options.count(), 1);
    assert.match(await options.first().innerText(), /Integrated data.*CSV/);
    await page.getByRole('menuitem', { name: '선택 완료' }).click();
    await page.getByRole('menu').waitFor({ state: 'hidden' });
    await page.screenshot({ path: '/tmp/pfm-integrated-download-desktop.png' });
    const pending = page.waitForEvent('download');
    await dialog.getByRole('button', { name: '다운로드', exact: true }).click();
    const download = await pending;
    assert.equal(download.suggestedFilename(), 'integrated_data_100_500.csv');
    assert.deepEqual(readFileSync(await download.path()), csv);
    assert.equal(requests[0].pathname, '/api/v1/jobs/job-1/integrated-data/timesteps');
    assert.equal(requests[1].pathname, '/api/v1/jobs/job-1/integrated-data/download');
    assert.equal(requests[1].searchParams.get('snapshotId'), 'fixed-snapshot');
    assert.deepEqual([...requests[1].searchParams.keys()].sort(), ['fromTimestep', 'snapshotId', 'toTimestep']);
    assert.equal(requests[1].searchParams.has('timestepInterval'), false);
    assert.deepEqual(errors, []);
    console.log('PASS 1366x768: desktop Integrated CSV entry, catalog, and byte-preserving download');
  } finally {
    await browser.close();
    server.close();
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
