/* Run against a local npm run build/start. Only HTTP/WebSocket transport is
 * mocked: the real authenticated Simulation2Page, editor, storage and event
 * parsers run in Chromium. All API writes remain inside this fixture. */
const { chromium } = require(process.env.PFM_PLAYWRIGHT_MODULE || 'playwright');
const assert = require('node:assert/strict');
const { mkdirSync, writeFileSync } = require('node:fs');
const { join } = require('node:path');
const { tmpdir } = require('node:os');

const base = process.env.PFM_FE_URL || 'http://127.0.0.1:39317';
assert.ok(['127.0.0.1', 'localhost'].includes(new URL(base).hostname), 'fixture requires a local FE');
const artifacts = process.env.PFM_FE_ARTIFACTS || join(tmpdir(), 'pfm-fe-chat-receipts');
mkdirSync(artifacts, { recursive: true });
const stamp = '2026-10-12T12:00:00Z';
const parameterRows = value => [{ inputName: 'COOLRATE', actualInputName: 'COOLRATE', parameterLabel: 'Cooling rate', value, generationStatus: 'USER_CREATED' }];
const parameters = value => ({ contract: 'lab_parameter_dictionary_v2', alloyType: 'aluminum', inputTemplate: 'test-template',
  inputTemplateVersion: 'version', parameterDictionaryVersion: 'dictionary', parameters: parameterRows(value) });
const session = { sessionId: 'session', title: 'Reconciliation test', status: 'active', linkedSimulationId: 'sim', createdAt: stamp, updatedAt: stamp };
const applyReceipt = { simulationId: 'sim', status: 'draft', requiresUserConfirmation: false, backendAction: 'UPDATE_DRAFT',
  duplicateDecision: null, duplicateSignature: null, existingExperiment: null, draftUpdateAllowed: true, draftUpdateFailureReason: null };
const message = (id, status, role = 'user', applied = false) => ({ messageId: id, role, status,
  content: role === 'user' ? '파라미터를 적용해줘' : '입력 검토 결과입니다.', createdAt: new Date().toISOString(),
  ...(applied ? { simulationDraft: applyReceipt } : {}) });

