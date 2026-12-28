/* Workspace, field selection and stored quality report against an isolated local API. */
const { chromium } = require(process.env.PFM_PLAYWRIGHT_MODULE || 'playwright');
const { build } = require(process.env.PFM_ESBUILD_MODULE || 'esbuild');
const { readFileSync, writeFileSync, mkdtempSync } = require('node:fs');
const { join } = require('node:path');
const { tmpdir } = require('node:os');
const { createServer } = require('node:http');
const assert = require('node:assert/strict');
const postcss = require('postcss');
const tailwindcss = require('tailwindcss');

(async () => {
  const report = JSON.parse(readFileSync('tests/fixtures/experiment-quality-report.json', 'utf8'));
  const dictionaryVersion = 'a'.repeat(64);
  const parameters = Object.entries({NABT:'3',AB1:'Al',AB2:'Si',WF2:'0.10',AB3:'Mg',WF3:'0.01'})
    .map(([inputName,value]) => ({inputName, actualInputName: inputName, parameterLabel:null, value}));
  const alloy = {inputTemplate:'Al-Si', alloyType:'Al', inputTemplateVersion:null, tdbFile:'Al.tdb'};
  const artifacts = mkdtempSync(join(tmpdir(), 'pfm-workspace-quality-browser-'));
  let bundle, css, snapshot, saved, form, posted, evaluations = 0;
  const empty = { schemaVersion: 'pfm.viewer_workspace.v1', revision: 0, updatedAt: null, status: 'empty', selection: null, message: null };
  const sessions = [{ sessionId: 'session', title: '현재 Al-Si 세션', linkedSimulationId: 'simulation' }, { sessionId: 'empty', title: '결과 없는 세션', linkedSimulationId: null }];
  const server = createServer(async (req, res) => {
    const url = new URL(req.url, 'http://fixture');
    let body = '';
    for await (const part of req) body += part;
    const send = value => { res.setHeader('Content-Type', 'application/json'); res.end(JSON.stringify(value)); };
    try {
      if (url.pathname.startsWith('/api/v1/')) assert.equal(req.headers.authorization, 'Bearer workspace-quality-browser-fixture');
      if (url.pathname === '/app.js') { res.setHeader('Content-Type', 'text/javascript'); return res.end(bundle); }
      if (url.pathname === '/api/v1/workbench-states/viewer') {
        if (req.method === 'PUT') saved = { ...empty, ...JSON.parse(body), revision: 1, status: 'current' };
        return send(saved || empty);
      }
      if (url.pathname === '/api/v1/workbench-states/viewer/snapshots') {
        if (req.method === 'POST') { snapshot = { ...empty, ...JSON.parse(body), snapshotId: 'snapshot', revision: 1, updatedAt: '2026-12-19T00:00:00Z', status: 'current' }; return send(snapshot); }
        return send({ items: snapshot ? [snapshot] : [] });
      }
      if (url.pathname === '/api/v1/workbench-states/viewer/snapshots/snapshot') return send(snapshot);
      if (url.pathname === '/api/v1/feedback-forms') {
        if (req.method === 'POST') { form = { formId: 'form', boardKind: 'experiment', name: '저장한 작업', columns: ['제목', '내용', '웹사이트 주소'].map((name, i) => ({ columnId: String(i), name, dataType: 'text' })) }; return send(form); }
        return send({ items: form ? [form] : [], page: 1, size: 100, total: form ? 1 : 0 });
      }
      if (url.pathname === '/api/v1/feedback-forms/form/rows') { posted = JSON.parse(body); return send({ rowId: 'row', ...posted }); }
      if (url.pathname === '/api/v1/chat-sessions') return send({ items: sessions, page: 1, size: 50, total: 2 });
      if (url.pathname === '/api/v1/chat-sessions/session') return send(sessions[0]);
      if (url.pathname === '/api/v1/simulations/simulation/results') return send({ items: [{ resultId: 'result', jobId: 'job', status: 'completed', createdAt: '2026-12-19T00:00:00Z' }] });
      if (url.pathname === '/api/v1/results/result') return send({ resultId: 'result', jobId: 'job', simulationId: 'simulation', status: 'completed' });
      if (url.pathname === '/api/v1/jobs/job/input-payload') return send({
        jobId:'job', title:'실험', description:null, ...alloy, dictionaryVersion, unmappedInputNames:[],
        parameterCount:parameters.length, requestPayload:{...alloy, simulationName:null,
          parameterDictionaryVersion:dictionaryVersion, parameters, mpiNodes:[]}
      });
      const base = '/api/v1/results/result/derived-outputs/interface-thickness';
      if (url.pathname === base) {
        if (req.method === 'POST') evaluations++;
        return send(report);
      }
      if (url.pathname === base+'/criteria') return send({a1: report.report.a1.criteria, solidification: report.report.solidification.criteria});
      if (url.pathname === base+'/files/thickness_vs_frame.png') {
        res.setHeader('Content-Type','image/png');
        return res.end(Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M/wHwAF/gL+X8JvJQAAAABJRU5ErkJggg==','base64'));
      }
      if (url.pathname === '/favicon.ico') { res.statusCode = 204; return res.end(); }
      if (url.pathname === '/') {
        snapshot = saved = form = posted = null; evaluations = 0;
        res.setHeader('Content-Type', 'text/html'); return res.end(`<html lang="ko"><head><meta name="viewport" content="width=device-width,initial-scale=1"><style>${css}</style></head><body><div id="root"></div><script src="/app.js"></script></body></html>`);
      }
      throw new Error(`Unexpected fixture route: ${req.method} ${url.pathname}`);
    } catch (error) { res.statusCode = 500; send({ error: { message: error.message } }); }
  });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const origin = `http://127.0.0.1:${server.address().port}`;
  let browser;
  try {
    const built = await build({ entryPoints: ['tests/fixtures/WorkspaceQualitySurface.tsx'], bundle: true, write: false,
      outdir: '/virtual', platform: 'browser', jsx: 'automatic', define: { 'process.env.NODE_ENV': '"production"', 'process.env': JSON.stringify({ NEXT_PUBLIC_PFM_API_BASE_URL: origin }) }, loader: { '.module.css': 'local-css' } });
    bundle = built.outputFiles.find(file => file.path.endsWith('.js')).text;
    const utility = await postcss([tailwindcss({ config: './tailwind.config.ts', content: ['./components/**/*.{ts,tsx}', './tests/fixtures/WorkspaceQualitySurface.tsx'] })])
      .process(readFileSync('app/globals.css', 'utf8').replace(/^@import.*$/gm, '').replace(/@font-face\s*\{[^}]*\}/g, ''), { from: undefined });
    css = utility.css + readFileSync('app/ui-preferences.css', 'utf8') + (built.outputFiles.find(file => file.path.endsWith('.css'))?.text || '');
    browser = await chromium.launch({ headless: true, executablePath: process.env.PFM_CHROMIUM_PATH });
    const results = [];
    for (const width of [320, 390, 1440]) {
      const context = await browser.newContext({ viewport: { width, height: 1000 }, hasTouch: width < 768 });
      const page = await context.newPage(); const errors = []; page.on('pageerror', error => errors.push(error.message));
      await Promise.all([page.waitForResponse(r => r.url().endsWith('/input-payload')), page.goto(origin)]);
      const selectorButton = page.locator('[data-test-fields] [role=combobox], [data-test-fields] [data-mobile-viewer-choice]');
      await selectorButton.click();
      const options = page.locator('[role=option], [role=group] button[aria-pressed]');
      await options.first().waitFor();
      assert.deepEqual((await options.allTextContents()).slice(0,3), ['SI','MG','RP2']);
      await page.keyboard.press('Escape');
      await page.screenshot({ path: join(artifacts, `${width}-start.png`), fullPage: false });
      await page.getByRole('button', { name: '작업 저장', exact: true }).click();
      await page.getByRole('status').filter({ hasText: '작업을 저장했습니다' }).waitFor();
      assert.equal(posted, null);
      assert.equal(saved, null);
      await page.getByRole('button', { name: '저장한 작업 열기', exact: true }).click();
      await page.getByRole('dialog').getByText('실험 세션', {exact:true}).click();
      await page.getByLabel('복원한 원본').filter({ hasText: 'SI:10' }).waitFor();
      await page.getByRole('button', { name: '품질 평가', exact: true }).click();
      const selector = page.getByRole('dialog', { name: '평가할 세션·실험 선택' }).getByRole('combobox').first();
      await selector.selectOption('empty');
      await page.getByText('이 세션에 연결된 실험이 없습니다. 실험 결과가 있는 세션을 선택하세요.').waitFor();
      await selector.selectOption('session');
      await page.getByRole('button', { name: '실행 품질 평가', exact: true }).click();
      await page.getByText('저장된 평가 보고서', {exact:true}).waitFor();
      await page.getByRole('button', {name:'측정점별 계면 두께 CSV'}).waitFor();
      assert.equal(evaluations, 0);
      const dialog = page.getByRole('dialog', { name: '실행 품질 평가', exact: true });
      assert.ok(await dialog.evaluate(node => node.scrollWidth <= node.clientWidth + 1));
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));
      await page.screenshot({ path: join(artifacts, `${width}.png`), fullPage: false });
      assert.deepEqual(errors, []);
      results.push({ width, passed: true, boardLink: false, restored: 'SI:10', fields: ['SI','MG','RP2'], evaluations });
      await context.close();
    }
    writeFileSync(join(artifacts, 'results.json'), JSON.stringify(results, null, 2));
    process.stdout.write(JSON.stringify({ artifacts, results }, null, 2) + '\n');
  } finally { await browser?.close(); await new Promise(resolve => server.close(resolve)); }
})().catch(error => { process.stderr.write(error.stack + '\n'); process.exitCode = 1; });
