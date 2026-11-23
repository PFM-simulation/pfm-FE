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
const file = { fileId: 'shared-pdf', folderId: board.folderId, fileName: '2026-11-16 랩미팅 발표자료 (긴 파일명과 반응형 화면 축소 확대 확인).pdf', contentType: 'application/pdf',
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
const report = [];
try {
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const errors = [];
  context.on('page', p => p.on('pageerror', error => errors.push(error.message)));
  await context.route('**/api/v1/**', async route => {
    assert.equal(route.request().method(), 'GET');
    const url = new URL(route.request().url()); const json = body => route.fulfill({ json: body });
    if (url.pathname.endsWith('/auth/me')) return json(user);
    if (url.pathname.endsWith('/lab-meetings/folders')) return json({ items: [board, regular], page: 1, size: 100, total: 2 });
    if (url.pathname.endsWith('/lab-meetings/files')) return json({ items: [file, { ...file, fileId: 'log', fileName: 'output.log', contentType: 'application/octet-stream', previewAvailable: false }], page: 1, size: 100, total: 2 });
    return json(file);
  });
  const page = await context.newPage(); page.setDefaultTimeout(30000);
  await page.addInitScript(value => { sessionStorage.setItem('access_token', value); localStorage.setItem('app-language', 'ko'); }, token);
  await page.goto(base + '/lab-meeting', { timeout: 90000 });
  await page.getByRole('button', { name: '공유 게시판', exact: true }).click();
  await page.getByText(file.fileName, { exact: true }).waitFor();
  for (const width of [1440, 1280, 1024, 820, 768, 760, 640, 390, 320, 1024]) {
    await page.setViewportSize({ width, height: 900 });
    await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
    const geometry = await page.locator('main li').evaluateAll(rows => rows.map(row => {
      const name = row.querySelector('p[title]'); const info = name.parentElement; const actions = row.lastElementChild;
      const rect = element => { const b = element.getBoundingClientRect(); return { x: b.x, y: b.y, right: b.right, bottom: b.bottom, width: b.width, height: b.height }; };
      return { row: rect(row), name: rect(name), metadata: rect(info.lastElementChild), info: rect(info), actions: rect(actions), buttons: [...actions.querySelectorAll('button')].map(rect) };
    }));
    assert.equal(geometry.length, 2);
    for (const g of geometry) {
      assert.ok(g.name.width >= 150, `filename too narrow at ${width}: ${g.name.width}`);
      assert.ok(g.metadata.height <= 65, `metadata wraps vertically at ${width}`);
      assert.ok(g.info.right <= g.actions.x + 1 || g.info.bottom <= g.actions.y + 1, `actions overlap filename at ${width}`);
      for (const button of g.buttons) assert.ok(button.x >= g.row.x - 1 && button.right <= g.row.right + 1, `button outside row at ${width}`);
    }
    assert.ok(geometry[0].row.bottom <= geometry[1].row.y + 1, `file rows overlap at ${width}`);
    assert.equal(await page.locator('main aside').isVisible(), width >= 1024);
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `horizontal overflow at ${width}`);
    await page.locator('button').filter({ has: page.locator('svg.lucide-external-link') }).click({ trial: true });
    if ([1440, 1024, 768, 390, 320].includes(width)) await page.screenshot({ path: path.join(artifacts, `${width}-file-rows.png`), fullPage: true });
    report.push({ width, filenameWidth: geometry[0].name.width, metadataHeight: geometry[0].metadata.height, buttonsContained: true, rowsDoNotOverlap: true, horizontalOverflow: false });
  }
  assert.deepEqual(errors, []);
  await writeFile(path.join(artifacts, 'file-row-report.json'), JSON.stringify(report, null, 2));
  console.log(JSON.stringify({ artifacts, report }, null, 2));
  await context.close();
} finally { await browser.close(); }