(async () => {
  const browser = await chromium.launch({ headless: true,
    ...(process.env.PFM_CHROMIUM_PATH ? { executablePath: process.env.PFM_CHROMIUM_PATH } : {}) });
  const report = [];
  try {
    for (const width of [1366, 390]) for (const [order, writtenValue, hasReceipt] of [
      ['simulation-first', '-20', false], ['chat-first', '-20', false],
      ['simulation-first', '-10', true], ['read-only', '-10', false],
    ]) {
      const context = await browser.newContext({ viewport: { width, height: 900 }, hasTouch: width < 768 });
      await context.addInitScript(() => {
        sessionStorage.setItem('access_token', 'local-fixture-token');
        sessionStorage.setItem('refresh_token', 'local-fixture-refresh');
        localStorage.setItem('app-language', 'ko');
        localStorage.setItem('pfm-workbench-tutorial-prompt-v1', JSON.stringify({ version: 1, status: 'handled' }));
      });
      const page = await context.newPage();
      page.setDefaultTimeout(10000);
      page.setDefaultNavigationTimeout(60000);
      const openProcessEditor = async () => {
        if (width < 768) {
          await page.locator('[data-workbench-tab="parameters"]').filter({ visible: true }).first().click();
          await page.locator('[data-mobile-parameter-section-selector]').click();
          await page.getByRole('option', { name: /공정 조건/ }).click();
        } else {
          await page.getByRole('tab', { name: /공정 조건/ }).click();
        }
      };
      const errors = [];
      page.on('pageerror', error => errors.push(error.message));
      page.on('console', entry => { if (entry.type() === 'error') console.error('Browser console:', entry.text()); });
      let savedValue = '-10';
      let messages = [];
      const simulation = () => ({ simulationId: 'sim', title: 'Reconciliation test', status: 'draft', chatSessionId: 'session',
        simulationType: null, alloySystem: 'Al-Si', composition: null, parameters: parameters(savedValue),
        isExecutable: false, missingFields: ['PH1'], createdAt: stamp, updatedAt: stamp });
      const sockets = new Map();
      const sequences = new Map();
      const emit = (kind, type = 'updated') => {
        const socket = sockets.get(kind);
        assert.ok(socket, `${kind} subscription is ready`);
        const sequence = (sequences.get(kind) || 0) + 1;
        sequences.set(kind, sequence);
        socket.send(JSON.stringify({ type, channel: kind === 'chat' ? 'messages' : 'jobs', resourceId: kind === 'chat' ? 'session' : 'sim',
          sequence, occurredAt: new Date().toISOString(), data: kind === 'chat' ? { items: messages }
            : { simulation: simulation(), jobs: [], outputCounts: {}, resultReadyJobIds: [] } }));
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
        const path = new URL(route.request().url()).pathname;
        if (route.request().method() === 'PUT' && path === '/api/v1/simulations/sim/parameters') {
          await route.fulfill({ status: 422, json: {
            code: 'PARAMETER_SAVE_FAILED', message: 'Previous parameter save failed',
          } });
          return;
        }
        const empty = { items: [], page: 1, size: 20, total: 0 };
        let json = empty;
        if (path === '/api/v1/auth/me') json = { userId: 'fixture-user', loginId: 'fixture', name: 'Fixture', role: 'USER', status: 'active', email: null, emailVerified: true, emailVerifiedAt: stamp };
        else if (path === '/api/v1/chat-sessions/session/messages') json = { items: messages };
        else if (path === '/api/v1/chat-sessions/session') json = session;
        else if (path === '/api/v1/chat-sessions') json = { ...empty, items: [session], total: 1 };
        else if (path === '/api/v1/simulations/sim') json = simulation();
        else if (path === '/api/v1/simulations') json = { ...empty, items: [simulation()], total: 1 };
        else if (path === '/api/v1/simulation-input-templates') json = { templateCount: 1, templates: [{ inputTemplate: 'test-template', alloyType: 'aluminum' }] };
        else if (path === '/api/v1/simulation-input-templates/test-template') json = { inputTemplate: 'test-template', alloyType: 'aluminum', dictionaryVersion: 'dictionary', inputTemplateVersion: 'version',
          tdbFile: null, parameterCount: 1, unmappedInputNames: [], requestPayload: { simulationName: null, alloyType: 'aluminum', inputTemplate: 'test-template', inputTemplateVersion: 'version', parameterDictionaryVersion: 'dictionary',
            tdbFile: null, mpiNodes: [], parameters: parameterRows('-10').map(({ inputName, actualInputName, parameterLabel, value }) => ({ inputName, actualInputName, parameterLabel, value })) } };
        else if (path === '/api/v1/thermodynamic-databases') json = { databaseCount: 0, tdbFiles: [] };
        if (route.request().method() !== 'GET') throw new Error(`Unexpected fixture write: ${path}`);
        await route.fulfill({ json });
      });
      try {
        await page.goto(`${base}/simulation2?session=session`);
        const skip = page.getByRole('button', { name: '건너뛰기', exact: true });
        if (await skip.isVisible({ timeout: 1000 }).catch(() => false)) await skip.click();
        await openProcessEditor();
        const input = page.getByRole('textbox', { name: 'Cooling rate', exact: true });
        await input.waitFor();
        assert.equal(await input.inputValue(), '-10');
        await input.fill('-99');
        await page.waitForFunction(() => JSON.parse(sessionStorage.getItem('pfm-parameter-draft-store-v1') || '{}').state?.parameterDrafts?.sim?.params?.parameters?.[0]?.value === '-99');
        const saveParameters = page.getByRole('button', { name: '파라미터 저장', exact: true }).filter({ visible: true });
        await saveParameters.click();
        const priorError = page.getByRole('alertdialog').filter({ hasText: 'Previous parameter save failed' });
        await priorError.first().waitFor();
        messages = [message('request', 'pending')];
        emit('chat');
        await page.waitForTimeout(50);
        savedValue = writtenValue;
        if (order === 'simulation-first') { emit('simulation'); await page.waitForTimeout(75); }
        messages = [message('request', 'completed'), message('answer', 'completed', 'assistant', hasReceipt)];
        emit('chat');
        const expected = order === 'read-only' ? '-99' : writtenValue;
        await page.waitForFunction(value => document.querySelector('input[name="parameters.0.value"]')?.value === value, expected, { timeout: 10000 });
        if (order === 'chat-first') emit('simulation');
        assert.equal(await input.inputValue(), expected);
        if (order === 'read-only') {
          // Wait for the read-only completion refresh before asserting preservation.
          await page.waitForTimeout(300);
          assert.ok(await priorError.first().isVisible());
        } else {
          await priorError.first().waitFor({ state: 'hidden' });
          assert.equal(await page.getByRole('alertdialog').count(), 0);
        }
        if (hasReceipt) {
          await input.fill('-77');
          await page.waitForFunction(() => JSON.parse(sessionStorage.getItem('pfm-parameter-draft-store-v1') || '{}').state?.parameterDrafts?.sim?.appliedChatMessageId === 'answer');
          await saveParameters.click();
          await priorError.first().waitFor();
          emit('chat'); // repeated snapshot must retain later manual changes
          await page.waitForTimeout(75);
          assert.equal(await input.inputValue(), '-77');
          assert.ok(await priorError.first().isVisible(), 'duplicate receipt must retain a later failure');
          await page.reload();
          await openProcessEditor();
          await page.waitForFunction(() => document.querySelector('input[name="parameters.0.value"]')?.value === '-77');
          messages.push(message('offline-apply', 'completed', 'assistant', true));
          await page.reload();
          await openProcessEditor();
          await page.waitForFunction(() => document.querySelector('input[name="parameters.0.value"]')?.value === '-10');
        }
        assert.deepEqual(errors, []);
        const name = `${width}-${order}-${writtenValue}-${hasReceipt}`;
        await page.screenshot({ path: join(artifacts, `${name}.png`) });
        report.push({ width, order, writtenValue, hasReceipt, expected, passed: true });
      } catch (error) {
        console.error('Browser errors:', errors);
        writeFileSync(join(artifacts, 'failure.txt'), await page.locator('body').innerText());
        await page.screenshot({ path: join(artifacts, 'failure.png') });
        throw error;
      } finally { await context.close(); }
    }
    writeFileSync(join(artifacts, 'report.json'), JSON.stringify(report, null, 2));
    console.log(JSON.stringify(report));
  } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
