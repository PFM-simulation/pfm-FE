/* Local production-FE regression: only HTTP/WebSocket transport is mocked.
 * The authenticated page, editor, lifecycle guards and session storage are real.
 * No request reaches a production API, and only the read-only preview POST is allowed.
 * PFM_FE_URL=http://127.0.0.1:39326 PFM_PLAYWRIGHT_MODULE=/path/to/playwright
 * PFM_CHROMIUM_PATH=/path/to/chrome node tests/browser/runtime-input-preview.cjs
 */
const { chromium } = require(process.env.PFM_PLAYWRIGHT_MODULE || process.env.PLAYWRIGHT_MODULE || 'playwright');
const assert = require('node:assert/strict');
const { mkdirSync, writeFileSync } = require('node:fs');
const { join } = require('node:path');

const base = process.env.PFM_FE_URL || 'http://127.0.0.1:39326';
assert.ok(['127.0.0.1', 'localhost'].includes(new URL(base).hostname), 'fixture requires a local FE');
const artifacts = process.env.PFM_FE_ARTIFACTS || '/tmp/pfm-fe-runtime-preview';
mkdirSync(artifacts, { recursive: true });
const stamp = '2026-10-26T00:00:00Z';
const rows = (value, actual = true) => [{ inputName: 'COOLRATE', ...(actual ? { actualInputName: 'COOLRATE' } : {}),
  parameterLabel: 'Cooling rate', value, generationStatus: 'USER_CREATED' }];
const canonical = (revision, value, nullable = false) => ({ contract: 'lab_parameter_dictionary_v2', alloyType: 'aluminum',
  inputTemplate: 'test-template', inputTemplateVersion: nullable ? null : `template-${revision}`,
  parameterDictionaryVersion: `dictionary-${revision}`, parameters: rows(value, false) });
const template = revision => ({ inputTemplate: 'test-template', alloyType: 'aluminum',
  dictionaryVersion: `dictionary-${revision}`, inputTemplateVersion: `template-${revision}`, tdbFile: null,
  parameterCount: 1, unmappedInputNames: [], requestPayload: { simulationName: null, alloyType: 'aluminum',
    inputTemplate: 'test-template', inputTemplateVersion: `template-${revision}`, tdbFile: null,
    parameterDictionaryVersion: `dictionary-${revision}`, mpiNodes: [],
    parameters: rows('-999').map(({ generationStatus, ...row }) => row) } });
const session = { sessionId: 'session', title: 'Runtime preview regression', status: 'active',
  linkedSimulationId: 'sim', createdAt: stamp, updatedAt: stamp };
const draftParams = (revision, nullable) => ({ alloyType: 'aluminum', inputTemplate: 'test-template',
  inputTemplateVersion: nullable ? null : `template-${revision}`, parameterDictionaryVersion: `dictionary-${revision}`,
  parameters: rows('-77').map(({ generationStatus, ...row }) => ({ ...row, parameterName: 'Cooling rate', occurrence: 1 })) });
const delay = ms => new Promise(resolve => setTimeout(resolve, ms));
async function until(predicate, label) {
  const deadline = Date.now() + 10000;
  while (!predicate()) {
    if (Date.now() > deadline) throw new Error(`Timed out: ${label}`);
    await delay(20);
  }
}

