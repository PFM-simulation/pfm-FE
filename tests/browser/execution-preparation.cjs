/* Runs the real built FE against local-only mock HTTP/WebSocket transport. */
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const assert = require('node:assert/strict');
const { mkdirSync, writeFileSync } = require('node:fs');
const { join } = require('node:path');
const base = process.env.PFM_FE_URL || 'http://127.0.0.1:39326';
assert.ok(['127.0.0.1', 'localhost'].includes(new URL(base).hostname));
const artifacts = process.env.PFM_FE_ARTIFACTS || '/tmp/pfm-fe-execution-preparation';
mkdirSync(artifacts, { recursive: true });
const stamp = '2026-10-26T00:00:00Z';
const delay = ms => new Promise(resolve => setTimeout(resolve, ms));
async function until(predicate, label) { const end = Date.now() + 10000; while (!await predicate()) { if (Date.now() > end) throw new Error(`Timed out: ${label}`); await delay(20); } }
const session = { sessionId: 'session', title: 'Execution preparation', status: 'active', linkedSimulationId: 'sim', createdAt: stamp, updatedAt: stamp };
const row = value => ({ inputName: 'COOLRATE', actualInputName: 'COOLRATE', parameterLabel: 'Cooling rate', value });
const profileRows = (value, defaults = false) => [row(value), ...Object.entries({ NABT: defaults ? '4' : '2', NPHAT: defaults ? '5' : '3',
 AB1: 'AL', AB2: 'FE', AB3: defaults ? 'FE' : null, AB4: defaults ? 'MN' : null, WF2: '0.016',
 PH1: 'LIQUID:L', PH2: 'FCC_A1', PH3: 'AL13FE4', PH4: defaults ? 'ALMNSI_ALPHA' : null, PH5: defaults ? 'ALFESI_T6' : null,
 EPSK2: defaults ? '0.2' : '0', EPS4: defaults ? '0.03' : null }).map(([inputName, value]) => ({ inputName, actualInputName: inputName, parameterLabel: inputName, value }))];
const canonical = value => ({ contract: 'lab_parameter_dictionary_v2', alloyType: 'aluminum', inputTemplate: 'test-template',
  inputTemplateVersion: 'template-r0', parameterDictionaryVersion: 'dictionary-r0', parameters: profileRows(value).map(row => ({ ...row, generationStatus: 'USER_CREATED' })) });
const template = { inputTemplate: 'test-template', alloyType: 'aluminum', dictionaryVersion: 'dictionary-r0', inputTemplateVersion: 'template-r0',
  tdbFile: 'Al.TDB', parameterCount: profileRows('-200').length, unmappedInputNames: [], requestPayload: { simulationName: null, alloyType: 'aluminum',
    inputTemplate: 'test-template', inputTemplateVersion: 'template-r0', tdbFile: 'Al.TDB', parameterDictionaryVersion: 'dictionary-r0', mpiNodes: [], parameters: profileRows('-999', true) } };

