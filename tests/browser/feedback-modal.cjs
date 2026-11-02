const fs = require('node:fs');
const path = require('node:path');
const Module = require('node:module');
const root = process.cwd();
const fixture = `
import { useState } from 'react';
import { createRoot } from 'react-dom/client';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { FeedbackBoardDialog } from '@/components/pages/simulation/feedback/FeedbackBoardDialog';
import { WorkbenchSecondaryActions } from '@/components/simulation/workbench/WorkbenchSecondaryActions';
import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog';
const client = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
function Surface() {
  const [open, setOpen] = useState(false);
  const [parentOpen, setParentOpen] = useState(false);
  return <main style={{padding:16}}><h1>현재 작업 화면</h1><input aria-label="작업 내용" defaultValue="유지할 작업" />
    <WorkbenchSecondaryActions onRefresh={() => {}} onOpenFeedback={() => setOpen(true)} />
    <button onClick={() => setParentOpen(true)}>실험 상세 열기</button>
    <Dialog open={parentOpen} onOpenChange={setParentOpen}><DialogContent aria-describedby={undefined}><DialogTitle>실험 상세</DialogTitle><button onClick={() => setOpen(true)}>연구자 게시판</button></DialogContent></Dialog>
    <FeedbackBoardDialog user={{userId:'researcher-one', role:'kmu_cmsl'}} open={open} onOpenChange={setOpen} />
  </main>;
}
createRoot(document.getElementById('root')!).render(<QueryClientProvider client={client}><Surface /></QueryClientProvider>);
`;
let runner = fs.readFileSync(path.join(root, 'tests/browser/feedback-board.cjs'), 'utf8');
runner = runner.replace("builder.onResolve({ filter: /^next", `builder.onLoad({ filter: /FeedbackBoardSurface\\.tsx$/ }, () => ({ contents: ${JSON.stringify(fixture)}, loader: 'tsx' }));\n    builder.onResolve({ filter: /^next`);
runner = runner.replace('[320, 390, 768, 1440, 1920]', '[320, 390, 1440]');
const start = runner.indexOf('      await page.goto(base);');
const end = runner.indexOf('      await context.close();', start);
if (start < 0 || end < 0) throw new Error('QA insertion markers missing');
runner = runner.slice(0,start) + `
      await page.goto(base);
      const originalUrl = page.url();
      const originalHistory = await page.evaluate(() => history.length);
      const originalPageCount = context.pages().length;
      assert.equal(requests.length, 0, 'closed board must not query');
      await page.getByRole('textbox', { name: '작업 내용' }).fill('작성 중인 작업 보존');
      const openFromToolbar = async () => {
        if (width < 640) {
          await page.getByRole('button', { name: '새로고침 / 피드백', exact: true }).click();
          await page.getByRole('menuitem', { name: '피드백', exact: true }).click();
        } else await page.getByRole('button', { name: '피드백', exact: true }).click();
      };
      const boardDialog = page.getByRole('dialog', {name:'연구자 피드백 게시판',exact:true});
      await openFromToolbar();
      await boardDialog.waitFor();
      await page.getByRole('button', {name:'다른 연구자의 실험 결과',exact:true}).waitFor();
      await page.waitForTimeout(250);
      assert.equal(context.pages().length, originalPageCount, 'no popup window');
      assert.equal(page.url(), originalUrl, 'host URL unchanged');
      const bounds = await boardDialog.boundingBox();
      assert.ok(bounds.x >= 0 && bounds.y >= 0 && bounds.x + bounds.width <= width + 1 && bounds.y + bounds.height <= (width < 768 ? 844 : 1080) + 1, 'dialog fits viewport');
      assert.ok(await boardDialog.evaluate(el => el.scrollWidth <= el.clientWidth + 1), 'dialog has no horizontal overflow');
      assert.ok(await boardDialog.evaluate(el => el.contains(document.activeElement)), 'focus stays inside dialog after opening from menu');
      for (let i=0;i<12;i++) await page.keyboard.press('Tab');
      assert.ok(await boardDialog.evaluate(el => el.contains(document.activeElement)), 'Tab is trapped in dialog');
      await page.mouse.click(2,2);
      assert.ok(await boardDialog.isVisible(), 'outside click retains modal');
      await page.getByRole('button', {name:'다른 연구자의 실험 결과',exact:true}).click();
      await page.getByRole('heading', {name:'다른 연구자의 실험 결과',exact:true}).waitFor();
      assert.equal(await page.evaluate(() => history.length),originalHistory,'detail does not add host history');
      await page.getByRole('button', {name:'목록으로',exact:true}).click();
      await page.getByRole('button', {name:'새 이슈',exact:true}).click();
      const editor = page.getByRole('dialog', {name:'새 이슈',exact:true});
      await editor.getByLabel('제목', {exact:false}).fill('모달에서 작성한 이슈');
      await editor.getByLabel('내용', {exact:false}).fill('현재 작업을 유지하면서 작성');
      await editor.getByRole('button', {name:'등록',exact:true}).click();
      await editor.waitFor({state:'hidden'});
      await page.getByRole('button', {name:'모달에서 작성한 이슈',exact:true}).waitFor();
      assert.equal(rows.filter(row => Object.values(row.values).includes('모달에서 작성한 이슈')).length, 1);
      await page.getByRole('button', {name:'새 이슈',exact:true}).click();
      await editor.waitFor();
      await page.keyboard.press('Escape');
      await editor.waitFor({state:'hidden'});
      assert.ok(await boardDialog.isVisible(), 'editor Escape does not close board');
      await page.screenshot({path:join(artifacts, width+'-feedback-modal.png')});
      await page.keyboard.press('Escape');
      await boardDialog.waitFor({state:'hidden'});
      assert.equal(await page.getByRole('textbox', {name:'작업 내용'}).inputValue(),'작성 중인 작업 보존');
      await page.waitForFunction(() => document.activeElement?.tagName === 'BUTTON');
      assert.ok(await page.evaluate(() => document.activeElement?.tagName === 'BUTTON'), 'focus returns to a launcher');
      await openFromToolbar();
      await page.getByRole('button', {name:'모달에서 작성한 이슈',exact:true}).waitFor();
      await boardDialog.getByRole('button', {name:'Close',exact:true}).click();
      await boardDialog.waitFor({state:'hidden'});
      await page.getByRole('button', {name:'실험 상세 열기',exact:true}).click();
      const parent = page.getByRole('dialog', {name:'실험 상세',exact:true});
      await parent.getByRole('button', {name:'연구자 게시판',exact:true}).click();
      await boardDialog.waitFor();
      await page.getByRole('button', {name:'모달에서 작성한 이슈',exact:true}).waitFor();
      await page.waitForTimeout(250);
      assert.ok(await boardDialog.evaluate(el => el.contains(document.activeElement)), 'nested board receives focus');
      await page.keyboard.press('Escape');
      await boardDialog.waitFor({state:'hidden'});
      assert.ok(await parent.isVisible(), 'experiment detail preserved');
      await page.waitForFunction(() => document.querySelector('[role="dialog"]')?.contains(document.activeElement));
      assert.ok(await parent.evaluate(el => el.contains(document.activeElement)), 'focus returns to experiment detail');
      assert.equal(await page.evaluate(() => history.length), originalHistory);
      console.log('PASS '+width+' modal open/detail/create/nested-close/history/focus');
` + runner.slice(end);
const filename = path.join(root, 'tests/browser/feedback-modal-fixture-runtime.cjs');
const compiled = new Module(filename, module);
compiled.filename = filename;
compiled.paths = Module._nodeModulePaths(root);
compiled._compile(runner,filename);
