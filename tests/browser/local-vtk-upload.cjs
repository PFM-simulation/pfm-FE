const { chromium } = require('playwright');
const fs = require('node:fs');
const assert = require('node:assert/strict');
// Run with PFM_TEST_AUTH_FILE pointing to a private JSON file containing username/password.
// Credentials and authenticated storage must never be committed.
const path = process.env.PFM_TEST_ARTIFACTS || fs.mkdtempSync(require('node:path').join(require('node:os').tmpdir(), 'pfm-vtk-import-'));
const authFile = process.env.PFM_TEST_AUTH_FILE;
assert.ok(authFile, 'Set PFM_TEST_AUTH_FILE to a private test-account JSON file');
fs.mkdirSync(path, { recursive: true });
const origin = process.env.PFM_TEST_ORIGIN || 'http://127.0.0.1:3118';
const output = process.env.PFM_TEST_LABEL || 'local';
const fixture = value => '# vtk DataFile Version 3.0\nknown XZ plane\nASCII\nDATASET STRUCTURED_POINTS\nFIELD metadata 1\nTIME 1 1 double\n' + (value / 10) + '\nDIMENSIONS 3 1 2\nORIGIN 0 0 0\nSPACING 1 1 1\nPOINT_DATA 6\nSCALARS temperature double\nLOOKUP_TABLE default\n' + [0,1,2,3,4,5].map(i=>value+i).join(' ') + '\nVECTORS velocity double\n1 2 3 4 5 6 7 8 9 10 11 12 13 14 15 16 17 18\nCELL_DATA 2\nSCALARS phase float\nLOOKUP_TABLE default\n0.25 0.75\n';
const upload = (name, content) => ({name, mimeType: 'application/octet-stream', buffer: Buffer.from(content)});
(async () => {
 const browser = await chromium.launch({headless:true,executablePath:process.env.PFM_BROWSER_EXECUTABLE,args:['--no-sandbox','--disable-dev-shm-usage','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
 try {
  for (const [width,height] of [[1440,1000],[390,844],[320,640]]) {
   const context = await browser.newContext({viewport:{width,height},hasTouch:width<768,isMobile:width<768});
   const page = await context.newPage(); page.setDefaultTimeout(30000);
   const errors = []; page.on('pageerror', error => errors.push(error.message));
   await page.goto(origin+'/simulation2',{waitUntil:'domcontentloaded',timeout:90000});
   await page.locator('input[name=userId]').waitFor();
   await page.waitForTimeout(2000);
   const auth = JSON.parse(fs.readFileSync(authFile,'utf8'));
   await page.locator('input[name=userId]').fill(auth.username);
   await page.locator('input[name=password]').fill(auth.password);
   await page.getByRole('button',{name:'로그인',exact:true}).click();
   await page.waitForTimeout(3000);
   await page.locator('[data-workbench-tab="vtkUpload"]').waitFor({state:'attached'});
   await page.waitForTimeout(1500);
   if (await page.getByRole('button',{name:'건너뛰기',exact:true}).count()) await page.getByRole('button',{name:'건너뛰기',exact:true}).click();
   if (await page.locator('[role=dialog]').count()) { await page.keyboard.press('Escape'); }
   await page.locator('[data-workbench-tab="vtkUpload"]').click();
   const root = page.locator('[data-local-vtk-upload]'); await root.waitFor();
   if (width < 768) {
    const navigation = page.locator('[data-workbench-bottom-navigation]');
    const bounds = await navigation.boundingBox();
    for (const tab of await navigation.locator('[role=tab]').all()) {
      const rect = await tab.boundingBox();
      assert.ok(rect && rect.y >= bounds.y-1 && rect.y+rect.height <= height+1, 'every mobile tab fits one row');
    }
    const floating = page.locator('[data-floating-chat-trigger]');
    if (await floating.count()) { const rect = await floating.boundingBox(); assert.ok(rect.y + rect.height < bounds.y, 'floating chat clears navigation'); }
   }
   const input = root.locator('input[type=file]').first();
   await input.setInputFiles([upload('frame10.vtk',fixture(100)),upload('frame2.vtk',fixture(10))]);
   await root.locator('[data-vtk-ready=true]').waitFor();
   assert.equal(await root.locator('[data-vtk-scalar-range]').getAttribute('data-vtk-scalar-range'),'10,15');
   const selectors = root.locator('select');
   await selectors.first().selectOption('["cell","phase"]');
   await root.locator('[data-vtk-ready=true]').waitFor();
   assert.equal(await root.locator('[data-vtk-scalar-range]').getAttribute('data-vtk-scalar-range'),'0.25,0.75');
   await selectors.first().selectOption('["point","velocity"]');
   await root.locator('select').nth(1).selectOption({value:'2'});
   await root.locator('[data-vtk-ready=true]').waitFor();
   assert.equal(await root.locator('[data-vtk-scalar-range]').getAttribute('data-vtk-scalar-range'),'3,18');
   await root.getByRole('button',{name:'다음 프레임',exact:true}).click();
   await root.locator('[data-vtk-frame-position="1"]').waitFor();
   await root.locator('[data-vtk-ready=true]').waitFor();
   assert.equal(await root.locator('select').nth(1).inputValue(),'2');
   await selectors.first().selectOption('["point","temperature"]');
   await root.locator('[data-vtk-ready=true]').waitFor();
   assert.equal(await root.locator('[data-vtk-scalar-range]').getAttribute('data-vtk-scalar-range'),'100,105');
   await page.screenshot({path:path+'/'+output+'-'+width+'-frames.png'});
   const png = await root.locator('canvas').screenshot();
   const sharp = require('sharp');
   const pixels = await sharp(png).removeAlpha().raw().toBuffer({resolveWithObject:true});
   let colored = 0;
   for (let i=0;i<pixels.data.length;i+=pixels.info.channels) if (Math.max(...pixels.data.subarray(i,i+3))>60 && Math.max(...pixels.data.subarray(i,i+3))-Math.min(...pixels.data.subarray(i,i+3))>30) colored++;
   assert.ok(colored>pixels.info.width*pixels.info.height*0.01, 'nonempty XZ colored surface');
   const size = await root.locator('canvas').evaluate(el=>({width:el.width,height:el.height,bounds:el.getBoundingClientRect().toJSON()}));
   assert.ok(size.width>100 && size.height>100, 'canvas visible '+JSON.stringify(size));
   const fit=await page.evaluate(()=>({width:innerWidth,scroll:document.documentElement.scrollWidth})); assert.ok(fit.scroll<=fit.width+1,JSON.stringify(fit));
   await input.setInputFiles([upload('bad.pvtk','<File version="pvtk-1.0" numberOfPieces="1"><Piece fileName="missing.vtk"/></File>')]);
   await root.getByText(/missing.vtk 조각을/).waitFor();
   assert.equal(await root.locator('[data-vtk-scalar-range]').getAttribute('data-vtk-scalar-range'),'100,105');
   await input.setInputFiles([upload('scene.pvtk','<File version="pvtk-1.0" numberOfPieces="2"><Piece fileName="a.vtk"/><Piece fileName="b.vtk"/></File>'),upload('a.vtk',fixture(1)),upload('b.vtk',fixture(10))]);
   await root.locator('[data-vtk-scalar-range="1,15"]').waitFor();
   await root.locator('[data-vtk-ready=true]').waitFor();
   assert.equal(await root.locator('input[type=range]').count(),0);
   await root.getByText('조각의 시간값이 누락되거나 서로 달라 프레임 시간을 지정하지 않았습니다.').waitFor();
   await page.screenshot({path:path+'/'+output+'-'+width+'-parallel.png'});
   await input.setInputFiles([upload('frame2.vtk',fixture(10)),upload('frame10.vtk',fixture(100))]);
   await root.locator('[data-vtk-frame-position="0"]').waitFor();
   await root.locator('[data-vtk-ready=true]').waitFor();
   await root.getByRole('button',{name:'프레임 재생',exact:true}).click();
   await root.locator('[data-vtk-frame-position="1"]').waitFor();
   await root.locator('[data-vtk-ready=true]').waitFor();
   await root.getByRole('button',{name:'프레임 재생',exact:true}).waitFor();
   console.log(JSON.stringify({viewport:[width,height],status:'passed',canvas:[size.width,size.height],errors}));
   assert.equal(errors.length,0,errors.join('\n'));
   await context.close();
  }
 } finally {await browser.close();}
})().catch(error=>{console.error(error.message);process.exitCode=1});
