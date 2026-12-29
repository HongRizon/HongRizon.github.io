// Check that the complete table and the optional reproducibility view work
// without a mouse or an external network, including in a static document.
const { chromium } = require('./runner.js');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const assert = require('node:assert/strict');
const file = pathToFileURL(path.resolve(__dirname, '..', 'usdkrw.html')).href;
const out = path.resolve(__dirname, 'out');
const widths = [320, 340, 359, 360, 375, 390, 412, 420, 421, 480, 600, 740, 741, 768, 820, 980, 1280, 1440];

(async () => {
  const browser = await chromium.launch();
  try {
    for (const javaScriptEnabled of [true, false]) {
      const ctx = await browser.newContext({ offline: true, javaScriptEnabled, hasTouch: true,
        colorScheme: javaScriptEnabled ? 'light' : 'dark', reducedMotion: 'reduce' });
      const page = await ctx.newPage();
      const errors = [];
      page.on('pageerror', e => errors.push(e.message));
      page.setDefaultTimeout(4000);
      await page.goto(file);
      await page.evaluate(() => document.fonts.ready);
      if (javaScriptEnabled) await page.locator('.chart-ready').waitFor();
      for (const id of ['method','forecast-data']) {
        const disclosure = page.locator('#' + id);
        assert.equal(await disclosure.getAttribute('open'), null);
        await disclosure.locator('summary').press('Enter');
      }
      const scroll = page.locator('.table-scroll');
      const open = page.locator('#method [popovertarget]');
      const note = page.locator('#replication');
      for (const width of widths) {
        await page.setViewportSize({ width, height: width > 780 ? 900 : 720 });
        const ok = await page.evaluate(() => {
          const scroll = document.querySelector('.table-scroll');
          const downloads = [...document.querySelectorAll('.downloads a')];
          return document.documentElement.scrollWidth <= innerWidth &&
            scroll.scrollWidth <= scroll.clientWidth && scroll.scrollHeight > scroll.clientHeight &&
            document.querySelectorAll('#forecast-body tr').length === 20 &&
            document.querySelectorAll('thead th[scope=col]').length === 4 &&
            document.querySelectorAll('tbody th[scope=row]').length === 20 &&
            [...document.querySelectorAll('th,td')].every(c => c.scrollWidth <= c.clientWidth + 1) &&
            [...document.querySelectorAll('.sources a')].every(a => a.getBoundingClientRect().height >= 32) &&
            downloads.length === 3 && downloads.every(a => a.getBoundingClientRect().height >= 44);
        });
        assert.ok(ok, 'All headers, data and downloads fit at ' + width);
        await open.tap();
        await note.waitFor();
        assert.ok(await note.evaluate(n => n.scrollWidth <= n.clientWidth && n.getBoundingClientRect().width <= innerWidth),
          'Results fit at ' + width);
        if (width === 320 || width === 390 || width === 1440) {
          const mode = javaScriptEnabled ? 'light' : 'static-dark';
          await note.screenshot({path: path.join(out, 'replication-' + mode + '-' + width + '.png')});
          await page.keyboard.press('Escape');
          await note.waitFor({state:'hidden'});
          await page.locator('.disclosures').screenshot({path: path.join(out, 'details-' + mode + '-' + width + '.png')});
        } else {
          await note.locator('button').tap();
          await note.waitFor({state:'hidden'});
        }
      }
      await page.setViewportSize({width:320, height:640});
      await page.evaluate(()=>document.documentElement.style.fontSize='150%');
      assert.ok(await scroll.evaluate(el => el.scrollWidth <= el.clientWidth), '320px table with enlarged text');
      await page.evaluate(()=>document.documentElement.style.removeProperty('font-size'));
      await scroll.scrollIntoViewIfNeeded();
      await scroll.press('End');
      // Poll from Node even when the browser disables page scripts.
      for (let i = 0; i < 50; i++) {
        if (await scroll.evaluate(el => el.scrollTop + el.clientHeight >= el.scrollHeight - .5)) break;
        await new Promise(resolve => setTimeout(resolve, 40));
      }
      assert.ok(await scroll.evaluate(el => {
        const header = el.querySelector('thead th').getBoundingClientRect();
        const row = el.querySelector('tbody tr:last-child').getBoundingClientRect();
        return header.top >= el.getBoundingClientRect().top - 1 && row.top > header.bottom &&
          row.bottom <= el.getBoundingClientRect().bottom + 1;
      }), 'Header and final row stay visible');
      await open.press('Enter');
      await note.waitFor();
      assert.deepEqual(await note.locator('dd:last-child').allTextContents(), await page.locator('.coverage bdi').allTextContents());
      await page.keyboard.press('Escape');
      await note.waitFor({state:'hidden'});
      assert.deepEqual(errors, []);
      await ctx.close();
      console.log(widths.length + ' detail widths passed, JS=' + javaScriptEnabled);
    }
  } finally { await browser.close(); }
})().catch(e => { console.error(e); process.exitCode = 1; });
