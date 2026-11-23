const fs = require('node:fs');
const path = require('node:path');
const Module = require('node:module');
const root = process.cwd();
let fixture = fs.readFileSync(path.join(root, 'tests/fixtures/ResponsiveWorkbenchSurface.tsx'), 'utf8');
fixture = fixture.replace('function ViewerSurface() {', 'function ViewerSurface({ toolsPortal }: { toolsPortal: HTMLElement | null }) {');
fixture = fixture.replace('fillContainer preferExternalTools', 'fillContainer preferExternalTools toolsPortalElement={toolsPortal}');
fixture = fixture.replace('function Surface() {', 'function Surface() {\n  const [toolsPortal, setToolsPortal] = useState<HTMLDivElement | null>(null);');
fixture = fixture.replace("contextPanelEnabled={params.has('panels') || params.has('job-input')}", 'contextPanelEnabled');
fixture = fixture.replace("contextPanel={params.has('job-input') ?", `contextPanel={params.has('profile-qa') ? <VisualizationContextPanel resultSelectorProps={jobSelector} resultId="responsive-fixture" isImported
  resultSummaryContent={null} runProgress={null} selectedField="Temperature" fieldsAvailable={['Temperature']} selectedPaneIndex={0}
  electricPotentialTimestep={null} isElectricPotentialActive={false} onElectricPotentialConversionStateChange={noop}
  onFieldChange={noop} onToolsPortalElementChange={setToolsPortal} /> : params.has('job-input') ?`);