async function runScenario(browser, width, scenario) {
  const nullable = scenario === 'nullable-draft';
  const isDraftScenario = ['legacy-draft', 'nullable-draft'].includes(scenario);
  const context = await browser.newContext({ viewport: { width, height: 900 }, hasTouch: width < 768 });
  await context.addInitScript(({ initialDraft }) => {
    sessionStorage.setItem('access_token', 'local-fixture-token');
    sessionStorage.setItem('refresh_token', 'local-fixture-refresh');
    localStorage.setItem('app-language', 'ko');
    localStorage.setItem('pfm-workbench-tutorial-prompt-v1', JSON.stringify({ version: 1, status: 'handled' }));
    if (initialDraft) sessionStorage.setItem('pfm-parameter-draft-store-v1', JSON.stringify({ version: 7,
      state: { ownerUserId: 'fixture-user', parameterDrafts: { sim: { params: initialDraft, updatedAt: Date.now() } } } }));
  }, { initialDraft: isDraftScenario ? draftParams('r0', nullable) : null });
  const page = await context.newPage();
  page.setDefaultTimeout(10000);
  const errors = [];
  const transportErrors = [];
  const gets = [];
  const previews = [];
  const sockets = new Map();
  const sequences = new Map();
  let revision = 'r0';
  let savedValue = '-10';
  let missingFields = isDraftScenario ? ['PH1'] : scenario === 'review-draft' ? ['llmValidation'] : [];
  let heldRequest = null;
  let messages = [];
  page.on('pageerror', error => errors.push(error.message));
  const simulation = () => ({ simulationId: 'sim', title: session.title, status: 'draft', chatSessionId: 'session',
    simulationType: null, alloySystem: 'Al-Fe', composition: null,
    parameters: canonical(revision, savedValue, nullable), isExecutable: scenario === 'version-race',
    missingFields, createdAt: stamp, updatedAt: stamp });
  const emit = (kind, type = 'updated') => {
    const socket = sockets.get(kind);
    assert.ok(socket, `${kind} subscription is ready`);
    const sequence = (sequences.get(kind) || 0) + 1;
    sequences.set(kind, sequence);
    socket.send(JSON.stringify({ type, channel: kind === 'chat' ? 'messages' : 'jobs',
      resourceId: kind === 'chat' ? 'session' : 'sim', sequence, occurredAt: new Date().toISOString(),
      data: kind === 'chat' ? { items: messages } : { simulation: simulation(), jobs: [], outputCounts: {}, resultReadyJobIds: [] } }));
  };
  await page.routeWebSocket(/\/api\/v1\//, socket => {
    const url = socket.url();
    const kind = url.includes('/chat-sessions/') ? 'chat' : url.includes('/simulations/') ? 'simulation' : null;
    if (!kind) return;
    sockets.set(kind, socket);
    sequences.set(kind, 0);
    emit(kind, 'snapshot');
  });
  await page.route('**/api/v1/**', async route => {
    const request = route.request();
    const url = new URL(request.url());
    const path = url.pathname;
    const empty = { items: [], page: 1, size: 20, total: 0 };
    let json = empty;
    try {
      if (request.method() === 'POST' && path === '/api/v1/simulation-input-previews') {
        const body = request.postDataJSON();
        previews.push(body);
        assert.equal(body.simulationId, 'sim', 'preview is bound to its owning simulation');
        assert.equal(body.parameters[0].actualInputName, 'COOLRATE');
        assert.equal(Object.keys(body).some(key => /release/i.test(key)), false, 'browser cannot choose a release pin');
        if (body.parameterDictionaryVersion !== `dictionary-${revision}` || body.parameters[0].value !== savedValue) {
          // A request already sent before the WebSocket update may arrive late.
          // Match the API's snapshot fence rather than returning an old file.
          await route.fulfill({ status: 409, json: { error: { code: 'SIMULATION_INPUT_SNAPSHOT_CONFLICT',
            message: '저장 입력이 변경되었습니다.', details: { reason: 'stale_simulation_snapshot' } } } });
          return;
        }
        await route.fulfill({ json: { preview: `! AA_TEMPLATE_${revision}\nCOOLRATE = ${savedValue}\n` } });
        return;
      }
      assert.equal(request.method(), 'GET', `Unexpected API write: ${path}`);
      if (path === '/api/v1/auth/me') json = { userId: 'fixture-user', loginId: 'fixture', name: 'Fixture',
        role: 'USER', status: 'active', email: null, emailVerified: true, emailVerifiedAt: stamp };
      else if (path === '/api/v1/chat-sessions/session/messages') json = { items: messages };
      else if (path === '/api/v1/chat-sessions/session') json = session;
      else if (path === '/api/v1/chat-sessions') json = { ...empty, items: [session], total: 1 };
      else if (path === '/api/v1/simulations/sim') json = simulation();
      else if (path === '/api/v1/simulations') json = { ...empty, items: [simulation()], total: 1 };
      else if (path === '/api/v1/simulation-input-templates') json = { templateCount: 1,
        templates: [{ inputTemplate: 'test-template', alloyType: 'aluminum' }] };
      else if (path === '/api/v1/simulation-input-templates/test-template') {
        gets.push({ revision, simulationId: url.searchParams.get('simulationId') });
        assert.equal(url.searchParams.get('simulationId'), 'sim', 'stored template GET must remain scoped');
        if (revision === 'r1' && scenario === 'version-race') {
          assert.equal(heldRequest, null, 'same contract should deduplicate in-flight requests');
          heldRequest = route;
          return;
        }
        json = template(scenario === 'legacy-draft' ? 'live-new' : revision);
      } else if (path === '/api/v1/thermodynamic-databases') json = { databaseCount: 0, tdbFiles: [] };
      await route.fulfill({ json });
    } catch (error) {
      transportErrors.push(error.message);
      await route.fulfill({ status: 500, json: { error: { code: 'FIXTURE_ASSERTION', message: error.message } } });
    }
  });
  const selectSection = async label => {
    if (width < 768) {
      await page.locator('[data-workbench-tab="parameters"]').filter({ visible: true }).first().click();
      await page.locator('[data-mobile-parameter-section-selector]').click();
      await page.getByRole('option', { name: label }).click();
    } else await page.getByRole('tab', { name: label }).click();
  };
  const storedDraft = () => page.evaluate(() => JSON.parse(
    sessionStorage.getItem('pfm-parameter-draft-store-v1') || '{}',
  ).state?.parameterDrafts?.sim);
  try {
    await page.goto(`${base}/simulation2?session=session`);
    const skip = page.getByRole('button', { name: '건너뛰기', exact: true });
    if (await skip.isVisible({ timeout: 1000 }).catch(() => false)) await skip.click();
    await until(() => gets.length > 0, 'initial scoped template GET');
    if (scenario === 'version-race') {
      await selectSection(/^(프로필|Profile)$/);
      await page.getByRole('tab', { name: 'AA_Input', exact: true }).click();
      await page.waitForFunction(() => document.querySelector('[data-parameter-input-preview] pre')?.textContent?.includes('AA_TEMPLATE_r0'));
      assert.ok(previews.some(body => body.parameterDictionaryVersion === 'dictionary-r0'));
      revision = 'r1'; savedValue = '-15'; emit('simulation');
      await until(() => heldRequest !== null, 'r1 GET is pending');
      await page.waitForFunction(() => !document.querySelector('[data-parameter-input-preview] pre')?.textContent?.includes('AA_TEMPLATE_r0'));
      revision = 'r2'; savedValue = '-20'; emit('simulation');
      await until(() => gets.some(get => get.revision === 'r2'), 'new version starts its own GET before old one completes');
      await page.waitForFunction(() => document.querySelector('[data-parameter-input-preview] pre')?.textContent?.includes('AA_TEMPLATE_r2'));
      await heldRequest.fulfill({ json: template('r1') }); heldRequest = null;
      await page.waitForTimeout(150);
      const previewText = await page.locator('[data-parameter-input-preview] pre').textContent();
      assert.match(previewText, /AA_TEMPLATE_r2/);
      assert.doesNotMatch(previewText, /AA_TEMPLATE_r[01]/);
      assert.equal(previews.some(body => body.parameterDictionaryVersion === 'dictionary-r1'), false);
      await selectSection(/공정 조건/);
      assert.equal(await page.getByRole('textbox', { name: 'Cooling rate', exact: true }).inputValue(), '-20');
    } else if (scenario === 'review-draft') {
      await selectSection(/^(프로필|Profile)$/);
      await page.getByRole('tab', { name: 'AA_Input', exact: true }).click();
      await page.waitForFunction(() => document.querySelector('[data-parameter-input-preview] pre')?.textContent?.includes('AA_TEMPLATE_r0'));
      assert.equal(simulation().isExecutable, false, 'viewing a draft does not approve execution');
      assert.equal(previews.length, 1);
      missingFields = ['parameters.0.value']; emit('simulation');
      await page.waitForFunction(() => !document.querySelector('[data-parameter-input-preview] pre')?.textContent?.includes('AA_TEMPLATE_r0'));
      await page.waitForTimeout(150);
      assert.equal(previews.length, 1, 'an incomplete saved draft clears the old file without rendering defaults');
      assert.equal(await page.locator('[data-parameter-input-preview] button[aria-label*="다운로드"]').isDisabled(), true);
    } else {
      await selectSection(/공정 조건/);
      const expected = nullable ? '-77' : '-10';
      await page.waitForFunction(value => document.querySelector('input[name="parameters.0.value"]')?.value === value, expected);
      assert.equal((await storedDraft())?.params?.parameters?.[0]?.value, '-77', 'unverified draft stays in storage without replacing saved values');
      assert.equal(savedValue, '-10', 'read-only restoration never writes the server snapshot');
      messages = [{ messageId: 'readonly', role: 'assistant', status: 'completed', content: '기존 입력을 조회했습니다.',
        createdAt: new Date().toISOString() }];
      emit('chat');
      await page.waitForTimeout(100);
      assert.equal(await page.getByRole('textbox', { name: 'Cooling rate', exact: true }).inputValue(), expected);
      assert.equal((await storedDraft())?.params?.parameters?.[0]?.value, '-77');
      assert.equal(previews.length, 0, 'incomplete or dirty inputs do not render a new file');
    }
    assert.deepEqual(transportErrors, []);
    assert.deepEqual(errors, []);
    await page.screenshot({ path: join(artifacts, `${width}-${scenario}.png`) });
    return { width, scenario, passed: true, templateGets: gets,
      previewVersions: previews.map(body => body.parameterDictionaryVersion) };
  } catch (error) {
    writeFileSync(join(artifacts, `${width}-${scenario}-failure.txt`), JSON.stringify({ error: error.message,
      transportErrors, browserErrors: errors, templateGets: gets, previews,
      storedDraft: await storedDraft(), body: await page.locator('body').innerText() }, null, 2));
    await page.screenshot({ path: join(artifacts, `${width}-${scenario}-failure.png`) });
    throw error;
  } finally {
    if (heldRequest) await heldRequest.abort().catch(() => {});
    await context.close();
  }
}

(async () => {
  const executablePath = process.env.PFM_CHROMIUM_PATH || process.env.CHROMIUM_PATH;
  const browser = await chromium.launch({ headless: true, ...(executablePath ? { executablePath } : {}) });
  const report = [];
  try {
    for (const width of [1366, 390]) for (const scenario of ['version-race', 'legacy-draft', 'nullable-draft', 'review-draft']) {
      try {
        report.push(await runScenario(browser, width, scenario));
      } catch (error) {
        report.push({ width, scenario, passed: false, error: error.message });
      }
      writeFileSync(join(artifacts, 'report.json'), JSON.stringify(report, null, 2));
    }
    console.log(JSON.stringify(report));
    assert.equal(report.filter(item => !item.passed).length, 0, 'all desktop and mobile scenarios must pass');
  } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
