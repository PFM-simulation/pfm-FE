/* Real UI and authenticated adapters, using artifacts produced by the real Lab test worker. */
const {chromium} = require(process.env.PFM_PLAYWRIGHT_MODULE || 'playwright');
const {build} = require(process.env.PFM_ESBUILD_MODULE || 'esbuild');
const {readFileSync, writeFileSync, mkdtempSync} = require('node:fs');
const {join} = require('node:path');
const {tmpdir} = require('node:os');
const {createServer} = require('node:http');
const assert = require('node:assert/strict');
const postcss = require('postcss');
const tailwindcss = require('tailwindcss');
(async () => {
  const source = process.argv[2];
  const report = JSON.parse(readFileSync(join(source, 'quality-report.json')));
  const summary = Object.fromEntries(Object.entries(JSON.parse(readFileSync(join(source, 'result.json'))))
    .map(([key,value]) => [key.replace(/_([a-z])/g, (_,letter) => letter.toUpperCase()), value]));
  const artifacts = mkdtempSync(join(tmpdir(), 'pfm-automatic-quality-browser-'));
  const base = '/api/v1/results/fixture/derived-outputs/interface-thickness';
  let bundle, css, settings, posts = 0, puts = 0, polls = 0, queued = false, reportExists = false;
  const state = status => ({status, createdAt: '2026-12-21T00:00:00Z', updatedAt: '2026-12-21T00:00:00Z',
    done: status === 'completed' ? summary.nFrames : 0, total: summary.nFrames, frame: status === 'completed' ? 11 : null,
    frameStatus: null, errorCode: null, errorMessage: null, summary: status === 'completed' ? summary : null,
    report: status === 'completed' ? report : null});
  const server = createServer(async (req,res) => {
    try {
      if (req.url.startsWith('/api/')) assert.equal(req.headers.authorization, 'Bearer automatic-quality-local-fixture');
      let body = ''; for await (const part of req) body += part;
      const send = value => {res.setHeader('Content-Type','application/json'); res.end(JSON.stringify(value));};
      if (req.url === '/app.js') {res.setHeader('Content-Type','text/javascript');return res.end(bundle);}
      if (req.url.startsWith('/api/v1/jobs/job')) return send({resultId:'fixture'});
      if (req.url === base + '/criteria') {
        if (req.method === 'PUT') { settings = JSON.parse(body); puts++; }
        return send(settings);
      }
      if (req.url === base) {
        if (req.method === 'POST') {posts++; reportExists = true; queued = true; polls = 0; res.statusCode = 202;return send(state('queued'));}
        if (!reportExists) {res.statusCode = 404; return send({error:{code:'NOT_FOUND',message:'아직 계면 두께 분석을 요청하지 않았습니다.',details:{upstreamStatus:404}}});}
        polls++; if (queued && polls < 2) return send(state('running'));
        queued = false; return send(state('completed'));
      }
      if (req.url.startsWith(base + '/files/')) {
        const name = req.url.slice((base + '/files/').length);
        assert.ok(['summary.json','frames.csv','points.csv','thickness_vs_frame.png'].includes(name));
        res.setHeader('Content-Type', name.endsWith('.png') ? 'image/png' : name.endsWith('.csv') ? 'text/csv' : 'application/json');
        res.setHeader('Content-Disposition',`attachment; filename="${name}"`);
        return res.end(readFileSync(join(source,name)));
      }
      assert.equal(req.url, '/');
      settings = {a1: report.a1.criteria, solidification: report.solidification.criteria}; posts = 0; puts = 0; reportExists = false; queued = false;
      res.setHeader('Content-Type','text/html');res.end(`<html lang="ko"><head><meta name="viewport" content="width=device-width,initial-scale=1"><style>${css}</style></head><body><div id="root"></div><script src="/app.js"></script></body></html>`);
    } catch (error) {res.statusCode = 500;res.end(error.message);}
  });
  await new Promise(resolve => server.listen(0,'127.0.0.1',resolve));
  const origin = `http://127.0.0.1:${server.address().port}`;
  let browser;
  try {
    const built = await build({entryPoints:['tests/fixtures/AutomaticRunQualitySurface.tsx'],bundle:true,write:false,platform:'browser',jsx:'automatic',define:{'process.env.NODE_ENV':'"production"','process.env':JSON.stringify({NEXT_PUBLIC_PFM_API_BASE_URL:origin})}});
    bundle = built.outputFiles[0].text;
    css = (await postcss([tailwindcss({config:'./tailwind.config.ts',content:['./components/simulation/run-quality/*.{ts,tsx}','./components/simulation/archive/RunQualityDialog.tsx','./components/ui/*.{ts,tsx}','./tests/fixtures/AutomaticRunQualitySurface.tsx']})]).process(readFileSync('app/globals.css','utf8').replace(/^@import.*$/gm,'').replace(/@font-face\s*\{[^}]*\}/g,''), {from:undefined})).css + readFileSync('app/ui-preferences.css','utf8');
    browser = await chromium.launch({headless:true,executablePath:process.env.PFM_CHROMIUM_PATH});
    const results = [];
    for (const width of [320,375,1440]) {
      const context = await browser.newContext({viewport:{width,height:900},hasTouch:width < 768,acceptDownloads:true});
      await context.addInitScript(() => Object.defineProperty(window, 'showSaveFilePicker', {value: undefined, configurable: true}));
      const page = await context.newPage();const errors = [];page.on('pageerror', e => errors.push(e.message));
      await page.goto(origin);
      await page.getByLabel('계산 품질 미평가', {exact:true}).waitFor();
      assert.equal(posts,0);
      await page.getByRole('button',{name:'실행 품질 평가',exact:true}).click();
      const dialog = page.getByRole('dialog',{name:'실행 품질 평가',exact:true});
      await dialog.getByRole('heading',{name:'A1 계면 품질 정상'}).waitFor();
      await dialog.getByRole('heading',{name:'응고 결과 확인'}).waitFor();
      await dialog.getByText(({normal:'종료 시 정상 범위',abnormal:'종료 시 이상 유지',unknown:'종료 상태 확인 불가'})[report.a1.ending_status],{exact:true}).waitFor();
      assert.equal(posts,1);
      await page.keyboard.press('Escape');
      await page.getByRole('button',{name:'실행 품질 평가',exact:true}).click();
      await dialog.getByRole('heading',{name:'A1 계면 품질 정상'}).waitFor();
      assert.equal(posts,1);
      assert.equal(await dialog.getByText('Scheil',{exact:false}).count(),0);
      const bounds = await dialog.boundingBox(); assert.ok(bounds.x >= 0 && bounds.x + bounds.width <= width + 1);
      assert.equal(await dialog.evaluate(el => el.scrollWidth <= el.clientWidth + 1),true);
      assert.equal(await dialog.getByRole('button',{name:'프레임 CSV'}).count(),0);
      for (const [name,original] of [['요약 JSON','summary.json'],['측정점별 계면 두께 CSV','points.csv'],['계면 두께 그래프 PNG','thickness_vs_frame.png']]) {
        const download = page.waitForEvent('download');await dialog.getByRole('button',{name,exact:true}).click();
        const file = await download; assert.equal(await file.failure(),null); assert.deepEqual(readFileSync(await file.path()), readFileSync(join(source,original)));
        assert.equal(file.suggestedFilename(), 'Al-10Si-1.0Mg_case4_'+(original==='points.csv'?'interface_thickness_by_point.csv':original));
      }
      await dialog.getByText('케이스별 판정 기준 설정',{exact:true}).click();
      await dialog.getByLabel('기대 상 이름',{exact:false}).fill('Si, Mg2Si');
      await dialog.getByRole('button',{name:'기준 저장',exact:true}).click();
      await dialog.getByText('기준을 저장했습니다.',{exact:false}).waitFor();assert.equal(puts,1);assert.equal(posts,1);
      await dialog.getByRole('button',{name:'다시 분석',exact:true}).click();
      await page.waitForFunction(() => document.body.textContent.includes('평가 중'));
      await dialog.getByRole('heading',{name:'A1 계면 품질 정상'}).waitFor();assert.equal(posts,2);
      await page.screenshot({path:join(artifacts,`${width}.png`),fullPage:true});
      assert.deepEqual(errors,[]);results.push({width,downloads:3,posts,puts,horizontalOverflow:false});
      await context.close();
    }
    writeFileSync(join(artifacts,'results.json'),JSON.stringify(results,null,2));console.log(JSON.stringify({artifacts,results}));
  } finally {await browser?.close();await new Promise(resolve => server.close(resolve));}
})().catch(error => {console.error(error);process.exitCode=1;});
