/* Real production comparison/evidence components and API adapters; only HTTP transport is mocked. */
const { build } = require(process.env.ESBUILD_MODULE || 'esbuild');
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const { createServer } = require('node:http');
const { readFileSync, mkdirSync, writeFileSync } = require('node:fs');
const { join } = require('node:path');
const postcss = require('postcss');
const tailwindcss = require('tailwindcss');
const assert = require('node:assert/strict');
const metricFixture = require('../fixtures/research-metrics.json');
const reports = require('../fixtures/experiment-comparison.json');
const stamp = '2026-10-26T00:00:00Z';
const artifacts = process.env.PFM_FE_ARTIFACTS || '/tmp/pfm-research-comparison-browser';
mkdirSync(artifacts, { recursive: true });

async function settle(page) {
  await page.evaluate(async () => {
    await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
    await Promise.all(document.getAnimations().filter(animation => animation.effect?.getTiming().iterations !== Infinity).map(animation => animation.finished.catch(() => {})));
    await new Promise(resolve => requestAnimationFrame(resolve));
  });
}
function savedReport(scenario) {
  const execution = label => ({ resultId: `result-${label}`, jobId: `job-${label}`, simulationId: `simulation-${label}`,
    title: `Simulation ${label}`, submittedAt: stamp, inputSnapshot: { source: 'unavailable', metadata: {}, parameters: {}, ambiguousInputNames: [] } });
  const scalar = structuredClone(reports.time_mismatch);
  const researchMetrics = {
    before: structuredClone(scenario === 'unavailable' ? metricFixture.unavailable : metricFixture.available),
    after: { ...structuredClone(metricFixture.available), target: { ...metricFixture.available.target, result_id: 'result-b', job_id: 'job-b', physical_time_seconds: 0.5 } },
    comparison: { status: 'unavailable', mode: 'independent_experiments', elapsed_seconds: null, reasons: ['PHYSICAL_TIME_MISMATCH'], delta: [] },
  };
  return { schemaVersion: 'pfm.result_comparison.v1', readOnly: true, before: execution('a'), after: execution('b'), inputDifferences: [], report: scalar,
    ...(scenario === 'legacy' ? {} : { researchMetrics }) };
}
function evidence(scenario) {
  const metric = scenario === 'unavailable' ? metricFixture.unavailable : metricFixture.available;
  const source = { simulationId: 'simulation-a', resultId: 'result-a', jobId: 'job-a', fieldName: 'pfrac_LIQUID:L', outputTimestep: 10,
    arrayAssociation: 'point', component: 0, contentVersion: 'a'.repeat(64), sourceBytesSha256: 'b'.repeat(64),
    physicalTime: 0.25, physicalTimeUnit: 's', fieldUnit: null, coordinateUnit: 'um', semanticAuthority: 'declared_only',
    scope: 'whole_domain', bounds: [0, 6.2, 0, 0, 0, 6.2], dimension: 2,
    statistics: { minimum: 0, maximum: 1, mean: 0.75, spatialMean: null },
    coverage: { expectedCount: 1024, selectedCount: 1024, validCount: 1024, nonfiniteCount: 0, hiddenCount: 0, duplicateCount: 0, ghostCountsScope: 'whole_grid' },
    files: [], guideVersion: 'fixture-guide', admittedClaims: [], claimEvidence: {}, restrictedClaims: [], limitations: [], qualifiers: [],
    ...(scenario === 'legacy' ? {} : { researchMetrics: metric }) };
  return { schemaVersion: 'pfm.analysis_evidence.v1', readOnly: true, status: 'current', messageId: 'analysis-message',
    evidenceId: 'e'.repeat(64), recordedAt: stamp, message: '원본 연결 확인', sources: [source] };
}

