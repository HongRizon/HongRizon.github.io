// Static (no-JS) values must equal the JS-rendered baseline, byte for byte.
const { chromium } = require('./runner.js');
const path = require('path');
const file = 'file://' + path.resolve(__dirname, '..', 'usdkrw.html');
const extract = () => ({
  selectedDate: document.getElementById('selected-date').textContent,
  selectedISO: document.getElementById('selected-date').getAttribute('datetime'),
  rate: document.getElementById('fx-rate').textContent,
  range: document.getElementById('fx-range').textContent,
  rangePct: document.getElementById('fx-range-pct').textContent,
  vol: document.getElementById('fx-vol').textContent,
  start: document.getElementById('fx-start').textContent,
  end: document.getElementById('fx-end').textContent,
  coverageOne: document.getElementById('coverage-one').textContent,
  coverageEnd: document.getElementById('coverage-end').textContent,
  coveragePath: document.getElementById('coverage-path').textContent,
  method: document.querySelector('#method .method-note').textContent,
  forecastURL: document.getElementById('download-forecast').href,
  forecastFile: document.getElementById('download-forecast').download,
  summary: document.getElementById('fx-summary').textContent,
  caption: document.getElementById('forecast-caption').textContent,
  outcome: document.getElementById('fx-outcome').textContent,
  sliderMax: document.getElementById('forecast-date').getAttribute('max'),
  sliderValue: document.getElementById('forecast-date').value,
  valuetext: document.getElementById('forecast-date').getAttribute('aria-valuetext'),
  rows: [...document.querySelectorAll('#forecast-body tr')].map(tr => [...tr.cells].map(c => c.textContent).join('|')).join('\n'),
});
(async () => {
  const browser = await chromium.launch();
  const a = await browser.newContext({ javaScriptEnabled: false });
  const pa = await a.newPage(); await pa.goto(file);
  const staticValues = await pa.evaluate(extract);
  await a.close();
  const b = await browser.newContext({ reducedMotion: 'reduce' });
  const pb = await b.newPage();
  const errors = [];
  pb.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  pb.on('pageerror', e => errors.push(e.message));
  await pb.goto(file);
  await pb.locator('#method summary').click();
  await pb.locator('#forecast-data summary').click(); // forces the table to update
  await pb.waitForFunction(() => document.getElementById('financial-lab').classList.contains('chart-ready'));
  await pb.waitForTimeout(400);
  const liveValues = await pb.evaluate(extract);
  await b.close(); await browser.close();
  const csv = require('fs').readFileSync(path.resolve(__dirname, '..', 'data', 'usdkrw.csv'), 'utf8').trim().split(/\r?\n/);
  const origin = csv.at(-21).split(',')[0];
  const observed = staticValues.rows.split('\n').map(r => r.split('|').at(-1).replaceAll(',', ''));
  let ok = staticValues.selectedISO === origin &&
    Number(staticValues.sliderMax) - Number(staticValues.sliderValue) === 20 &&
    staticValues.valuetext.startsWith(staticValues.selectedDate + ', ' + staticValues.rate) &&
    observed.length === 20 && observed.every((v,i) => v === csv.at(i-20).split(',')[1]);
  if (!ok) console.error('Static view must show the latest complete 20-step forecast and all 20 observed rates.');
  for (const k of Object.keys(staticValues)) {
    if (staticValues[k] !== liveValues[k]) { ok = false; console.log(`MISMATCH ${k}\n  static: ${JSON.stringify(staticValues[k]).slice(0, 300)}\n  live:   ${JSON.stringify(liveValues[k]).slice(0, 300)}`); }
  }
  console.log(ok ? 'PARITY OK: ' + Object.keys(staticValues).length + ' fields identical' : 'PARITY FAILED');
  console.log('console errors:', errors);
  console.log(JSON.stringify({ selectedDate: liveValues.selectedDate, rate: liveValues.rate, range: liveValues.range, rangePct: liveValues.rangePct, vol: liveValues.vol, forecastFile: liveValues.forecastFile }));
  process.exit(ok && !errors.length ? 0 : 1);
})();
