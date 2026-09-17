/* Run against a production Next server: node tests/browser/home-capabilities.cjs [baseURL]. */
const assert = require('node:assert/strict');
const { mkdirSync } = require('node:fs');
const { chromium } = require('playwright');

const base = process.argv[2] || 'http://localhost:3127';
const titles = ['Phase-Field Modeling', 'CALPHAD Thermodynamics', 'High-Performance Computing', 'AI Materials Design'];
// The production CMS currently sends a separate empty object as every card ID.
const content = {
  hero: { title: 'CMSL', subtitle: 'Materials research', recruitment_text: 'Contact' },
  capabilities: titles.map((title, index) => ({ id: {}, title, description: `Details for ${title}`, bgImage_asset_id: index + 1 })),
  research_topics: [], research_highlights: [],
};

(async () => {
  const browser = await chromium.launch({ headless: true });
  mkdirSync('test-results/home-capabilities', { recursive: true });
  try {
    for (const [width, height, reducedMotion] of [[1920, 1080, 'no-preference'], [1440, 900, 'no-preference'], [390, 844, 'no-preference'], [360, 640, 'no-preference'], [390, 844, 'reduce']]) {
      const page = await browser.newPage({ viewport: { width, height }, hasTouch: width < 768, reducedMotion });
      const errors = [];
      page.on('pageerror', error => errors.push(error.message));
      page.on('console', message => { if (/same key|unique.*key/.test(message.text())) errors.push(message.text()); });
      await page.route('**/api/v1/cms/**', route => {
        const path = new URL(route.request().url()).pathname;
        if (path.includes('/assets/')) return route.fulfill({ contentType: 'image/svg+xml', body: '<svg xmlns="http://www.w3.org/2000/svg" width="200" height="200"><rect width="200" height="200" fill="#203e65"/></svg>' });
        return route.fulfill({ json: path.endsWith('/pages/home') ? { pageKey: 'home', content } : { items: [], page: 1, size: 4, total: 0 } });
      });
      await page.goto(base);
      const cards = page.locator('button[aria-controls^="capability-detail-"]');
      await cards.first().waitFor();
      assert.equal(await cards.count(), 4);
      const targets = await cards.evaluateAll(nodes => nodes.map(node => node.getAttribute('aria-controls')));
      assert.equal(new Set(targets).size, 4, 'Each card must have a distinct detail/animation identity');
      for (let cycle = 0; cycle < 2; cycle++) {
        for (let index = 0; index < titles.length; index++) {
          const card = cards.nth(index);
          await card.scrollIntoViewIfNeeded();
          if (width < 768) await card.tap();
          else if (cycle === 0) await card.hover();
          else { await card.focus(); await card.press('Enter'); }
          const details = page.getByRole('region', { name: `${titles[index]} capability details` });
          await details.waitFor();
          assert.equal(await details.getAttribute('id'), targets[index]);
          await details.getByRole('heading', { name: titles[index], exact: true }).waitFor();
          const close = details.getByRole('button', { name: /^Close / });
          if (width < 768) await close.tap(); else await close.click();
          await page.mouse.move(0, 0);
          await details.waitFor({ state: 'detached' });
          await page.waitForFunction(() => {
            const buttons = [...document.querySelectorAll('button[aria-controls^="capability-detail-"]')];
            return buttons.length === 4 && buttons.every(button => {
              const title = button.querySelector('h3');
              const style = getComputedStyle(button);
              return button.getAttribute('aria-expanded') === 'false' && button.tabIndex === 0
                && Number(style.opacity) > 0.99 && style.visibility !== 'hidden'
                && title && Number(getComputedStyle(title).opacity) > 0.99;
            });
          });
        }
      }
      await cards.first().scrollIntoViewIfNeeded();
      await page.screenshot({ path: `test-results/home-capabilities/${width}-${reducedMotion}.png` });
      assert.deepEqual(errors, []);
      console.log(`${width}x${height} ${reducedMotion}: all four cards restore after two open/close cycles`);
      await page.close();
    }
  } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
