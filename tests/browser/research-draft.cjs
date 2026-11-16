/* Runs the real built FE against local-only mock HTTP/WebSocket transport. */
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const assert = require('node:assert/strict');
const { mkdirSync, writeFileSync, readFileSync } = require('node:fs');
const { join } = require('node:path');
const base = process.env.PFM_FE_URL || 'http://127.0.0.1:39326';
assert.ok(['127.0.0.1', 'localhost'].includes(new URL(base).hostname));
const artifacts = process.env.PFM_FE_ARTIFACTS || '/tmp/pfm-fe-research-draft';
mkdirSync(artifacts, { recursive: true });
const stamp = '2026-10-26T00:00:00Z';
const delay = ms => new Promise(resolve => setTimeout(resolve, ms));
async function until(predicate, label) { const end = Date.now() + 10000; while (!await predicate()) { if (Date.now() > end) throw new Error(`Timed out: ${label}`); await delay(20); } }
const session = { sessionId: 'session', title: 'Source-linked simulation draft', status: 'active', linkedSimulationId: 'sim', createdAt: stamp, updatedAt: stamp };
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

const proposalHash = 'd'.repeat(64), parentHash = 'e'.repeat(64), savedHash = 'f'.repeat(64);
const sourceReview = { ...JSON.parse(readFileSync('tests/fixtures/researchEvidenceReview.json', 'utf8')), parameter_snapshot_sha256: proposalHash };
const reviewResult = { schema_version: 'pfm.research_draft_review_result.v1', binding: { session_id: 'session', message_id: 'draft-1', simulation_id: 'sim', analysis_id: sourceReview.analysis_id, content_sha256: sourceReview.content_sha256, parameter_snapshot_sha256: proposalHash, runtime_release_id: 'c'.repeat(64) }, status: 'completed', read_only: true,
  runtime: { tdb_file: 'Al.TDB', template_path: 'test-template' }, input_summary: { bulk_mass_fractions: { AL: 0.984, FE: 0.016 }, cooling_rate_K_per_s: -10 }, findings: [{ code: 'EQUILIBRIUM_ONLY', severity: 'info', message: 'Equilibrium review of the original draft; growth kinetics are outside this calculation.', input_names: ['WF2'], claim_ids: ['composition'] }],
  thermodynamic_result: { status: 'completed', operation: 'equilibrium' }, thermodynamic_result_sha256: 'b'.repeat(64), limitations: ['Synthetic browser fixture; numerical thermodynamics is validated separately.'] };
