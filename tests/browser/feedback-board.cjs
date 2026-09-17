/* Actual board components + adapters, isolated in-memory API; no remote writes. */
const { build } = require('esbuild');
const { chromium } = require('playwright');
const { createServer } = require('node:http');
const { readFileSync, mkdtempSync } = require('node:fs');
const { join } = require('node:path');
const { tmpdir } = require('node:os');
const assert = require('node:assert/strict');
const postcss = require('postcss');
const tailwindcss = require('tailwindcss');

(async () => {
  const artifacts = mkdtempSync(join(tmpdir(), 'pfm-feedback-board-'));
  console.log('Screenshots:', artifacts);
  const built = await build({ entryPoints: ['tests/fixtures/FeedbackBoardSurface.tsx'], bundle: true, write: false, format: 'iife', jsx: 'automatic', define: { 'process.env': '{}', 'process.env.NODE_ENV': '"development"', 'process.env.NEXT_PUBLIC_PFM_API_URL': '"/api/v1"', 'process.env.NEXT_PUBLIC_PFM_API_BASE_URL': '"/api/v1"' }, plugins: [{ name: 'navigation', setup(builder) {
    builder.onResolve({ filter: /^next\/navigation$/ }, () => ({ path: 'navigation', namespace: 'fixture' }));
    builder.onLoad({ filter: /.*/, namespace: 'fixture' }, () => ({ contents: 'export const usePathname = () => location.pathname; export const useRouter = () => ({push(){},replace(){}});' }));
  } }] });
  const css = (await postcss([tailwindcss({ config: './tailwind.config.ts', content: ['./components/**/*.{ts,tsx}'] })]).process(readFileSync('app/globals.css', 'utf8').replace(/^@import.*$/gm, '').replace(/@font-face\s*\{[^}]*\}/g, ''), { from: undefined })).css;
  const server = createServer((request, response) => {
    if (request.url === '/app.js') { response.setHeader('Content-Type', 'text/javascript'); response.end(built.outputFiles[0].text); }
    else response.end(`<html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><style>${css}</style><div id="root"></div><script src="/app.js"></script></html>`);
  });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const browser = await chromium.launch({ headless: true });
  const errors = [];
  try {
    for (const width of [320, 390, 768, 1440, 1920]) {
      const context = await browser.newContext({ viewport: { width, height: width < 768 ? 844 : 1080 } });
      const page = await context.newPage();
      page.setDefaultTimeout(15000);
      page.on('pageerror', error => { errors.push(error.message); console.error('Browser:', error.message); });
      page.on('dialog', dialog => dialog.accept());
      const stamp = '2026-09-18T00:00:00Z';
      const field = (columnId, name, dataType, displayOrder) => ({ columnId, name, dataType, displayOrder, description: null, isRequired: dataType === 'text', createdAt: stamp, updatedAt: stamp });
      const boards = [{ formId: 'board', name: '실험 결과와 서비스 버그 리포트', description: '연구 결과 사진 및 재현 절차를 자유롭게 공유합니다.', allowedRoles: ['ADMIN','KMU_CMSL'], createdBy: 'researcher-one', updatedBy: 'researcher-one', columns: [field('title','제목','text',0), field('description','설명','text',1), field('photo','실험 사진','file',2)], createdAt: stamp, updatedAt: stamp }];
      let rows = [{ rowId: 'post-other', formId: 'board', authorUserId: 'researcher-two', values: { title: '다른 연구자의 실험 결과', description: '관찰된 결과를 논의합니다.', photo: '[]' }, createdAt: stamp, updatedAt: stamp }];
      let comments = [{ commentId: 'comment-other', formId: 'board', authorUserId: 'researcher-two', content: '다른 연구자의 공용 댓글', attachmentIds: [], createdAt: stamp, updatedAt: stamp }];
      const files = new Map(); let nextId = 1; const requests = [];
      const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVQIHWP4z8DwHwAFgAI/ScLbtAAAAABJRU5ErkJggg==', 'base64');
      await page.route('**/api/v1/**', async route => {
        const request = route.request(), url = new URL(request.url()), method = request.method();
        const path = url.pathname.replace('/api/v1/feedback-forms', '');
        requests.push({ method, path });
        const json = value => route.fulfill({ json: value });
        const list = items => { const pageNumber = Number(url.searchParams.get('page') || 1), size = Number(url.searchParams.get('size') || 20); return json({ items: items.slice((pageNumber-1)*size, pageNumber*size), page: pageNumber, size, total: items.length }); };
        if (!path) {
          if (method === 'GET') return list(boards);
          const body = request.postDataJSON(); assert.ok(!body.allowedRoles.includes('USER'));
          const board = { ...boards[0], ...body, formId: `new-${nextId++}`, columns: [] }; boards.push(board); return json(board);
        }
        const parts = path.split('/').filter(Boolean), board = boards.find(item => item.formId === parts[0]);
        if (!board) return route.fulfill({ status: 404, json: { error: { code: 'NOT_FOUND', message: '권한이 없거나 없는 게시판입니다.' } } });
        const body = method === 'POST' || method === 'PATCH' ? (parts[1] !== 'files' ? request.postDataJSON() : null) : null;
        if (parts.length === 1) { if (method === 'PATCH') Object.assign(board, body); return json(board); }
        if (parts[1] === 'columns') {
          if (method === 'POST') board.columns.push({ ...field(`column-${nextId++}`, '', 'text', 0), ...body });
          return json(board);
        }
        if (parts[1] === 'rows') {
          if (method === 'GET') { assert.ok(!url.searchParams.has('jobId')); return list(rows.filter(row => row.formId === board.formId)); }
          if (method === 'POST') { assert.deepEqual(Object.keys(body), ['values']); const row = { rowId: `post-${nextId++}`, formId: board.formId, authorUserId: 'researcher-one', ...body, createdAt: stamp, updatedAt: stamp }; rows.unshift(row); return json(row); }
          if (method === 'PATCH') { const row = rows.find(item => item.rowId === parts[2]); Object.assign(row, body); return json(row); }
          rows = rows.filter(row => row.rowId !== parts[2]); return json({ deleted: true });
        }
        if (parts[1] === 'comments') {
          if (method === 'GET') return list(comments.filter(comment => comment.formId === board.formId));
          if (method === 'POST') { assert.ok(!('rowId' in body)); const comment = { commentId: `comment-${nextId++}`, formId: board.formId, authorUserId: 'researcher-one', ...body, createdAt: stamp, updatedAt: stamp }; comments.push(comment); return json(comment); }
          if (method === 'PATCH') { const comment = comments.find(item => item.commentId === parts[2]); Object.assign(comment, body); return json(comment); }
          comments = comments.filter(comment => comment.commentId !== parts[2]); return json({ deleted: true });
        }
        if (parts[1] === 'files') {
          if (method === 'POST') { const id = `00000000-0000-4000-8000-${String(nextId++).padStart(12,'0')}`; const file = { attachmentId: id, formId: board.formId, uploaderUserId: 'researcher-one', fileName: '연구결과.png', contentType: 'image/png', sizeBytes: png.length, createdAt: stamp, contentPath: `/api/v1/feedback-forms/${board.formId}/files/${id}/content` }; files.set(id, file); return json(file); }
          if (method === 'DELETE') { files.delete(parts[2]); return json({ deleted: true }); }
          if (parts[3] === 'content') return route.fulfill({ body: png, contentType: 'image/png' });
          return json(files.get(parts[2]));
        }
        throw new Error(`Unexpected API ${method} ${path}`);
      });
      const base = `http://127.0.0.1:${server.address().port}`;
      await page.goto(base);
      await page.getByRole('button', { name: /실험 결과와 서비스 버그 리포트/ }).first().click();
      await page.getByText('다른 연구자의 공용 댓글').waitFor();
      assert.equal(await page.getByRole('button', { name: '댓글 수정', exact: true }).count(), 0, 'no editing others comments');
      await page.getByRole('button', { name: '글쓰기', exact: true }).click();
      let dialog = page.getByRole('dialog', { name: '새 게시글', exact: true });
      await dialog.getByLabel('제목', { exact: false }).fill('한글 실험 결과 ' + '아주 긴 제목 '.repeat(18));
      await dialog.getByLabel('설명', { exact: false }).fill('관찰 내용\n공백과 한글을 보존합니다.');
      await dialog.getByLabel('실험 사진 파일 첨부', { exact: true }).setInputFiles({ name: '연구결과.png', mimeType: 'image/png', buffer: png });
      await dialog.getByRole('img', { name: '연구결과.png' }).waitFor();
      await dialog.getByRole('button', { name: '등록', exact: true }).click();
      await dialog.waitFor({ state: 'hidden' });
      const post = page.getByRole('button', { name: /^한글 실험 결과/ }).filter({ visible: true });
      await post.click();
      await page.getByRole('article').getByRole('img', { name: '연구결과.png' }).waitFor();
      await page.waitForFunction(() => document.querySelector('article img')?.naturalWidth > 0);
      await page.screenshot({ path: join(artifacts, `${width}-post-image.png`), fullPage: true });
      await page.getByRole('button', { name: '게시글 수정', exact: true }).click();
      dialog = page.getByRole('dialog', { name: '게시글 수정', exact: true });
      await dialog.getByLabel('설명', { exact: false }).fill('수정한 관찰 결과');
      await dialog.getByRole('button', { name: '등록', exact: true }).click();
      await dialog.waitFor({ state: 'hidden' });
      await post.click();
      await page.getByText('수정한 관찰 결과', { exact: true }).waitFor();
      assert.equal(files.size, 1, 'saved attachment retained');
      await page.getByRole('button', { name: '댓글 작성', exact: true }).click();
      dialog = page.getByRole('dialog', { name: '게시판 댓글 작성', exact: true });
      await dialog.getByLabel('댓글', { exact: true }).fill('재현 결과 공유합니다.');
      await dialog.getByRole('button', { name: '등록', exact: true }).click();
      await page.getByText('재현 결과 공유합니다.', { exact: true }).waitFor();
      await page.getByRole('button', { name: '댓글 수정', exact: true }).click();
      dialog = page.getByRole('dialog', { name: '댓글 수정', exact: true });
      await dialog.getByLabel('댓글', { exact: true }).fill('수정된 공용 의견');
      await dialog.getByRole('button', { name: '등록', exact: true }).click();
      await page.getByText('수정된 공용 의견', { exact: true }).waitFor();
      await page.getByRole('button', { name: '댓글 삭제', exact: true }).click();
      await page.getByText('수정된 공용 의견', { exact: true }).waitFor({ state: 'hidden' });
      await page.getByRole('button', { name: '글쓰기', exact: true }).click();
      dialog = page.getByRole('dialog', { name: '새 게시글', exact: true });
      await dialog.getByLabel('실험 사진 파일 첨부', { exact: true }).setInputFiles({ name: '연구결과.png', mimeType: 'image/png', buffer: png });
      await dialog.getByRole('img', { name: '연구결과.png' }).waitFor();
      await dialog.getByRole('button', { name: '취소', exact: true }).click();
      await dialog.waitFor({ state: 'hidden' });
      assert.equal(files.size, 1, 'cancel deletes unlinked upload');
      await page.getByRole('button', { name: '게시판 설정', exact: true }).click();
      dialog = page.getByRole('dialog', { name: '게시판 설정', exact: true });
      await dialog.getByLabel('새 항목 이름', { exact: true }).fill('관리자 임의 항목');
      await dialog.getByRole('button', { name: '입력 항목 추가', exact: true }).click();
      await dialog.getByLabel('관리자 임의 항목 항목 이름').waitFor();
      assert.equal(await dialog.getByRole('checkbox').count() > 0, true);
      await dialog.getByRole('button', { name: '닫기', exact: true }).click();
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), 'no horizontal overflow');
      await page.screenshot({ path: join(artifacts, `${width}-board.png`), fullPage: true });
      await post.click();
      await page.getByRole('button', { name: '게시글 삭제', exact: true }).click();
      await page.getByRole('article').waitFor({ state: 'hidden' });
      if (width < 768) await page.getByRole('button', { name: '게시판 선택', exact: true }).click();
      await page.getByRole('button', { name: '게시판 만들기', exact: true }).filter({ visible: true }).click();
      dialog = page.getByRole('dialog', { name: '게시판 만들기', exact: true });
      await dialog.getByLabel('게시판 이름', { exact: true }).fill('자유롭게 지정한 버그 리포트');
      await dialog.getByLabel('관리자', { exact: true }).uncheck();
      await dialog.getByRole('button', { name: '게시판 저장', exact: true }).click();
      await dialog.getByText('게시글 입력 항목', { exact: true }).waitFor();
      assert.deepEqual(boards.at(-1).allowedRoles, ['KMU_CMSL']);
      assert.deepEqual(boards.at(-1).columns, [], 'no automatic fixed fields');
      await dialog.getByLabel('새 항목 이름', { exact: true }).fill('재현 단계');
      await dialog.getByRole('button', { name: '입력 항목 추가', exact: true }).click();
      await dialog.getByLabel('재현 단계 항목 이름', { exact: true }).waitFor();
      await dialog.getByRole('button', { name: '닫기', exact: true }).click();
      const count = requests.length;
      await page.goto(`${base}?role=user`);
      await page.getByRole('heading', { name: '연구자 전용 게시판' }).waitFor();
      assert.equal(requests.length, count, 'USER cannot fetch any board data');
      await context.close(); console.log(`PASS ${width}px board post/image/comment/schema/cancel/role`);
    }
    assert.deepEqual(errors, []);
  } finally { await browser.close(); await new Promise(resolve => server.close(resolve)); }
})().catch(error => { console.error(error); process.exitCode = 1; });
