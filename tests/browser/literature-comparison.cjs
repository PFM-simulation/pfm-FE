/* Production dialog/hooks/adapters with synthetic upstream transport and image fixture. */
const { build } = require(process.env.ESBUILD_MODULE || 'esbuild');
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const { createServer } = require('node:http');
const { readFileSync, mkdirSync, writeFileSync } = require('node:fs');
const postcss = require('postcss');
const tailwindcss = require('tailwindcss');
const assert = require('node:assert/strict');
const image = require('../fixtures/literatureImage.json');
const resultId = '00000000-0000-4000-8000-000000000001';
const simulationId = '00000000-0000-4000-8000-000000000002';
const literatureId = '00000000-0000-4000-8000-000000000003';
const png = Buffer.from(image.dataUrl.split(',')[1], 'base64');
const artifacts = process.env.PFM_FE_ARTIFACTS || '/tmp/pfm-literature-comparison';
mkdirSync(artifacts, { recursive: true });
const metadata = (assetId, kind, extra) => ({ assetId, resultId, kind, contentUrl: `/api/v1/comparison-images/${assetId}/content`, sha256: image.sha256, byteSize: image.byteSize, width: image.width, height: image.height, createdAt: '2026-11-16T00:00:00Z', source: null, capture: null, ...extra });
(async () => {
  const bundle = await build({ bundle: true, write: false, platform: 'browser', jsx: 'automatic', format: 'iife', logLevel: 'silent', define: { 'process.env.NODE_ENV': '"production"', 'process.env': '{}' }, entryPoints: ['tests/fixtures/LiteratureComparisonSurface.tsx'] });
  const utility = await postcss([tailwindcss({ config: './tailwind.config.ts', content: ['./components/**/*.{ts,tsx}', './tests/fixtures/LiteratureComparisonSurface.tsx'] })]).process(readFileSync('app/globals.css', 'utf8').replace(/^@import.*$/gm, '').replace(/@font-face\s*\{[^}]*\}/g, ''), { from: undefined });
  const server = createServer((request, response) => {
    if (request.url === '/app.js') { response.setHeader('Content-Type', 'text/javascript'); response.end(bundle.outputFiles[0].text); }
    else response.end(`<html lang="ko"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><style>${utility.css}</style><div id="root"></div><script src="/app.js"></script></html>`);
  });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const browser = await chromium.launch({ headless: true, executablePath: process.env.CHROMIUM_PATH });
  const reports = [];
  try {
    for (const width of [1366, 390, 320]) {
      const context = await browser.newContext({ viewport: { width, height: 940 }, hasTouch: width < 768 });
      await context.addInitScript(() => sessionStorage.setItem('access_token', 'synthetic-browser-token'));
      const page = await context.newPage(); page.setDefaultTimeout(15000);
      const errors = []; const writes = []; let revision = 0; let saved = null; let conflict = false; let stale = false; let imageDenied = false;
      const images = [];
      const workspace = () => ({ schemaVersion: 'pfm.literature_comparison.v1', revision, updatedAt: saved ? '2026-11-16T00:00:00Z' : null, status: !saved ? 'empty' : stale ? 'stale' : 'current', selection: saved,
        simulationImage: saved ? images.find(item => item.assetId === saved.simulationImageId) : null, literatureImage: saved ? images.find(item => item.assetId === saved.literatureImageId) : null,
        message: stale ? '원본 출력 버전이 달라졌습니다. 저장한 이미지는 이전 화면입니다.' : null });
      page.on('pageerror', error => errors.push(error.message));
      await page.route('**/api/v1/**', async route => {
        const request = route.request(); const path = new URL(request.url()).pathname;
        try {
          assert.equal(request.headers().authorization, 'Bearer synthetic-browser-token');
          if (path.startsWith('/api/v1/comparison-images/') && path.endsWith('/content')) {
            if (imageDenied) return route.fulfill({ status: 403, json: { error: { code: 'DENIED', message: 'Access changed' } } });
            return route.fulfill({ body: png, headers: { 'Content-Type': 'image/png', 'Content-Length': String(png.length) } });
          }
          if (path.endsWith('/comparison-images') && request.method() === 'GET') return route.fulfill({ json: { items: images } });
          if (path.endsWith('/comparison-images') && request.method() === 'POST') {
            const body = request.postDataJSON(); writes.push({ path, body }); assert.equal(body.imageDataUrl, image.dataUrl);
            const item = metadata(body.kind === 'simulation' ? simulationId : literatureId, body.kind, body.kind === 'simulation' ? { capture: body.capture } : { source: body.source });
            const prior = images.findIndex(value => value.assetId === item.assetId); if (prior >= 0) images[prior] = item; else images.push(item);
            return route.fulfill({ status: 201, json: item });
          }
          if (path.endsWith('/literature-comparison') && request.method() === 'PUT') {
            const body = request.postDataJSON(); writes.push({ path, body }); assert.equal(body.expectedRevision, revision);
            if (conflict) return route.fulfill({ status: 409, json: { error: { code: 'REVISION_CONFLICT', message: '저장 버전이 변경되었습니다. 다시 확인하세요.' } } });
            saved = body.selection; revision++; return route.fulfill({ json: workspace() });
          }
          if (path.endsWith('/literature-comparison') && request.method() === 'GET') return route.fulfill({ json: workspace() });
          throw new Error(`Unexpected request ${request.method()} ${path}`);
        } catch (error) { errors.push(error.message); await route.fulfill({ status: 422, json: { error: { code: 'FIXTURE_ERROR', message: error.message } } }); }
      });
      try {
        await page.goto(`http://127.0.0.1:${server.address().port}/`);
        await page.getByRole('button', { name: '문헌 이미지 비교', exact: true }).click();
        const dialog = page.getByRole('dialog', { name: '문헌 이미지 비교', exact: true });
        await dialog.getByRole('button', { name: '현재 시뮬레이션 화면 저장' }).click();
        await dialog.getByRole('img', { name: '시뮬레이션 화면 이미지', exact: true }).waitFor();
        await dialog.getByText('문헌 이미지와 출처 가져오기', { exact: true }).click();
        await dialog.getByLabel('원본 PNG', { exact: true }).setInputFiles({ name: 'synthetic-literature.png', mimeType: 'image/png', buffer: png });
        await dialog.getByLabel('출처 제목', { exact: true }).fill('Synthetic morphology fixture — not a paper');
        await dialog.getByLabel('출처 URL (선택)', { exact: true }).fill('https://example.org/paper');
        await dialog.getByLabel('그림 / 패널 번호 (선택)', { exact: true }).fill('Synthetic Fig A');
        await dialog.getByLabel('표기된 축척 막대 길이 (선택)', { exact: true }).fill('10');
        await dialog.getByRole('button', { name: '원본과 출처 저장', exact: true }).click();
        const literature = dialog.getByRole('region', { name: '문헌 이미지', exact: true });
        const simulation = dialog.getByRole('region', { name: '시뮬레이션 화면', exact: true });
        await literature.getByRole('img', { name: '문헌 이미지 이미지', exact: true }).waitFor();
        await simulation.getByRole('button', { name: '90° 회전', exact: true }).click();
        await simulation.getByText('원본에서 비교 영역 선택', { exact: true }).click();
        await simulation.getByRole('button', { name: '드래그로 영역 선택', exact: true }).click();
        const selector = simulation.getByRole('img', { name: '시뮬레이션 화면 원본 영역 선택', exact: true });
        await selector.scrollIntoViewIfNeeded();
        const bounds = await selector.boundingBox();
        await page.mouse.move(bounds.x + bounds.width * 0.15, bounds.y + bounds.height * 0.15);
        await page.mouse.down(); await page.mouse.move(bounds.x + bounds.width * 0.65, bounds.y + bounds.height * 0.70, { steps: 4 }); await page.mouse.up();
        assert.ok(Math.abs(Number(await simulation.getByLabel('시뮬레이션 화면 왼쪽 (%)', {exact:true}).inputValue()) - 15) < 1);
        assert.ok(Math.abs(Number(await simulation.getByLabel('시뮬레이션 화면 높이 (%)', {exact:true}).inputValue()) - 55) < 1);
        for (const [label, value] of [['왼쪽 (%)','10'],['위쪽 (%)','20'],['너비 (%)','60'],['높이 (%)','70']]) await simulation.getByLabel(`시뮬레이션 화면 ${label}`, { exact: true }).fill(value);
        await simulation.getByRole('button', { name: '영역 적용', exact: true }).click();
        await simulation.getByLabel('시뮬레이션 화면 화면 확대', { exact: true }).fill('2');
        await dialog.getByLabel('비교 범위와 조건 차이', { exact: true }).fill('Different conditions; qualitative alignment only.');
        await dialog.getByRole('button', { name: '비교 정렬 저장', exact: true }).click();
        await dialog.getByText('비교를 저장했습니다. 다시 열면 원본과 정렬 상태를 복원합니다.', { exact: true }).waitFor();
        assert.deepEqual(saved.simulationView, { rotation: 90, crop: { x: 0.1, y: 0.2, width: 0.6, height: 0.7 }, zoom: 2 });
        assert.equal(writes.length, 3); assert.equal(images[0].capture.overlay.contentVersion, 'b'.repeat(64));
        await simulation.scrollIntoViewIfNeeded(); await page.screenshot({ path: `${artifacts}/${width}-aligned.png` });
        await page.keyboard.press('Escape'); await page.getByRole('button', { name: '문헌 이미지 비교', exact: true }).click();
        await simulation.getByText('회전 90° · 원본 480 × 320 px', { exact: true }).waitFor();
        assert.equal(await simulation.getByLabel('시뮬레이션 화면 화면 확대').inputValue(), '2'); assert.equal(writes.length, 3);
        assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));
        conflict = true; await dialog.getByLabel('비교 범위와 조건 차이', { exact: true }).fill('keep local edit');
        await dialog.getByRole('button', { name: '비교 정렬 저장', exact: true }).click(); await dialog.getByRole('alert').filter({ hasText: '저장 버전이 변경' }).waitFor();
        assert.equal(await dialog.getByLabel('비교 범위와 조건 차이').inputValue(), 'keep local edit');
        conflict = false; stale = true; await dialog.getByRole('button', { name: '저장한 비교 다시 확인' }).click();
        await dialog.getByText('원본 출력 버전이 달라졌습니다. 저장한 이미지는 이전 화면입니다.', { exact: true }).waitFor();
        assert.equal(writes.length, 4);
        await page.keyboard.press('Escape'); imageDenied = true; await page.getByRole('button', { name: '문헌 이미지 비교', exact: true }).click();
        await dialog.getByRole('button', { name: '이미지 다시 확인', exact: true }).first().waitFor();
        assert.equal(await dialog.getByRole('img', { name: '문헌 이미지 이미지', exact: true }).count(), 0);
        await page.screenshot({ path: `${artifacts}/${width}-access-error.png` });
        assert.deepEqual(errors, []);
        reports.push({ width, passed: true, uploads: 2, alignmentWrites: 2, originalPreserved: true, restoration: true, conflict: true, stale: true, accessError: true });
      } catch (error) { await page.screenshot({ path: `${artifacts}/${width}-failure.png` }); reports.push({ width, passed: false, message: error.message, errors, text: await page.locator('body').innerText() }); }
      await page.unrouteAll({ behavior: 'ignoreErrors' }); await context.close();
    }
  } finally { await browser.close(); server.close(); writeFileSync(`${artifacts}/report.json`, JSON.stringify(reports, null, 2)); }
  console.log(JSON.stringify(reports.map(report => ({ ...report, text: undefined })), null, 2));
  if (reports.some(report => !report.passed)) process.exitCode = 1;
})().catch(error => { console.error(error); process.exitCode = 1; });
