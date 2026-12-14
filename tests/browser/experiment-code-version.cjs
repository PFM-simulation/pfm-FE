/* Real editor, API adapter and result tabs against an isolated local API only. */
const { chromium } = require(process.env.PFM_PLAYWRIGHT_MODULE || 'playwright');
const { build } = require(process.env.PFM_ESBUILD_MODULE || 'esbuild');
const { createServer } = require('node:http');
const { readFileSync, mkdtempSync, writeFileSync } = require('node:fs');
const { join } = require('node:path');
const { tmpdir } = require('node:os');
const assert = require('node:assert/strict');
const postcss = require('postcss');
const tailwindcss = require('tailwindcss');

(async () => {
  const artifacts = mkdtempSync(join(tmpdir(), 'pfm-experiment-code-version-'));
  const bundle = await build({ entryPoints: ['tests/fixtures/ExperimentCodeVersionSurface.tsx'], bundle: true,
    write: false, format: 'iife', jsx: 'automatic', define: { 'process.env': '{}',
      'process.env.NODE_ENV': '"production"', 'process.env.NEXT_PUBLIC_PFM_API_BASE_URL': '"/api/v1"' },
    plugins: [{ name: 'navigation', setup(builder) {
      builder.onResolve({ filter: /^next\/navigation$/ }, () => ({ path: 'navigation', namespace: 'fixture' }));
      builder.onLoad({ filter: /.*/, namespace: 'fixture' }, () => ({ contents: 'export const usePathname = () => location.pathname; export const useRouter = () => ({push(){},replace(){}});' }));
    } }] });
  const css = (await postcss([tailwindcss({ config: './tailwind.config.ts', content: ['./components/**/*.{ts,tsx}'] })])
    .process(readFileSync('app/globals.css', 'utf8').replace(/^@import.*$/gm, '').replace(/@font-face\s*\{[^}]*\}/g, ''), { from: undefined })).css;
  const server = createServer((request, response) => {
    if (request.url === '/app.js') { response.setHeader('Content-Type', 'text/javascript'); response.end(bundle.outputFiles[0].text); }
    else response.end(`<html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><style>${css}</style><div id="root"></div><script src="/app.js"></script></html>`);
  });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  let browser;
  const results = [];
  try {
    browser = await chromium.launch({ executablePath: process.env.PFM_CHROMIUM_PATH, headless: true });
    for (const width of [375, 1440]) {
      const context = await browser.newContext({ viewport: { width, height: 900 }, hasTouch: width < 768 });
      const page = await context.newPage();
      const errors = [];
      page.on('pageerror', error => errors.push(error.message));
      const stamp = '2026-12-15T00:00:00Z';
      const form = { boardKind: 'experiment', formId: 'version-board', folderId: 'folder', name: '실험 게시판',
        description: null, allowedRoles: ['USER'], createdBy: 'user', updatedBy: 'user', createdAt: stamp, updatedAt: stamp,
        columns: ['제목', '내용', '코드 버전'].map((name, i) => ({ columnId: String(i), name, dataType: 'text',
          isRequired: i < 2, displayOrder: i, description: null, createdAt: stamp, updatedAt: stamp })) };
      let saved = null;
      await page.route('**/api/v1/**', route => {
        const request = route.request();
        const url = new URL(request.url());
        if (url.pathname === '/api/v1/feedback-forms/version-board') return route.fulfill({ json: form });
        if (url.pathname.endsWith('/rows') && request.method() === 'POST') {
          saved = { rowId: 'result', formId: form.formId, authorUserId: 'user', authorUserName: '작성자',
            values: request.postDataJSON().values, status: 'open', createdAt: stamp, updatedAt: stamp };
          return route.fulfill({ status: 201, json: saved });
        }
        if (url.pathname.endsWith('/rows')) return route.fulfill({ json: { items: saved ? [saved] : [], page: 1, size: 100, total: saved ? 1 : 0 } });
        if (url.pathname.endsWith('/mentions')) return route.fulfill({ json: [] });
        throw new Error('Unexpected API request: ' + url.pathname);
      });
      await page.goto(`http://127.0.0.1:${server.address().port}`);
      const editor = page.getByRole('dialog', { name: '새 실험', exact: true });
      await editor.getByLabel('제목', { exact: false }).fill('코드 버전을 포함한 결과');
      await editor.getByLabel('내용', { exact: false }).fill('실행 폴더의 버전 기록');
      const value = editor.locator('#field-2');
      assert.equal(await value.evaluate(element => element.required && element.validity.valueMissing), true);
      await value.fill('유지할 초안');
      const picker = editor.getByLabel('코드 버전 파일에서 가져오기', { exact: true });
      await picker.setInputFiles({ name: 'repo_version.txt', mimeType: 'text/plain', buffer: Buffer.from('unknown') });
      await editor.getByRole('alert').waitFor();
      assert.equal(await value.inputValue(), '유지할 초안');
      const commit = 'c2649fea077fc2f4ab941ea29583c3bf65b337fe';
      await picker.setInputFiles({ name: 'build_manifest.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify({ files: {
        'main.exe': { git_commit: commit, git_dirty: true, sha256: 'b'.repeat(64), sources_sha256: 'd'.repeat(64) },
      } })) });
      await editor.getByRole('button', { name: '확인한 코드 버전 적용' }).waitFor();
      assert.equal(await value.inputValue(), '유지할 초안');
      await editor.getByRole('button', { name: '확인한 코드 버전 적용' }).click();
      const expected = await value.inputValue();
      assert.ok(expected.includes(commit) && expected.includes('수정 있음') && expected.includes('b'.repeat(64)));
      await editor.getByRole('button', { name: '등록', exact: true }).click();
      await editor.waitFor({ state: 'hidden' });
      assert.equal(saved.values['2'], expected);
      await page.getByRole('tab', { name: '버전 정보', exact: true }).click();
      assert.equal(await page.getByRole('region', { name: '코드 버전', exact: true }).locator('.font-mono').textContent(), expected);
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));
      await page.screenshot({ path: join(artifacts, `${width}-saved-version.png`) });
      await page.getByRole('button', { name: '기록 수정' }).click();
      assert.equal(await page.locator('#field-2').inputValue(), expected);
      assert.deepEqual(errors, []);
      results.push({ width, recorded_commit: commit, dirty_state_preserved: true, saved_and_restored: true, passed: true });
      await context.close();
    }
    writeFileSync(join(artifacts, 'results.json'), JSON.stringify(results, null, 2));
    console.log(JSON.stringify({ artifacts, results }));
  } finally {
    await browser?.close();
    await new Promise(resolve => server.close(resolve));
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
