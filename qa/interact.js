const { chromium } = require('./runner.js');
const path = require('path');
const file = 'file://' + path.resolve(__dirname, '..', 'usdkrw.html');
const out = path.resolve(__dirname, 'out');
const fs = require('fs');
fs.mkdirSync(out, { recursive: true });
const source = fs.readFileSync(path.resolve(__dirname, '..', 'data', 'usdkrw.csv'), 'utf8').trim().replaceAll('\r', '');
const records = source.split('\n').slice(1).map(row => {
  const [iso, value] = row.split(',');
  const [y, m, d] = iso.split('-');
  const month = 'Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec'.split(' ')[Number(m) - 1];
  return { iso, date: `${d} ${month} ${y}`, price: Number(value) };
});
const N = records.length, END = N - 1;
const quote = i => records[i].price.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
// Independent check in log space against the downloadable CSV.
const ret = (a, b) => Math.log(records[b].price / records[a].price);
const variance = [];
variance[20] = records.slice(1, 21).reduce((sum, _, i) => sum + ret(i, i + 1) ** 2, 0) / 20;
for (let t = 21; t < N; t++) variance[t] = .94 * variance[t - 1] + .06 * ret(t - 1, t) ** 2;
const inside = (a, k) => Math.abs(ret(a, a + k)) <= 1.6448536 * Math.sqrt(k * variance[a]);
const steps = Array.from({ length: 20 }, (_, i) => i + 1);
let count = 0, one = 0, final = 0, all = 0, example;
for (let t = 40; t < N; t++) {
  if (records[t].iso < '2000-01-01') continue; // fixed evaluation cutoff, independent of snapshot
  count++;
  const a = t - 20;
  const breach = steps.find(k => !inside(a, k));
  if (inside(t - 1, 1)) one++;
  if (inside(a, 20)) final++;
  if (!breach) all++;
  if (inside(a, 20) && breach && a >= END - 260) example = { a, breach };
}
const expected = [one, final, all].map(n => (100 * n / count).toFixed(1) + '%');
const coverage = p => p.locator('.coverage bdi').allTextContents();
const results = [];
const check = (name, ok, detail = '') => { results.push(`${ok ? 'PASS' : 'FAIL'} ${name}${detail ? ' — ' + detail : ''}`); };
const sel = p => p.evaluate(() => document.getElementById('selected-date').textContent);
const hoverText = p => p.evaluate(() => ({ t: document.getElementById('fx-hover').textContent, live: document.getElementById('fx-hover').classList.contains('is-live') }));