(async () => {
  const surface = await build({ bundle: true, write: false, platform: 'browser', jsx: 'automatic', format: 'iife', logLevel: 'silent',
    define: { 'process.env.NODE_ENV': '"production"', 'process.env': '{}' }, entryPoints: ['tests/fixtures/ResearchComparisonSurface.tsx'] });
  const utility = await postcss([tailwindcss({ config: './tailwind.config.ts', content: ['./components/**/*.{ts,tsx}', './tests/fixtures/ResearchComparisonSurface.tsx'] })])
    .process(readFileSync('app/globals.css', 'utf8').replace(/^@import.*$/gm, '').replace(/@font-face\s*\{[^}]*\}/g, ''), { from: undefined });
  const server = createServer((request, response) => {
    if (request.url === '/app.js') { response.setHeader('Content-Type', 'text/javascript'); response.end(surface.outputFiles[0].text); }
    else response.end(`<html lang="ko"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><style>${utility.css}</style><div id="root"></div><script src="/app.js"></script></html>`);
  });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const browser = await chromium.launch({ headless: true, executablePath: process.env.CHROMIUM_PATH });
  const outcomes = [];
  try {
    for (const width of [1366, 390]) for (const scenario of ['available', 'unavailable', 'legacy']) {
      const context = await browser.newContext({ viewport: { width, height: 900 }, hasTouch: width < 768 });
      await context.addInitScript(() => sessionStorage.setItem('access_token', 'local-fixture-token'));
      const page = await context.newPage(); page.setDefaultTimeout(10000);
      const errors = [], writes = []; let reads = 0, stale = false, revision = 1;
      page.on('pageerror', error => errors.push(error.message));
      const before = { resultId: 'result-a', fieldName: 'ZN', arrayAssociation: 'cell', component: 'scalar', outputTimestep: 10,
        expectedContentVersion: 'a'.repeat(64), expectedPhysicalTime: 0.25 };
      let selection = { before, after: { ...before, resultId: 'result-b', expectedPhysicalTime: 0.5 }, timePolicy: 'selected_frames', region: { scope: 'whole_domain' } };
      const workspace = () => ({ schemaVersion: 'pfm.comparison_workspace.v1', revision, status: stale ? 'stale' : 'current', updatedAt: stamp,
        selection, beforeSimulationId: 'simulation-a', afterSimulationId: 'simulation-b', message: stale ? '원본이 변경되어 선택 조건만 복원합니다.' : null,
        result: stale ? null : savedReport(scenario) });
      await page.route('**/api/v1/**', async route => {
        const request = route.request(), path = new URL(request.url()).pathname;
        try {
          if (request.method() === 'PUT' && path === '/api/v1/workbench-states/comparison') {
            const body = request.postDataJSON(); writes.push(body);
            assert.equal(body.expectedRevision, revision);
            assert.equal(body.selection.timePolicy, 'same_physical_time');
            if (stale) assert.equal(body.selection.before.expectedContentVersion, undefined);
            else assert.equal(body.selection.before.expectedContentVersion, 'a'.repeat(64));
            selection = body.selection; revision++; stale = false;
            await route.fulfill({ json: workspace() }); return;
          }
          assert.equal(request.method(), 'GET', `Unexpected mutation: ${path}`);
          if (path === '/api/v1/workbench-states/comparison') { reads++; await route.fulfill({ json: workspace() }); return; }
          if (path.endsWith('/evidence')) { await route.fulfill({ json: evidence(scenario) }); return; }
          if (path === '/api/v1/simulations') { await route.fulfill({ json: { items: ['a','b'].map(label => ({ simulationId: `simulation-${label}`, title: `저장된 실험 ${label}`, status: 'completed', createdAt: stamp, updatedAt: stamp })), page: 1, size: 50, total: 2 } }); return; }
          if (path === '/api/v1/job-inputs') { await route.fulfill({ json: { items: [{ jobId: 'saved-job', title: '기연의 실험 기록 · Experiment A' }], page: 1, pageSize: 100, total: 1 } }); return; }
          if (path.endsWith('/results')) { const label = path.includes('simulation-a') ? 'a' : 'b'; await route.fulfill({ json: { items: [{ resultId: `result-${label}`, jobId: `job-${label}`, status: 'completed', createdAt: stamp }] } }); return; }
          if (path.endsWith('/output-fields')) { await route.fulfill({ json: { items: ['ZN'], offset: 0, limit: 50, nextOffset: null } }); return; }
          if (path.endsWith('/timestep-labels')) { await route.fulfill({ json: { items: [{ timestep: 10, sizeBytes: 200 }], offset: 0, limit: 50, nextOffset: null } }); return; }
          throw new Error(`Unexpected read: ${path}`);
        } catch (error) { errors.push(error.message); await route.fulfill({ status: 422, json: { error: { code: 'FIXTURE_FAILURE', message: error.message } } }); }
      });
      try {
        await page.goto(`http://127.0.0.1:${server.address().port}/simulation2`);
        await page.getByRole('button', { name: '시뮬레이션 비교', exact: true }).click();
        const dialog = page.getByRole('dialog', { name: '시뮬레이션 간 비교' });
        await dialog.getByTestId('experiment-comparison-report').waitFor();
        assert.equal(await dialog.getByLabel('시뮬레이션 A 선택', { exact: true }).locator('option:checked').innerText(), '저장된 실험 a');
        if (scenario === 'available') {
          const section = dialog.getByRole('region', { name: 'A 연구 지표' });
          const row = section.getByRole('row', { name: /AL13FE4/ });
          assert.equal(await row.getByText('0', { exact: true }).innerText(), '0');
          assert.match(await row.innerText(), /임계값 초과 없음/);
          assert.match(await section.innerText(), /1,024개/);
          assert.equal((await section.innerText()).includes('%'), false);
          await section.getByRole('row', { name: /AL13FE4/ }).scrollIntoViewIfNeeded();
          await settle(page);
          await page.screenshot({ path: join(artifacts, `${width}-${scenario}-metrics.png`) });
          await section.getByText('연구 지표 출처·계산 원본', { exact: true }).click();
          await section.getByText(metricFixture.available.source.tdb_sha256, { exact: true }).waitFor();
          await dialog.getByText('원본 분포 · 표본 개수 기준', { exact: true }).first().click();
          await dialog.getByText('히스토그램 · 12개 구간', { exact: true }).first().waitFor();
          assert.equal(await dialog.getByRole('region', { name: '상별 격자 평균 차이' }).count(), 0);
        } else if (scenario === 'unavailable') {
          const section = dialog.getByRole('region', { name: 'A 연구 지표' });
          assert.equal(await section.getByRole('table').count(), 0);
          assert.match(await section.innerText(), /출력 생성 근거/);
          assert.doesNotMatch(await section.innerText(), /검증 범위는|관측 여부는 이 출력의 임계값 기준/);
        } else await dialog.getByText(/이 기록에는 연구 지표가 연결되어 있지 않습니다/).waitFor();
        assert.equal(writes.length, 0, 'restoration must not recalculate or submit a Job');
        await settle(page);
        await page.screenshot({ path: join(artifacts, `${width}-${scenario}-comparison.png`) });
        assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));
        await page.keyboard.press('Escape');
        await page.getByRole('button', { name: '시뮬레이션 비교', exact: true }).click();
        await dialog.getByTestId('experiment-comparison-report').waitFor();
        assert.ok(reads >= 2, 'reopening must revalidate the saved report');
        if (scenario === 'available') {
          await dialog.getByLabel('시간 비교 방식').selectOption('same_physical_time');
          assert.equal(await dialog.getByTestId('experiment-comparison-report').count(), 0);
          await dialog.getByRole('button', { name: '원본 비교', exact: true }).click();
          await dialog.getByTestId('experiment-comparison-report').waitFor();
          assert.equal(writes.length, 1);
          stale = true;
          await dialog.getByRole('button', { name: '저장 상태 다시 확인' }).click();
          await dialog.getByText(/원본이 변경되어 선택 조건만 복원/).waitFor();
          assert.equal(await dialog.getByTestId('experiment-comparison-report').count(), 0);
          await dialog.getByRole('button', { name: '원본 비교', exact: true }).click();
          await dialog.getByTestId('experiment-comparison-report').waitFor();
          assert.equal(writes.length, 2);
        }
        await page.keyboard.press('Escape');
        await page.getByLabel('편집 중 값').fill('preserve-me');
        await page.getByRole('button', { name: /분석 근거 보기/ }).click();
        const evidencePanel = page.getByTestId('analysis-evidence-panel');
        await evidencePanel.getByTestId('analysis-evidence-details').waitFor();
        if (scenario === 'legacy') await evidencePanel.getByText(/이 기록에는 연구 지표가 연결되어 있지 않습니다/).waitFor();
        else {
          const section = evidencePanel.getByRole('region', { name: '선택 출력 연구 지표' });
          if (scenario === 'available') {
            await section.getByRole('row', { name: /AL13FE4/ }).scrollIntoViewIfNeeded();
            await evidencePanel.getByRole('heading', { name: '일반 원본 배열 통계' }).waitFor();
            assert.equal(await evidencePanel.getByText(/출력 변수의 물리 의미가 검증된 상태는 아닙니다/).count(), 0);
            await section.getByText('축약 전 연구 지표 수치', { exact: true }).click();
            assert.match(await section.locator('pre').innerText(), /"value": 0.75/);
            await section.getByText('축약 전 연구 지표 수치', { exact: true }).click();
          }
          else {
            assert.equal(await section.getByRole('table').count(), 0);
            assert.doesNotMatch(await section.innerText(), /검증 범위는|관측 여부는 이 출력의 임계값 기준/);
          }
        }
        await settle(page);
        await page.screenshot({ path: join(artifacts, `${width}-${scenario}-evidence.png`) });
        assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));
        if (scenario === 'available') {
          await evidencePanel.getByRole('heading', { name: '일반 원본 배열 통계' }).scrollIntoViewIfNeeded();
          await settle(page);
          await page.screenshot({ path: join(artifacts, `${width}-${scenario}-evidence-scope.png`) });
        } else {
          assert.equal(await evidencePanel.getByRole('heading', { name: '일반 원본 배열 통계' }).count(), 0);
          assert.equal(await evidencePanel.getByText(/출력 변수의 물리 의미가 검증된 상태는 아닙니다/).count(), 1);
        }
        await evidencePanel.getByRole('button', { name: '분석 근거 닫기' }).click();
        assert.equal(await page.getByLabel('편집 중 값').inputValue(), 'preserve-me');
        await page.getByRole('button', { name: '지난 입력', exact: true }).click();
        const history = page.getByRole('dialog', { name: '과거 시뮬레이션 데이터 불러오기' });
        await history.getByText('기연의 실험 기록 · Experiment A', { exact: true }).waitFor();
        await settle(page);
        if (scenario === 'available') await page.screenshot({ path: join(artifacts, `${width}-history-terminology.png`) });
        assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));
        await page.keyboard.press('Escape');
        assert.deepEqual(errors, []);
        outcomes.push({ width, scenario, reads, writes: writes.length, result: 'PASS' });
      } finally { await context.close(); }
    }
    writeFileSync(join(artifacts, 'report.json'), JSON.stringify(outcomes, null, 2));
    console.log(JSON.stringify(outcomes, null, 2));
  } finally { await browser.close(); await new Promise(resolve => server.close(resolve)); }
})().catch(error => { console.error(error); process.exitCode = 1; });
