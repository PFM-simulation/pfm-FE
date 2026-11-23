/* Local UI with synthetic API/PDF fixtures; no real accounts or API writes. */
import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
const { chromium } = await import(process.env.PFM_BROWSER_DRIVER || 'playwright');
const base = process.argv[2] || 'http://127.0.0.1:3116';
const artifacts = process.argv[3] || '/tmp/pfm-shared-board-browser';
await mkdir(artifacts, { recursive: true });
const board = { folderId: 'proposals-id', name: 'Proposals', parentFolderId: null, meetingDate: null, isSharedBoard: true, createdAt: '2026-11-23T00:00:00Z' };
const regular = { ...board, folderId: 'weekly-id', name: 'Weekly', isSharedBoard: false };
const file = { fileId: 'shared-pdf', folderId: board.folderId, fileName: '공유 자료.pdf', contentType: 'application/pdf',
  sizeBytes: 512, uploaderAccountId: null, meetingDate: null, createdAt: board.createdAt,
  previewAvailable: true, previewPath: '/unused', downloadPath: '/unused' };
const user = { userId: 'test-user', loginId: 'fixture', name: 'Fixture user', role: 'admin', status: 'active', emailVerified: true, email: null, emailVerifiedAt: board.createdAt };
const payload = Buffer.from(JSON.stringify({ sub: user.userId, exp: Math.floor(Date.now() / 1000) + 3600 })).toString('base64url');
const token = `eyJhbGciOiJIUzI1NiJ9.${payload}.fixture-only`;
function pdf() {
  const content = 'BT /F1 24 Tf 40 140 Td (Shared board PDF) Tj ET';
  const objects = ['<< /Type /Catalog /Pages 2 0 R >>', '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 400 240] /Resources << /Font << /F1 5 0 R >> >> /Contents 4 0 R >>',
    `<< /Length ${content.length} >>\nstream\n${content}\nendstream`, '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>'];
  let text = '%PDF-1.4\n';
  const offsets = [0];
  objects.forEach((object, i) => { offsets.push(text.length); text += `${i + 1} 0 obj\n${object}\nendobj\n`; });
  const xref = text.length;
  text += `xref\n0 ${offsets.length}\n0000000000 65535 f \n`;
  text += offsets.slice(1).map(offset => `${String(offset).padStart(10, '0')} 00000 n \n`).join('');
  return Buffer.from(text + `trailer\n<< /Size ${offsets.length} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF`);
}
const browser = await chromium.launch({ headless: true, executablePath: process.env.PFM_BROWSER_EXECUTABLE || undefined });
const results = [];
try {
  for (const width of [1440, 390]) {
    const context = await browser.newContext({ viewport: { width, height: 900 }, isMobile: width === 390, hasTouch: width === 390 });
    const errors = []; const selectedIds = [];
    context.on('page', p => p.on('pageerror', error => errors.push(error.message)));
    await context.route('**/api/v1/**', async route => {
      assert.equal(route.request().method(), 'GET', 'Browser fixture may only read');
      const url = new URL(route.request().url()); const json = body => route.fulfill({ json: body });
      if (url.pathname.endsWith('/auth/me')) return json(user);
      if (url.pathname.endsWith('/lab-meetings/folders')) return json({ items: [board, regular], page: 1, size: 100, total: 2 });
      if (url.pathname.endsWith('/lab-meetings/files')) {
        const id = url.searchParams.get('folder_id'); selectedIds.push(id);
        return json({ items: id === board.folderId ? [file] : [], page: 1, size: 100, total: id === board.folderId ? 1 : 0 });
      }
      if (url.pathname.endsWith('/files/shared-pdf/preview')) return route.fulfill({ contentType: 'application/pdf', body: pdf() });
      if (url.pathname.endsWith('/files/shared-pdf')) return json(file);
      return json({ items: [], total: 0 });
    });
    const page = await context.newPage(); page.setDefaultTimeout(30000);
    await page.addInitScript(value => { sessionStorage.setItem('access_token', value); localStorage.setItem('app-language', 'en'); }, token);
    await page.goto(base + '/lab-meeting', { timeout: 90000 });
    const entry = page.getByRole('button', { name: 'Shared board', exact: true });
    await entry.waitFor(); await entry.click({ trial: true });
    const layout = await entry.evaluate(element => {
      const card = element.getBoundingClientRect(); const panel = element.nextElementSibling.getBoundingClientRect();
      const title = document.querySelector('h1').getBoundingClientRect();
      return { cardX: card.x, cardY: card.y, cardBottom: card.bottom, cardWidth: card.width,
        panelX: panel.x, panelY: panel.y, panelWidth: panel.width, titleBottom: title.bottom,
        documentWidth: document.documentElement.scrollWidth, viewportWidth: innerWidth };
    });
    assert.ok(layout.titleBottom <= layout.cardY && layout.cardBottom <= layout.panelY);
    assert.ok(Math.abs(layout.cardWidth - layout.panelWidth) <= 1 && Math.abs(layout.cardX - layout.panelX) <= 1);
    assert.ok(layout.documentWidth <= layout.viewportWidth);
    assert.equal(await page.getByRole('button', { name: 'Proposals', exact: true }).count(), 0);
    await page.screenshot({ path: path.join(artifacts, `${width}-overview.png`), fullPage: true });
    await entry.click(); await page.getByText(file.fileName, { exact: true }).waitFor();
    assert.equal(selectedIds.at(-1), board.folderId);
    assert.equal(await page.getByRole('heading', { name: 'Shared board', exact: true }).count(), 1);
    assert.equal(await page.getByRole('button', { name: 'Delete folder', exact: true }).count(), 0);
    await page.screenshot({ path: path.join(artifacts, `${width}-files.png`), fullPage: true });
    const popupPromise = context.waitForEvent('page');
    await page.locator('button').filter({ has: page.locator('svg.lucide-external-link') }).click();
    const popup = await popupPromise; await popup.setViewportSize({ width, height: 900 });
    try { await popup.locator('canvas').waitFor({ state: 'visible', timeout: 20000 }); } catch (error) {
      await popup.screenshot({ path: path.join(artifacts, `${width}-preview-error.png`) });
      await writeFile(path.join(artifacts, `${width}-preview-error.json`), JSON.stringify({ text: await popup.locator('body').innerText(), errors }, null, 2));
      throw error;
    }
    await popup.screenshot({ path: path.join(artifacts, `${width}-preview.png`) });
    await popup.close();
    await page.getByRole('button', { name: 'Lab Meeting folders', exact: true }).first().click();
    await page.getByRole('button', { name: 'Weekly', exact: true }).first().click();
    await page.waitForFunction(() => !document.querySelector('main')?.textContent?.includes('공유 자료.pdf'));
    assert.deepEqual(errors, []);
    results.push({ width, fullWidthBetweenTitleAndFolders: true, boardFolderId: selectedIds[0], pdfPreviewRendered: true,
      rootDeleteHidden: true, regularFolderNavigationPreserved: true, horizontalOverflow: false });
    await context.close();
  }
  await writeFile(path.join(artifacts, 'report.json'), JSON.stringify(results, null, 2));
  console.log(JSON.stringify({ artifacts, results }, null, 2));
} finally { await browser.close(); }