async function run(browser, width, scenario) {
  const context = await browser.newContext({ viewport: { width, height: 900 }, hasTouch: width < 768 });
  await context.addInitScript(() => {
    sessionStorage.setItem('access_token', 'local-fixture-token'); sessionStorage.setItem('refresh_token', 'local-fixture-refresh');
    localStorage.setItem('app-language', 'ko');
    localStorage.setItem('pfm-floating-chat-first-use-v1', JSON.stringify({version: 1, status: 'handled'}));
    localStorage.setItem('pfm-workbench-tutorial-prompt-v1', JSON.stringify({ version: 1, status: 'handled' }));
  });
  const page = await context.newPage(); page.setDefaultTimeout(10000);
  const errors = [], transportErrors = [], preparations = [], jobs = [];
  const sockets = new Map(); let sequence = 0; let savedValue = '-200'; let executable = scenario === 'legacy';
  let preparation = scenario === 'legacy' ? undefined : { snapshotFingerprint: 'a'.repeat(64), state: 'unprepared', requiredReviewInputNames: ['COOLRATE'], preparationId: null, tdbFile: null, mpiNodes: [] };
  const simulation = () => ({ simulationId: 'sim', title: session.title, status: executable ? 'ready' : 'draft', chatSessionId: 'session',
    simulationType: null, alloySystem: 'Al-Fe', composition: null, parameters: canonical(savedValue), isExecutable: executable,
    missingFields: executable ? [] : ['llmValidation'], executionPreparation: preparation, createdAt: stamp, updatedAt: stamp });
  const emit = () => sockets.get('simulation')?.send(JSON.stringify({ type: 'updated', channel: 'jobs', resourceId: 'sim', sequence: ++sequence,
    occurredAt: new Date().toISOString(), data: { simulation: simulation(), jobs: [], outputCounts: {}, resultReadyJobIds: [] } }));
  page.on('pageerror', error => errors.push(error.message));
  await page.routeWebSocket(/\/api\/v1\//, socket => {
    const kind = socket.url().includes('/chat-sessions/') ? 'chat' : socket.url().includes('/simulations/') ? 'simulation' : null;
    if (!kind) return; sockets.set(kind, socket);
    socket.send(JSON.stringify({ type: 'snapshot', channel: kind === 'chat' ? 'messages' : 'jobs', resourceId: kind === 'chat' ? 'session' : 'sim', sequence: kind === 'chat' ? 1 : ++sequence,
      occurredAt: stamp, data: kind === 'chat' ? { items: [] } : { simulation: simulation(), jobs: [], outputCounts: {}, resultReadyJobIds: [] } }));
  });
  await page.route('**/api/v1/**', async route => {
    const request = route.request(), url = new URL(request.url()), path = url.pathname;
    const empty = { items: [], page: 1, size: 20, total: 0 }; let json = empty;
    try {
      if (request.method() === 'POST' && path === '/api/v1/simulations/sim/execution-preparations') {
        const body = request.postDataJSON(); preparations.push(body);
        assert.equal(body.expectedSnapshotFingerprint, preparation.snapshotFingerprint);
        assert.deepEqual(body.reviewedInputNames, preparation.requiredReviewInputNames);
        if (scenario === 'error') {
          await route.fulfill({ status: 409, json: { error: { code: 'EXECUTION_PREPARATION_CONFLICT', message: '저장 입력이 바뀌었습니다.', details: { reason: 'stale_snapshot' } } } }); return;
        }
        executable = true; preparation = { ...preparation, state: 'prepared', requiredReviewInputNames: [], preparationId: 'receipt-1', tdbFile: body.tdbFile || 'Al.TDB', mpiNodes: body.mpiNodes };
        await route.fulfill({ json: simulation() }); return;
      }
      if (request.method() === 'POST' && path === '/api/v1/simulations/sim/jobs') {
        jobs.push(request.postDataJSON());
        await route.fulfill({ json: { jobId: 'job-1', simulationId: 'sim', title: 'Prepared simulation', status: 'submitted', submittedAt: stamp, labJobId: null, warnings: [], expectedProcessCount: 1, description: null } }); return;
      }
      if (request.method() === 'POST' && path === '/api/v1/simulation-input-previews') {
        await route.fulfill({ json: { preview: `COOLRATE = ${savedValue}\n` } }); return;
      }
      assert.equal(request.method(), 'GET', `Unexpected write ${request.method()} ${path}`);
      if (path === '/api/v1/auth/me') json = { userId: 'fixture-user', loginId: 'fixture', name: 'Fixture', role: 'USER', status: 'active', email: null, emailVerified: true, emailVerifiedAt: stamp };
      else if (path === '/api/v1/chat-sessions/session/messages') json = { items: [] };
      else if (path === '/api/v1/chat-sessions/session') json = session;
      else if (path === '/api/v1/chat-sessions') json = { ...empty, items: [session], total: 1 };
      else if (path === '/api/v1/simulations/sim') json = simulation();
      else if (path === '/api/v1/simulations') json = { ...empty, items: [simulation()], total: 1 };
      else if (path === '/api/v1/simulation-input-templates') json = { templateCount: 1, templates: [{ inputTemplate: 'test-template', alloyType: 'aluminum' }] };
      else if (path === '/api/v1/simulation-input-templates/test-template') json = template;
      else if (path === '/api/v1/thermodynamic-databases') json = { databaseCount: 2, tdbFiles: ['Al.TDB', 'Other.TDB'] };
      else if (path.startsWith('/api/v1/thermodynamic-databases/')) json = { tdbFile: path.split('/')[4], elements: ['AL', 'FE'], phases: ['LIQUID', 'FCC_A1'] };
      else if (path === '/api/v1/jobs/job-1') json = { jobId: 'job-1', simulationId: 'sim', title: 'Prepared simulation', status: 'submitted', submittedAt: stamp, warnings: [] };
      await route.fulfill({ json });
    } catch (error) { transportErrors.push(error.message); await route.fulfill({ status: 500, json: { error: { code: 'FIXTURE_ASSERTION', message: error.message } } }); }
  });
  const prepareButton = () => page.getByRole('button', { name: '실행 준비', exact: true });
  const startButton = () => page.getByRole('button', { name: '실행', exact: true });
  const showResults = async () => { await page.locator('[data-workbench-tab="results"]').filter({ visible: true }).first().click(); };
  const approve = async () => {
    await prepareButton().click();
    const dialog = page.getByRole('dialog', { name: '실행 준비', exact: true });
    await dialog.waitFor(); assert.match(await dialog.innerText(), /-200/);
    const submit = dialog.getByRole('button', { name: '승인하고 실행 준비', exact: true });
    assert.equal(await submit.isDisabled(), true);
    if (scenario === 'prepared') await page.screenshot({ path: join(artifacts, `${width}-preparation-review.png`) });
    await dialog.getByRole('checkbox').check(); await submit.click();
  };
  try {
    await page.goto(`${base}/simulation2?session=session`);
    const skip = page.getByRole('button', { name: '건너뛰기', exact: true });
    if (await skip.isVisible({ timeout: 1000 }).catch(() => false)) await skip.click();
    if (scenario === 'profile') {
      if (width < 768) {
        await page.locator('[data-workbench-tab="parameters"]').filter({ visible: true }).first().click();
        await page.locator('[data-mobile-parameter-section-selector]').click();
        await page.getByRole('option', { name: /^(프로필|Profile)$/ }).click();
      } else await page.getByRole('tab', { name: /^(프로필|Profile)$/ }).click();
      await page.getByRole('tab', { name: 'Markdown', exact: true }).click();
      await page.getByText('(2) AL, FE', { exact: true }).waitFor();
      await page.getByText('(3) LIQUID:L, FCC_A1, AL13FE4', { exact: true }).waitFor();
      const text = await page.getByRole('tabpanel', { name: 'Markdown', exact: true }).innerText();
      assert.match(text, /EPSK2/); assert.doesNotMatch(text, /ALMNSI_ALPHA|ALFESI_T6|0\.03|0\.2/);
      assert.equal(jobs.length, 0); assert.equal(preparations.length, 0);
      await page.screenshot({ path: join(artifacts, `${width}-${scenario}.png`) });
      return { width, scenario, passed: true, preparations: 0, jobs: 0 };
    }
    await showResults();
    if (scenario === 'legacy') {
      await startButton().waitFor(); await until(async () => !(await startButton().isDisabled()), 'legacy ready');
      assert.equal(await prepareButton().count(), 0); await startButton().click();
      await until(() => jobs.length === 1, 'legacy Job'); assert.equal('executionPreparationId' in jobs[0], false);
    } else {
      await prepareButton().waitFor(); await approve(); await until(() => preparations.length === 1, 'preparation POST');
      assert.equal(jobs.length, 0, 'preparation never submits a Job');
      if (scenario === 'error') {
        await page.getByRole('dialog', { name: '실행 준비', exact: true }).getByRole('alert').waitFor();
        assert.equal(executable, false); assert.equal(savedValue, '-200');
      } else {
        await page.getByRole('dialog', { name: '실행 준비', exact: true }).waitFor({ state: 'hidden' });
        if (scenario === 'unsaved') {
          await page.locator(`[data-workbench-tab="${width < 768 ? 'parameters' : 'chat'}"]`).filter({ visible: true }).first().click();
          if (width < 768) {
            await page.locator('[data-workbench-tab="parameters"]').filter({ visible: true }).first().click();
            await page.locator('[data-mobile-parameter-section-selector]').click();
            await page.getByRole('option', { name: /공정 조건/ }).click();
          } else await page.getByRole('tab', { name: /공정 조건/ }).click();
          await page.getByRole('textbox', { name: 'Cooling rate', exact: true }).fill('-75');
          await showResults(); assert.equal(await prepareButton().isDisabled(), true); assert.equal(await startButton().isDisabled(), true);
          assert.equal(savedValue, '-200'); assert.equal(jobs.length, 0);
        } else if (scenario === 'stale') {
          savedValue = '-50'; executable = false; preparation = { ...preparation, snapshotFingerprint: 'b'.repeat(64), state: 'stale', preparationId: null };
          emit(); await page.waitForTimeout(200); assert.equal(await startButton().isDisabled(), true); assert.equal(jobs.length, 0);
        } else if (scenario === 'option-change') {
          preparation = { ...preparation, mpiNodes: ['i001:2'] }; emit(); await page.waitForTimeout(200);
          await startButton().click(); await page.getByRole('alert').filter({ hasText: /TDB·MPI/ }).waitFor(); assert.equal(jobs.length, 0);
        } else {
          await startButton().click(); await until(() => jobs.length === 1, 'prepared Job');
          assert.equal(jobs[0].executionPreparationId, 'receipt-1'); assert.equal(jobs[0].tdbFile, 'Al.TDB');
        }
      }
    }
    assert.deepEqual(transportErrors, []); assert.deepEqual(errors, []);
    await page.screenshot({ path: join(artifacts, `${width}-${scenario}.png`) });
    return { width, scenario, passed: true, preparations: preparations.length, jobs: jobs.length };
  } catch (error) {
    writeFileSync(join(artifacts, `${width}-${scenario}-failure.json`), JSON.stringify({ message: error.message, errors, transportErrors, preparations, jobs, body: await page.locator('body').innerText() }, null, 2));
    await page.screenshot({ path: join(artifacts, `${width}-${scenario}-failure.png`) });
    return { width, scenario, passed: false, error: error.message };
  } finally { await context.close(); }
}
(async () => {
  const browser = await chromium.launch({ headless: true, executablePath: process.env.CHROMIUM_PATH });
  const report = [];
  try { for (const width of [1366, 390]) for (const scenario of ['profile', 'prepared', 'unsaved', 'stale', 'option-change', 'error', 'legacy']) report.push(await run(browser, width, scenario)); }
  finally { await browser.close(); writeFileSync(join(artifacts, 'report.json'), JSON.stringify(report, null, 2)); }
  console.log(JSON.stringify(report, null, 2)); if (report.some(row => !row.passed)) process.exitCode = 1;
})();
