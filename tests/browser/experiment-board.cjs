/* Production UI and API adapters against a local HTTP fixture; no NAS or live account. */
const { build } = require('esbuild');
const { chromium } = require('playwright');
const { createServer } = require('node:http');
const { readFileSync, mkdirSync, unlinkSync } = require('node:fs');
const { execFileSync } = require('node:child_process');
const assert = require('node:assert/strict');

(async () => {
  const directory = 'docs/development/reviews/experiment-board-modal-20261130';
  mkdirSync(directory, { recursive: true });
  const cssFile = `${directory}/fixture.css`;
  execFileSync(process.execPath, ['node_modules/tailwindcss/lib/cli.js', '-i', 'app/globals.css', '-o', cssFile, '--minify'], { stdio: 'pipe' });
  const css = readFileSync(cssFile, 'utf8').replace(/@import[^;]+;/g, '').replace(/@font-face\{[^}]*\}/g, '');
  unlinkSync(cssFile);
  let saved = { saveId: '55555555-5555-4555-8555-555555555555', title: 'Al-Si 성장 실험 — 전체 결과 보관', authorName: '검증용 연구자',
    status: 'completed', resultId: '11111111-1111-4111-8111-111111111111', jobId: '44444444-4444-4444-8444-444444444444',
    simulationId: '33333333-3333-4333-8333-333333333333', createdAt: '2026-11-30T00:00:00Z', updatedAt: '2026-11-30T00:00:00Z',
    completedFrames: 180, totalFrames: 180, savedBytes: 419430400, canRetry: false, errorMessage: null,
    source: { execution: { inputSnapshot: { source: 'final_parameter_snapshot', metadata: { alloyType: 'Al-Si', inputTemplate: 'phase-field' },
      parameters: { DT: '1e-7', NX: '512', NY: '256', TEMPERATURE: '923.15' }, ambiguousInputNames: [] } } },
    viewer: { selection: { frame: { fieldName: 'SI', outputTimestep: 17 } }, presentation: { renderMode: 'surface' } },
    files: [{ name: 'experiment.zip', size: 419430400, sha256: 'a'.repeat(64) }] };
  let png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/yWQAAAAASUVORK5CYII=', 'base64');
  let javascript = '';
  const server = createServer(async (request, response) => {
    const url = new URL(request.url, 'http://fixture');
    if (url.pathname === '/app.js') { response.setHeader('Content-Type', 'text/javascript'); response.end(javascript); return; }
    if (url.pathname.startsWith('/api/v1/experiment-saves')) {
      response.setHeader('Content-Type', 'application/json');
      if (url.pathname.endsWith('/screenshot')) { response.setHeader('Content-Type', 'image/png'); response.end(png); return; }
      if (request.method === 'POST' && url.pathname === '/api/v1/experiment-saves') {
        const chunks = []; for await (const chunk of request) chunks.push(chunk);
        const body = JSON.parse(Buffer.concat(chunks));
        assert.ok(body.screenshotPng && body.selection.frame.expectedContentVersion && body.presentation);
        saved = { ...saved, saveId: body.saveId, title: body.title, viewer: { selection: body.selection, presentation: body.presentation } };
        png = Buffer.from(body.screenshotPng, 'base64');
        response.statusCode = 202;
      }
      response.end(JSON.stringify(url.pathname === '/api/v1/experiment-saves' && request.method === 'GET'
        ? { items: [saved], page: 1, size: 20, total: 1 } : saved)); return;
    }
    response.end(`<html lang="ko"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><style>${css}</style><div id="root"></div><script src="/app.js"></script></html>`);
  });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const origin = `http://127.0.0.1:${server.address().port}`;
  const output = await build({ bundle: true, write: false, platform: 'browser', jsx: 'automatic', format: 'iife',
    entryPoints: ['tests/fixtures/ExperimentBoardSurface.tsx'], define: { 'process.env': JSON.stringify({ NODE_ENV: 'production', NEXT_PUBLIC_PFM_API_URL: origin }) } });
  javascript = output.outputFiles[0].text;
  const browser = await chromium.launch({ headless: true });
  try {
    for (const [name, width, height] of [['desktop', 1366, 900], ['mobile', 390, 844], ['small-mobile', 320, 700], ['landscape', 844, 390]]) {
      const page = await browser.newPage({ viewport: { width, height } });
      const errors = []; page.on('pageerror', error => { errors.push(error.message); console.error(error.message); });
      await page.goto(origin);
      await page.getByRole('button', { name: /전체 결과 보관|브라우저 저장 검증/ }).waitFor();
      await page.getByRole('textbox', { name: '작성 중인 시뮬레이션 메모' }).fill('진행 중 작업 유지');
      const originalUrl = page.url();
      await page.getByRole('button', { name: '실험 저장', exact: true }).click();
      await page.getByAltText('저장할 실험 화면').waitFor();
      const dialog = page.getByRole('dialog');
      const bounds = await dialog.boundingBox();
      assert.ok(bounds.x >= -1 && bounds.x + bounds.width <= width + 1 && bounds.height <= height);
      await page.getByRole('textbox', { name: '실험 제목' }).fill('브라우저 저장 검증');
      await page.getByRole('button', { name: '공동 게시판에 저장', exact: true }).click();
      await page.getByRole('button', { name: '게시판에서 저장 상태 확인' }).click();
      await dialog.getByText('1e-7', { exact: true }).waitFor();
      await dialog.getByAltText('브라우저 저장 검증의 저장된 시각화 화면').waitFor();
      assert.equal(await dialog.count(), 1);
      assert.equal(page.url(), originalUrl);
      const boardBounds = await dialog.boundingBox();
      assert.ok(boardBounds.x >= 0 && boardBounds.y >= 0 && boardBounds.x + boardBounds.width <= width && boardBounds.y + boardBounds.height <= height);
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth));
      await page.screenshot({ path: `${directory}/${name}-detail.png`, fullPage: true, animations: 'disabled' });
      await dialog.getByRole('button', { name: '목록으로' }).click();
      await dialog.getByRole('button', { name: /브라우저 저장 검증/ }).waitFor();
      await page.keyboard.press('Escape');
      await dialog.waitFor({ state: 'hidden' });
      await page.waitForFunction(() => document.activeElement?.textContent?.trim() === '실험 저장');
      assert.equal(await page.getByRole('textbox', { name: '작성 중인 시뮬레이션 메모' }).inputValue(), '진행 중 작업 유지');
      assert.equal(page.url(), originalUrl);
      // 외부에서 연 기존 상세 주소도 동일한 게시판으로 계속 지원한다.
      await page.goto(`${origin}/experiment-board?save=${saved.saveId}`);
      await page.getByText('1e-7', { exact: true }).waitFor();
      assert.deepEqual(errors, []);
      await page.close();
      console.log(`${name}: save-to-modal detail, list, URL/input preservation, focus return, viewport and direct link passed`);
    }
  } finally { await browser.close(); server.close(); }
})().catch(error => { console.error(error); process.exit(1); });
