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
      let rows = [{ rowId: 'post-other', formId: 'board', authorUserId: 'researcher-two', authorUserName: '김연구', values: { title: '다른 연구자의 실험 결과', content: '관찰된 결과를 논의합니다.', description: '', photo: '[]' }, createdAt: stamp, updatedAt: stamp }];
      let comments = [{ commentId: 'comment-other', formId: 'board', rowId: null, authorUserId: 'researcher-two', authorUserName: '김연구', content: '다른 연구자의 공용 댓글', attachmentIds: [], createdAt: stamp, updatedAt: stamp }];
      const files = new Map(); let nextId = 1; const requests = [];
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
        const body = method === 'POST' || method === 'PATCH' ? (parts[1] !== 'files' ? request.postDataJSON() : null) : null;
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
          if (method === 'POST') { assert.deepEqual(Object.keys(body), ['values']); const row = { rowId: `post-${nextId++}`, formId: board.formId, authorUserId: 'researcher-one', authorUserName: '홍길동', ...body, createdAt: stamp, updatedAt: stamp }; rows.unshift(row); return json(row); }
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
      await page.goto(base);
      await page.getByRole('button', { name: '기존 연구 폴더', exact: true }).first().click();
      await page.getByRole('button', { name: /실험 결과와 서비스 버그 리포트/ }).first().click();
      await page.getByText('다른 연구자의 공용 댓글').waitFor();
      const commonDiscussion = page.getByRole('region', { name: '게시판 공용 댓글', exact: true });
      assert.equal(await commonDiscussion.getByText(/김연구/).count(), 1, 'shared comment author name');
      const visibleList = width < 768 ? page.locator('ul.md\\:hidden') : page.locator('table');
      assert.ok(await visibleList.getByText(/김연구/).count() > 0, 'post list author name');
      assert.equal(await page.getByText(/연구자 researcher/).count(), 0, 'no truncated IDs');
      assert.equal(await page.getByRole('button', { name: '댓글 수정', exact: true }).count(), 0, 'no editing others comments');
      await page.getByRole('button', { name: '글쓰기', exact: true }).click();
      let dialog = page.getByRole('dialog', { name: '새 게시글', exact: true });
      await dialog.getByLabel('제목', { exact: false }).fill('한글 실험 결과 ' + '아주 긴 제목 '.repeat(18));
      const longDescription = '관찰 내용\n공백과 한글을 보존합니다.\n'.repeat(30) + 'long_unbroken_text_'.repeat(60);
      await dialog.getByLabel('내용', { exact: false }).fill('본문은 제목과 별도로 저장합니다.');
      await dialog.getByLabel('설명', { exact: false }).fill(longDescription);
      await dialog.getByLabel('실험 사진 파일 첨부', { exact: true }).setInputFiles({ name: '연구결과.png', mimeType: 'image/png', buffer: png });
      await dialog.getByRole('img', { name: '연구결과.png' }).waitFor();
      await dialog.getByRole('button', { name: '등록', exact: true }).click();
      await dialog.waitFor({ state: 'hidden' });
      const post = page.getByRole('button', { name: /^한글 실험 결과/ }).filter({ visible: true });
      await post.click();
      assert.ok(await page.getByText(/홍길동/).filter({ visible: true }).count() > 0, 'own post author name');
      const descriptionColumn = page.locator('[data-post-column="description"]');
      const photoColumn = page.locator('[data-post-column="photo"]');
      const postContent = page.getByRole('article').getByRole('region', { name: '게시글 내용' });
      assert.equal(await descriptionColumn.getAttribute('open'), null);
      assert.equal(await photoColumn.getAttribute('open'), null);
      assert.equal(await page.locator('[data-post-column="title"]').count(), 0);
      assert.equal(await postContent.getByText('본문은 제목과 별도로 저장합니다.').count(), 1);
      const titleSize = await descriptionColumn.locator('h4').evaluate(el => parseFloat(getComputedStyle(el).fontSize));
      assert.equal(titleSize, width < 768 ? 16 : 18);
      const collapsedHeight = (await descriptionColumn.boundingBox()).height;
      assert.ok(await descriptionColumn.locator('summary').evaluate(el => el.getBoundingClientRect().height >= 44));
      await descriptionColumn.locator('summary').click();
      assert.equal(await descriptionColumn.getAttribute('open'), '');
      assert.ok((await descriptionColumn.boundingBox()).height > collapsedHeight * 2, 'long text expands');
      assert.equal(await photoColumn.getAttribute('open'), null, 'columns expand independently');
      await photoColumn.locator('summary').click();
      await page.getByRole('article').getByRole('img', { name: '연구결과.png' }).waitFor();
      await page.waitForFunction(() => document.querySelector('article img')?.naturalWidth > 0);
      const imageUrl = await photoColumn.locator('img').getAttribute('src');
      const requestCount = requests.length;
      await photoColumn.locator('summary').click();
      assert.equal(await photoColumn.locator('img').count(), 1, 'collapsed attachment remains mounted');
      await photoColumn.locator('summary').focus();
      await page.keyboard.press('Enter');
      assert.equal(await photoColumn.getAttribute('open'), '');
      assert.equal(await photoColumn.locator('img').getAttribute('src'), imageUrl);
      assert.equal(requests.length, requestCount, 'expanding attachments does not reload files');
      await descriptionColumn.locator('summary').focus();
      await page.keyboard.press('Space');
      assert.equal(await descriptionColumn.getAttribute('open'), null);
      await page.keyboard.press('Space');
      assert.equal(await descriptionColumn.getAttribute('open'), '');
      assert.equal(await descriptionColumn.locator('div.whitespace-pre-wrap').textContent(), longDescription);
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), 'long text fits viewport');
      await descriptionColumn.locator('summary').click();
      await page.screenshot({ path: join(artifacts, `${width}-post-image.png`), fullPage: true });
      await page.getByRole('button', { name: '게시글 수정', exact: true }).click();
      dialog = page.getByRole('dialog', { name: '게시글 수정', exact: true });
      await dialog.getByLabel('내용', { exact: false }).fill('수정한 게시글 본문');
      await dialog.getByLabel('설명', { exact: false }).fill('수정한 관찰 결과');
      await dialog.getByRole('button', { name: '수정', exact: true }).click();
      await dialog.waitFor({ state: 'hidden' });
      await post.click();
      assert.equal(await descriptionColumn.getAttribute('open'), null, 'reopened posts reset sections to collapsed');
      await descriptionColumn.locator('summary').click();
      await page.getByText('수정한 관찰 결과', { exact: true }).waitFor();
      await postContent.getByText('수정한 게시글 본문', { exact: true }).waitFor();
      assert.equal(files.size, 1, 'saved attachment retained');
      const postDiscussion = page.getByRole('region', { name: '게시글 댓글', exact: true });
      await postDiscussion.getByText('아직 댓글이 없습니다.', { exact: true }).waitFor();
      await postDiscussion.getByRole('button', { name: '댓글 작성', exact: true }).click();
      dialog = page.getByRole('dialog', { name: '게시글 댓글 작성', exact: true });
      await dialog.getByLabel('댓글', { exact: true }).fill('이 게시글에만 남기는 의견');
      await dialog.getByLabel('댓글 파일 첨부', { exact: true }).setInputFiles({ name: '연구결과.png', mimeType: 'image/png', buffer: png });
      await dialog.getByRole('img', { name: '연구결과.png' }).waitFor();
      await dialog.getByRole('button', { name: '등록', exact: true }).click();
      await postDiscussion.getByText('이 게시글에만 남기는 의견', { exact: true }).waitFor();
      assert.equal(await postDiscussion.getByText(/홍길동/).count(), 1, 'row comment author name');
      await postDiscussion.getByRole('img', { name: '연구결과.png' }).waitFor();
      assert.equal(await commonDiscussion.getByText('이 게시글에만 남기는 의견').count(), 0);
      const ownRow = rows.find(row => row.authorUserId === 'researcher-one');
      assert.equal(comments.find(comment => comment.content === '이 게시글에만 남기는 의견').rowId, ownRow.rowId);
      await page.getByRole('button', { name: '목록으로', exact: true }).click();
      await page.getByRole('button', { name: /^다른 연구자의 실험 결과/ }).filter({ visible: true }).click();
      await postDiscussion.getByText('아직 댓글이 없습니다.', { exact: true }).waitFor();
      assert.equal(await postDiscussion.getByText('이 게시글에만 남기는 의견').count(), 0);
      await page.getByRole('button', { name: '목록으로', exact: true }).click();
      await post.click();
      await postDiscussion.getByText('이 게시글에만 남기는 의견', { exact: true }).waitFor();
      await postDiscussion.getByRole('button', { name: '댓글 수정', exact: true }).click();
      dialog = page.getByRole('dialog', { name: '댓글 수정', exact: true });
      await dialog.getByLabel('댓글', { exact: true }).fill('수정한 게시글 의견');
      await dialog.getByRole('button', { name: '수정', exact: true }).click();
      await postDiscussion.getByText('수정한 게시글 의견', { exact: true }).waitFor();
      await page.screenshot({ path: join(artifacts, `${width}-post-comments.png`), fullPage: true });
      await postDiscussion.getByRole('button', { name: '댓글 삭제', exact: true }).click();
      await postDiscussion.getByText('아직 댓글이 없습니다.', { exact: true }).waitFor();
      assert.equal(await commonDiscussion.getByText('다른 연구자의 공용 댓글').count(), 1);

      await commonDiscussion.getByRole('button', { name: '댓글 작성', exact: true }).click();
      dialog = page.getByRole('dialog', { name: '게시판 댓글 작성', exact: true });
      await dialog.getByLabel('댓글', { exact: true }).fill('재현 결과 공유합니다.');
      await dialog.getByRole('button', { name: '등록', exact: true }).click();
      await page.getByText('재현 결과 공유합니다.', { exact: true }).waitFor();
      await commonDiscussion.getByRole('button', { name: '댓글 수정', exact: true }).click();
      dialog = page.getByRole('dialog', { name: '댓글 수정', exact: true });
      await dialog.getByLabel('댓글', { exact: true }).fill('수정된 공용 의견');
      await dialog.getByRole('button', { name: '수정', exact: true }).click();
      await page.getByText('수정된 공용 의견', { exact: true }).waitFor();
      await commonDiscussion.getByRole('button', { name: '댓글 삭제', exact: true }).click();
      await page.getByText('수정된 공용 의견', { exact: true }).waitFor({ state: 'hidden' });
      await page.getByRole('button', { name: '글쓰기', exact: true }).click();
      dialog = page.getByRole('dialog', { name: '새 게시글', exact: true });
      await dialog.getByLabel('실험 사진 파일 첨부', { exact: true }).setInputFiles({ name: '연구결과.png', mimeType: 'image/png', buffer: png });
      await dialog.getByRole('img', { name: '연구결과.png' }).waitFor();
      await dialog.getByRole('button', { name: '취소', exact: true }).click();
      await dialog.waitFor({ state: 'hidden' });
      assert.equal(files.size, 2, 'cancel deletes only new unlinked upload');
      await page.getByRole('button', { name: '게시판 설정', exact: true }).click();
      dialog = page.getByRole('dialog', { name: '게시판 설정', exact: true });
      await dialog.getByLabel('새 항목 이름', { exact: true }).fill('관리자 임의 항목');
      await dialog.getByRole('button', { name: '입력 항목 추가', exact: true }).click();
      await dialog.getByLabel('관리자 임의 항목 항목 이름').waitFor();
      assert.equal(await dialog.getByRole('checkbox').count() > 0, true);
      await dialog.getByRole('button', { name: '닫기', exact: true }).click();
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), 'no horizontal overflow');
      await page.screenshot({ path: join(artifacts, `${width}-board.png`), fullPage: true });
      if (await page.getByRole('article').isVisible()) await page.getByRole('button', { name: '목록으로', exact: true }).click();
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
      await page.getByRole('heading', { name: '자유롭게 지정한 버그 리포트', exact: true }).waitFor();
      await page.getByRole('button', { name: '글쓰기', exact: true }).click();
      dialog = page.getByRole('dialog', { name: '새 게시글', exact: true });
      await dialog.waitFor();
      assert.deepEqual(boards.at(-1).columns.map(column => column.name), ['재현 단계', '제목', '내용']);
      await dialog.getByLabel('제목', { exact: false }).fill('새 게시판 제목');
      await dialog.getByLabel('내용', { exact: false }).fill('새 게시판 본문');
      await dialog.getByLabel('재현 단계', { exact: false }).fill('재현 절차');
      await dialog.getByRole('button', { name: '등록', exact: true }).click();
      await dialog.waitFor({ state: 'hidden' });
      assert.equal(rows.find(row => row.formId === boards.at(-1).formId).values[boards.at(-1).columns.find(column => column.name === '제목').columnId], '새 게시판 제목');
      if (width < 768) await page.getByRole('button', { name: '게시판 선택', exact: true }).click();
      await page.getByRole('button', { name: '폴더 목록', exact: true }).filter({ visible: true }).click();
      await page.getByRole('button', { name: '폴더 만들기', exact: true }).filter({ visible: true }).click();
      dialog = page.getByRole('dialog', { name: '폴더 만들기', exact: true });
      await dialog.getByLabel('폴더 이름', { exact: true }).fill('새 연구 폴더');
      await dialog.getByRole('button', { name: '저장', exact: true }).click();
      await dialog.waitFor({ state: 'hidden' });
      await page.getByText('이 폴더에 게시판이 없습니다.', { exact: true }).waitFor();
      await page.getByRole('button', { name: '폴더 이름 변경', exact: true }).filter({ visible: true }).click();
      dialog = page.getByRole('dialog', { name: '폴더 이름 변경', exact: true });
      await dialog.getByLabel('폴더 이름', { exact: true }).fill('이름을 바꾼 폴더');
      await dialog.getByRole('button', { name: '저장', exact: true }).click();
      await dialog.waitFor({ state: 'hidden' });
      await page.getByRole('heading', { name: '이름을 바꾼 폴더', exact: true }).filter({ visible: true }).waitFor();
      await page.getByRole('button', { name: '폴더 삭제', exact: true }).filter({ visible: true }).click();
      await page.getByRole('button', { name: '이름을 바꾼 폴더', exact: true }).waitFor({ state: 'hidden' });
      assert.equal(folders.some(folder => folder.name === '이름을 바꾼 폴더'), false, 'empty folder removed');
      const count = requests.length;
      await page.goto(`${base}?role=user`);
      await page.getByRole('heading', { name: '연구자 전용 게시판' }).waitFor();
      assert.equal(requests.length, count, 'USER cannot fetch any board data');
      await context.close(); console.log(`PASS ${width}px board post/image/comment/schema/cancel/role`);
    }
    assert.deepEqual(errors, []);
  } finally { await browser.close(); await new Promise(resolve => server.close(resolve)); }
})().catch(error => { console.error(error); process.exitCode = 1; });