async function run(browser, width, scenario) {
  const context = await browser.newContext({ viewport: { width, height: 900 }, hasTouch: width < 768 });
  await context.addInitScript(() => {
    sessionStorage.setItem('access_token', 'local-fixture-token'); sessionStorage.setItem('refresh_token', 'local-fixture-refresh');
    localStorage.setItem('app-language', 'ko');
    localStorage.setItem('pfm-floating-chat-first-use-v1', JSON.stringify({ version: 1, status: 'handled' }));
    localStorage.setItem('pfm-workbench-tutorial-prompt-v1', JSON.stringify({ version: 1, status: 'handled' }));
  });
  const page = await context.newPage(); page.setDefaultTimeout(15000);
  const errors = [], transportErrors = [], applications = [], preparations = [], jobs = [], reviews = [];
  const sockets = new Map(); let sequence = 0, savedValue = '-200', executable = false, draftState = 'available', evidenceReads = 0;
  let failNextDraftRead = false;
  let preparation = { snapshotFingerprint: parentHash, state: 'unprepared', requiredReviewInputNames: ['COOLRATE'], preparationId: null, tdbFile: null, mpiNodes: [] };
  const messages = [{ messageId: 'draft-1', role: 'assistant', status: 'completed', content: '가져온 자료를 사용한 입력 초안입니다.', createdAt: stamp, researchEvidence: { status: 'recorded' } }];
  const simulation = () => ({ simulationId: 'sim', title: session.title, status: executable ? 'ready' : 'draft', chatSessionId: 'session', simulationType: null, alloySystem: 'Al-Fe', composition: null, parameters: canonical(savedValue), isExecutable: executable, missingFields: executable ? [] : ['executionPreparation'], executionPreparation: preparation, createdAt: stamp, updatedAt: stamp });
  const draft = () => ({ status: draftState, simulationId: 'sim', parameterSnapshotSha256: proposalHash, expectedStateSha256: parentHash, runtimeReleaseId: 'c'.repeat(64), inputTemplate: 'test-template', tdbFile: 'Al.TDB', ...(draftState === 'applied' ? { appliedSnapshotFingerprint: savedHash } : {}) });
  const emit = () => sockets.get('simulation')?.send(JSON.stringify({ type: 'updated', channel: 'jobs', resourceId: 'sim', sequence: ++sequence, occurredAt: new Date().toISOString(), data: { simulation: simulation(), jobs: [], outputCounts: {}, resultReadyJobIds: [] } }));
  page.on('pageerror', error => errors.push(error.message));
  await page.routeWebSocket(/\/api\/v1\//, socket => {
    const kind = socket.url().includes('/chat-sessions/') ? 'chat' : socket.url().includes('/simulations/') ? 'simulation' : null;
    if (!kind) return; sockets.set(kind, socket);
    socket.send(JSON.stringify({ type: 'snapshot', channel: kind === 'chat' ? 'messages' : 'jobs', resourceId: kind === 'chat' ? 'session' : 'sim', sequence: kind === 'chat' ? 1 : ++sequence, occurredAt: stamp, data: kind === 'chat' ? { items: messages } : { simulation: simulation(), jobs: [], outputCounts: {}, resultReadyJobIds: [] } }));
  });
  await page.route('**/api/v1/**', async route => {
    const request = route.request(), path = new URL(request.url()).pathname;
    const empty = { items: [], page: 1, size: 20, total: 0 }; let json = empty;
    try {
      if (request.method() === 'POST' && path.endsWith('/research-draft/application')) {
        applications.push(request.postDataJSON()); assert.equal(draftState, 'available');
        assert.deepEqual(applications.at(-1), { parameterSnapshotSha256: proposalHash, expectedStateSha256: parentHash });
        savedValue = '-10'; draftState = 'applied'; preparation = { ...preparation, snapshotFingerprint: savedHash };
        await delay(scenario === 'close-reopen' ? 500 : 100); await route.fulfill({ json: simulation() }); return;
      }
      if (request.method() === 'POST' && path === '/api/v1/chat-sessions/session/messages') {
        const body = request.postDataJSON(); reviews.push(body);
        assert.deepEqual(body.researchDraftReview, { messageId: 'draft-1', parameterSnapshotSha256: proposalHash, temperatureMinK: 700, temperatureMaxK: 1000, temperaturePoints: 31, pressurePa: 101325 });
        assert.equal(body.researchSelection, undefined); assert.equal(body.referenceSelection, undefined); assert.equal(body.resultContext, undefined);
        const userMessage = { messageId: 'review-user', role: 'user', status: 'completed', content: body.content, createdAt: stamp };
        const assistantMessage = { messageId: 'review-answer', role: 'assistant', status: 'completed', content: '원본 초안의 평형 몰 상분율을 검토했습니다.', createdAt: stamp, researchDraftReview: { status: 'recorded' } };
        messages.push(userMessage, assistantMessage); await route.fulfill({ json: { userMessage, assistantMessage, simulationDraft: null } }); return;
      }
      if (request.method() === 'POST' && path === '/api/v1/simulations/sim/execution-preparations') {
        const body = request.postDataJSON(); preparations.push(body);
        assert.equal(body.tdbFile, 'Al.TDB'); assert.equal(body.expectedSnapshotFingerprint, savedHash); assert.deepEqual(body.reviewedInputNames, ['COOLRATE']);
        executable = true; preparation = { ...preparation, state: 'prepared', requiredReviewInputNames: [], preparationId: 'prep-1', tdbFile: body.tdbFile || 'Al.TDB', mpiNodes: body.mpiNodes };
        await route.fulfill({ json: simulation() }); return;
      }
      if (request.method() === 'POST' && path === '/api/v1/simulations/sim/jobs') {
        jobs.push(request.postDataJSON()); await route.fulfill({ json: { jobId: 'job-1', simulationId: 'sim', title: 'Prepared simulation', status: 'submitted', submittedAt: stamp, labJobId: null, warnings: [], expectedProcessCount: 1, description: null } }); return;
      }
      if (request.method() === 'POST' && path === '/api/v1/simulation-input-previews') { await route.fulfill({ json: { preview: `COOLRATE = ${savedValue}\n` } }); return; }
      assert.equal(request.method(), 'GET', `Unexpected write ${request.method()} ${path}`);
      if (path.endsWith('/research-draft')) {
        if (failNextDraftRead) { failNextDraftRead = false; await route.fulfill({ status: 404, json: { error: { code: 'RESEARCH_DRAFT_NOT_FOUND', message: '원본 초안을 다시 선택해 주세요.' } } }); return; }
        json = draft();
      }
      else if (path.endsWith('/research-evidence')) { evidenceReads++; json = { status: draftState === 'stale' ? 'stale' : 'available', review: sourceReview }; }
      else if (path.endsWith('/research-draft-review')) json = { status: 'available', review: reviewResult };
      else if (path === '/api/v1/auth/me') json = { userId: 'fixture-user', loginId: 'fixture', name: 'Fixture', role: 'USER', status: 'active', email: null, emailVerified: true, emailVerifiedAt: stamp };
      else if (path === '/api/v1/chat-sessions/session/messages') json = { items: messages };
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
  try {
    await page.goto(`${base}/simulation2?session=session`);
    const skip = page.getByRole('button', { name: '건너뛰기', exact: true }); if (await skip.isVisible({ timeout: 1000 }).catch(() => false)) await skip.click();
    if (scenario === 'tdb-reset') {
      if (width < 768) { await page.locator('[data-workbench-tab="parameters"]').filter({ visible: true }).first().click(); await page.locator('[data-mobile-parameter-section-selector]').click(); await page.getByRole('option', { name: /입력 설정/ }).click(); }
      else await page.getByRole('tab', { name: /입력 설정/ }).click();
      await page.locator('select[name="tdbFile"]').selectOption('Other.TDB');
      if (width < 768) await page.locator('[data-workbench-tab="chat"]').filter({ visible: true }).first().click();
    }
    const source = page.getByTestId('research-evidence-entry'); await source.locator(':scope > summary').click();
    const apply = source.getByRole('button', { name: '파라미터 적용 (실행은 별도)', exact: true });
    await apply.waitFor(); await until(async () => !(await apply.isDisabled()), 'source apply enabled');
    if (scenario === 'stale-review') {
      draftState = 'stale'; savedValue = '-50'; preparation = { ...preparation, snapshotFingerprint: '9'.repeat(64) }; emit();
      await source.getByText('초안을 만든 이후 입력이나 실행 자산이 바뀌었습니다. 현재 조건으로 새 초안을 생성해 주세요.').waitFor();
      assert.equal(await apply.count(), 0); assert.ok(evidenceReads >= 2);
    } else {
      if (scenario === 'close-reopen') {
        await apply.click(); await source.locator(':scope > summary').click();
        await until(() => draftState === 'applied', 'server committed the closed-panel request'); await delay(600);
        await source.locator(':scope > summary').click();
      } else await apply.dblclick();
      await source.getByText('이 초안이 저장된 파라미터와 일치합니다. 실행 준비와 시작은 별도 단계입니다.').waitFor();
      assert.equal(applications.length, 1); assert.equal(preparations.length, 0); assert.equal(jobs.length, 0); assert.equal(savedValue, '-10');
      await source.getByRole('button', { name: '파라미터 보기', exact: true }).click();
      if (width < 768) { await page.locator('[data-mobile-parameter-section-selector]').click(); await page.getByRole('option', { name: /공정 조건/ }).click(); }
      else await page.getByRole('tab', { name: /공정 조건/ }).click();
      assert.equal(await page.getByRole('textbox', { name: 'Cooling rate', exact: true }).inputValue(), '-10');
      await page.screenshot({ path: join(artifacts, `${width}-${scenario}-applied.png`) });
      if (width < 768) await page.locator('[data-workbench-tab="chat"]').filter({ visible: true }).first().click();
    }
    const reviewControls = source.getByTestId('research-draft-review-controls'); await reviewControls.locator(':scope > summary').click();
    await reviewControls.getByLabel('최저 온도 (K)').fill('700'); await reviewControls.getByLabel('최고 온도 (K)').fill('1000'); await reviewControls.getByLabel('계산점 수 (2–121)').fill('31');
    if (scenario === 'review-preflight-fail') failNextDraftRead = true;
    await reviewControls.getByRole('button').click();
    if (scenario === 'review-preflight-fail') {
      await page.getByRole('button', { name: '초안 복원', exact: true }).click();
      assert.equal(reviews.length, 0, 'unsupported preflight never posts as ordinary generation');
      await page.locator('[data-workbench-chat-send]').click();
    }
    const reviewEntry = page.getByTestId('research-draft-review-entry'); await reviewEntry.locator(':scope > summary').click();
    await reviewEntry.getByText('FE = 0.016', { exact: false }).waitFor(); assert.equal(reviews.length, 1); assert.equal(savedValue, scenario === 'stale-review' ? '-50' : '-10'); assert.equal(jobs.length, 0);
    await page.screenshot({ path: join(artifacts, `${width}-${scenario}-review.png`) });
    await page.reload(); await source.locator(':scope > summary').click(); await reviewEntry.locator(':scope > summary').click(); await reviewEntry.getByText('FE = 0.016', { exact: false }).waitFor();
    if (scenario !== 'stale-review') {
      await source.getByRole('button', { name: '실행 준비 검토', exact: true }).click();
      const dialog = page.getByRole('dialog', { name: '실행 준비', exact: true }); await dialog.waitFor(); assert.match(await dialog.innerText(), /-10/);
      await dialog.getByRole('checkbox').check(); await dialog.getByRole('button', { name: '승인하고 실행 준비', exact: true }).click();
      await dialog.waitFor({ state: 'hidden' }); assert.equal(preparations.length, 1); assert.equal(jobs.length, 0);
      await page.locator('[data-workbench-tab="results"]').filter({ visible: true }).first().click();
      const start = page.getByRole('button', { name: '실행', exact: true }); await until(async () => !(await start.isDisabled()), 'prepared Start enabled');
      await start.click(); await until(() => jobs.length === 1, 'explicit Start'); assert.equal(jobs[0].executionPreparationId, 'prep-1');
    }
    assert.deepEqual(errors, []); assert.deepEqual(transportErrors, []);
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));
    return { width, scenario, passed: true, applications: applications.length, preparations: preparations.length, jobs: jobs.length, reviews: reviews.length, evidenceReads };
  } catch (error) {
    writeFileSync(join(artifacts, `${width}-${scenario}-failure.json`), JSON.stringify({ message: error.message, errors, transportErrors, applications, preparations, jobs, reviews, body: await page.locator('body').innerText() }, null, 2));
    await page.screenshot({ path: join(artifacts, `${width}-${scenario}-failure.png`) });
    return { width, scenario, passed: false, error: error.message };
  } finally { await context.close(); }
}
(async () => {
  const browser = await chromium.launch({ headless: true, executablePath: process.env.CHROMIUM_PATH }); const report = [];
  try { for (const width of (process.env.PFM_TEST_WIDTHS || '1366,390,320').split(',').map(Number)) for (const scenario of (process.env.PFM_TEST_SCENARIOS || 'apply-review-prepare-run,stale-review,close-reopen,tdb-reset,review-preflight-fail').split(',')) report.push(await run(browser, width, scenario)); }
  finally { await browser.close(); writeFileSync(join(artifacts, 'report.json'), JSON.stringify(report, null, 2)); }
  console.log(JSON.stringify(report, null, 2)); if (report.some(row => !row.passed)) process.exitCode = 1;
})();
