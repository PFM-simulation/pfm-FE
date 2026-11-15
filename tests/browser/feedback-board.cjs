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
  const browser = await chromium.launch({ headless: true, ...(process.env.PFM_BROWSER_CHANNEL ? { channel: process.env.PFM_BROWSER_CHANNEL } : {}) });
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
      const folders = [{ folderId: 'folder', name: '기존 연구 폴더', createdBy: 'researcher-one', updatedBy: 'researcher-one', createdAt: stamp, updatedAt: stamp }];
      const boards = [{ formId: 'board', folderId: 'folder', name: '실험 결과와 서비스 버그 리포트', description: '연구 결과 사진 및 재현 절차를 자유롭게 공유합니다.', allowedRoles: ['ADMIN','KMU_CMSL'], createdBy: 'researcher-one', updatedBy: 'researcher-one', columns: [field('title','제목','text',0), field('content','내용','text',1), field('description','설명','text',2), field('photo','실험 사진','file',3)], createdAt: stamp, updatedAt: stamp }];
      let rows = [{ rowId: 'post-other', formId: 'board', authorUserId: 'researcher-two', authorUserName: '김연구', values: { title: '다른 연구자의 실험 결과', content: '관찰된 결과를 논의합니다.', description: '', photo: '[]' }, status: 'open', createdAt: stamp, updatedAt: stamp }];
      let comments = [{ commentId: 'comment-other', formId: 'board', rowId: null, authorUserId: 'researcher-two', authorUserName: '김연구', content: '다른 연구자의 공용 댓글', attachmentIds: [], createdAt: stamp, updatedAt: stamp }];
      const files = new Map(); let nextId = 1; const requests = [];
      const mentions = new Map();
      const mentionUser = { userId: '11111111-1111-4111-8111-111111111111', displayName: '태그 연구자', loginId: 'researcher-tag' };
      const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVQIHWP4z8DwHwAFgAI/ScLbtAAAAABJRU5ErkJggg==', 'base64');
      await page.route('**/api/v1/**', async route => {
        const request = route.request(), url = new URL(request.url()), method = request.method();
        const path = url.pathname.replace('/api/v1/feedback-forms', '');
        requests.push({ method, path });
        const json = value => route.fulfill({ json: value });
        const list = items => { const pageNumber = Number(url.searchParams.get('page') || 1), size = Number(url.searchParams.get('size') || 20); return json({ items: items.slice((pageNumber-1)*size, pageNumber*size), page: pageNumber, size, total: items.length }); };
        if (url.pathname.startsWith('/api/v1/feedback-folders')) {
          const folderParts = url.pathname.slice('/api/v1/feedback-folders'.length).split('/').filter(Boolean);
          if (!folderParts.length) {
            if (method === 'GET') return list(folders);
            const folder = { folderId: `folder-${nextId++}`, name: request.postDataJSON().name, createdBy: 'researcher-one', updatedBy: 'researcher-one', createdAt: stamp, updatedAt: stamp }; folders.push(folder); return json(folder);
          }
          const folder = folders.find(item => item.folderId === folderParts[0]);
          if (!folder) return route.fulfill({ status: 404, json: { error: { code: 'NOT_FOUND', message: '폴더 없음' } } });
          if (folderParts.length === 1) {
            if (method === 'PATCH') folder.name = request.postDataJSON().name;
            if (method === 'DELETE') { if (boards.some(board => board.folderId === folder.folderId)) return route.fulfill({ status: 409, json: { error: { code: 'FOLDER_NOT_EMPTY', message: '폴더에 게시판이 있습니다.' } } }); folders.splice(folders.indexOf(folder), 1); return json({ folderId: folder.folderId, deleted: true }); }
            return json(folder);
          }
          if (folderParts[1] === 'forms') {
            if (method === 'GET') return list(boards.filter(board => board.folderId === folder.folderId));
            const body = request.postDataJSON(); assert.ok(!body.allowedRoles.includes('USER'));
            const board = { ...boards[0], ...body, formId: `new-${nextId++}`, folderId: folder.folderId, columns: [] }; boards.push(board); return json(board);
          }
        }
        if (!path) {
          if (method === 'GET') return list(boards);
          const body = request.postDataJSON(); assert.ok(!body.allowedRoles.includes('USER'));
          const board = { ...boards[0], ...body, formId: `new-${nextId++}`, columns: [] }; boards.push(board); return json(board);
        }
        const parts = path.split('/').filter(Boolean), board = boards.find(item => item.formId === parts[0]);
        if (!board) return route.fulfill({ status: 404, json: { error: { code: 'NOT_FOUND', message: '권한이 없거나 없는 게시판입니다.' } } });
        const body = ['POST', 'PATCH', 'PUT'].includes(method) ? (parts[1] !== 'files' ? request.postDataJSON() : null) : null;
        if (parts[1] === 'mention-users') return json([mentionUser]);
        if (parts.at(-1) === 'mentions') {
          if (method === 'PUT') {
            assert.deepEqual(Object.keys(body), ['userIds']);
            mentions.set(path, body.userIds.map(userId => ({ ...mentionUser, userId, notificationStatus: 'sent' })));
          }
          return json(mentions.get(path) ?? []);
        }
        if (parts.length === 1) { if (method === 'PATCH') Object.assign(board, body); return json(board); }
        if (parts[1] === 'columns') {
          if (method === 'POST') {
            if (body.displayOrder < 0) return route.fulfill({ status: 422, json: { detail: [{ loc: ['body', 'displayOrder'], msg: 'Input should be greater than or equal to 0' }] } });
            board.columns.push({ ...field(`column-${nextId++}`, '', 'text', 0), ...body });
          }
          return json(board);
        }
        if (parts[1] === 'comments' || (parts[1] === 'rows' && parts[3] === 'comments')) {
          const rowId = parts[1] === 'rows' ? parts[2] : null;
          const commentId = rowId === null ? parts[2] : parts[4];
          const scoped = comments.filter(comment => comment.formId === board.formId && comment.rowId === rowId);
          if (rowId !== null && !rows.some(row => row.rowId === rowId)) return route.fulfill({ status: 404, json: { error: { code: 'NOT_FOUND', message: '게시글 없음' } } });
          if (method === 'GET') return list(scoped);
          if (method === 'POST') { assert.ok(!('rowId' in body)); const comment = { commentId: `comment-${nextId++}`, formId: board.formId, rowId, authorUserId: 'researcher-one', authorUserName: '홍길동', ...body, createdAt: stamp, updatedAt: stamp }; comments.push(comment); return json(comment); }
          const comment = scoped.find(item => item.commentId === commentId);
          if (!comment) return route.fulfill({ status: 404, json: { error: { code: 'NOT_FOUND', message: '다른 범위의 댓글' } } });
          if (method === 'PATCH') { Object.assign(comment, body); return json(comment); }
          comments = comments.filter(item => item !== comment); return json({ deleted: true });
        }
        if (parts[1] === 'rows') {
          if (method === 'GET') { assert.ok(!url.searchParams.has('jobId')); return list(rows.filter(row => row.formId === board.formId)); }
          if (method === 'POST') { assert.deepEqual(Object.keys(body), ['values']); const row = { rowId: `post-${nextId++}`, formId: board.formId, authorUserId: 'researcher-one', authorUserName: '홍길동', ...body, status: 'open', createdAt: stamp, updatedAt: stamp }; rows.unshift(row); return json(row); }
          if (method === 'PATCH' && parts[3] === 'status') { const row = rows.find(item => item.rowId === parts[2]); row.status = body.status; return json(row); }
          if (method === 'PATCH') { const row = rows.find(item => item.rowId === parts[2]); Object.assign(row, body); return json(row); }
          rows = rows.filter(row => row.rowId !== parts[2]); return json({ deleted: true });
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
      boards.push({ ...boards[0], formId: 'board-two', name: '다른 조성의 이전 게시판' });
      rows.push({ ...rows[0], rowId: 'post-second', formId: 'board-two', values: { ...rows[0].values, title: '다른 조성의 이슈' } });
      await page.goto(base);
      await page.getByRole('button', { name: '다른 연구자의 실험 결과' }).waitFor();
      await page.getByRole('button', { name: '다른 조성의 이슈' }).waitFor();
      assert.equal(await page.getByLabel('게시판', { exact: true }).count(), 0, 'composition board selector removed');
      assert.equal(await page.getByRole('region', { name: '게시판 공용 댓글' }).count(), 0, 'board-wide comments are not shown');
      assert.equal(requests.some(request => request.path === '/board/comments'), false, 'board-wide comments are not fetched');
      assert.equal(await page.locator('[data-feedback-issue-row]').count(), 2, 'both legacy forms appear in one list');
      await page.getByRole('group', { name: '이슈 상태' }).getByRole('button', { name: /^Closed/ }).click();
      await page.getByText('종료된 이슈가 없습니다.').waitFor();
      await page.getByRole('group', { name: '이슈 상태' }).getByRole('button', { name: /^Open/ }).click();
      await page.getByRole('button', { name: '다른 조성의 이슈' }).click();
      await page.getByRole('heading', { name: '다른 조성의 이슈' }).waitFor();
      await page.getByRole('button', { name: '이슈 해결' }).waitFor();
      assert.equal(await page.getByRole('button', { name: '이슈 삭제' }).count(), 0, 'researcher cannot delete another author issue');
      await page.goBack();
      await page.locator('[data-feedback-issue-row]').first().waitFor();
      assert.equal(await page.getByRole('heading', { name: '다른 조성의 이슈' }).count(), 0, 'browser Back returns to the issue list');
      await page.goForward();
      await page.getByRole('heading', { name: '다른 조성의 이슈' }).waitFor();
      await page.getByRole('button', { name: '목록으로 돌아가기' }).click();
      await page.locator('[data-feedback-issue-row]').first().waitFor();
      assert.equal(await page.getByRole('link', { name: '워크스페이스로 돌아가기' }).count(), 1, 'list header keeps workspace navigation');
      await page.getByRole('button', { name: '다른 조성의 이슈' }).click();
      await page.getByRole('button', { name: '목록으로', exact: true }).click();
      await page.locator('[data-feedback-issue-row]').first().waitFor();

      await page.getByRole('button', { name: '새 이슈', exact: true }).click();
      const dialog = page.getByRole('dialog', { name: '새 이슈', exact: true });
      await dialog.getByLabel('제목', { exact: false }).fill('통합 게시판 새 이슈');
      await dialog.getByLabel('내용', { exact: false }).fill('조성과 관계없는 개선 의견');
      await dialog.getByRole('combobox', { name: '태그할 사용자 검색' }).fill('@태그');
      await dialog.getByRole('button', { name: /태그 연구자 @researcher-tag/ }).click();
      await dialog.getByRole('list', { name: '태그한 사용자' }).waitFor();
      assert.ok(await dialog.evaluate(el => el.scrollWidth <= el.clientWidth + 1), 'mention editor fits the viewport');
      await page.screenshot({ path: join(artifacts, `${width}-mention-editor.png`), fullPage: true });
      await dialog.getByLabel('첨부파일 파일 첨부', { exact: true }).setInputFiles({ name: '연구결과.png', mimeType: 'image/png', buffer: png });
      await dialog.getByRole('button', { name: '등록', exact: true }).click();
      await dialog.waitFor({ state: 'hidden' });
      const commonBoard = boards.find(board => board.name === '연구 피드백');
      assert.ok(commonBoard, 'explicit create action creates the common board');
      assert.equal(rows.find(row => row.formId === commonBoard.formId).values[commonBoard.columns.find(column => column.name === '제목').columnId], '통합 게시판 새 이슈');
      await page.getByRole('button', { name: '통합 게시판 새 이슈' }).waitFor();
      assert.equal(await page.locator('[data-feedback-issue-row]').count(), 3, 'new and legacy issues share one list');
      assert.equal(requests.some(request => request.path.includes('feedback-folders')), false, 'unified board does not request folders');
      await page.screenshot({ path: join(artifacts, `${width}-issues.png`), fullPage: true });
      const createdIssue = rows.find(row => row.formId === commonBoard.formId);
      assert.equal(mentions.get(`/${commonBoard.formId}/rows/${createdIssue.rowId}/mentions`)[0].userId, mentionUser.userId);
      const createdTitle = createdIssue.values[commonBoard.columns.find(column => column.name === '제목').columnId];
      const createdListRow = page.locator('[data-feedback-issue-row]').filter({ has: page.getByRole('button', { name: createdTitle }) });
      const listTitleBox = await createdListRow.getByRole('button', { name: createdTitle }).boundingBox();
      const listButtonBox = await createdListRow.getByRole('button', { name: '이슈 해결' }).boundingBox();
      assert.ok(listButtonBox.x > listTitleBox.x, 'list status button is to the right of the issue title');
      await createdListRow.getByRole('button', { name: '이슈 해결' }).click();
      assert.equal(createdIssue.status, 'closed', 'list action resolves without opening issue detail');
      await page.getByRole('group', { name: '이슈 상태' }).getByRole('button', { name: /^Closed/ }).click();
      await createdListRow.getByRole('button', { name: '이슈 다시 열기' }).click();
      assert.equal(createdIssue.status, 'open', 'list action can reopen a resolved issue');
      await page.getByRole('group', { name: '이슈 상태' }).getByRole('button', { name: /^Open/ }).click();
      await page.getByRole('button', { name: createdTitle }).click();
      const closeButton = page.getByRole('button', { name: '이슈 해결' });
      await page.getByRole('list', { name: '태그한 사용자' }).getByText('@태그 연구자').waitFor();
      const titleBox = await page.getByRole('heading', { name: createdTitle }).boundingBox();
      const buttonBox = await closeButton.boundingBox();
      assert.ok(buttonBox.x > titleBox.x, 'status button is to the right of the issue title');
      await page.screenshot({ path: join(artifacts, `${width}-issue-detail.png`), fullPage: true });
      await closeButton.click();
      await page.getByRole('group', { name: '이슈 상태' }).getByRole('button', { name: /^Closed/ }).click();
      await page.getByRole('button', { name: createdTitle }).waitFor();
      assert.equal(createdIssue.status, 'closed');
      await page.getByRole('button', { name: createdTitle }).click();
      await page.getByRole('button', { name: '이슈 다시 열기' }).click();
      await page.getByRole('group', { name: '이슈 상태' }).getByRole('button', { name: /^Open/ }).click();
      await page.getByRole('button', { name: createdTitle }).waitFor();
      assert.equal(createdIssue.status, 'open');

       await page.getByRole('button', { name: '새 이슈', exact: true }).click();
       const urgentDialog = page.getByRole('dialog', { name: '새 이슈', exact: true });
       await urgentDialog.getByLabel('제목', { exact: false }).fill('긴급 시뮬레이션 오류');
       await urgentDialog.getByLabel('내용', { exact: false }).fill('즉시 확인이 필요한 오류');
       await urgentDialog.getByRole('button', { name: '긴급', exact: true }).click();
       assert.equal(await urgentDialog.getByRole('button', { name: '긴급', exact: true }).getAttribute('aria-pressed'), 'true');
       await urgentDialog.getByRole('button', { name: '등록', exact: true }).click();
       await urgentDialog.waitFor({ state: 'hidden' });
       const urgentIssue = rows.find(row => row.values[commonBoard.columns.find(column => column.name === '제목').columnId] === '긴급 시뮬레이션 오류');
       assert.equal(urgentIssue.status, 'emergency_error', 'new urgent issue receives the status PATCH');
       const firstRow = page.locator('[data-feedback-issue-row]').first();
       await firstRow.getByRole('button', { name: '긴급 시뮬레이션 오류' }).waitFor();
       assert.equal(await firstRow.evaluate(element => getComputedStyle(element).backgroundColor), 'rgb(254, 242, 242)', 'urgent row is highlighted on every viewport');
       assert.equal(await firstRow.getByText('긴급', { exact: true }).count(), 1);
       await page.screenshot({ path: join(artifacts, `${width}-urgent-issues.png`), fullPage: true });
       await firstRow.getByRole('button', { name: '긴급 시뮬레이션 오류' }).click();
       await page.getByRole('heading', { name: '긴급 시뮬레이션 오류' }).waitFor();
       assert.equal(await page.getByText('긴급', { exact: true }).count(), 1, 'urgent detail keeps its label');
       await page.screenshot({ path: join(artifacts, `${width}-urgent-detail.png`), fullPage: true });
       await page.getByRole('button', { name: '목록으로', exact: true }).click();

      const count = requests.length;
      await page.goto(`${base}?role=user`);
      await page.getByRole('heading', { name: '연구자 전용 게시판' }).waitFor();
      assert.equal(requests.length, count, 'USER cannot fetch any board data');
      await page.goto(`${base}?role=admin`);
      await page.getByRole('group', { name: '이슈 상태' }).getByRole('button', { name: /^Open/ }).waitFor();
      await page.getByRole('button', { name: '다른 연구자의 실험 결과' }).click();
      await page.getByRole('button', { name: '이슈 삭제' }).waitFor();
      assert.equal(await page.getByRole('button', { name: '이슈 수정' }).count(), 0, 'admin cannot edit another author issue');
      await page.getByRole('button', { name: '이슈 해결' }).click();
      assert.equal(rows.find(row => row.rowId === 'post-other').status, 'closed', 'admin can resolve another author issue');
      await page.getByRole('group', { name: '이슈 상태' }).getByRole('button', { name: /^Closed/ }).click();
      await page.getByRole('button', { name: '다른 연구자의 실험 결과' }).click();
      await page.getByRole('button', { name: '이슈 다시 열기' }).click();
      await page.getByRole('group', { name: '이슈 상태' }).getByRole('button', { name: /^Open/ }).click();
      await page.getByRole('button', { name: '다른 연구자의 실험 결과' }).click();
      await page.getByRole('button', { name: '이슈 삭제' }).click();
      await page.getByRole('button', { name: '다른 연구자의 실험 결과' }).waitFor({ state: 'detached' });
      assert.equal(requests.some(request => request.method === 'DELETE' && request.path === '/board/rows/post-other'), true, 'admin deletion reaches row endpoint');
      await context.close(); console.log(`PASS ${width}px unified feedback issue board`);
    }
    assert.deepEqual(errors, []);
  } finally { await browser.close(); await new Promise(resolve => server.close(resolve)); }
})().catch(error => { console.error(error); process.exitCode = 1; });