fixture = fixture.replace('<ViewerSurface />', '<ViewerSurface toolsPortal={toolsPortal} />');
let runner = fs.readFileSync(path.join(root, 'tests/browser/responsive-workbench.cjs'), 'utf8');
runner = runner.replace('chromium.launch({ headless: true })', "chromium.launch({ headless: true, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] })");
runner = runner.replace("builder.onResolve({ filter: /^next", `builder.onLoad({ filter: /ResponsiveWorkbenchSurface\\.tsx$/ }, () => ({ contents: ${JSON.stringify(fixture)}, loader: 'tsx' }));\n    builder.onResolve({ filter: /^next`);
runner = runner.replace(/const viewports = \[.*?\];/, 'const viewports = [[1366,768],[1024,768],[390,844],[320,700]];');
const scenario = `
      await check('line-profile', async () => {
        await page.goto(base + '?view=results&profile-qa');
        await page.locator('[data-vtk-rendered-timestep]').waitFor();
        const shortcut = page.locator('[data-vtk-line-profile-shortcut]');
        const closeContext = async () => {
          const dialog = page.locator('#pfm-workbench-context[role="dialog"][data-open="true"]');
          if (await dialog.isVisible()) {
            await dialog.getByRole('button', { name: '우측 패널 접기', exact: true }).click();
            await dialog.waitFor({ state: 'hidden' });
          }
        };
        if (width >= 768) {
          const timeline = page.locator('[data-vtk-timeline-toolbar-row]');
          await timeline.evaluate(element => element.style.maxWidth = '360px');
          const within = await timeline.evaluate(element => {
            const outer = element.getBoundingClientRect();
            return [...element.children].every(child => { const r = child.getBoundingClientRect(); return r.width === 0 || (r.left >= outer.left - 1 && r.right <= outer.right + 1); });
          });
          assert.ok(within, 'narrow timeline keeps labels and controls inside its row');
          await capture('timeline-360');
          await timeline.evaluate(element => element.style.maxWidth = '');
        }
        await closeContext();
        await shortcut.click();
        const toolsHeading = page.getByRole('button', { name: '뷰어 도구', exact: true });
        await toolsHeading.waitFor();
        assert.equal(await toolsHeading.getAttribute('aria-expanded'), 'true');
        const profile = page.locator('[data-analysis-id]').filter({ has: page.getByRole('button', { name: '프로파일 분석 활성화', exact: true }) });
        await profile.waitFor();
        assert.equal(await profile.count(), 1);
        assert.equal(await profile.getByRole('button', { name: '프로파일 분석 활성화', exact: true }).getAttribute('aria-pressed'), 'true');
        assert.equal(await profile.getByRole('button', { name: '프로파일', exact: true }).getAttribute('aria-expanded'), 'true');
        const color = profile.locator('input[name="profileLineColor"]');
        await color.fill('#ff3300');
        await profile.getByRole('button', { name: '프로파일 결과 표시', exact: true }).click();
        await profile.getByRole('button', { name: '프로파일 분석 활성화', exact: true }).click();
        await toolsHeading.click();
        if (width < 768) await page.keyboard.press('Escape');
        await closeContext();
        await shortcut.click();
        await toolsHeading.waitFor();
        assert.equal(await toolsHeading.getAttribute('aria-expanded'), 'true');
        assert.equal(await profile.count(), 1);
        assert.equal(await profile.getByRole('button', { name: '프로파일 분석 활성화', exact: true }).getAttribute('aria-pressed'), 'true');
        assert.equal(await profile.getByRole('button', { name: '프로파일 결과 표시', exact: true }).getAttribute('aria-pressed'), 'true');
        assert.equal(await color.inputValue(), '#ff3300', 'existing profile setting preserved');
        assert.equal(await shortcut.getAttribute('aria-pressed'), 'true');
        await page.waitForTimeout(300);
        const headingBox = await profile.getByRole('button', { name: '프로파일', exact: true }).boundingBox();
        assert.ok(headingBox.y >= 0 && headingBox.y + headingBox.height < height, 'profile title is visible after reopening');
        if (width < 768) await profile.getByText('뷰어를 탭해 시작점을 지정한 뒤, 다시 탭해 끝점을 지정하세요.', { exact: true }).waitFor();
        await fit('line-profile');
        await capture('line-profile-open');
        await closeContext();
        const viewer = page.locator('[data-vtk-profile-stage]');
        const viewerBox = await viewer.boundingBox();
        assert.ok(viewerBox, 'profile viewer is visible');
        const startPosition = {
          x: Math.round(viewerBox.width * 0.3),
          y: Math.round(viewerBox.height * 0.5),
        };
        if (width < 768) {
          await viewer.tap({ position: startPosition });
        } else {
          await page.mouse.move(viewerBox.x + startPosition.x, viewerBox.y + startPosition.y);
          await viewer.focus();
          await page.keyboard.press('1');
        }
        await page.waitForFunction(() => document.querySelector('[data-vtk-profile-stage]')?.getAttribute('data-vtk-profile-stage') === 'awaiting-end');
        assert.equal(await viewer.getAttribute('data-vtk-profile-stage'), 'awaiting-end');
        await capture('line-profile-start');
        const endPosition = {
          x: Math.round(viewerBox.width * 0.7),
          y: Math.round(viewerBox.height * 0.7),
        };
        if (width < 768) {
          await viewer.tap({ position: endPosition });
        } else {
          await page.mouse.move(viewerBox.x + endPosition.x, viewerBox.y + endPosition.y);
          await viewer.focus();
          await page.keyboard.press('2');
        }
        await page.waitForFunction(() => document.querySelector('[data-vtk-profile-stage]')?.getAttribute('data-vtk-profile-stage') === 'complete');
        await capture('line-profile-complete');
        await closeContext();
        await shortcut.click();
        assert.equal(await shortcut.getAttribute('aria-pressed'), 'false');
        await page.waitForFunction(() => document.querySelector('[data-vtk-profile-stage]')?.getAttribute('data-vtk-analysis-tool') !== 'profile');
        await closeContext();
        await shortcut.click();
        assert.equal(await shortcut.getAttribute('aria-pressed'), 'true');
        assert.equal(await color.inputValue(), '#ff3300', 'toggle preserves profile color');
        const header = profile.locator('header');
        assert.ok((await header.boundingBox()).height < 60, 'narrow analysis header stays on one row');
      });
`;
runner = runner.replace("      await check('workspace-jobs'", scenario + "      await check('workspace-jobs'");
process.argv = [process.argv[0], __filename, 'all', 'line-profile'];
const filename = path.join(root, 'tests/browser/line-profile-fixture-runtime.cjs');
const compiled = new Module(filename, module);
compiled.filename = filename;
compiled.paths = Module._nodeModulePaths(root);
compiled._compile(runner, filename);