(async () => {
  const browser = await chromium.launch();
  // ---------- desktop, reduced motion (deterministic) ----------
  {
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 }, reducedMotion: 'reduce', acceptDownloads: true });
    const page = await ctx.newPage();
    const errors = [];
    page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
    page.on('pageerror', e => errors.push(e.message));
    await page.goto(file);
    await page.locator('#plot').scrollIntoViewIfNeeded();
    await page.waitForFunction(() => document.getElementById('financial-lab').classList.contains('chart-ready'));
    await page.waitForTimeout(300);
    const plot = await page.locator('#plot').boundingBox();
    const y = plot.y + plot.height / 2;
    const LATEST = await page.evaluate(() => document.getElementById('last-obs').textContent);
    const slider = page.locator('#forecast-date');
    const origin = await sel(page);
    check('Default origin has exactly twenty later observations', origin === records[END - 20].date &&
      LATEST === records[END].date && await slider.inputValue() === '110' && await page.isDisabled('#fx-complete'), origin);
    const rates = await coverage(page);
    check('Three coverage rates match the CSV on common end dates',
      rates.length === 3 && rates.every((rate, i) => rate === expected[i]), rates.join(', ') + ' (' + count + ' end dates)');
    const x = offset => plot.x + 2 + (130 + offset) / 150 * (plot.width - 2 - 57);
    const hover = async offset => {
      await page.mouse.move(x(offset), y);
      await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))));
      return hoverText(page);
    };
    // hover on observations
    await page.mouse.move(plot.x + plot.width * 0.4, y); await page.waitForTimeout(120);
    const h1 = await hoverText(page);
    check('hover readout on observed region', h1.live && /\d{2} \w{3} \d{4}: [\d,]+\.\d{2}, [−+]\d+\.\d%/.test(h1.t), h1.t);
    // hover on the fan (right of the origin)
    const h2 = await hover(-10);
    check('Hover on step 10 gives both bands and the actual rate',
      h2.live && /^\+10: 90% [\d,]+\.\d{2}–[\d,]+\.\d{2}, 50% /.test(h2.t) &&
      h2.t.endsWith('observed ' + quote(END - 10)), h2.t);
    await page.screenshot({ path: path.join(out, 'hover-fan.png'), clip: { x: 0, y: plot.y - 60, width: 1280, height: plot.height + 120 } });
    await page.mouse.move(plot.x + plot.width * 0.4, y); await page.waitForTimeout(120);
    await page.screenshot({ path: path.join(out, 'hover-obs.png'), clip: { x: 0, y: plot.y - 60, width: 1280, height: plot.height + 120 } });
    // leave
    await page.mouse.move(plot.x + plot.width / 2, plot.y - 120); await page.waitForTimeout(120);
    const h3 = await hoverText(page);
    check('hover cleared on leave', !h3.live && h3.t === '20-step forecast horizon', h3.t);
    // Earlier origin leaves historical observations to the right of the forecast.
    await slider.press('PageDown');
    await page.waitForFunction(() => document.getElementById('forecast-date').value === '90');
    const edge = await hover(-20), beyond = await hover(-19), finalObs = await hover(0), empty = await hover(5);
    check('Step 20 remains inside the fan', edge.live && edge.t.startsWith('+20: 90%') && edge.t.endsWith(quote(END - 20)), edge.t);
    check('Step 21 returns its own observation instead of repeating step 20',
      beyond.live && beyond.t.startsWith(records[END - 19].date + ': ' + quote(END - 19) + ','), beyond.t);
    check('Latest historical point past the fan returns its own date and rate',
      finalObs.live && finalObs.t.startsWith(records[END].date + ': ' + quote(END) + ','), finalObs.t);
    check('No phantom interval after observations and forecast end', !empty.live && empty.t === h3.t, empty.t);
    await slider.press('PageUp');
    await page.waitForFunction(() => document.getElementById('forecast-date').value === '110');
    check('PageUp restores the last complete origin', (await sel(page)) === origin);
    // click selects origin
    const d0 = await sel(page);
    await page.mouse.click(plot.x + plot.width * 0.3, y); await page.waitForTimeout(150);
    const d1 = await sel(page);
    check('click selects an origin', d1 !== d0, `${d0} → ${d1}`);
    const dashedOutcome = await page.evaluate(() => document.getElementById('fx-outcome').textContent);
    check('outcome describes the 20-step result', /After 20 observations: [\d,]+\.\d{2} KRW per USD, (inside|above|below)/.test(dashedOutcome), dashedOutcome);
    await page.screenshot({ path: path.join(out, 'selected-origin.png'), fullPage: false });
    // drag
    await page.mouse.move(plot.x + plot.width * 0.5, y); await page.mouse.down();
    await page.mouse.move(plot.x + plot.width * 0.7, y, { steps: 8 }); await page.mouse.up(); await page.waitForTimeout(150);
    const d2 = await sel(page);
    check('drag scrubs the origin', d2 !== d1, `${d1} → ${d2}`);
    // Latest button
    const latestEnabled = await page.evaluate(() => !document.getElementById('fx-latest').disabled);
    check('Latest enabled after moving', latestEnabled);
    await page.click('#fx-latest'); await page.waitForTimeout(150);
    check('Latest returns to the last observation', (await sel(page)) === LATEST);
    check('Latest has no realized outcome', await page.isDisabled('#fx-latest') &&
      (await page.textContent('#fx-outcome')).startsWith('Latest stored observation.'));
    await page.click('#fx-complete');
    await page.waitForFunction(() => document.getElementById('fx-complete').disabled);
    check('Last complete returns to the default forecast', (await sel(page)) === origin && await page.isEnabled('#fx-latest'));
    await page.click('#fx-latest');
    await page.waitForFunction(() => document.getElementById('fx-latest').disabled);
    // keyboard on slider
    await page.focus('#forecast-date');
    for (let i = 0; i < 5; i++) await page.keyboard.press('ArrowLeft');
    await page.waitForTimeout(150);
    const k1 = await page.evaluate(() => ({ d: document.getElementById('selected-date').textContent, v: document.getElementById('forecast-date').value, vt: document.getElementById('forecast-date').getAttribute('aria-valuetext') }));
    check('ArrowLeft ×5 moves five observations', k1.v === '125' && k1.d !== LATEST, `${k1.d}, value=${k1.v}`);
    check('aria-valuetext follows the selection', k1.vt.startsWith(k1.d + ', ' + quote(END - 5) + ' KRW per USD.'), k1.vt);
    await page.keyboard.press('PageDown'); await page.waitForTimeout(150);
    const k2 = await page.evaluate(() => document.getElementById('forecast-date').value);
    check('PageDown moves 20 observations', k2 === '105', `value=${k2}`);
    await page.keyboard.press('Home'); await page.waitForTimeout(150);
    const k3 = await page.evaluate(() => ({ v: document.getElementById('forecast-date').value, d: document.getElementById('selected-date').textContent, s: document.getElementById('fx-start').textContent }));
    check('Home selects the first visible observation', k3.v === '0' && k3.d === k3.s, `${k3.d}`);
    await page.keyboard.press('End'); await page.waitForTimeout(150);
    check('End selects the latest', (await sel(page)) === LATEST);
    await page.screenshot({ path: path.join(out, 'focus-slider.png'), clip: { x: 0, y: (await page.locator('.range-row').boundingBox()).y - 10, width: 1280, height: 70 } });
    // window radios
    await page.check('input[name="window"][value="260"]'); await page.waitForTimeout(200);
    const w = await page.evaluate(() => ({ max: document.getElementById('forecast-date').max, start: document.getElementById('fx-start').textContent }));
    check('Window 260 widens the view', w.max === '260' && w.start === records[END - 260].date, `max=${w.max}, start=${w.start}`);
    await page.check('input[name="window"][value="65"]'); await page.waitForTimeout(200);
    const w2 = await page.evaluate(() => document.getElementById('forecast-date').max);
    check('Window 65 narrows the view', w2 === '65', `max=${w2}`);
    await page.screenshot({ path: path.join(out, 'window-65.png'), clip: { x: 0, y: plot.y - 60, width: 1280, height: plot.height + 120 } });
    // prev/next buttons
    await page.click('#fx-prev'); await page.waitForTimeout(120);
    const p1 = await page.evaluate(() => document.getElementById('forecast-date').value);
    await page.click('#fx-next'); await page.waitForTimeout(120);
    const p2 = await page.evaluate(() => document.getElementById('forecast-date').value);
    check('Previous/Next step one observation', p1 === '64' && p2 === '65', `${p1} → ${p2}`);
    if (example) {
      await page.click('#fx-example');
      await page.waitForFunction(() => document.getElementById('fx-outcome').textContent.includes('First outside at step'));
      const outcome = await page.textContent('#fx-outcome');
      check('Example shows a path with an early breach and an inside endpoint',
        (await sel(page)) === records[example.a].date && outcome.includes('inside that date') &&
        outcome.includes(`First outside at step ${example.breach} (${records[example.a + example.breach].date})`), outcome);
      check('Example selects a suitable window, focuses slider and preserves aggregate coverage',
        Number(await page.locator('input[name="window"]:checked').inputValue()) === [65,130,260].find(w => w >= END - example.a) &&
        await slider.evaluate(el => el === document.activeElement && el.getAttribute('aria-valuetext').startsWith(document.getElementById('selected-date').textContent)) &&
        (await coverage(page)).join() === expected.join());
      await page.click('#fx-latest');
      await page.waitForFunction(() => document.getElementById('fx-latest').disabled);
    } else {
      check('Example is hidden without an applicable historical path', await page.isHidden('#fx-example'));
    }
    // details + table update
    await page.click('#forecast-data summary'); await page.waitForTimeout(100);
    await page.click('#fx-prev'); await page.waitForTimeout(150);
    const tbl = await page.evaluate(() => ({ cap: document.getElementById('forecast-caption').textContent, cells: document.querySelector('#forecast-body tr').cells.length, last: document.querySelector('#forecast-body tr').cells[3].textContent }));
    const prevDate = await sel(page);
    check('Four-column table tracks the origin', tbl.cells === 4 && tbl.cap.endsWith(prevDate + ' · KRW per USD') && prevDate !== LATEST && /^[\d,]+\.\d{2}$/.test(tbl.last), `${tbl.cap} | observed(+1)=${tbl.last}`);
    const prevISO = await page.evaluate(() => document.getElementById('selected-date').getAttribute('datetime'));
    // Recompute every displayed bound and check unavailable observations.
    const table = await page.locator('#forecast-body tr').evaluateAll(rows=>rows.map(row=>({
      pair: [...row.querySelectorAll('.bounds span')].map(el=>el.textContent.replaceAll(',', '')),
      observed: row.cells[3].textContent,
      label: row.cells[3].getAttribute('aria-label'),
    })));
    const a = END - 1;
    check('All displayed bounds and unobserved values agree with the raw data',
      table.length === 20 && table.every(({pair,observed,label},i) => {
        const scale = Math.sqrt((i+1)*variance[a]);
        const limits = [-1.6448536,1.6448536,-.6744898,.6744898].map(z => (records[a].price * Math.exp(z*scale)).toFixed(2));
        return pair.join() === limits.join() && (i===0 ? observed===quote(END) && !label : observed==='—' && label==='Not observed');
      }));
    await page.click('#method summary');
    // CSV downloads
    const [dl1] = await Promise.all([page.waitForEvent('download'), page.click('#download-forecast')]);
    const [dl2] = await Promise.all([page.waitForEvent('download'), page.click('#download-data')]);
    const csv1 = fs.readFileSync(await dl1.path(), 'utf8').split('\n');
    const csv2 = fs.readFileSync(await dl2.path(), 'utf8');
    check('forecast CSV has 50% and 90% columns', dl1.suggestedFilename() === `usdkrw-forecast-${prevISO}.csv` && csv1[0].includes('lower_50,upper_50,lower_90,upper_90') && csv1.length === 21, `${dl1.suggestedFilename()} ${csv1.length - 1} rows`);
    check('observations CSV is complete', dl2.suggestedFilename() === 'usdkrw.csv' && csv2.trim().replaceAll('\r', '') === source, `${csv2.trim().split('\n').length - 1} rows (expected ${N})`);
    await page.click('#fx-complete');
    await page.waitForFunction(() => document.getElementById('fx-complete').disabled);
    check('Selected forecast export follows the open table', await page.getAttribute('#download-forecast','download') ===
      'usdkrw-forecast-' + records[END-20].iso + '.csv' && await page.locator('#forecast-body tr [aria-label="Not observed"]').count() === 0);
    // Direct theme switch, chart redraw and system reset.
    const mode = page.locator('header button.mode'), reset = page.locator('footer button.theme-reset');
    check('Single theme switch starts in system light', await mode.getAttribute('aria-label') === 'Switch to dark mode' &&
      await reset.isHidden() && await page.locator('#themes,input[name="theme"]').count() === 0);
    const lightInk = await page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--ink').trim());
    await page.evaluate(() => window.scrollTo(0, 0));
    await mode.click();
    check('Theme switch offers light mode after one click', await mode.getAttribute('aria-label') === 'Switch to light mode' &&
      await reset.isVisible() && await reset.innerText() === 'Use system theme');
    const th = await page.evaluate(() => ({ ds: document.documentElement.dataset.theme, ls: localStorage.getItem('sbh-theme'), bg: getComputedStyle(document.body).backgroundColor, meta: document.querySelector('meta[name="theme-color"]').content }));
    check('Dark theme applies and persists', th.ds === 'dark' && th.ls === 'dark' && th.bg === 'rgb(16, 17, 18)' && th.meta === '#101112', JSON.stringify(th));
    await page.locator('#plot').scrollIntoViewIfNeeded(); await page.waitForTimeout(250);
    const px = await page.evaluate(prior => {
      const canvas = document.getElementById('plot-canvas');
      const pixels = canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height).data;
      const ink = getComputedStyle(document.documentElement).getPropertyValue('--ink').trim();
      const rgb = hex => parseInt(hex.slice(1), 16);
      const dark = rgb(ink), light = rgb(prior);
      let bright = 0, current = 0, stale = 0;
      for (let i = 0; i < pixels.length; i += 4) {
        if (pixels[i + 3] <= 200) continue;
        if (pixels[i] + pixels[i + 1] + pixels[i + 2] > 690) bright++;
        const value = (pixels[i] << 16) | (pixels[i + 1] << 8) | pixels[i + 2];
        if (value === dark) current++;
        if (value === light) stale++;
      }
      return { bright, current, stale };
    }, lightInk);
    check('Canvas uses the active dark ink and no stale light ink', px.bright > 500 && px.current > 0 && px.stale === 0, JSON.stringify(px));
    await reset.click();
    const th2 = await page.evaluate(() => ({ ds: document.documentElement.dataset.theme, ls: localStorage.getItem('sbh-theme') }));
    check('System restores the default', th2.ds === undefined && th2.ls === null && await reset.isHidden() &&
      await mode.getAttribute('aria-label') === 'Switch to dark mode', JSON.stringify(th2));
    // cross-tab storage sync (simulated)
    await page.evaluate(() => window.dispatchEvent(new StorageEvent('storage', { key: 'sbh-theme', newValue: 'light' })));
    await page.waitForTimeout(100);
    check('storage event syncs theme across tabs', await page.getAttribute('html', 'data-theme') === 'light' &&
      await mode.getAttribute('aria-label') === 'Switch to dark mode' && await reset.isVisible());
    await reset.click();
    // skip link (fresh load: the sequential focus start point must be the document start)
    await page.goto(file); await page.keyboard.press('Tab'); await page.waitForTimeout(100);
    const skipVisible = await page.evaluate(() => { const s = document.querySelector('.skip'); return document.activeElement === s && getComputedStyle(s).transform === 'none'; });
    check('skip link appears on first Tab', skipVisible);
    await page.keyboard.press('Enter'); await page.waitForTimeout(100);
    check('skip link moves focus to main', await page.evaluate(() => document.activeElement && document.activeElement.id === 'main'));
    check('no console errors', errors.length === 0, errors.join(' | '));
    await ctx.close();
  }
  // The initial forecast stays fixed even when motion is allowed.
  {
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 }, reducedMotion: 'no-preference' });
    const page = await ctx.newPage();
    await page.goto(file);
    await page.locator('#financial-lab.chart-ready').waitFor();
    const initial = await sel(page);
    await page.waitForTimeout(1700);
    check('Origin stays at the last complete forecast without autoplay', initial === records[END - 20].date && initial === await sel(page));
    await ctx.close();
  }
  // ---------- touch ----------
  {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, reducedMotion: 'reduce' });
    const page = await ctx.newPage();
    await page.goto(file);
    await page.locator('#plot').scrollIntoViewIfNeeded();
    await page.waitForFunction(() => document.getElementById('financial-lab').classList.contains('chart-ready'));
    await page.waitForTimeout(300);
    const plot = await page.locator('#plot').boundingBox();
    const before = await sel(page);
    await page.touchscreen.tap(plot.x + plot.width * 0.3, plot.y + plot.height / 2); await page.waitForTimeout(200);
    const after = await sel(page);
    check('touch tap selects an origin', after !== before, `${before} → ${after}`);
    const hv = await hoverText(page);
    check('touch leaves no hover readout', !hv.live, hv.t);
    await page.screenshot({ path: path.join(out, 'touch-selected.png'), fullPage: false });
    const mode = page.locator('header button.mode');
    const target = await mode.boundingBox();
    check('Theme switch has a 44px touch target', target.width >= 44 && target.height >= 44);
    await mode.tap();
    check('One tap switches to dark and preserves the selected forecast', await page.getAttribute('html', 'data-theme') === 'dark' && await sel(page) === after);
    await ctx.close();
  }
  await browser.close();
  console.log(results.join('\n'));
  const failed = results.filter(r => r.startsWith('FAIL')).length;
  console.log(`\n${results.length - failed}/${results.length} checks passed`);
  process.exit(failed ? 1 : 0);
})();
