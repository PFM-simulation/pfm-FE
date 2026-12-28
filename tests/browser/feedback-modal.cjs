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
    {/* Match the real workbench's positioned touch targets without its unrelated providers. */}
    <div className="[&_.ui-button]:relative"><WorkbenchSecondaryActions onRefresh={() => {}} onOpenFeedback={() => setOpen(true)} /></div>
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
runner = runner.replace("readFileSync('app/globals.css', 'utf8')", "(readFileSync('app/globals.css', 'utf8') + '\\n' + readFileSync('app/ui-preferences.css', 'utf8'))");
runner = runner.replace('newContext({ viewport:', 'newContext({ hasTouch: width < 768, viewport:');
runner = runner.replace('const files = new Map();', `
  if (width < 768) {
    for (let i=1; i<=12; i++) rows.push({...rows[0], createdAt:'2025-01-01T00:00:00Z', rowId:'z-post-'+String(i).padStart(2,'0'),
      values:{...rows[0].values, title:'스크롤 확인 글 '+i}});
    for (let i=1; i<=10; i++) comments.push({...comments[0], rowId:'z-post-12', commentId:'reply-'+i,
      content:'스크롤 확인 댓글 '+i});
  }
  const files = new Map();`);
const start = runner.indexOf('      await page.goto(base);');
const end = runner.indexOf('      await context.close();', start);
if (start < 0 || end < 0) throw new Error('QA insertion markers missing');
runner = runner.slice(0,start) + `
      await page.goto(base);
      await page.evaluate(width => {
        document.documentElement.dataset.uiPreferences = 'true';
        document.documentElement.dataset.uiLayout = width < 768 ? 'mobile' : 'desktop';
      }, width);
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
      await page.screenshot({path:join(artifacts,width+'-layout.png')});
      assert.ok(await boardDialog.evaluate(el => el.scrollWidth <= el.clientWidth + 1), 'dialog has no horizontal overflow');
      assert.ok(bounds.width <= 576 + 1, 'maximum width is half of the previous 1152px');
      assert.ok(bounds.height <= ((width < 768 ? 844 : 1080) - 32) / 2 + 1, 'height is bounded to half the viewport');
      assert.equal(await page.locator('[data-state="open"][class*="bg-black/80"]').count(), 0, 'feedback has no dimming backdrop');
      const checkTouchScroll = async () => {
        const scroller = boardDialog.locator('[data-feedback-scroll]');
        const touch = await context.newCDPSession(page);
        const reachBottom = async target => {
          await target.waitFor();
          const box = await scroller.boundingBox();
          const x = box.x + box.width / 2;
          const start = await scroller.evaluate(el => el.scrollTop);
          for (let n=0; n<18; n++) {
            if (await scroller.evaluate(el => el.scrollTop + el.clientHeight >= el.scrollHeight - 2)) break;
            for (let i=0; i<=7; i++) {
              const y = box.y + box.height * (.85 - i/10);
              await touch.send('Input.dispatchTouchEvent', {type:i?'touchMove':'touchStart',touchPoints:[{x,y}]});
              await page.waitForTimeout(16);
            }
            await page.waitForTimeout(110);
            await touch.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
            await page.waitForTimeout(175);
            if (n === 1) assert.ok(await scroller.evaluate(el => el.scrollTop > 0), 'gesture scrolls the active board');
          }
          const metrics = await scroller.evaluate(el => [el.scrollTop,el.clientHeight,el.scrollHeight]);
          assert.ok(metrics[0]>start && metrics[0]+metrics[1]>=metrics[2]-2, 'touch scroll reaches end '+metrics);
          const last = await target.boundingBox();
          assert.ok(last.y >= box.y-1 && last.y+last.height <= box.y+box.height+1, 'last entry is visible '+JSON.stringify({box,last,metrics}));
        };
        const lastPost = boardDialog.getByRole('button',{name:'스크롤 확인 글 12',exact:true});
        await reachBottom(lastPost);
        await lastPost.click();
        await boardDialog.getByRole('heading',{name:'스크롤 확인 글 12',exact:true}).waitFor();
        await reachBottom(boardDialog.getByText('스크롤 확인 댓글 10',{exact:true}));
        await boardDialog.getByRole('button',{name:'목록으로',exact:true}).click();
        await touch.detach();
        console.log('PASS '+width+' touch scroll to last post and last comment');
      }
      if (width < 768) await checkTouchScroll();
      const handle = boardDialog.getByRole('button', {name:'피드백 창 이동',exact:true});
      const resizeHandle = boardDialog.getByRole('button', {name:'피드백 창 크기 조절',exact:true});
      const resizeBy = async (deltaX,deltaY) => {
        const corner = await resizeHandle.boundingBox();
        await page.mouse.move(corner.x+22,corner.y+22);
        await page.mouse.down();
        await page.mouse.move(corner.x+22+deltaX,corner.y+22+deltaY,{steps:5});
        await page.mouse.up();
      };
      const header = await handle.boundingBox();
      await page.mouse.move(header.x + 50, header.y + 20);
      await page.mouse.down();
      await page.mouse.move(header.x + 90, header.y + 65, {steps:5});
      await page.mouse.up();
      const moved = await boardDialog.boundingBox();
      assert.ok(moved.y > bounds.y + 30, 'pointer drag moves the dialog immediately');
      await handle.focus();
      await page.keyboard.press('ArrowUp');
      const keyboardMoved = await boardDialog.boundingBox();
      assert.ok(Math.abs(keyboardMoved.y - moved.y + 16) < 2, 'keyboard moves 16px');
      await page.keyboard.press('Home');
      const reset = await boardDialog.boundingBox();
      assert.ok(Math.abs(reset.y - bounds.y) < 2, 'Home recenters the dialog');
      if (width < 768) {
        const touch = await context.newCDPSession(page);
        const touchHeader = await handle.boundingBox();
        const point = {x:touchHeader.x+50,y:touchHeader.y+20};
        await touch.send('Input.dispatchTouchEvent', {type:'touchStart',touchPoints:[point]});
        await touch.send('Input.dispatchTouchEvent', {type:'touchMove',touchPoints:[{x:point.x+20,y:point.y+60}]});
        await touch.send('Input.dispatchTouchEvent', {type:'touchEnd',touchPoints:[]});
        const touchMoved = await boardDialog.boundingBox();
        assert.ok(touchMoved.y > reset.y+45, 'touch drag moves the dialog');
        await handle.focus();
        await page.keyboard.press('Home');
        await touch.send('Input.dispatchTouchEvent', {type:'touchStart',touchPoints:[point]});
        await touch.send('Input.dispatchTouchEvent', {type:'touchCancel',touchPoints:[]});
        assert.ok((await handle.getAttribute('class')).split(' ').includes('cursor-grab'), 'touch cancel releases dragging state');
        await touch.detach();
      }
      const dragHeader = await handle.boundingBox();
      await page.mouse.move(dragHeader.x + 50, dragHeader.y + 20);
      await page.mouse.down();
      await page.mouse.move(-200,-200,{steps:5});
      await page.mouse.up();
      const clamped = await boardDialog.boundingBox();
      assert.ok(clamped.x >= 11 && clamped.y >= 11, 'drag cannot hide the header outside the viewport');
      await handle.focus();
      await page.keyboard.press('Home');
      const beforeResize = await boardDialog.boundingBox();
      const requestCountBeforeResize = requests.length;
      await resizeBy(-80,-100);
      const smaller = await boardDialog.boundingBox();
      assert.ok(smaller.height < beforeResize.height-80 && smaller.width < beforeResize.width, 'corner drag shrinks both dimensions');
      assert.ok(Math.abs(smaller.x-beforeResize.x)<2 && Math.abs(smaller.y-beforeResize.y)<2, 'resizing anchors the top left');
      await resizeHandle.focus();
      await page.keyboard.press('ArrowRight');
      await page.keyboard.press('ArrowDown');
      const keyboardResized = await boardDialog.boundingBox();
      assert.ok(Math.abs(keyboardResized.width-smaller.width-16)<2 && Math.abs(keyboardResized.height-smaller.height-16)<2, 'keyboard changes size by 16px');
      if (width < 768) {
        const touch = await context.newCDPSession(page);
        const corner = await resizeHandle.boundingBox();
        const point = {x:corner.x+22,y:corner.y+22};
        await touch.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[point]});
        await touch.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x:point.x-12,y:point.y+60}]});
        await touch.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
        const touchResized = await boardDialog.boundingBox();
        assert.ok(touchResized.height > keyboardResized.height+45, 'mobile touch resizes the dialog');
        const cancelCorner = await resizeHandle.boundingBox();
        await touch.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:cancelCorner.x+22,y:cancelCorner.y+22}]});
        await touch.send('Input.dispatchTouchEvent',{type:'touchCancel',touchPoints:[]});
        assert.equal(await resizeHandle.getAttribute('data-resizing'),'false','touch cancellation ends resize');
        await touch.detach();
      }
      await resizeBy(5000,5000);
      const enlarged = await boardDialog.boundingBox();
      assert.ok(enlarged.height > beforeResize.height+50, 'manual size can exceed the compact default');
      assert.ok(enlarged.x+enlarged.width<=width-11 && enlarged.y+enlarged.height<=(width<768?844:1080)-11, 'resize stops at viewport margins');
      assert.equal(requests.length,requestCountBeforeResize,'resizing does not remount or refetch the board');
      await page.screenshot({path:join(artifacts,width+'-feedback-resized.png')});
      await handle.focus();
      await page.keyboard.press('ArrowUp');
      const movedAfterResize = await boardDialog.boundingBox();
      assert.ok(Math.abs(movedAfterResize.height-enlarged.height)<2 && Math.abs(movedAfterResize.y-enlarged.y+16)<2, 'resized dialog retains manual size when moved');
      await page.setViewportSize({width:320,height:500});
      await page.waitForTimeout(100);
      const narrow = await boardDialog.boundingBox();
      assert.ok(narrow.x>=11 && narrow.y>=11 && narrow.x+narrow.width<=309 && narrow.y+narrow.height<=489, 'viewport shrink clamps manual size and position');
      assert.ok(await resizeHandle.isVisible(), 'resize handle stays reachable after viewport shrink');
      await page.setViewportSize({width,height:width<768?844:1080});
      await page.waitForTimeout(100);
      await resizeBy(-5000,-5000);
      const minimum = await boardDialog.boundingBox();
      assert.ok(Math.abs(minimum.width-280)<2 && Math.abs(minimum.height-240)<2,'readable minimum is 280 by 240');
      assert.ok(await boardDialog.evaluate(el=>el.scrollWidth<=el.clientWidth+1),'minimum size has no horizontal overflow');
      await page.screenshot({path:join(artifacts,width+'-feedback-minimum.png')});
      await resizeHandle.focus();
      await page.keyboard.press('Home');
      await page.waitForTimeout(100);
      const restored = await boardDialog.boundingBox();
      assert.ok(Math.abs(restored.width-beforeResize.width)<2 && Math.abs(restored.height-beforeResize.height)<2,'Home restores compact default size');
      await page.setViewportSize({width, height:500});
      await page.waitForTimeout(100);
      const resized = await boardDialog.boundingBox();
      assert.ok(resized.y >= 0 && resized.y + resized.height <= 500, 'viewport resize keeps controls reachable');
      await page.setViewportSize({width, height:width < 768 ? 844 : 1080});
      await page.waitForTimeout(100);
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
      await resizeBy(160,100);
      await page.keyboard.press('Escape');
      await boardDialog.waitFor({state:'hidden'});
      assert.equal(await page.getByRole('textbox', {name:'작업 내용'}).inputValue(),'작성 중인 작업 보존');
      await page.waitForFunction(() => document.activeElement?.tagName === 'BUTTON');
      assert.ok(await page.evaluate(() => document.activeElement?.tagName === 'BUTTON'), 'focus returns to a launcher');
      await openFromToolbar();
      await page.getByRole('button', {name:'모달에서 작성한 이슈',exact:true}).waitFor();
      const reopened = await boardDialog.boundingBox();
      assert.ok(reopened.width<=577 && reopened.height<=((width<768?844:1080)-32)/2+1,'reopening resets manual dimensions');
      assert.ok(Math.abs(reopened.y - ((width < 768 ? 844 : 1080) - reopened.height)/2) < 2, 'reopening recenters the dialog');
      await boardDialog.getByRole('button', {name:'Close',exact:true}).click();
      await boardDialog.waitFor({state:'hidden'});
      await page.getByRole('button', {name:'실험 상세 열기',exact:true}).click();
      const parent = page.getByRole('dialog', {name:'실험 상세',exact:true});
      await parent.getByRole('button', {name:'연구자 게시판',exact:true}).click();
      await boardDialog.waitFor();
      await page.getByRole('button', {name:'모달에서 작성한 이슈',exact:true}).waitFor();
      await page.waitForTimeout(250);
      assert.ok(await boardDialog.evaluate(el => el.contains(document.activeElement)), 'nested board receives focus');
      if (width === 390) await checkTouchScroll();
      await page.keyboard.press('Escape');
      await boardDialog.waitFor({state:'hidden'});
      assert.ok(await parent.isVisible(), 'experiment detail preserved');
      await page.waitForFunction(() => document.querySelector('[role="dialog"]')?.contains(document.activeElement));
      assert.ok(await parent.evaluate(el => el.contains(document.activeElement)), 'focus returns to experiment detail');
      assert.equal(await page.evaluate(() => history.length), originalHistory);
      console.log('PASS '+width+' resizable modal mouse/touch/keyboard/min-max/viewport/reset/move/no-backdrop/board/focus');
` + runner.slice(end);
const filename = path.join(root, 'tests/browser/feedback-modal-fixture-runtime.cjs');
const compiled = new Module(filename, module);
compiled.filename = filename;
compiled.paths = Module._nodeModulePaths(root);
compiled._compile(runner,filename);
