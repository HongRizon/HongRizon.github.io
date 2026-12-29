const { chromium } = require('./runner.js');
const assert = require('node:assert/strict');
const path = require('path');
const fs = require('fs');

const axeSrc = fs.readFileSync(require.resolve('axe-core/axe.min.js'), 'utf8');
(async () => {
  const browser = await chromium.launch();
  let total = 0;
  for (const scheme of ['light', 'dark']) {
    for (const name of ['index','usdkrw']) for(const width of [390,1280]){
      const file = require('node:url').pathToFileURL(path.resolve(__dirname,'..',name+'.html')).href;
      const ctx = await browser.newContext({ viewport: { width, height: 900 }, colorScheme: scheme === 'light' ? 'dark' : 'light', reducedMotion: 'reduce' });
      const page = await ctx.newPage();
      await page.goto(file);
      await page.evaluate(async()=>{document.querySelectorAll('details').forEach(el=>el.open=true);await document.fonts.ready});
      // Scan the requested mode with the system reset action visible.
      await page.locator('header button.mode').click();
      assert.equal(await page.evaluate(() => getComputedStyle(document.documentElement).colorScheme), scheme);
      assert.ok(await page.isVisible('footer .theme-reset'));
      await page.waitForTimeout(120);
      await page.addScriptTag({ content: axeSrc });
      const res = await page.evaluate(async () => await axe.run(document, { runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa', 'best-practice'] } }));
      console.log(`${scheme} ${name} ${width}: violations=${res.violations.length} passes=${res.passes.length} incomplete=${res.incomplete.length}`);
      for (const v of res.violations) { total++; console.log(`  - [${v.impact}] ${v.id}: ${v.help} (${v.nodes.length}) ${v.nodes[0].target.join(' ')}`); }
      for (const v of res.incomplete) console.log(`  ? ${v.id}: ${v.help} (${v.nodes.length}) ${v.nodes[0].target.join(' ')}`);
      if (name === 'usdkrw') {
        await page.locator('#method [popovertarget]').click();
        await page.locator('#replication').waitFor();
        const note = await page.evaluate(async () => {
          const result = await axe.run(document.querySelector('#replication'), {
            runOnly: {type:'tag',values:['wcag2a','wcag2aa','wcag21aa','wcag22aa','best-practice']}
          });
          return {issues:result.violations.map(v=>v.id), review:result.incomplete.map(v=>v.id)};
        });
        total += note.issues.length;
        console.log('Replication check', scheme, width, note);
      }
      await ctx.close();
    }
  }
  await browser.close();
  process.exit(total ? 1 : 0);
})();
