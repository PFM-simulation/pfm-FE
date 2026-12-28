/* Actual session entry, modal, service and board, with isolated HTTP fixtures. No remote writes. */
const { build } = require(process.env.PFM_ESBUILD_MODULE || 'esbuild');
const { chromium } = require(process.env.PFM_PLAYWRIGHT_MODULE || 'playwright');
const { createServer } = require('node:http');
const { readFileSync, mkdtempSync } = require('node:fs');
const { join } = require('node:path');
const { tmpdir } = require('node:os');
const assert = require('node:assert/strict');
const postcss = require('postcss');
const tailwindcss = require('tailwindcss');

(async () => {
  const artifacts = mkdtempSync(join(tmpdir(), 'pfm-session-experiment-'));
  console.log('Screenshots:', artifacts);
  const built = await build({ entryPoints: ['tests/fixtures/SessionExperimentSurface.tsx'], bundle: true, write: false, format: 'iife', jsx: 'automatic',
    define: { 'process.env': '{}', 'process.env.NODE_ENV': '"development"', 'process.env.NEXT_PUBLIC_PFM_API_URL': '"/api/v1"', 'process.env.NEXT_PUBLIC_PFM_API_BASE_URL': '"/api/v1"' },
    plugins: [{ name: 'navigation', setup(builder) {
      builder.onResolve({ filter: /^next\/navigation$/ }, () => ({ path: 'navigation', namespace: 'fixture' }));
      builder.onLoad({ filter: /.*/, namespace: 'fixture' }, () => ({ contents: 'export const usePathname = () => location.pathname; const router = {replace(url){history.replaceState(null,"",url)}}; export const useRouter = () => router;' }));
    } }],
  });
  const css = (await postcss([tailwindcss({ config: './tailwind.config.ts', content: ['./components/**/*.{ts,tsx}', './tests/fixtures/SessionExperimentSurface.tsx'] })]).process(readFileSync('app/globals.css', 'utf8').replace(/^@import.*$/gm, '').replace(/@font-face\s*\{[^}]*\}/g, ''), { from: undefined })).css;
  const server = createServer((request, response) => {
    if (request.url === '/app.js') { response.setHeader('Content-Type', 'text/javascript'); response.end(built.outputFiles[0].text); }
    else response.end(`<html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><style>${css}</style><div id="root"></div><script src="/app.js"></script></html>`);
  });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const browser = await chromium.launch({ headless: true, ...(process.env.PFM_CHROMIUM_PATH ? { executablePath: process.env.PFM_CHROMIUM_PATH } : {}) });
  const errors = [];
  try {
    for (const width of [320, 375, 844, 1440]) {
      const height = width === 844 ? 390 : 900;
      const context = await browser.newContext({ viewport: { width, height } });
      const page = await context.newPage();
      page.on('pageerror', error => errors.push(error.message));
      const stamp = '2026-12-21T00:00:00Z';
      const form = { formId: 'experiments', folderId: 'root', boardKind: 'experiment', name: '실험 게시판', description: null,
        allowedRoles: ['USER', 'ADMIN', 'KMU_CMSL'], createdBy: 'member', updatedBy: 'member', createdAt: stamp, updatedAt: stamp,
        columns: ['제목', '내용', '웹사이트 주소', '코드 버전'].map((name, index) => ({ columnId: String(index), name, dataType: 'text', description: null, isRequired: index < 2, displayOrder: index, createdAt: stamp, updatedAt: stamp })) };
      const rows = [{ rowId: 'old-closed', formId: form.formId, authorUserId: 'member', authorUserName: '테스트 연구자', status: 'closed', values: { 0: '기존 완료 실험', 1: '기존 기록' }, createdAt: stamp, updatedAt: stamp }];
      const requests = []; let nextSession = 0; let failPublication = false;
      await page.route('**/api/v1/**', async route => {
        const request = route.request(), url = new URL(request.url()), path = url.pathname, method = request.method();
        requests.push({ path, method });
        const json = value => route.fulfill({ json: value });
        const list = items => json({ items, page: 1, size: Number(url.searchParams.get('size') || 100), total: items.length });
        if (path === '/api/v1/experiment-quality/capabilities') return json({automaticEvaluation: true, sessionLinking: true, executionFileSharing: true});
        if (path.endsWith('/quality-reports')) return list([{jobId: 'job', resultId: 'result', title: '공유된 자동 평가', status: 'completed', message: null, updatedAt: stamp, hasGraph: true, filesPublished: true, analysis: JSON.parse(readFileSync('tests/fixtures/experiment-quality-report.json', 'utf8'))}]);
        if (path === '/api/v1/chat-sessions') {
          if (method === 'GET') return list([]);
          return json({ sessionId: 'session-' + ++nextSession, title: request.postDataJSON().title, status: 'active', linkedSimulationId: null, createdAt: stamp, updatedAt: stamp });
        }
        if (path === '/api/v1/workbench-states/viewer') return json({ status: 'none', selection: null });
        if (path === '/api/v1/feedback-forms') return list([form]);
        if (path === '/api/v1/feedback-forms/experiments') return json(form);
        if (path.endsWith('/mentions')) return json([]);
        if (path.includes('/comments')) return list([]);
        if (path.endsWith('/rows')) {
          if (method === 'GET') return list(rows);
          if (failPublication) return route.fulfill({ status: 503, json: { error: { code: 'UNAVAILABLE', message: 'fixture unavailable' } } });
          assert.equal(request.postDataJSON().linkedSessionId, 'session-1');
          assert.equal(request.postDataJSON().shareExecutionFiles, true);
          const row = { ...rows[0], rowId: 'new-' + rows.length, status: 'open', values: request.postDataJSON().values };
          rows.push(row); return json(row);
        }
        return route.fulfill({ status: 404, json: { error: { code: 'NOT_FOUND', message: 'Fixture endpoint not found' } } });
      });
      const base = 'http://127.0.0.1:' + server.address().port;
      await page.goto(base);
      await page.getByRole('button', { name: '새 세션 만들기', exact: true }).click();
      const dialog = page.getByRole('dialog', { name: '새 세션 만들기' });
      assert.equal(await dialog.getByRole('checkbox').isChecked(), true);
      const bounds = await dialog.boundingBox();
      assert.ok(bounds.x >= 0 && bounds.y >= 0 && bounds.x + bounds.width <= width + 1 && bounds.y + bounds.height <= height + 1);
      assert.ok(await dialog.evaluate(el => el.scrollWidth <= el.clientWidth + 1));
      await dialog.getByRole('textbox').fill('세션 연결 실험');
      await dialog.screenshot({ path: join(artifacts, `create-${width}.png`) });
      await dialog.getByRole('button', { name: '만들고 열기' }).click();
      await page.waitForURL('**/simulation2?session=session-1');
      assert.equal(rows.length, 2);
      assert.equal(rows[1].values[0], '세션 연결 실험');
      assert.equal(rows[1].values[2], base + '/simulation2?session=session-1');
      await page.getByRole('button', { name: '실험 게시판 열기' }).click();
      const board = page.getByRole('dialog', { name: '실험 게시판', exact: true });
      await board.getByRole('button', { name: '기존 완료 실험', exact: true }).waitFor();
      assert.equal(await board.getByRole('button', { name: /이슈|Open|Closed|해결/ }).count(), 0);
      await board.getByRole('button', { name: '세션 연결 실험', exact: true }).click();
      await board.getByRole('button', { name: '실험 수정' }).waitFor();
      assert.equal(await board.getByRole('button', { name: /해결|다시 열기|이슈/ }).count(), 0);
      await board.getByRole('tab', {name: '품질 평가'}).click();
      await board.getByText('공유된 자동 평가').waitFor();
      await board.getByText(/코드 버전 게시 완료/).waitFor();
      await board.getByText('판정 근거와 응고 결과').click();
      await board.getByRole('button', {name: '계면 두께 그래프 PNG'}).waitFor();
      assert.ok(await board.evaluate(el => el.scrollWidth <= el.clientWidth + 1));
      await board.screenshot({ path: join(artifacts, `experiment-${width}.png`) });
      await page.keyboard.press('Escape');
      await page.getByRole('button', { name: '세션 진입 화면' }).click();
      await page.getByRole('button', { name: '새 세션 만들기', exact: true }).click();
      await dialog.getByRole('textbox').fill('비공유 세션');
      await dialog.getByRole('checkbox').uncheck();
      await dialog.getByRole('button', { name: '만들고 열기' }).click();
      await page.waitForURL('**/simulation2?session=session-2');
      assert.equal(rows.length, 2);
      failPublication = true;
      await page.getByRole('button', { name: '세션 진입 화면' }).click();
      await page.getByRole('button', { name: '새 세션 만들기', exact: true }).click();
      assert.equal(await dialog.getByRole('checkbox').isChecked(), true);
      await dialog.getByRole('textbox').fill('게시 실패 세션');
      await dialog.getByRole('button', { name: '만들고 열기' }).click();
      await page.waitForURL('**/simulation2?session=session-3');
      await page.getByText('게시글 생성 결과를 확인하지 못했습니다. 실험 게시판을 확인해 주세요.').waitFor();
      assert.equal(requests.filter(item => item.path.endsWith('/rows') && item.method === 'POST').length, 2);
      assert.equal(requests.filter(item => item.path.endsWith('/status')).length, 0);
      console.log(width + ': checked default, linked post, opt-out, partial failure and legacy experiment visibility passed');
      await context.close();
    }
    assert.deepEqual(errors, []);
  } finally { await browser.close(); await new Promise(resolve => server.close(resolve)); }
})().catch(error => { console.error(error); process.exitCode = 1; });
