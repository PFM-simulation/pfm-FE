/* Real workbench, chat, preferences, parameter editor, VTK/cache/player and analysis Worker.
 * Only navigation and the VTK data source are local fixtures; no account or remote API writes.
 */
const { build } = require('esbuild');
const { chromium } = require('playwright');
const { createServer } = require('node:http');
const { readFileSync, mkdtempSync } = require('node:fs');
const { tmpdir } = require('node:os');
const { join } = require('node:path');
const postcss = require('postcss');
const tailwindcss = require('tailwindcss');
const assert = require('node:assert/strict');

(async () => {
  const artifacts = mkdtempSync(join(tmpdir(), 'pfm-responsive-'));
  console.log('Screenshots:', artifacts);
  const common = { bundle: true, write: false, platform: 'browser', jsx: 'automatic', define: { 'process.env.NODE_ENV': '"production"', 'process.env': '{}' }, loader: { '.module.css': 'local-css', '.woff': 'dataurl', '.woff2': 'dataurl', '.ttf': 'dataurl' } };
  const worker = await build({ ...common, entryPoints: ['components/simulation/viewer/analysis/analysis.worker.ts'], format: 'esm' });
  const surface = await build({ ...common, entryPoints: ['tests/fixtures/ResponsiveWorkbenchSurface.tsx'], outdir: '/virtual', plugins: [{ name: 'local-boundaries', setup(builder) {
    builder.onResolve({ filter: /^next\/navigation$/ }, () => ({ path: 'navigation', namespace: 'fixture' }));
    builder.onLoad({ filter: /.*/, namespace: 'fixture' }, () => ({ contents: 'export const usePathname = () => location.pathname; export const useRouter = () => ({ push() {}, replace() {} });' }));
    builder.onLoad({ filter: /useAnalysisWorkspace\.ts$/ }, ({ path }) => ({ contents: readFileSync(path, 'utf8').replace("new URL('./analysis.worker.ts', import.meta.url)", "new URL('/worker.js', location.href)"), loader: 'ts' }));
  } }] });
  const utility = await postcss([tailwindcss({ config: './tailwind.config.ts', content: ['./components/**/*.{ts,tsx}', './tests/fixtures/ResponsiveWorkbenchSurface.tsx'] })])
    .process(readFileSync('app/globals.css', 'utf8').replace(/^@import.*$/gm, '').replace(/@font-face\s*\{[^}]*\}/g, ''), { from: undefined });
  const css = utility.css + readFileSync('app/ui-preferences.css', 'utf8') + surface.outputFiles.find(file => file.path.endsWith('.css')).text;
  const js = surface.outputFiles.find(file => file.path.endsWith('.js')).text;
  const server = createServer((request, response) => {
    if (request.url === '/worker.js') { response.setHeader('Content-Type', 'text/javascript'); response.end(worker.outputFiles[0].text); }
    else if (request.url === '/app.js') { response.setHeader('Content-Type', 'text/javascript'); response.end(js); }
    else response.end(`<html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover"><title>pfm-FE Responsive Workbench QA</title><style>${css}</style></head><body><div id="root"></div><script src="/app.js"></script></body></html>`);
  });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const browser = await chromium.launch({ headless: true });
  const viewports = [[320,568],[360,640],[375,667],[390,844],[412,915],[430,932],[768,1024],[1024,768],[1280,720],[1366,768],[1920,1080]];
  const failures = [];
  try {
    for (const [width, height] of viewports) {
      if (process.argv[2] && process.argv[2] !== 'all' && width !== Number(process.argv[2])) continue;
      const context = await browser.newContext({ viewport: { width, height }, hasTouch: width < 1024 });
      const page = await context.newPage(); page.setDefaultTimeout(15000);
      if (process.env.PFM_BROWSER_NO_WORKER === 'true') {
        await page.addInitScript(() => { Object.defineProperty(window, 'Worker', { value: undefined }); });
      }
      const errors = []; page.on('pageerror', error => errors.push(error.message));
      const base = `http://127.0.0.1:${server.address().port}/simulation2`;
      const fit = async label => {
        const dimensions = await page.evaluate(() => ({ width: innerWidth, height: innerHeight, scrollWidth: document.documentElement.scrollWidth, scrollHeight: document.documentElement.scrollHeight }));
        assert.ok(dimensions.scrollWidth <= width + 1 && dimensions.scrollHeight <= height + 1, label + JSON.stringify(dimensions));
      };
      const capture = async label => {
        await page.waitForTimeout(250); // Finish the actual dialog transition, not a half-opacity frame.
        await page.screenshot({ path: join(artifacts, `${width}-${height}-${label}.png`) });
      };
      const check = async (name, run) => {
        if (process.argv[3] && name !== process.argv[3]) return;
        try { await run(); console.log(`PASS ${width}x${height} ${name}`); }
        catch (error) { failures.push(`${width}x${height} ${name}: ${error.message}`); console.error(failures.at(-1)); await capture(`${name}-failure`); }
      };
      await check('workspace-jobs', async () => {
        await page.route('**/api/v1/**', route => {
          const path = new URL(route.request().url()).pathname;
          const simulation = { simulationId: 'simulation', title: 'Simulation', status: 'completed', createdAt: '2026-09-17T00:00:00Z', updatedAt: '2026-09-17T00:00:00Z' };
          const session = { sessionId: 'session', title: 'Chat session', status: 'active', linkedSimulationId: 'simulation', createdAt: simulation.createdAt, updatedAt: simulation.updatedAt };
          if (path === '/api/v1/chat-sessions') return route.fulfill({ json: { items: [session], page: 1, size: 20, total: 1 } });
          if (path === '/api/v1/simulations') return route.fulfill({ json: { items: [simulation], page: 1, size: 20, total: 1 } });
          if (path === '/api/v1/simulations/simulation') return route.fulfill({ json: simulation });
          return route.fulfill({ json: { items: [], total: 0, page: 1, size: 20 } });
        });
        await page.goto(`${base}?workspace-jobs`);
        const workspace = page.locator('aside').filter({ has: page.getByRole('button', { name: 'Job one', exact: false }) });
        const openWorkspace = async () => {
          await page.locator('[data-pfm-sidebar-toggle="navigation"]').first().click();
          await workspace.waitFor({ state: 'visible' });
          await page.waitForTimeout(250);
        };
        await openWorkspace();
        const job = title => workspace.getByRole('button', { name: new RegExp(title) });
        const marked = async title => job(title).evaluate(el => el.parentElement.getAttribute('aria-current') === 'true');
        assert.equal(await marked('Job one'), false, 'initial monitoring/default Job has no viewed highlight');
        await job('Job without result').click();
        await page.locator('[data-opened-job="job-2"]').waitFor();
        await page.waitForFunction(() => !document.querySelector('aside:has(button[title="Job one"])')?.matches('[data-open="true"]'));
        await openWorkspace();
        assert.equal(await marked('Job without result'), true);
        assert.equal(await marked('Job one'), false);
        await capture('workspace-job-highlight');
        await job('Job one').click();
        await page.locator('[data-opened-job="job-1"]').waitFor();
        await page.locator('[data-workbench-tab="chat"]').filter({ visible: true }).first().click();
        await openWorkspace();
        assert.equal(await marked('Job one'), true, 'viewed Job survives returning to chat');
        await job('Job one').click();
        await page.locator('[data-opened-job="job-1"]').waitFor();
        await page.getByRole('button', { name: 'Clear opened Job' }).click();
        await openWorkspace();
        assert.equal(await marked('Job one'), false);
        assert.equal(await marked('Job without result'), false);
        await fit('workspace selection');
        await page.unroute('**/api/v1/**');
      });
      await check('tutorial', async () => {
        await page.goto(`${base}?tutorial`);
        const dialog = page.getByTestId('pfm-mock-tutorial'); await dialog.waitFor();
        await page.waitForTimeout(300);
        const bounds = await dialog.boundingBox();
        assert.ok(Math.abs(bounds.x) < 1 && Math.abs(bounds.y) < 1 && Math.abs(bounds.width - width) < 1 && Math.abs(bounds.height - height) < 1, 'tutorial must fill viewport: ' + JSON.stringify(bounds));
        const geometry = await dialog.evaluate(el => ({ padding: parseFloat(getComputedStyle(el).padding), overflow: el.scrollWidth - el.clientWidth }));
        assert.equal(geometry.padding, 0, 'fullscreen tutorial must not inherit ordinary dialog padding');
        assert.ok(geometry.overflow <= 1, 'tutorial horizontal overflow');
        await fit('tutorial'); await capture('tutorial');
        const targets = ['[data-pfm-sidebar-toggle="navigation"]', '[data-tutorial-target="session"]', '[data-pfm-sidebar-toggle="drawer"]',
          '[data-workbench-chat-send="true"]', '[data-tutorial-target="parameterToggle"] [role="checkbox"]', '[data-workbench-tab="results"]',
          '[data-tutorial-target="run"]', '[data-tutorial-target="timeline"]', '[data-tutorial-target="analysis"]'];
        for (const selector of targets) {
          await dialog.locator(selector).first().click({ timeout: 2500 });
        }
        await dialog.getByRole('button', { name: '마치기', exact: true }).waitFor({ timeout: 2500 });
      });
      await check('chat', async () => {
        await page.goto(base); await page.waitForSelector('[data-chat-role="user"]');
        await fit('chat');
        const rows = await page.locator('[data-chat-role]').evaluateAll(elements => elements.map(el => {
          const r = el.getBoundingClientRect(), avatar = el.querySelector('[data-chat-avatar]'), bubble = Array.from(el.children).find(child => child !== avatar);
          const a = avatar.getBoundingClientRect(), b = bubble.getBoundingClientRect(), gap = parseFloat(getComputedStyle(el).columnGap);
          return { role: el.getAttribute('data-chat-role'), left: b.left - r.left, right: r.right - b.right, reserve: a.width + gap, overflow: bubble.scrollWidth - bubble.clientWidth };
        }));
        for (const row of rows) assert.ok(row.left >= row.reserve - 1 && row.right >= row.reserve - 1 && row.overflow <= 1, JSON.stringify(row));
        const pre = page.locator('[data-chat-role="assistant"] pre');
        assert.ok(await pre.evaluate(el => el.scrollWidth > el.clientWidth && getComputedStyle(el).overflowX === 'auto'));
        const composer = page.getByRole('textbox').last();
        await composer.fill('니켈 합금 응고 결과를 검토합니다.\n'.repeat(20));
        assert.ok((await composer.boundingBox()).height < height * .3);
        const navigation = page.locator('[data-workbench-bottom-navigation="true"]');
        if (width < 768) {
          assert.ok((await composer.boundingBox()).y + (await composer.boundingBox()).height <= (await navigation.boundingBox()).y);
          const controls = await navigation.locator('[role="tab"]').evaluateAll(tabs => tabs.map(tab => ({
            name: tab.getAttribute('aria-label'),
            labelHidden: getComputedStyle(tab.querySelector('[class*="tabLabel"]')).display === 'none',
            padding: parseFloat(getComputedStyle(tab).paddingTop),
          })));
          for (const control of controls) assert.ok(control.name && control.labelHidden && control.padding >= 8, 'icon tabs retain accessible names and padding');
          await navigation.locator('[role="tab"]').first().focus();
          await page.waitForTimeout(650);
          assert.equal(await page.locator('.ui-tooltip').count(), 0, 'mobile focus does not show button-name popups');

        }
        await page.locator('[data-chat-role="assistant"]').scrollIntoViewIfNeeded(); await capture('chat');
      });
      await check('settings', async () => {
        await page.goto(base); await page.getByRole('button', { name: '환경설정', exact: true }).first().click();
        const dialog = page.getByRole('dialog'); await dialog.waitFor();
        if (await dialog.getByRole('button', { name: '모양', exact: true }).isVisible()) await dialog.getByRole('button', { name: '모양', exact: true }).click();
        await dialog.locator('summary').first().waitFor();
        const rect = await dialog.boundingBox(); assert.ok(rect.x >= 0 && rect.y >= 0 && rect.x + rect.width <= width + 1 && rect.y + rect.height <= height + 1);
        assert.ok(await dialog.evaluate(el => el.scrollWidth <= el.clientWidth + 1));
        const first = dialog.locator('details').first(); await first.locator('summary').click(); await first.locator('summary').click();
        await dialog.getByRole('combobox', { name: 'UI 배율' }).click();
        const options = page.getByRole('listbox'); await options.waitFor();
        const o = await options.boundingBox(); assert.ok(o.x >= 0 && o.x + o.width <= width + 1);
        await page.keyboard.press('Escape'); await capture('settings');
        if (width < 768) await dialog.getByRole('button', { name: '카테고리 목록', exact: true }).click();
        await dialog.getByRole('button', { name: '시각화 설정', exact: true }).click();
        assert.equal(await dialog.getByRole('combobox').count(), 7);
        assert.ok(await dialog.locator('.preferences-content-scroll').evaluate(el => el.scrollWidth <= el.clientWidth + 1));
        await capture('visualization-settings');
        await page.keyboard.press('Escape'); await fit('settings close');
      });
      await check('parameters', async () => {
        await page.goto(`${base}?view=parameters`); await page.locator('[data-audit-parameters]').waitFor();
        await fit('parameters');
        assert.ok(await page.locator('[data-audit-parameters]').evaluate(el => el.scrollWidth <= el.clientWidth + 1));
        await capture('parameters');
        if (width < 768) {
          await page.locator('[data-mobile-parameter-section-selector]').click();
          const sheet = page.getByRole('dialog'); await sheet.waitFor();
          await sheet.getByRole('option', { name: '프로필', exact: true }).click();
        } else await page.getByRole('tab', { name: '프로필', exact: true }).click();
        await page.getByRole('tab', { name: 'Markdown', exact: true }).waitFor();
        await fit('profile'); await capture('profile');
        await page.getByRole('tab', { name: /AA.*Input/ }).click();
        await page.locator('[data-parameter-input-preview]').waitFor(); await fit('input preview');
      });
      await check('job-input', async () => {
        const requests = [];
        const storedContent = new Map();
        let missing = true;
        await page.route('**/api/v1/**', route => {
          const path = new URL(route.request().url()).pathname;
          requests.push(path);
          const detail = path.match(/^\/api\/v1\/jobs\/([^/]+)$/);
          if (detail) return route.fulfill({ json: { jobId: detail[1], simulationId: 'simulation', labJobId: 'lab-' + detail[1], status: 'submitted' } });
          const match = path.match(/^\/api\/v1\/jobs\/([^/]+)\/input$/);
          if (!match) return route.fulfill({ status: 404, json: { error: { code: 'NOT_FOUND', message: 'Unexpected test request' } } });
          const jobId = match[1];
          if (jobId === 'missing' && missing) return route.fulfill({ status: 404, json: { error: { code: 'HISTORICAL_INPUT_NOT_FOUND', message: 'Stored input file unavailable' } } });
          const content = `! Stored input for ${jobId}\r\n${'  COOLRATE=-20.0D0 ! 원본 주석 및 긴 입력 행 '.repeat(10)}\r\n${'IMORI=100\r\n'.repeat(80)}`;
          storedContent.set(jobId, content);
          return route.fulfill({ json: { jobId, title: `${jobId} · Job input`, description: null, filename: 'AA_PFM_input.TXT', content,
            contentEncoding: 'utf-8', mediaType: 'text/plain', sizeBytes: Buffer.byteLength(content) } });
        });
        await page.goto(`${base}?view=results&job-input`);
        const section = page.getByRole('region', { name: 'AA_PFM_Input Preview', exact: true });
        const openPanel = async () => {
          if (!await section.isVisible()) await page.getByRole('button', { name: '우측 패널 열기', exact: true }).first().click();
          await section.waitFor();
        };
        await openPanel();
        await section.getByText('! Stored input for job-one', { exact: true }).waitFor();
        const downloadButton = section.getByRole('button', { name: 'AA_PFM_input.TXT 다운로드', exact: true });
        const verifyDownload = async jobId => {
          const requestCount = requests.length;
          const [download] = await Promise.all([page.waitForEvent('download'), downloadButton.click()]);
          assert.equal(download.suggestedFilename(), 'AA_PFM_input.TXT');
          assert.deepEqual(readFileSync(await download.path()), Buffer.from(storedContent.get(jobId), 'utf8'), 'download preserves exact UTF-8, CRLF and whitespace');
          assert.equal(requests.length, requestCount, 'download reuses the loaded original without another API call');
        };
        await verifyDownload('job-one');
        assert.equal(await section.locator('[data-job-input-preview]').getAttribute('data-job-input-preview'), width < 768 ? 'mobile' : 'desktop');
        assert.ok(await section.evaluate(el => el.scrollWidth <= el.clientWidth + 1), 'preview fits sidebar');
        const code = section.locator('pre');
        assert.ok((await code.boundingBox()).height <= (width < 768 ? height * .28 + 1 : 321), 'bounded preview height');
        assert.ok(await code.evaluate(el => el.scrollHeight > el.clientHeight), 'long input scrolls inside preview');
        if (width >= 768) {
          assert.equal(await section.evaluate(el => el.parentElement.previousElementSibling.querySelector('h3').textContent), '시각화 Job', 'independent section immediately after Job selector');
        }
        await fit('job input'); await capture('job-input');
        await section.getByRole('button', { name: '입력 파일 전체 화면 미리보기' }).click();
        const dialog = page.getByRole('dialog', { name: 'AA_PFM_input.TXT 전체 미리보기', exact: true });
        await dialog.waitFor();
        await page.waitForTimeout(250);
        const box = await dialog.boundingBox();
        assert.ok(box.x >= 0 && box.y >= 0 && box.x + box.width <= width + 1 && box.y + box.height <= height + 1, 'full preview fits viewport');
        assert.ok(await dialog.evaluate(el => el.scrollWidth <= el.clientWidth + 1));
        await capture('job-input-expanded');
        const closePreview = dialog.getByRole('button', { name: 'Close', exact: true });
        const closeBox = await closePreview.boundingBox();
        assert.ok(closeBox.y >= box.y && closeBox.y + closeBox.height <= box.y + box.height, 'close remains visible without scrolling');
        await closePreview.click(); await dialog.waitFor({ state: 'hidden' });
        const selectJob = async name => {
          if (width < 768) {
            await page.getByRole('button', { name: '우측 패널 접기', exact: true }).filter({ visible: true }).last().click();
            await page.locator('[data-mobile-result-selector-trigger]').click();
          } else await page.getByRole('combobox').click();
          await page.getByRole('option', { name: new RegExp(name) }).click();
          await openPanel();
        };
        await selectJob('job-two');
        await section.getByText('! Stored input for job-two', { exact: true }).waitFor();
        await verifyDownload('job-two');
        assert.ok(!(await section.innerText()).includes('! Stored input for job-one'));
        await selectJob('missing');
        await section.getByRole('alert').waitFor();
        assert.ok(await downloadButton.isDisabled(), 'no download of an earlier Job after a failed selection');
        assert.equal(await section.locator('pre').count(), 0);
        missing = false;
        await section.getByRole('button', { name: 'Job 입력 파일 다시 불러오기' }).click();
        await section.getByText('! Stored input for missing', { exact: true }).waitFor();
        assert.ok(requests.every(path => /^\/api\/v1\/jobs\/[^/]+(?:\/input)?$/.test(path)), 'only readiness detail and stored input endpoints');
        await page.unroute('**/api/v1/**');
      });
      await check('job-hover', async () => {
        if (width < 1024) return;
        await context.grantPermissions(['clipboard-read', 'clipboard-write'], { origin: new URL(base).origin });
        const requests = [];
        const previewImageDataUrl = `data:image/png;base64,${readFileSync('public/images/bga8.png').toString('base64')}`;
        const extraParameters = Array.from({ length: 99 }, (_, index) => ({
          inputName: `PARAM_${index + 1}`, actualInputName: `PARAM_${index + 1}`,
          parameterLabel: null, value: String(index + 1),
        }));
        await page.route('**/api/v1/**', route => {
          const path = new URL(route.request().url()).pathname;
          requests.push(path);
          if (path === '/api/v1/jobs/job-hover/visualization-preview') {
            return route.fulfill({ json: { resultId: 'result-hover', fieldName: 'phase', timestep: 100,
              viewedAt: '2026-09-17T01:00:00.000Z', imageDataUrl: previewImageDataUrl,
              inputParameters: { templateId: 'simulation-conditions-v1', valueSource: 'temporary_static',
                content: '# SIMULATION CONDITIONS\n\n## Alloy System\n\nElements (5): NI, CR, FE, NB, MO\n\n## Process Conditions\n\nCooling rate: -1000.0 K/s' } } });
          }
          if (path === '/api/v1/jobs/job-hover/input-payload') {
            return route.fulfill({ json: { jobId: 'job-hover', title: 'Al-1Mn PC hover preview', description: null,
              inputTemplate: 'alsi_dendritic', alloyType: 'aluminum', dictionaryVersion: 'a'.repeat(64),
              inputTemplateVersion: null, tdbFile: 'Al2022_GIGA_pycalphad.TXT', parameterCount: 100,
              requestPayload: { simulationName: null, alloyType: 'aluminum', inputTemplate: 'alsi_dendritic',
                inputTemplateVersion: null, tdbFile: 'Al2022_GIGA_pycalphad.TXT', parameterDictionaryVersion: 'a'.repeat(64),
                parameters: [
                  { inputName: 'COOLRATE', actualInputName: 'COOLRATE', parameterLabel: 'Cooling rate', value: '-20.0D0' },
                  ...extraParameters,
                ], mpiNodes: [] }, unmappedInputNames: [] } });
          }
          return route.fulfill({ status: 404, json: { error: { code: 'NOT_FOUND', message: 'Unexpected test request' } } });
        });
        await page.goto(`${base}?job-hover`);
        assert.equal(await page.title(), 'pfm-FE Responsive Workbench QA');
        const trigger = page.locator('[data-job-hover-trigger="true"]');
        await trigger.waitFor();
        assert.deepEqual(requests, [], 'hover APIs stay idle before the pointer settles');
        await trigger.hover();
        const popup = page.locator('[data-job-hover-preview="true"]');
        await popup.waitFor();
        await popup.getByRole('img').waitFor();
        await popup.getByLabel('Job 입력 파라미터 값').waitFor();
        assert.ok((await popup.getByLabel('Job 입력 파라미터 값').textContent()).includes('-20.0D0'));
        assert.ok(!(await popup.textContent()).includes('-1000.0 K/s'), 'temporary static response values are not rendered');
        assert.equal(await popup.getByText('alsi_dendritic', { exact: true }).textContent(), 'alsi_dendritic');
        assert.equal(requests.filter(path => path.endsWith('/visualization-preview')).length, 1);
        assert.equal(requests.filter(path => path.endsWith('/input-payload')).length, 1, 'hover reads actual structured Job parameters');
        assert.equal(requests.filter(path => path.endsWith('/input')).length, 0, 'hover does not substitute the raw solver input endpoint');
        const visualizationBounds = await popup.getByLabel('마지막으로 확인한 시각화').boundingBox();
        const parameterBounds = await popup.getByRole('region', { name: 'Job 입력 파라미터' }).boundingBox();
        assert.ok(parameterBounds.x >= visualizationBounds.x + visualizationBounds.width - 1,
          'input parameters render to the right of the visualization');
        const bounds = await popup.boundingBox();
        assert.ok(bounds.x >= 0 && bounds.y >= 0 && bounds.x + bounds.width <= width + 1 && bounds.y + bounds.height <= height + 1,
          'hover popup fits the desktop viewport');
        const triggerBounds = await trigger.boundingBox();
        if (bounds.x > triggerBounds.x + triggerBounds.width) {
          const crossingY = Math.max(bounds.y + 12, Math.min(triggerBounds.y + triggerBounds.height / 2, bounds.y + bounds.height - 12));
          await page.mouse.move(triggerBounds.x + triggerBounds.width - 2, crossingY);
          await page.mouse.move(bounds.x - 4, crossingY);
          await page.waitForTimeout(600);
          assert.ok(await popup.isVisible(), 'popup stays open while crossing the bridge from the Job row');
          await page.mouse.move(bounds.x + 12, crossingY);
        }
        assert.ok(await popup.evaluate(element => element.scrollWidth <= element.clientWidth + 1), 'hover popup has no horizontal overflow');
        assert.ok(await popup.evaluate(element => element.scrollHeight <= element.clientHeight + 1), 'hover popup does not scroll as parameters grow');
        const parameterScroll = popup.locator('[data-job-parameter-scroll="true"]');
        assert.ok(await parameterScroll.evaluate(element => element.scrollHeight > element.clientHeight), 'long parameter list scrolls independently');
        const image = popup.getByRole('img');
        const imageBeforeScroll = await image.boundingBox();
        await parameterScroll.hover();
        await page.mouse.wheel(0, 500);
        await page.waitForTimeout(100);
        assert.ok(await parameterScroll.evaluate(element => element.scrollTop > 0), 'wheel scrolls parameters');
        const imageAfterScroll = await image.boundingBox();
        assert.deepEqual(imageAfterScroll, imageBeforeScroll, 'parameter scrolling keeps the visualization image in place');
        const copyParameters = popup.getByRole('button', { name: '입력 파라미터 복사' });
        assert.ok(await copyParameters.evaluate(button => Boolean(button.parentElement?.querySelector('h3'))),
          'copy button remains in the preview header');
        await copyParameters.hover();
        await page.waitForTimeout(300);
        assert.ok(await popup.isVisible(), 'popup stays open while hovering over input parameters');
        await copyParameters.click();
        await popup.getByRole('button', { name: '입력 파라미터를 복사했습니다' }).waitFor();
        assert.match(await page.evaluate(() => navigator.clipboard.readText()), /^COOLRATE = -20\.0D0\r?\nPARAM_1 = 1/);
        assert.ok(await popup.isVisible(), 'copying does not close the popup');
        await capture('job-hover');
        await page.mouse.move(width - 5, height - 5);
        await popup.waitFor({ state: 'hidden' });
        await page.unroute('**/api/v1/**');
      });
      await check('viewer', async () => {
        await page.goto(`${base}?view=results`);
        const canvas = page.locator('[data-vtk-rendered-timestep]'); await canvas.waitFor();
        await fit('viewer');
        assert.equal(await page.locator('[data-testid=vtk-viewer-status]').count(), width < 768 ? 0 : 1, 'viewer status is desktop only');
        if (width < 768) {
          const firstRow = page.locator('[data-vtk-toolbar-row="controls"]');
          assert.ok(await firstRow.evaluate(el => el.scrollWidth <= el.clientWidth + 1), 'first row has no horizontal overflow');
          await page.locator('[data-vtk-advanced-disclosure]').click();
          const advanced = page.getByRole('dialog'); await advanced.waitFor();
          assert.ok(await advanced.evaluate(el => el.scrollWidth <= el.clientWidth + 1), 'advanced tools fit modal');
          await page.keyboard.press('Escape'); await advanced.waitFor({state:'hidden'});
          assert.ok(await firstRow.evaluate(el => el.scrollWidth <= el.clientWidth + 1));
          const row = page.locator('[data-vtk-timeline-toolbar-row="true"]');
          assert.ok(await row.evaluate(el => el.scrollWidth <= el.clientWidth + 1), 'timeline overflow ' + JSON.stringify(await row.evaluate(el => ({width:el.clientWidth,scroll:el.scrollWidth,columns:getComputedStyle(el).gridTemplateColumns,children:[...el.children].map(c=>({tag:c.tagName,width:c.getBoundingClientRect().width,display:getComputedStyle(c).display,children:[...c.children].map(d=>({tag:d.tagName,width:d.getBoundingClientRect().width,min:getComputedStyle(d).minWidth}))}))}))));
          const buttons = await row.locator('button').evaluateAll(nodes => nodes.map(node => node.getBoundingClientRect().top));
          assert.ok(Math.max(...buttons) - Math.min(...buttons) < 2, 'timeline stays in one row');
          const choice = page.locator('[data-mobile-viewer-choice="true"]').first();
          await choice.click();
          const dialog = page.getByRole('dialog'); await dialog.waitFor();
          assert.ok(await dialog.evaluate(el => el.scrollWidth <= el.clientWidth + 1), 'choice modal fits');
          await dialog.locator('button[aria-pressed]').first().click();
          await dialog.waitFor({ state: 'hidden' });
          await choice.focus();
          assert.ok(await choice.evaluate(el => document.activeElement === el));
        }

        const c = await canvas.boundingBox(); assert.ok(c.height >= height * .4, 'canvas height ' + c.height);
        const legend = page.locator('[data-vtk-scalar-bar-frame]');
        const legendBounds = await legend.boundingBox();
        const outline = page.locator('[data-vtk-scalar-bar-outline]');
        const outlineBounds = await outline.boundingBox();
        assert.ok(outlineBounds.x >= legendBounds.x - 1 && outlineBounds.y >= legendBounds.y - 1
          && outlineBounds.x + outlineBounds.width <= legendBounds.x + legendBounds.width + 1
          && outlineBounds.y + outlineBounds.height <= legendBounds.y + legendBounds.height + 1
          && (outlineBounds.width < legendBounds.width - 1 || outlineBounds.height < legendBounds.height - 1), 'outline wraps only the color strip');
        assert.equal(await outline.evaluate(el => getComputedStyle(el).borderColor), 'rgb(0, 0, 0)');
        assert.equal(await outline.evaluate(el => getComputedStyle(el).borderTopWidth), '1px');
        if (width < 768) {
          assert.equal(await legend.getAttribute('data-vtk-scalar-bar-orientation'), 'horizontal');
          assert.ok(legendBounds.width > legendBounds.height * 3 && legendBounds.y > c.y + c.height / 2, 'mobile legend is compact and horizontal at bottom');
          assert.equal(await legend.locator('[role=separator]').count(), 0);
        } else assert.equal(await legend.getAttribute('data-vtk-scalar-bar-orientation'), 'vertical');
        if (width < 768) {
          const modes = page.locator('[data-vtk-camera-controls]');
          await modes.waitFor();
          const bounds = await modes.boundingBox();
          assert.ok(bounds.width <= 120 && bounds.x >= c.x && bounds.x + bounds.width <= c.x + c.width + 1, 'compact camera controls fit');
          const spin = modes.locator('button').nth(2); await spin.click();
          assert.equal(await spin.getAttribute('aria-pressed'), 'true');
          const axes = page.locator('[data-vtk-camera-axes]');
          const before = await axes.innerHTML();
          const session = await page.context().newCDPSession(page);
          await session.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: c.x + c.width * .75, y: c.y + c.height * .4 }] });
          await session.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: c.x + c.width * .7, y: c.y + c.height * .6 }] });
          await session.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
          await page.waitForTimeout(200);
          assert.notEqual(await axes.innerHTML(), before, 'one-finger spin changes camera axes');
          await modes.locator('button').nth(1).click();
          assert.equal(await modes.locator('button').nth(1).getAttribute('aria-pressed'), 'true');
          await session.detach();
        }
        const gear = page.locator('[data-vtk-scalar-bar-settings-trigger]');
        assert.equal(await gear.count(), 1, 'one scalar bar settings button');
        assert.equal(await legend.locator('[data-vtk-scalar-bar-settings-trigger]').count(), 0, 'settings no longer obstruct the legend');
        const g = await gear.boundingBox(); assert.ok(g.x >= c.x && g.x + g.width <= c.x + c.width + 1, 'legend settings button clipped');
        const camera = await page.locator('[data-vtk-camera-controls]').boundingBox();
        assert.ok(Math.abs(g.y + g.height / 2 - camera.y - camera.height / 2) <= 2, 'settings align with camera controls');
        assert.ok(camera.x - g.x - g.width >= 0 && camera.x - g.x - g.width <= 8, 'settings are next to rotate and pan');
        if (width >= 768) {
          await legend.focus();
          await page.keyboard.press('Shift+ArrowLeft');
          assert.ok((await legend.boundingBox()).x < legendBounds.x - 1, 'legend still moves independently');
          assert.deepEqual(await gear.boundingBox(), g, 'settings stay in the toolbar after moving the legend');
        }
        await gear.click();
        const legendPanel = page.locator('[data-vtk-scalar-bar-settings-panel]'); await legendPanel.waitFor();
        const l = await legendPanel.boundingBox(); assert.ok(l.x >= 0 && l.y >= 0 && l.x + l.width <= width + 1 && l.y + l.height <= height + 1, 'legend panel clipped');
        if (width >= 1024) {
          await gear.evaluate(el => { el.style.transform = 'translateX(-30px)'; });
          await page.waitForFunction(previous => document.querySelector('[data-vtk-scalar-bar-settings-panel]').getBoundingClientRect().left < previous - 10, l.x);
          await gear.evaluate(el => { el.style.transform = ''; });
        }
        await capture('legend-settings');
        await legendPanel.getByRole('button', { name: '닫기', exact: true }).click();
        await capture('viewer');
        await page.getByRole('button', { name: '재생', exact: true }).click();
        await page.getByRole('button', { name: '플레이어 열기', exact: true }).click();
        const player = page.getByRole('dialog'); await player.getByText('시각화 플레이어', { exact: true }).waitFor();
        const p = await player.boundingBox(); assert.ok(p.x >= 0 && p.y >= 0 && p.x + p.width <= width + 1 && p.y + p.height <= height + 1);
        assert.ok(await player.evaluate(el => el.scrollWidth <= el.clientWidth + 1));
        await capture('player');
      });
      await check('analysis', async () => {
        await page.goto(`${base}?view=nodeMonitoring`);
        await page.locator('[data-audit-analysis]').waitFor();
        assert.equal(await page.locator('[data-analysis-id]').count(), 17);
        await page.getByRole('button', { name: '모두 펼치기', exact: true }).click();
        await fit('analysis');
        assert.ok(await page.locator('[data-audit-analysis]').evaluate(el => el.scrollWidth <= el.clientWidth + 1));
        await page.getByRole('button', { name: 'Threshold 도움말', exact: true }).click();
        const help = page.getByRole('tooltip'); await help.waitFor();
        const h = await help.boundingBox(); assert.ok(h.x >= 0 && h.y >= 0 && h.x + h.width <= width + 1 && h.y + h.height <= height + 1);
        await capture('analysis');
        await page.keyboard.press('Escape');
        await page.getByRole('button', { name: '분석 추가', exact: true }).click();
        await page.getByRole('textbox', { name: '분석 도구 검색' }).fill('Histogram');
        await page.getByRole('textbox', { name: '분석 도구 검색' }).locator('..').getByRole('button', { name: /Histogram/ }).click();
        const histogram = page.locator('[data-analysis-id="analysis-1"]');
        await histogram.locator('svg[role="img"]').waitFor();
        const chartBounds = await histogram.evaluate(el => ({ width: el.clientWidth, scroll: el.scrollWidth, outside: Array.from(el.querySelectorAll('*')).filter(child => child.getBoundingClientRect().right > el.getBoundingClientRect().right + 1).map(child => ({ tag: child.tagName, class: child.getAttribute('class'), width: child.getBoundingClientRect().width })) }));
        assert.ok(chartBounds.scroll <= chartBounds.width + 1, JSON.stringify(chartBounds));
        await histogram.locator('svg[role="img"]').scrollIntoViewIfNeeded();
        await capture('histogram');
        await histogram.getByRole('button', { name: '그래프 전체 화면으로 보기', exact: true }).click();
        const chartDialog = page.getByRole('dialog'); await chartDialog.waitFor();
        const bounds = await chartDialog.boundingBox(); assert.ok(bounds.x >= 0 && bounds.y >= 0 && bounds.x + bounds.width <= width + 1 && bounds.y + bounds.height <= height + 1);
        assert.ok(await chartDialog.evaluate(el => el.scrollWidth <= el.clientWidth + 1));
        const download = page.waitForEvent('download');
        await chartDialog.getByRole('button', { name: /PNG/ }).click();
        assert.ok((await download).suggestedFilename().endsWith('.png'));
      });
      await check('states', async () => {
        for (const state of ['empty', 'loading', 'error']) {
          await page.goto(`${base}?state=${state}`); await page.getByRole('textbox').last().waitFor();
          await fit(`chat ${state}`);
          const content = await page.locator('[data-radix-scroll-area-viewport]').first().evaluate(el => el.scrollWidth <= el.clientWidth + 1);
          assert.ok(content, `chat ${state} content overflow`);
          await page.goto(`${base}?view=nodeMonitoring&computing&state=${state}`);
          await page.locator('[data-workbench-node-scroll]').waitFor(); await fit(`computing ${state}`);
          assert.ok(await page.locator('[data-workbench-node-scroll]').evaluate(el => el.scrollWidth <= el.clientWidth + 1), `computing ${state} content overflow`);
        }
        await page.goto(`${base}?view=results&state=empty`);
        await page.getByText('CMSL', { exact: true }).waitFor(); await fit('pending scene');
        await page.goto(`${base}?view=nodeMonitoring&computing`); await page.locator('[data-workbench-node-scroll]').waitFor();
        await fit('computing data');
        assert.ok(await page.locator('[data-workbench-node-scroll]').evaluate(el => el.scrollWidth <= el.clientWidth + 1));
        await capture('computing');
      });
      await check('overlay', async () => {
        if (width >= 768) {
          await page.goto(`${base}?view=nodeMonitoring&computing&floating`);
          const trigger = page.locator('[data-floating-chat-trigger]'); await trigger.click();
          const popup = page.getByRole('dialog'); const p = await popup.boundingBox();
          assert.ok(p.x >= 0 && p.y >= 0 && p.x + p.width <= width + 1 && p.y + p.height <= height + 1);
          assert.ok(await popup.evaluate(el => el.scrollWidth <= el.clientWidth + 1));
          await capture('floating-chat');
        } else {
          await page.goto(base); await page.getByRole('textbox').last().fill('키보드가 열린 상태에서도 입력합니다.');
          const visibleHeight = Math.floor(height * .65);
          await page.evaluate(value => { Object.defineProperty(visualViewport, 'height', { configurable: true, value }); visualViewport.dispatchEvent(new Event('resize')); }, visibleHeight);
          await page.waitForFunction(value => document.documentElement.style.getPropertyValue('--ui-viewport-height') === `${value}px`, visibleHeight);
          const composer = await page.getByRole('textbox').last().boundingBox();
          assert.ok(composer.y + composer.height <= visibleHeight - 44, 'keyboard covers composer');
        }
      });
      await check('panels', async () => {
        await page.goto(`${base}?panels`);
        await page.locator('[data-pfm-sidebar-toggle="navigation"]').click();
        const sidebar = page.locator('[data-audit-sidebar]'); await sidebar.waitFor();
        await page.waitForTimeout(250);
        assert.ok(await sidebar.evaluate(el => el.scrollWidth <= el.clientWidth + 1), JSON.stringify(await sidebar.evaluate(el => ({ width: el.clientWidth, scroll: el.scrollWidth, overflow: [...el.querySelectorAll('*')].filter(child => child.scrollWidth > child.clientWidth + 1).map(child => ({ tag: child.tagName, cls: child.className, width: child.clientWidth, scroll: child.scrollWidth })).slice(0, 12) }))));
        const s = await sidebar.boundingBox(); assert.ok(s.x >= 0 && s.x + s.width <= width + 1);
        await capture('workspace-sidebar');
        if (await page.locator('[data-pfm-sidebar-toggle="drawer"]').isVisible()) await page.locator('[data-pfm-sidebar-toggle="drawer"]').click();
        else await page.locator('[data-pfm-sidebar-toggle="navigation"]').click();
        const contextPanel = page.locator('[data-audit-context]');
        if (await contextPanel.evaluate(el => el.closest('aside').dataset.open !== 'true')) await page.locator('[data-pfm-context-toggle="true"]:visible').first().click();
        await page.waitForTimeout(250);
        const c = await contextPanel.boundingBox(); assert.ok(c.x >= 0 && c.x + c.width <= width + 1);
        assert.ok(await contextPanel.evaluate(el => el.scrollWidth <= el.clientWidth + 1), JSON.stringify(await contextPanel.evaluate(el => ({ width: el.clientWidth, scroll: el.scrollWidth, overflow: [...el.querySelectorAll('*')].filter(child => child.scrollWidth > child.clientWidth + 1).map(child => ({ tag: child.tagName, cls: child.className, width: child.clientWidth, scroll: child.scrollWidth })).slice(0, 12) }))));
        await fit('side panels'); await capture('context-panel');
      });
      await check('toast', async () => {
        await page.goto(`${base}?toast`); await page.getByRole('button', { name: '알림 검증', exact: true }).click();
        const toast = page.locator('.ui-toast'); await toast.waitFor(); await page.waitForTimeout(250);
        const t = await toast.boundingBox();
        assert.ok(t.x >= 0 && t.x + t.width <= width + 1 && t.y >= 0 && t.y + t.height <= height + 1);
        if (width < 768) assert.ok(t.y + t.height <= (await page.locator('[data-workbench-bottom-navigation="true"]').boundingBox()).y);
        assert.ok(await toast.evaluate(el => el.scrollWidth <= el.clientWidth + 1));
        await fit('toast');
      });
      await check('pending', async () => {
        await page.clock.install({ time: new Date('2026-09-07T00:00:00Z') });
        await page.goto(`${base}?state=loading&pending`);
        const phrase = page.locator('[data-chat-pending-phrase]');
        const dots = page.locator('[data-chat-pending-dots]');
        await phrase.waitFor();
        assert.equal(await phrase.textContent(), '요청을 확인하고 있습니다');
        await page.clock.pauseAt(new Date('2026-09-07T00:00:01Z'));
        const initialDots = await dots.boundingBox();
        const initialPhrase = await phrase.boundingBox();
        const dotValues = new Set([await dots.textContent()]);
        for (let index = 0; index < 3; index += 1) {
          await page.clock.runFor(450);
          dotValues.add(await dots.textContent());
          const nextDots = await dots.boundingBox();
          const nextPhrase = await phrase.boundingBox();
          assert.equal(nextDots.width, initialDots.width);
          assert.equal(nextPhrase.x, initialPhrase.x);
          assert.equal(nextPhrase.width, initialPhrase.width);
        }
        assert.equal(dotValues.size, 3);
        assert.equal(await phrase.evaluate(el => getComputedStyle(el).animationDuration), '0.16s');
        // Effects may mount after the initial DOM paint; allow one complete phrase interval.
        await page.clock.runFor(4000);
        assert.equal(await phrase.textContent(), '내용을 살펴보고 있습니다');
        await page.clock.runFor(20000);
        assert.equal(await phrase.textContent(), '요청에 맞게 내용을 구성하고 있습니다');
        const pending = page.locator('[data-chat-pending-text]');
        assert.ok(await pending.evaluate(el => el.scrollWidth <= el.clientWidth + 1));
        await fit('pending'); await phrase.scrollIntoViewIfNeeded(); await capture('pending');
        await page.emulateMedia({ reducedMotion: 'reduce' });
        assert.equal(await phrase.evaluate(el => getComputedStyle(el).animationName), 'none');
        await page.getByRole('button', { name: '응답 완료', exact: true }).click();
        assert.equal(await pending.count(), 0);
        await page.clock.runFor(10000);
        assert.equal(await pending.count(), 0);
        await page.getByRole('button', { name: '다시 대기', exact: true }).click();
        assert.equal(await phrase.textContent(), '요청을 확인하고 있습니다');
        await page.clock.resume();
      });
      assert.deepEqual(errors, [], `${width}px page errors`);
      await context.close();
    }
    assert.deepEqual(failures, []);
  } finally { await browser.close(); server.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
