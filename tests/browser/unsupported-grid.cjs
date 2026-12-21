/* Actual UI, hooks and adapters with isolated synthetic API data; no simulation writes. */
const {chromium} = require(process.env.PFM_PLAYWRIGHT_MODULE || 'playwright');
const {build} = require(process.env.PFM_ESBUILD_MODULE || 'esbuild');
const {readFileSync, writeFileSync, mkdirSync} = require('node:fs');
const {createServer} = require('node:http');
const assert = require('node:assert/strict');
const postcss = require('postcss');
const tailwindcss = require('tailwindcss');

(async () => {
  const normal = JSON.parse(readFileSync('tests/fixtures/experiment-quality-report.json'));
  const failed = {...normal, status:'failed', done:0, frame:null, frameStatus:null, summary:null,
    errorCode:'UNSUPPORTED_INPUT', errorMessage:'Only 2D x-z grids with one y layer are supported',
    report:{...normal.report, a1:{...normal.report.a1, label:'unevaluable', evaluated_frames:0, abnormal_frames:0,
      evaluated_time:0, abnormal_time:0, abnormal_time_fraction:null, maximum_abnormal_fraction:null,
      maximum_abnormal_frame:null, first_abnormal_frame:null, first_abnormal_time:null, ending_status:'unknown',
      maximum_spatial_consecutive_frames:0, reasons:['no_valid_measurements']}}};
  let state = failed, bundle, css, posts = 0;
  const server = createServer((req,res) => {
    if (req.url === '/app.js') {res.setHeader('Content-Type','text/javascript');return res.end(bundle);}
    if (req.url === '/') {res.setHeader('Content-Type','text/html');return res.end(`<html lang="ko"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><style>${css}</style><div id="root"></div><script src="/app.js"></script></html>`);}
    const json = value => {res.setHeader('Content-Type','application/json');res.end(JSON.stringify(value));};
    if (req.method !== 'GET') {posts++;res.statusCode=405;return json({error:'Unexpected mutation'});}
    if (req.headers.authorization !== 'Bearer unsupported-grid-local-fixture') {res.statusCode=401;return json({error:'Unauthorized fixture'});}
    if (req.url === '/api/v1/results/fixture/derived-outputs/interface-thickness') return json(state);
    if (req.url.endsWith('/criteria')) return json({a1:normal.report.a1.criteria, solidification:normal.report.solidification.criteria});
    if (req.url === '/api/v1/experiment-quality/capabilities') return json({sessionLinking:true, automaticEvaluation:true});
    if (req.url.startsWith('/api/v1/feedback-forms/form/rows/row/quality-reports')) return json({items:[{
      jobId:'fixture', resultId:'fixture', title:'격자 지원 범위 검증', status:state.status, message:null,
      updatedAt:state.updatedAt, hasGraph:state.status==='completed', analysis:state}],page:1,size:10,total:1});
    if (req.url.endsWith('/files/thickness_vs_frame.png')) {
      res.setHeader('Content-Type','image/png');
      return res.end(Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jZWQAAAAASUVORK5CYII=','base64'));
    }
    res.statusCode=404;json({error:'Unknown fixture endpoint'});
  });
  await new Promise(resolve => server.listen(0,'127.0.0.1',resolve));
  const origin = `http://127.0.0.1:${server.address().port}`;
  let browser;
  try {
    bundle = (await build({entryPoints:['tests/fixtures/UnsupportedGridSurface.tsx'],bundle:true,write:false,
      platform:'browser',jsx:'automatic',define:{'process.env.NODE_ENV':'"production"',
        'process.env':JSON.stringify({NEXT_PUBLIC_PFM_API_BASE_URL:origin})}})).outputFiles[0].text;
    css = (await postcss([tailwindcss({config:'./tailwind.config.ts',content:['./components/**/*.{ts,tsx}','./tests/fixtures/UnsupportedGridSurface.tsx']})])
      .process(readFileSync('app/globals.css','utf8').replace(/^@import.*$/gm,'').replace(/@font-face\s*\{[^}]*\}/g,''),{from:undefined})).css + readFileSync('app/ui-preferences.css','utf8');
    browser = await chromium.launch({headless:true,executablePath:process.env.PFM_CHROMIUM_PATH});
    const artifacts='test-results/unsupported-grid';mkdirSync(artifacts,{recursive:true});
    const results=[];
    for (const width of [320,390,1440]) for (const scenario of ['unsupported','other-input','completed']) {
      state=scenario==='completed' ? normal : scenario==='unsupported' ? failed : {...failed,errorMessage:'Unsupported BCTYPE: ADIABATIC_XY'};
      const context=await browser.newContext({viewport:{width,height:900},hasTouch:width<768});
      const page=await context.newPage(); const errors=[];page.on('pageerror',error=>errors.push(error.message));
      await page.route('**/*',route=>new URL(route.request().url()).origin===origin ? route.continue() : route.abort());
      await page.goto(origin);
      const board=page.getByRole('region',{name:'연결된 실행의 품질 보고서'});
      await board.getByText('격자 지원 범위 검증',{exact:true}).waitFor();
      if(scenario==='unsupported') {
        await page.getByLabel('계산 품질 평가 불가 · 2D 전용',{exact:true}).waitFor();
        await board.getByText('A1 평가 불가 · 2D 전용',{exact:true}).waitFor();
        assert.equal(await board.getByText(/y축 격자가 1개인/).first().isVisible(),true);
      }
      await board.getByText('판정 근거와 응고 결과',{exact:true}).click();
      await board.getByRole('heading',{name:'응고 결과 확인',exact:true}).waitFor();
      assert.equal(await board.evaluate(el=>el.scrollWidth<=el.clientWidth+1),true);
      await page.screenshot({path:`${artifacts}/${scenario}-board-${width}.png`,fullPage:true});
      await page.getByRole('button',{name:'실행 품질 평가',exact:true}).click();
      const dialog=page.getByRole('dialog',{name:'실행 품질 평가',exact:true});
      await dialog.getByRole('heading',{name:/A1 계면 품질/}).waitFor();
      await dialog.getByRole('heading',{name:'응고 결과 확인',exact:true}).waitFor();
      await dialog.evaluate(async element => {await Promise.all(element.getAnimations().map(animation => animation.finished));});
      if(scenario==='unsupported') {
        assert.match(await dialog.getByRole('alert').innerText(),/3D 출력은 지원하지 않습니다/);
        assert.equal(await dialog.getByText('발생 없음',{exact:true}).count(),0);
        assert.equal(await dialog.getByText('최대 이상 계면 비율',{exact:true}).count(),0);
        assert.equal(await dialog.getByText(/최종 7.6%/).count(),1);
        assert.equal(await dialog.getByRole('button',{name:'계면 두께 그래프 PNG',exact:true}).count(),0);
      } else if(scenario==='other-input') {
        assert.equal(await dialog.getByRole('alert').innerText(),'Unsupported BCTYPE: ADIABATIC_XY');
        assert.equal(await dialog.getByText(/3D 출력은 지원하지 않습니다/).count(),0);
      } else {
        assert.equal(await dialog.getByText('60% · 프레임 20',{exact:true}).count(),1);
        assert.equal(await dialog.getByRole('button',{name:'계면 두께 그래프 PNG',exact:true}).count(),1);
      }
      const box=await dialog.boundingBox();assert.ok(box.x>=0 && box.x+box.width<=width+1);
      assert.equal(await dialog.evaluate(el=>el.scrollWidth<=el.clientWidth+1),true);
      assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
      await page.screenshot({path:`${artifacts}/${scenario}-dialog-${width}.png`,fullPage:true});
      assert.deepEqual(errors,[]);assert.equal(posts,0);
      results.push({width,scenario,posts,horizontalOverflow:false});await context.close();
    }
    writeFileSync(`${artifacts}/results.json`,JSON.stringify(results,null,2));console.log(JSON.stringify({artifacts,results}));
  } finally {await browser?.close();await new Promise(resolve=>server.close(resolve));}
})().catch(error=>{console.error(error);process.exitCode=1;});
