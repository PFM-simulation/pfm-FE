/* Production analysis UI, Worker and VTK actors in a local fixture; no API/account required. */
const { build } = require('esbuild');
const { chromium } = require('playwright');
const { createServer } = require('node:http');
const { readFileSync } = require('node:fs');
const assert = require('node:assert/strict');

(async () => {
  const common = { bundle: true, write: false, logLevel: 'silent', platform: 'browser', jsx: 'automatic', define: { 'process.env.NODE_ENV': '"production"' } };
  const worker = await build({ ...common, entryPoints: ['components/simulation/viewer/analysis/analysis.worker.ts'], format: 'esm' });
  const surface = await build({ ...common, entryPoints: ['tests/fixtures/AnalysisBrowserSurface.tsx'], outdir: '/virtual', format: 'iife', loader: { '.module.css': 'local-css' }, plugins: [{ name: 'worker-fixture-url', setup(builder) {
    builder.onLoad({ filter: /useAnalysisWorkspace\.ts$/ }, ({ path }) => ({ contents: readFileSync(path, 'utf8').replace("new URL('./analysis.worker.ts', import.meta.url)", "new URL('/worker.js', location.href)"), loader: 'ts' }));
  } }] });
  const js = surface.outputFiles.find(file => file.path.endsWith('.js')).text;
  const css = surface.outputFiles.find(file => file.path.endsWith('.css')).text;
  const server = createServer((request, response) => {
    if (request.url === '/worker.js') { response.setHeader('Content-Type', 'text/javascript'); response.end(worker.outputFiles[0].text); }
    else if (request.url === '/app.js') { response.setHeader('Content-Type', 'text/javascript'); response.end(js); }
    else response.end(`<html><meta charset="utf-8"><style>*{box-sizing:border-box}body{margin:0;font:12px Arial}button,input,select{font:inherit}button{cursor:pointer}svg{max-width:100%}${css}</style><div id="root"></div><script src="/app.js"></script></html>`);
  });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const browser = await chromium.launch({ headless: true });
  try {
    const page = await browser.newPage({ viewport: { width: 1366, height: 768 } });
    const errors = []; page.on('pageerror', error => { errors.push(error.message); console.error('Browser error:', error.message); });
    page.setDefaultTimeout(10000);
    await page.goto(`http://127.0.0.1:${server.address().port}`);
    assert.deepEqual(await page.getByRole('toolbar', { name: '분석 추가 바로가기' }).getByRole('button').evaluateAll(buttons => buttons.map(button => button.getAttribute('aria-label'))),
      ['프로브 추가', 'Slice 추가', 'Threshold 추가', 'Contour / Iso-surface 추가', '프로파일 추가']);
    const verifyHelp = async () => {
      await page.getByRole('button', { name: 'Threshold 도움말', exact: true }).first().hover();
      const tooltip = page.getByRole('tooltip');
      await tooltip.waitFor();
      assert.ok((await tooltip.innerText()).includes('최솟값과 최댓값'));
      assert.equal(await tooltip.evaluate(el => el.parentElement === document.body), true);
      const bounds = await tooltip.boundingBox();
      const viewport = page.viewportSize();
      assert.ok(bounds.x >= 0 && bounds.y >= 0 && bounds.x + bounds.width <= viewport.width + 1 && bounds.y + bounds.height <= viewport.height + 1);
      await page.mouse.move(0, 0);
      await tooltip.waitFor({ state: 'hidden' });
    };
    await verifyHelp();
    const initialCount = await page.locator('[data-analysis-id]').count();
    assert.equal(initialCount, 17);
    assert.ok(await page.locator('[data-analysis-workspace]').evaluate(el => parseFloat(getComputedStyle(el).fontSize) >= 14));
    await page.getByRole('button', { name: 'Threshold 추가', exact: true }).click();
    await page.locator('[data-analysis-id="analysis-1"]').getByText('포인트 400개 기준', { exact: false }).waitFor();
    await page.getByRole('button', { name: 'Threshold 추가', exact: true }).click();
    assert.equal(await page.locator('[data-analysis-id]').count(), initialCount + 2);
    await page.locator('[data-analysis-id="analysis-2"]').getByRole('combobox').first().selectOption('ip1');
    await page.locator('[data-analysis-id="analysis-2"]').getByText('포인트 400개 기준', { exact: false }).waitFor();
    await page.getByRole('button', { name: '분석 추가', exact: true }).click();
    await page.getByRole('textbox', { name: '분석 도구 검색' }).fill('Histogram');
    await page.getByRole('button', { name: /Histogram\s*field/ }).click();
    await page.locator('svg[role="img"]').waitFor();
    await page.getByRole('button', { name: 'Contour / Iso-surface 추가', exact: true }).click();
    await page.locator('[data-analysis-id="analysis-4"]').getByText('선형 보간', { exact: false }).waitFor();
    await page.getByRole('button', { name: '다음 timestep' }).click();
    await page.locator('[data-analysis-id="analysis-4"]').getByText('선형 보간', { exact: false }).waitFor();
    await page.getByRole('button', { name: 'Threshold 결과 표시' }).first().click();
    await page.getByRole('button', { name: 'Threshold 삭제' }).first().click();
    assert.equal(await page.locator('[data-analysis-id]').count(), initialCount + 3);
    const addMenuTool = async (query, name) => {
      await page.getByRole('button', { name: '분석 추가', exact: true }).click();
      await page.getByRole('textbox', { name: '분석 도구 검색' }).fill(query);
      await page.getByRole('textbox', { name: '분석 도구 검색' }).locator('..').getByRole('button', { name }).click();
    };
    await addMenuTool('Calculator', /Calculator \/ Derived Field/);
    const calculator = page.locator('[data-analysis-id="analysis-5"]');
    await calculator.getByLabel('출력 field 이름').fill('temp_c');
    await calculator.getByLabel('수식', { exact: true }).fill('TEMP - 273.15');
    await calculator.getByText('포인트 400개 기준', { exact: false }).waitFor();
    await addMenuTool('Statistics', /^Statistics/);
    const statistics = page.locator('[data-analysis-id="analysis-6"]');
    await statistics.getByRole('combobox').selectOption('temp_c');
    await statistics.getByText('포인트 400개 기준', { exact: false }).waitFor();
    const mean = Number(await statistics.locator('dl > div').filter({ has: page.locator('dt', { hasText: /^mean$/ }) }).locator('dd').innerText());
    assert.ok(Math.abs(mean - (-253.15)) < 0.001);
    await page.getByRole('button', { name: 'Calculator / Derived Field 삭제', exact: true }).last().click();
    await statistics.getByRole('alert').waitFor();
    assert.ok((await statistics.getByRole('alert').innerText()).includes('로드되어'));
    await page.getByRole('button', { name: '프로브 추가', exact: true }).click();
    await page.getByRole('button', { name: 'Probe 위치 지정', exact: true }).click();
    const fractions = page.getByRole('region', { name: '상별 분율' }).last();
    await fractions.getByText('0.25', { exact: true }).waitFor();
    assert.ok((await fractions.innerText()).includes('LIQUID:L'));
    assert.ok((await fractions.innerText()).includes('0.75'));
    assert.equal((await fractions.innerText()).includes('%'), false);
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth && document.documentElement.scrollHeight <= innerHeight), true);
    await page.setViewportSize({ width: 390, height: 700 });
    await verifyHelp();
    await fractions.scrollIntoViewIfNeeded();
    assert.ok((await fractions.innerText()).includes('0.25'));
    const phaseBounds = await fractions.boundingBox();
    assert.ok(phaseBounds.x >= 0 && phaseBounds.x + phaseBounds.width <= 391);
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
    assert.deepEqual(errors, []);
    console.log('PASS: real Worker + VTK actors, duplicate cards, field/timestep change, histogram, contour, hide/delete; 1366x768 and 390x700 fit.');
  } finally { await browser.close(); server.close(); }
})().catch(error => { console.error(error); process.exit(1); });
