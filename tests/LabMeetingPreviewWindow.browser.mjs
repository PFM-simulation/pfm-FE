/* Local Next server + synthetic authenticated API/PDF fixtures; no real accounts or writes. */
import { chromium } from 'playwright';
import assert from 'node:assert/strict';
import { mkdtemp, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';

const base = process.argv[2] || 'http://127.0.0.1:3108';
const artifacts = await mkdtemp(path.join(os.tmpdir(), 'pfm-lab-preview-window-'));
const folder = { folderId: 'folder-1', name: 'Browser meeting', parentFolderId: null, meetingDate: null, createdAt: '2026-11-16T00:00:00Z' };
const file = { fileId: 'file-1', folderId: folder.folderId, fileName: 'meeting.hwpx', previewAvailable: true, meetingDate: null,
  uploaderAccountId: 'test-user', contentType: 'application/vnd.hancom.hwpx',
  sizeBytes: 1024, createdAt: folder.createdAt, previewPath: '/unused', downloadPath: '/unused' };
const user = { userId: 'test-user', loginId: 'fixture', name: 'Fixture user', role: 'user', status: 'active', emailVerified: true, email: null, emailVerifiedAt: folder.createdAt };
const payload = Buffer.from(JSON.stringify({ sub: 'test-user', exp: Math.floor(Date.now() / 1000) + 3600 })).toString('base64url');
const token = `eyJhbGciOiJIUzI1NiJ9.${payload}.fixture-only`;

function makePdf() {
  const stream = (color, label) => {
    const content = `${color} rg 0 0 960 540 re f 1 1 1 rg BT /F1 42 Tf 80 270 Td (${label}) Tj ET`;
    return `<< /Length ${content.length} >>\nstream\n${content}\nendstream`;
  };
  const objects = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R 5 0 R] /Count 2 >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 960 540] /Resources << /Font << /F1 7 0 R >> >> /Contents 4 0 R >>',
    stream('0.1 0.3 0.5', 'Lab Meeting - Slide 1'),
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 960 540] /Resources << /Font << /F1 7 0 R >> >> /Contents 6 0 R >>',
    stream('0.2 0.5 0.3', 'Lab Meeting - Slide 2'),
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
  ];
  let pdf = '%PDF-1.4\n';
  const offsets = [0];
  objects.forEach((object, index) => { offsets.push(pdf.length); pdf += `${index + 1} 0 obj\n${object}\nendobj\n`; });
  const xref = pdf.length;
  pdf += `xref\n0 ${offsets.length}\n0000000000 65535 f \n`;
  pdf += offsets.slice(1).map(offset => `${String(offset).padStart(10, '0')} 00000 n \n`).join('');
  pdf += `trailer\n<< /Size ${offsets.length} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF`;
  return Buffer.from(pdf);
}

const browser = await chromium.launch({ headless: true });
const report = [];
try {
  for (const width of [1440, 390]) {
    const context = await browser.newContext({ viewport: { width, height: 900 }, isMobile: width === 390, hasTouch: width === 390 });
    const errors = [];
    context.on('page', page => page.on('pageerror', error => errors.push(error.message)));
    let previewRequests = 0;
    await context.route('**/api/v1/**', async route => {
      assert.equal(route.request().method(), 'GET', 'Fixture must not perform writes');
      const pathname = new URL(route.request().url()).pathname;
      const json = body => route.fulfill({ json: body });
      if (pathname.endsWith('/auth/me')) {
        assert.equal(route.request().headers().authorization, `Bearer ${token}`);
        return json(user);
      }
      if (pathname.endsWith('/lab-meetings/folders')) return json({ items: [folder], page: 1, size: 100, total: 1 });
      if (pathname.endsWith('/lab-meetings/files')) return json({ items: [file], page: 1, size: 100, total: 1 });
      if (pathname.endsWith('/files/file-1')) return json(file);
      if (pathname.endsWith('/files/file-1/preview')) {
        assert.equal(route.request().headers().authorization, `Bearer ${token}`);
        previewRequests += 1;
        return route.fulfill({ contentType: 'application/pdf', headers: { 'Content-Disposition': 'attachment; filename="meeting.pdf"' }, body: makePdf() });
      }
      return json({ items: [], total: 0 });
    });
    const page = await context.newPage();
    // Only the source page is initialized; the popup must inherit its session through window creation.
    await page.addInitScript(value => sessionStorage.setItem('access_token', value), token);
    page.setDefaultTimeout(20000);
    await page.goto(`${base}/lab-meeting`, { timeout: 60000 });
    await page.getByRole('button', { name: 'Browser meeting', exact: true }).first().click();
    await page.getByText('meeting.hwpx', { exact: true }).waitFor();
    const popupPromise = context.waitForEvent('page');
    await page.locator('button').filter({ has: page.locator('svg.lucide-external-link') }).click();
    const popup = await popupPromise;
    await popup.waitForURL('**/lab-meeting/preview/file-1', { timeout: 60000 });
    await popup.setViewportSize({ width, height: 900 });
    await popup.locator('canvas').waitFor({ state: 'visible', timeout: 60000 });
    assert.equal(await popup.evaluate(() => window.opener === null), true);
    assert.equal(await popup.evaluate(value => sessionStorage.getItem('access_token') === value, token), true);
    assert.equal(await popup.getByRole('dialog').count(), 0);
    assert.equal(await popup.locator('footer').count(), 0);
    const firstPage = await popup.locator('canvas').evaluate(canvas => canvas.toDataURL());
    if (width === 390) {
      const stage = popup.getByTestId('lab-meeting-slide-stage');
      await stage.evaluate(element => {
        const start = new Touch({ identifier: 1, target: element, clientX: 300, clientY: 400 });
        const end = new Touch({ identifier: 1, target: element, clientX: 100, clientY: 400 });
        element.dispatchEvent(new TouchEvent('touchstart', { bubbles: true, touches: [start] }));
        element.dispatchEvent(new TouchEvent('touchend', { bubbles: true, touches: [], changedTouches: [end] }));
      });
    } else await popup.keyboard.press('ArrowRight');
    await popup.waitForFunction(previous => document.querySelector('canvas')?.toDataURL() !== previous, firstPage);
    await popup.screenshot({ path: path.join(artifacts, `${width}-preview.png`) });
    await popup.reload();
    await popup.locator('canvas').waitFor({ state: 'visible' });
    assert.ok(previewRequests >= 2);
    assert.equal(await page.getByText('meeting.hwpx', { exact: true }).isVisible(), true);
    // Presentation remains valid after the explorer navigates elsewhere.
    await page.goto(`${base}/lab-meeting`);
    assert.equal(await popup.locator('canvas').count(), 1);
    const closed = popup.waitForEvent('close');
    await popup.locator('[data-lab-preview-header]').getByRole('button').last().click({ force: true });
    await closed;
    assert.equal(page.isClosed(), false);
    assert.deepEqual(errors, []);
    report.push({ width, popupSession: true, independentPreview: true, pageNavigation: true, reload: true, close: true });
    await context.close();
  }
  const anonymous = await browser.newContext();
  const page = await anonymous.newPage();
  await page.goto(`${base}/lab-meeting/preview/file-1`);
  await page.waitForURL('**/pfm_chat/login?next=**');
  assert.equal(new URL(page.url()).searchParams.get('next'), '/lab-meeting/preview/file-1');
  report.push({ anonymousRedirect: true });
  await anonymous.close();
  await writeFile(path.join(artifacts, 'report.json'), JSON.stringify(report, null, 2));
  console.log(JSON.stringify({ artifacts, report }, null, 2));
} finally {
  await browser.close();
}
