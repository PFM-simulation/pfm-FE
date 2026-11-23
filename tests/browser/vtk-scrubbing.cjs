/* Local-only mouse/touch interaction and Worker equivalence/responsiveness check. */
const { build } = require('esbuild');
const { chromium } = require('playwright');
const { createServer } = require('node:http');
const { readFileSync, writeFileSync } = require('node:fs');
const assert = require('node:assert/strict');
(async () => {
  const options = { bundle: true, write: false, platform: 'browser', format: 'esm', jsx: 'automatic', define: { 'process.env.NODE_ENV': '"production"' } };
  const worker = await build({ ...options, entryPoints: ['components/simulation/viewer/vtkModel.worker.ts'] });
  const surface = await build({ ...options, entryPoints: ['tests/fixtures/VtkScrubbingSurface.tsx'] });
  const server = createServer((request, response) => {
    if (request.url === '/app.js' || request.url === '/vtkModel.worker.ts') {
      response.setHeader('Content-Type', 'application/javascript');
      response.end((request.url === '/app.js' ? surface : worker).outputFiles[0].text);
    } else response.end('<html><meta name="viewport" content="width=device-width, initial-scale=1"><style>body{margin:0}*{box-sizing:border-box}[data-orientation=horizontal]{position:relative;display:flex;align-items:center;width:100%;height:44px;touch-action:none}[role=slider]{display:block;width:16px;height:16px;border-radius:50%;background:blue}canvas{display:none}</style><div id="root"></div><script type="module" src="/app.js"></script></html>');
  });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const browser = await chromium.launch({ headless: true, executablePath: process.env.CHROME_PATH, args: ['--no-sandbox', '--disable-dev-shm-usage'] });
  const measurements = [];
  try {
    for (const width of [1000, 390]) {
      const context = await browser.newContext({ viewport: { width, height: 600 }, isMobile: width === 390, hasTouch: width === 390 });
      const page = await context.newPage(); const errors = [];
      page.on('pageerror', error => errors.push(error.message));
      await page.goto(`http://127.0.0.1:${server.address().port}`);
      const thumb = page.getByRole('slider').first();
      await thumb.waitFor();
      const box = await thumb.boundingBox(), x = box.x + 8, y = box.y + 8;
      let intermediateCommits;
      if (width === 390) {
        const session = await context.newCDPSession(page);
        await session.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] });
        for (let i = 1; i <= 10; i++) await session.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: x + i * 20, y }] });
        intermediateCommits = Number(await page.getByTestId('commits').textContent());
        assert.ok(intermediateCommits > 0, 'selection changes before release');
        await session.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
      } else {
        await page.mouse.move(x, y); await page.mouse.down(); await page.mouse.move(x + 400, y, { steps: 40 });
        intermediateCommits = Number(await page.getByTestId('commits').textContent());
        assert.ok(intermediateCommits > 0, 'selection changes before release');
        await page.mouse.up();
      }
      const releaseCommits = Number(await page.getByTestId('commits').textContent()) - intermediateCommits;
      assert.ok(releaseCommits >= 0 && releaseCommits <= 1);
      assert.notEqual(await page.getByTestId('current').textContent(), '0');
      await thumb.focus(); await page.keyboard.press('End');
      assert.equal(await page.getByTestId('current').textContent(), '1000');
      assert.deepEqual(errors, []);
      measurements.push({ width, input: width === 390 ? 'touch' : 'mouse', intermediateCommits, releaseCommits, keyboardEnd: 1000 });
      if (width === 1000 && process.env.VTK_BENCHMARK_FRAME) {
        const data = JSON.parse(readFileSync(process.env.VTK_BENCHMARK_FRAME, 'utf8'));
        const result = await page.evaluate(async data => {
          const syncStart = performance.now();
          const baseline = window.buildRectilinearPointCloud(data, 200000);
          const synchronousMs = performance.now() - syncStart;
          const cache = new window.VtkModelPreparation();
          let heartbeats = 0; let maxGap = 0; let previous = performance.now();
          const timer = setInterval(() => { const now = performance.now(); maxGap = Math.max(maxGap, now - previous); previous = now; heartbeats++; }, 10);
          const start = performance.now();
          const prepared = await cache.prepare(data, 200000, 'current');
          const workerMs = performance.now() - start;
          clearInterval(timer);
          const equal = (a, b) => a.length === b.length && a.every((value, index) => Object.is(value, b[index]));
          const arraysEqual = equal(baseline.points, prepared.points) && equal(baseline.scalars, prepared.scalars)
            && equal(baseline.gridIndices, prepared.gridIndices) && equal(baseline.surfaceCells, prepared.surfaceCells)
            && baseline.scalarArrays.every((array, index) => equal(array.values, prepared.scalarArrays[index].values));
          const cacheStart = performance.now();
          const repeated = await cache.prepare(data, 200000, 'current');
          const cacheHitMs = performance.now() - cacheStart;
          cache.dispose();
          return { synchronousMs, workerMs, cacheHitMs, heartbeats, maxHeartbeatGapMs: maxGap, arraysEqual,
            sameModelOnRepeat: repeated === prepared, pointCount: prepared.pointCount, sourcePointCount: prepared.sourcePointCount,
            metadataEqual: JSON.stringify([baseline.bounds, baseline.scalarRange, baseline.physicalTime]) === JSON.stringify([prepared.bounds, prepared.scalarRange, prepared.physicalTime]) };
        }, data);
        assert.ok(result.arraysEqual && result.metadataEqual && result.sameModelOnRepeat);
        assert.ok(result.heartbeats > 1, 'main thread continues responding during model preparation');
        measurements.push(result);
      }
      await context.close();
    }
    if (process.env.VTK_BENCHMARK_OUTPUT) writeFileSync(process.env.VTK_BENCHMARK_OUTPUT, JSON.stringify(measurements, null, 2) + '\n');
    console.log(JSON.stringify(measurements, null, 2));
  } finally { await browser.close(); server.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
