/* Same esbuild/Playwright/Tailwind harness as responsive-workbench; production UI and CMS adapter. */
const { build } = require('esbuild');
const { chromium } = require('playwright');
const { createServer } = require('node:http');
const { readFileSync, mkdirSync, writeFileSync } = require('node:fs');
const postcss = require('postcss');
const tailwindcss = require('tailwindcss');
const assert = require('node:assert/strict');

(async () => {
  const surface = await build({ bundle: true, write: false, platform: 'browser', jsx: 'automatic', outdir: '/virtual',
    entryPoints: ['tests/fixtures/HomeResearchSurface.tsx'], loader: { '.module.css': 'local-css' },
    define: { 'process.env.NODE_ENV': '"production"', 'process.env': '{}' },
    plugins: [{ name: 'local-navigation', setup(builder) {
      builder.onResolve({ filter: /^next\/navigation$/ }, () => ({ path: 'navigation', namespace: 'fixture' }));
      builder.onLoad({ filter: /.*/, namespace: 'fixture' }, () => ({ contents: 'export const usePathname = () => "/";' }));
    } }],
  });
  const utility = await postcss([tailwindcss({ config: './tailwind.config.ts', content: ['./components/**/*.{ts,tsx}'] })])
    .process(readFileSync('app/globals.css', 'utf8').replace(/^@import.*$/gm, '').replace(/@font-face\s*\{[^}]*\}/g, ''), { from: undefined });
  const css = utility.css + surface.outputFiles.find(file => file.path.endsWith('.css')).text;
  const js = surface.outputFiles.find(file => file.path.endsWith('.js')).text;
  const thumbnail = `<svg xmlns="http://www.w3.org/2000/svg" width="170" height="230"><rect width="170" height="230" fill="white"/><rect x="14" y="14" width="142" height="8" fill="#244f87"/><text x="14" y="39" font-size="10" fill="#203551">RESEARCH ARTICLE</text><text x="14" y="53" font-size="6">Computational materials science</text>${Array.from({ length: 9 }, (_, index) => `<rect x="14" y="${65 + index * 5}" width="${index % 2 ? 130 : 142}" height="2" fill="#a2aab5"/>`).join('')}<rect x="14" y="116" width="142" height="56" fill="#eef3fa"/><path d="M20 165 Q50 110 75 150 T150 128" fill="none" stroke="#3d709e" stroke-width="3"/>${Array.from({ length: 6 }, (_, index) => `<rect x="14" y="${185 + index * 5}" width="142" height="2" fill="#a2aab5"/>`).join('')}</svg>`;
  let mode = 'normal';
  const requests = [];
  const papers = [1, 2, 3].map(id => ({ resource: 'popups', id, createdAt: `2026-09-${10 + id}T00:00:00+09:00`, updatedAt: `revision-${id}`,
    data: { title: id === 3 ? 'Multiscale phase-field modeling of ferroelectric domain evolution in hafnium zirconium oxide thin films under coupled electrochemical and mechanical loading' : `Research paper ${id}`,
      image_asset_id: id, link_url: `https://example.org/paper-${id}`, is_active: true } }));
  const server = createServer((request, response) => {
    const url = new URL(request.url, 'http://localhost');
    if (url.pathname === '/app.js') { response.setHeader('Content-Type', 'text/javascript'); response.end(js); }
    else if (['/research/qwen4-local-subagent/index.html', '/research/qwen4-local-subagent/first-screen.png'].includes(url.pathname)) {
      response.setHeader('Content-Type', url.pathname.endsWith('.png') ? 'image/png' : 'text/html; charset=utf-8');
      response.end(readFileSync(`public${url.pathname}`));
    }
    else if (/\/assets\/\d+\/content/.test(url.pathname)) { response.setHeader('Content-Type', 'image/svg+xml'); response.end(thumbnail); }
    else if (url.pathname === '/api/v1/cms/popups' || url.pathname === '/api/v1/cms/publications') {
      requests.push(url.pathname + url.search);
      if ((mode === 'popup-error' && url.pathname.endsWith('/popups')) || (mode === 'metadata-error' && url.pathname.endsWith('/publications'))) {
        response.writeHead(500, { 'Content-Type': 'application/json' });
        response.end(JSON.stringify({ error: { code: 'INTERNAL_SERVER_ERROR', message: 'Fixture failure' } })); return;
      }
      let items = mode === 'empty' ? [] : papers;
      if (url.pathname.endsWith('/publications')) {
        items = mode === 'metadata-error' ? [] : papers.map(paper => ({ ...paper, resource: 'publications', data: {
          title: paper.data.title, doi_link: paper.data.link_url, journal: 'Acta Materialia', year: 2026,
          abstract: '<p>A computational study of coupled microstructure evolution, connecting phase-field simulations with materials design across multiple length scales.</p>',
        } }));
      } else if (mode === 'single') items = [papers[2]];
      else if (mode === 'new') items = [...papers, { ...papers[0], id: 4, createdAt: '2026-09-14', data: { ...papers[0].data, title: 'Newly registered paper' } }];
      else if (mode === 'revised') items = papers.map(paper => paper.id === 3 ? { ...paper, updatedAt: 'revision-new' } : paper);
      response.setHeader('Content-Type', 'application/json');
      response.end(JSON.stringify({ items, page: Number(url.searchParams.get('page') || 1), size: Number(url.searchParams.get('size') || 100), total: items.length }));
    } else response.end(`<html lang="ko"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover"><style>${css}</style><div id="root"></div><script src="/app.js"></script></html>`);
  });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const browser = await chromium.launch({ headless: true, executablePath: process.env.CHROMIUM_PATH || undefined });
  const artifacts = 'test-results/home-research'; mkdirSync(artifacts, { recursive: true });
  const results = [];
  const base = `http://127.0.0.1:${server.address().port}`;
  async function fit(page) {
    const box = await page.getByRole('dialog').boundingBox();
    const { width, height } = page.viewportSize();
    assert.ok(box.x >= 0 && box.y >= 0 && box.x + box.width <= width + 1 && box.y + box.height <= height + 1, JSON.stringify(box));
    assert.equal(await page.getByRole('dialog').evaluate(element => element.scrollWidth > element.clientWidth), false);
    return box;
  }
  async function dragDetails(page, x, y) {
    const box = await page.getByRole('dialog').locator('[data-research-drag-area]').boundingBox();
    await page.mouse.move(box.x + 90, box.y + 20); await page.mouse.down();
    await page.mouse.move(x, y, { steps: 6 }); await page.mouse.up();
  }
  const reportTitle = '로컬 Qwen4 서브에이전트 시험';
  const waitForCarousel = page => page.getByRole('dialog').getByText('1 / 4', { exact: true }).waitFor();
  try {
    for (const [width, height] of [[1920,1080], [1440,900], [1366,768], [1280,720], [1024,600], [320,568], [360,640], [390,844], [430,932], [768,1024], [844,390]]) {
      const context = await browser.newContext({ viewport: { width, height }, hasTouch: width < 1024 });
      const page = await context.newPage(); page.setDefaultTimeout(10000);
      const errors = []; page.on('pageerror', error => errors.push(error.message));
      await page.route('https://example.org/**', route => route.fulfill({ body: '<h1>Paper destination</h1>', contentType: 'text/html' }));
      mode = 'normal';
      await page.goto(base); await waitForCarousel(page);
      const dialog = page.getByRole('dialog');
      assert.equal(await dialog.count(), 1);
      assert.equal(await dialog.getAttribute('data-research-layout'), width >= 1024 ? 'desktop' : 'mobile');
      assert.equal(await dialog.locator('header, h2, [data-research-drag-handle]').count(), 0, 'no header or separate drag handle');
      assert.equal(await dialog.locator('h3').innerText(), reportTitle);
      await page.waitForFunction(() => document.querySelector('[role="dialog"] img')?.naturalWidth === 1440);
      const initial = await fit(page);
      const thumbnail = await dialog.locator('img').boundingBox();
      const title = await dialog.locator('h3').boundingBox();
      const hide = page.getByRole('button', { name: '일주일 동안 보지 않기', exact: true });
      const hideBox = await hide.boundingBox();
      assert.ok(thumbnail.y + thumbnail.height <= title.y, 'image above text, including landscape');
      assert.ok(thumbnail.width >= initial.width - 3, 'image uses the full card width');
      assert.ok(thumbnail.height >= 48, 'image remains visible in compact card');
      assert.ok(Math.abs(thumbnail.y - initial.y - 1) < 1, 'image begins at the modal top');
      assert.equal(await dialog.locator('img').evaluate(image => getComputedStyle(image).objectPosition), '50% 0%');
      const closeBox = await dialog.getByRole('button', { name: '논문 팝업 닫기', exact: true }).boundingBox();
      assert.ok(Math.abs(closeBox.y - initial.y - 9) < 1, 'close button anchored to modal top');
      assert.ok(Math.abs(initial.x + initial.width - closeBox.x - closeBox.width - 9) < 1, 'close button anchored to modal right');
      assert.ok(hideBox.x + hideBox.width >= initial.x + initial.width - 20, 'week action at right edge');
      assert.ok(hideBox.y + hideBox.height >= initial.y + initial.height - 20, 'week action at bottom');
      for (const control of await dialog.locator('button').all()) assert.ok((await control.boundingBox()).height >= 44);
      if (width >= 1024) {
        assert.equal(initial.width, 392); assert.ok(Math.abs(initial.height - Math.min(680, height - 104) * 0.7) < 1);
      } else {
        assert.ok(Math.abs(initial.x - 12) < 1 && Math.abs(initial.width - Math.min(360, width - 24) * 0.7) < 1);
        assert.equal(initial.y, 72, 'mobile starts below the site header');
        assert.ok(Math.abs(initial.height - Math.min(620, height - 96) * 0.7) < 1);
        assert.equal(await dialog.locator('[data-research-drag-area]').count(), 0);
      }
      await page.screenshot({ path: `${artifacts}/${width}-${height}-ko.png` });
      const reportLink = dialog.getByRole('link');
      assert.equal(await reportLink.getAttribute('href'), '/research/qwen4-local-subagent/index.html');
      const popupPromise = page.waitForEvent('popup'); await reportLink.click(); const tab = await popupPromise;
      await tab.waitForLoadState('domcontentloaded');
      assert.ok((await tab.title()).includes('로컬 Qwen4 서브에이전트 시험'));
      await tab.close();
      await page.getByRole('button', { name: '다음 논문', exact: true }).click();
      await page.getByText('Acta Materialia · 2026').waitFor({ state: 'attached' });
      assert.ok((await dialog.locator('h3').innerText()).startsWith('Multiscale'));
      const paperImage = await dialog.locator('img').boundingBox();
      const paperTitle = await dialog.locator('h3').boundingBox();
      assert.ok(paperImage.y + paperImage.height <= paperTitle.y);
      assert.equal(await dialog.getByRole('link').getAttribute('href'), 'https://example.org/paper-3');
      await page.screenshot({ path: `${artifacts}/${width}-${height}-publication.png` });
      await page.getByRole('button', { name: '다음 논문', exact: true }).click();
      assert.equal(await dialog.locator('h3').innerText(), 'Research paper 2');
      await page.getByRole('button', { name: '이전 논문', exact: true }).click();
      await page.getByRole('button', { name: '이전 논문', exact: true }).click();
      assert.equal(await dialog.locator('h3').innerText(), reportTitle);
      await page.keyboard.press('Tab'); await reportLink.focus(); assert.ok(await reportLink.evaluate(element => element.matches(':focus-visible')));
      if (width >= 1024) {
        await dragDetails(page, width + 200, height + 200);
        const moved = await fit(page); assert.ok(moved.x > initial.x);
        await page.reload(); await waitForCarousel(page);
        assert.ok(Math.abs((await fit(page)).x - moved.x) < 1, 'position restored');
        await page.setViewportSize({ width: 1024, height: 600 }); await page.waitForTimeout(100); await fit(page);
        await dragDetails(page, -200, -200); assert.ok((await fit(page)).x >= 12);
        await page.setViewportSize({ width, height });
      }
      // Non-modal card: the background language control and scrolling remain usable.
      await page.getByRole('button', { name: '한국어 / English' }).click();
      await page.getByRole('button', { name: 'Hide for 7 days', exact: true }).waitFor();
      await fit(page); await page.screenshot({ path: `${artifacts}/${width}-${height}-en.png` });
      await page.evaluate(() => window.scrollTo(0, 100)); assert.ok(await page.evaluate(() => scrollY > 0));
      await page.getByRole('button', { name: 'Hide for 7 days', exact: true }).click();
      await dialog.waitFor({ state: 'detached' });
      const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('pfm-home-publication-popup-dismissals-v3')));
      assert.equal(saved.entries.length, 4);
      assert.ok(saved.entries.some(entry => entry.id === 'local-research:qwen4-subagent-20261220'));
      await page.reload(); await page.waitForTimeout(300); assert.equal(await dialog.count(), 0);
      mode = 'new'; await page.reload(); await dialog.waitFor(); assert.equal(await dialog.locator('h3').innerText(), 'Newly registered paper');
      mode = 'revised'; await page.reload(); await dialog.waitFor(); assert.ok((await dialog.locator('h3').innerText()).startsWith('Multiscale'));
      await dialog.getByRole('button', { name: /Close publication popup|논문 팝업 닫기/ }).click(); await dialog.waitFor({ state: 'detached' });
      await page.reload(); await dialog.waitFor();
      await dialog.getByRole('button', { name: /Close publication popup|논문 팝업 닫기/ }).focus();
      await page.keyboard.press('Escape'); await dialog.waitFor({ state: 'detached' });
      assert.deepEqual(errors, []); results.push({ width, height, passed: true }); console.log('PASS', width, height);
      await context.close();
    }
    const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
    const dialog = page.getByRole('dialog');
    for (const fallback of ['empty', 'popup-error']) {
      mode = fallback; await page.goto(base); await dialog.waitFor();
      assert.equal(await dialog.locator('h3').innerText(), reportTitle);
      assert.equal(await page.getByRole('button', { name: '다음 논문' }).count(), 0);
      await page.getByRole('button', { name: '일주일 동안 보지 않기', exact: true }).waitFor();
    }
    mode = 'metadata-error'; await page.reload(); await waitForCarousel(page);
    await page.getByRole('button', { name: '다음 논문', exact: true }).click();
    assert.equal(await page.getByText('Acta Materialia · 2026').count(), 0); await fit(page);
    await page.setViewportSize({ width: 1440, height: 900 }); await page.waitForTimeout(100); await fit(page);
    assert.equal(await dialog.getAttribute('data-research-layout'), 'desktop');
    await page.setViewportSize({ width: 390, height: 844 }); await page.waitForTimeout(100); await fit(page);
    assert.equal(await dialog.getAttribute('data-research-layout'), 'mobile');
    mode = 'normal';
    await page.evaluate(() => {
      const now = new Date(); const localDate = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
      localStorage.setItem('pfm-home-publication-popup-dismissals-v2', JSON.stringify({ version: 2, popupIds: [3], dismissedLocalDate: localDate }));
    });
    await page.reload(); await page.getByRole('dialog').getByText('1 / 3', { exact: true }).waitFor();
    assert.equal(await dialog.locator('h3').innerText(), reportTitle);
    await page.getByRole('button', { name: '다음 논문', exact: true }).click();
    assert.equal(await dialog.locator('h3').innerText(), 'Research paper 2');
    await page.evaluate(() => {
      localStorage.clear(); localStorage.setItem('pfm-home-publication-popup-dismissals-v3', JSON.stringify({ version: 3,
        entries: [...[1, 2, 3].map(id => ({ id, revision: `revision-${id}`, expiresAt: Date.now() + 2000 })),
          { id: 'local-research:qwen4-subagent-20261220', revision: '2026-12-22-v1', expiresAt: Date.now() + 2000 }] }));
    });
    await page.reload(); await page.waitForTimeout(300); assert.equal(await dialog.count(), 0);
    await dialog.waitFor({ timeout: 5000 }); assert.equal(await dialog.locator('h3').innerText(), reportTitle);
    await page.evaluate(() => {
      localStorage.clear(); Storage.prototype.setItem = () => { throw new Error('Storage blocked'); };
    });
    await page.getByRole('button', { name: '일주일 동안 보지 않기', exact: true }).click(); await dialog.waitFor({ state: 'detached' });
    await page.evaluate(() => window.dispatchEvent(new Event('focus'))); await page.waitForTimeout(100); assert.equal(await dialog.count(), 0);
    await page.close();
    results.push({ edgeCases: 'CMS empty/error with local report, metadata error, breakpoint transition, legacy, expiry, blocked storage', passed: true });
    assert.ok(requests.some(request => request.startsWith('/api/v1/cms/popups?') && request.includes('active=true')));
    writeFileSync(`${artifacts}/results.json`, JSON.stringify(results, null, 2));
  } finally { await browser.close(); server.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
