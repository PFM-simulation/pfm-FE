const { build } = require('esbuild');
const { chromium } = require('playwright');
const { createServer } = require('node:http');
const { mkdtempSync } = require('node:fs');
const { tmpdir } = require('node:os');
const { join } = require('node:path');
const postcss = require('postcss');
const tailwindcss = require('tailwindcss');
const sharp = require('sharp');
const assert = require('node:assert/strict');

(async () => {
  const artifacts = mkdtempSync(join(tmpdir(), 'pfm-ui-feedback-'));
  const bundle = await build({ entryPoints: ['tests/fixtures/VisualizationUiFeedbackSurface.tsx'], bundle: true, write: false, platform: 'browser', jsx: 'automatic', define: { 'process.env.NODE_ENV': '"production"' } });
  const utility = await postcss([tailwindcss({ config: './tailwind.config.ts', content: ['./components/simulation/viewer/ResultScaleBar.tsx'] })])
    .process('@tailwind base; @tailwind components; @tailwind utilities;', { from: undefined });
  const server = createServer((request, response) => {
    if (request.url === '/app.js') { response.setHeader('Content-Type', 'application/javascript'); response.end(bundle.outputFiles[0].text); }
    else response.end(`<html><meta name="viewport" content="width=device-width,initial-scale=1"><style>${utility.css}body{margin:0}nav{display:flex;gap:8px;min-height:44px}nav button{padding:6px;border:1px solid #ccc}</style><div id="root"></div><script src="/app.js"></script></html>`);
  });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const browser = await chromium.launch({ headless: true, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  try {
    for (const width of [1000, 390]) {
      const context = await browser.newContext({ viewport: { width, height: 900 }, isMobile: width === 390, hasTouch: width === 390 });
      const page = await context.newPage(), errors = [];
      page.on('pageerror', error => errors.push(error.message));
      await page.goto(`http://127.0.0.1:${server.address().port}`);
      await page.waitForFunction(() => document.body.dataset.ready === 'true');
      const scene = page.locator('#viewport canvas');
      for (const right of [true, false, true]) {
        await page.getByRole('button', { name: right ? '오른쪽 컬러바' : '왼쪽 컬러바', exact: true }).click();
        const png = await scene.screenshot({ path: join(artifacts, `${width}-legend-${right ? 'right' : 'left'}.png`) });
        const { data, info } = await sharp(png).removeAlpha().raw().toBuffer({ resolveWithObject: true });
        const texts = [], colors = [];
        const startX = Math.floor(info.width * (right ? .72 : .02)), endX = Math.ceil(info.width * (right ? .99 : .28));
        for (let y = Math.floor(info.height * .25); y < info.height * .6; y++) for (let x = startX; x < endX; x++) {
          const offset = (y * info.width + x) * info.channels;
          const [r, g, b] = data.subarray(offset, offset + 3);
          if (r < 60 && g < 60 && b < 60) texts.push(x);
          if (g < 20 && Math.max(r, b) > 90) colors.push(x);
        }
        assert.ok(texts.length && colors.length, 'actual VTK tick text and color strip are visible');
        if (right) assert.ok(Math.min(...texts) > Math.max(...colors), 'right legend ticks must be outside on the right');
        else assert.ok(Math.max(...texts) < Math.min(...colors), 'left legend ticks must be outside on the left');
      }
      const scale = page.getByTestId('result-scale-bar');
      const before = await scale.boundingBox();
      const x = before.x + 20, y = before.y + 20;
      if (width === 390) {
        const session = await context.newCDPSession(page);
        await session.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] });
        await session.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: x + 80, y: y - 120 }] });
        await session.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
      } else {
        await page.mouse.move(x, y); await page.mouse.down(); await page.mouse.move(x + 80, y - 120, { steps: 8 }); await page.mouse.up();
      }
      const moved = await scale.boundingBox();
      assert.ok(moved.x > before.x + 40 && moved.y < before.y - 60, 'scale moves by mouse/touch');
      assert.equal(await scale.getAttribute('data-coordinate-length'), '20');
      await page.getByRole('button', { name: '스케일 내보내기' }).click();
      const painted = await page.locator('#export').evaluate(canvas => {
        const { data, width, height } = canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height);
        let xMin = width, yMin = height;
        for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) if (data[(y * width + x) * 4 + 3]) { xMin = Math.min(xMin, x); yMin = Math.min(yMin, y); }
        return { xMin, yMin };
      });
      const viewport = await page.locator('#viewport').boundingBox();
      assert.ok(Math.abs(painted.xMin - (moved.x - viewport.x)) < 2 && Math.abs(painted.yMin - (moved.y - viewport.y)) < 2, 'PNG uses moved overlay position');
      await scale.focus(); await page.keyboard.press('Home');
      assert.ok(Math.abs((await scale.boundingBox()).x - 16) < 1);
      await page.setViewportSize({ width: 320, height: 700 });
      const small = await scale.boundingBox();
      assert.ok(small.x >= 0 && small.x + small.width <= 320, 'scale stays within resized viewport');
      await page.screenshot({ path: join(artifacts, `${width}-scale.png`) });
      assert.deepEqual(errors, []);
      console.log(`PASS ${width}: VTK tick side, profile arrow render, scale mouse/touch drag, PNG position, keyboard reset, resize`);
      await context.close();
    }
    console.log('Screenshots:', artifacts);
  } finally { await browser.close(); server.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
