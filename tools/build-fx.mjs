// Build: regenerates the static figure, baseline table, metrics and labels from the
// dataset, then fills src/usdkrw.template.html → usdkrw.html.
// Run: node tools/build-fx.mjs [data/usdkrw.json | an older usdkrw.html carrying the dataset]
import fs from 'node:fs';
import { theme } from '../src/theme.mjs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const source = (path.resolve(process.argv[1]) === fileURLToPath(import.meta.url) && process.argv[2]) || path.join(here, 'data', 'usdkrw.json');
const template = fs.readFileSync(path.join(here, 'src', 'usdkrw.template.html'), 'utf8');

// ---- data -------------------------------------------------------------------
const src = fs.readFileSync(source, 'utf8');
let dataJson;
if (source.endsWith('.json')) dataJson = src.trim();
else {
  const dataTag = src.match(/<script type="application\/json" id="usdkrw">([\s\S]*?)<\/script>/);
  if (!dataTag) throw new Error('No embedded dataset found in ' + source);
  dataJson = dataTag[1].trim();
}
const raw = JSON.parse(dataJson);
if (raw.encoding !== 'cents-delta36-v1') throw new Error('Unexpected encoding ' + raw.encoding);
dataJson = JSON.stringify(raw); // one canonical line
if (/<\/script/i.test(dataJson)) throw new Error('Dataset must not contain a closing script tag');
const dataTag = `<script type="application/json" id="usdkrw">${dataJson}</script>`;

const delta = raw.deltaCents36.split(','), N = delta.length + 1, END = N - 1;
const price = new Float64Array(N), date = new Float64Array(N);
let cents = raw.firstCents; price[0] = cents / 100; date[0] = Date.parse(raw.start + 'T00:00:00Z');
for (let i = 1; i < N; i++) {
  cents += parseInt(delta[i - 1], 36); price[i] = cents / 100;
  date[i] = date[i - 1] + parseInt(raw.gaps[i - 1], 36) * 86400000;
}

// ---- model (identical to the page script) -----------------------------------
const WARM = 20, H = 20, L = .94, Z90 = 1.6448536, Z50 = .6744898, ANNUAL = Math.sqrt(252), HISTORY = 130;
const sigma = new Float64Array(N), miss = new Int8Array(N);
let variance = 0, count = 0, in90 = 0;
for (let i = 1; i <= WARM; i++) variance += Math.log(price[i] / price[i - 1]) ** 2;
variance /= WARM;
for (let i = 0; i <= WARM; i++) sigma[i] = Math.sqrt(variance);
for (let i = WARM + 1; i < N; i++) {
  const r = Math.log(price[i] / price[i - 1]);
  variance = L * variance + (1 - L) * r * r; sigma[i] = Math.sqrt(variance);
  if (i < WARM + 2) continue;
  if (r > Z90 * sigma[i - 1]) miss[i] = 1; else if (r < -Z90 * sigma[i - 1]) miss[i] = -1;
  if (i >= WARM + H && date[i] >= Date.UTC(2000, 0, 1)) { count++; if (!miss[i]) in90++; }
}
const interval = (a, k, z = Z90) => { const w = z * sigma[a] * Math.sqrt(k); return [price[a] * Math.exp(-w), price[a] * Math.exp(w)]; };

const f2 = new Intl.NumberFormat('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const f1 = new Intl.NumberFormat('en-US', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
const f0 = new Intl.NumberFormat('en-US', { maximumFractionDigits: 0 });
const MONTH = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const signed = x => (x < 0 ? '−' : '+') + f1.format(Math.abs(x * 100)) + '%';
const fmt = i => { const d = new Date(date[i]); return `${String(d.getUTCDate()).padStart(2, '0')} ${MONTH[d.getUTCMonth()]} ${d.getUTCFullYear()}`; };
const iso = i => new Date(date[i]).toISOString().slice(0, 10);
const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

// Align all three indicators on the same evaluation date. A path is one
// forecast issued at t−20 with a separate interval for each of its 20 steps.
let finalHits = 0, pathHits = 0, example = -1;
for (let i = WARM + H; i <= END; i++) {
  if (date[i] < Date.UTC(2000, 0, 1)) continue;
  const a = i - H;
  let all = true;
  for (let k = 1; k <= H; k++) {
    const [l,u] = interval(a,k);
    const hit = price[a+k] >= l && price[a+k] <= u;
    if (!hit) all = false;
    if (k === H && hit) {
      finalHits++;
      // Most recent completed path to breach a pointwise band but finish inside it.
      if (!all && a >= Math.max(WARM + 1, END - 260)) example = a;
    }
  }
  if (all) pathHits++;
}
if (!count) throw new Error('No complete paths to evaluate');
const pct = n => (100*n/count).toFixed(1)+'%';
const anchor = END - H, s = Math.max(WARM + 1, END - HISTORY);
const [lo, hi] = interval(anchor, H);

// ---- static figure (same geometry as the canvas; viewBox 1000×300, stretched) -----
let low = Infinity, high = -Infinity;
for (let i = s; i <= END; i++) { const [a, b] = interval(i, H); low = Math.min(low, a); high = Math.max(high, b); }
const pad = (high - low) * .055 || 1; low -= pad; high += pad;
const X = i => (i - s) / (END + H - s) * 1000, Y = p => (1 - (p - low) / (high - low)) * 300;
const r2 = v => Math.round(v * 100) / 100;
const niceStep = v => { const mag = 10 ** Math.floor(Math.log10(v)), x = v / mag; return (x < 1.5 ? 1 : x < 3.5 ? 2 : x < 7.5 ? 5 : 10) * mag; };
const step = niceStep((high - low) / 5);
const svg = [], yLabels = [], xLabels = [];
const line = (d, attrs) => svg.push(`<path d="${d}" ${attrs} vector-effect="non-scaling-stroke"/>`);
for (let v = Math.ceil(low / step) * step; v < high; v += step) {
  line(`M0 ${r2(Y(v))}H1000`, 'fill="none" stroke="var(--line)"');
  yLabels.push(`<span class="static-y" style="top:${r2(Y(v) / 3)}%">${f0.format(v)}</span>`);
}
const pa = price[anchor], sa = sigma[anchor];
function band(z, color, opacity) {
  const pts = [`M${r2(X(anchor))} ${r2(Y(pa))}`];
  for (let k = 1; k <= H * 4; k++) pts.push(`L${r2(X(anchor + k / 4))} ${r2(Y(pa * Math.exp(z * sa * Math.sqrt(k / 4))))}`);
  pts.push(`L${r2(X(anchor + H))} ${r2(Y(pa))}Z`);
  svg.push(`<path d="${pts.join('')}" fill="var(--${color})" style="opacity:var(--${opacity})"/>`);
}
band(Z90, 'up', 'band-a'); band(Z50, 'up', 'band-b'); band(-Z90, 'down', 'band-a'); band(-Z50, 'down', 'band-b');
{
  const pts = [`M${r2(X(s))} ${r2(Y(price[s]))}`];
  for (let i = s + 1; i <= anchor; i++) pts.push(`L${r2(X(i))} ${r2(Y(price[i]))}`);
  line(pts.join(''), 'fill="none" stroke="var(--ink)" stroke-width="1.5" stroke-linejoin="round"');
}
{
  const pts = [`M${r2(X(anchor))} ${r2(Y(pa))}`];
  for (let i = anchor + 1; i <= END; i++) pts.push(`L${r2(X(i))} ${r2(Y(price[i]))}`);
  line(pts.join(''), 'fill="none" stroke="var(--ink)" stroke-width="1.5" stroke-dasharray="4 3" stroke-linejoin="round"');
}
for (const dir of [1, -1]) {
  const d = [];
  for (let i = s + 1; i <= END; i++) if (miss[i] === dir) d.push(`M${r2(X(i))} ${r2(Y(price[i]))}l0 0`);
  if (!d.length) continue;
  line(d.join(''), `stroke="var(--miss)" stroke-width="8.5" stroke-linecap="round"`);
  line(d.join(''), 'stroke="var(--paper)" stroke-width="5.5" stroke-linecap="round"');
}
line(`M${r2(X(anchor))} 0V300`, 'stroke="var(--strong)" stroke-dasharray="2 4"');
line(`M${r2(X(anchor))} ${r2(Y(pa))}H${r2(X(anchor + H))}`, 'stroke="var(--strong)"');
line(`M${r2(X(anchor))} ${r2(Y(pa))}l0 0`, 'stroke="var(--paper)" stroke-width="11" stroke-linecap="round"');
line(`M${r2(X(anchor))} ${r2(Y(pa))}l0 0`, 'stroke="var(--ink)" stroke-width="8" stroke-linecap="round"');
{
  let lastMonth = -1, lastX = -100;
  for (let i = s; i <= END; i++) {
    const d = new Date(date[i]), m = d.getUTCFullYear() * 12 + d.getUTCMonth();
    if (lastMonth === m) continue;
    const initial = lastMonth === -1; lastMonth = m;
    if (initial) continue;
    const x = X(i) / 10, label = d.getUTCMonth() ? MONTH[d.getUTCMonth()] : String(d.getUTCFullYear());
    if (x - lastX < 10 || x > 95.8) continue;
    lastX = x;
    xLabels.push(`<span class="static-x" style="left:${r2(x)}%">${label}</span>`);
  }
}
const staticSvg = `<svg viewBox="0 0 1000 300" preserveAspectRatio="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true" focusable="false">${svg.join('')}</svg>${yLabels.join('')}${xLabels.join('')}`;

// ---- baseline table -----------------------------------------------------------
// Share the exact CSV serializer with the interactive page. The initial file
// is usable offline and without JavaScript. Keep all six decimals in the CSV.
function forecastURL(origin, horizon, iso, price, interval, z50) {
  const lines = ['origin_date,step,median_krw_per_usd,lower_50,upper_50,lower_90,upper_90,observed'];
  for (let k = 1; k <= horizon; k++) {
    const r = interval(origin,k), q = interval(origin,k,z50);
    const actual = origin + k < price.length ? price[origin+k].toFixed(2) : '';
    lines.push([iso(origin), k, price[origin].toFixed(2), q[0].toFixed(6), q[1].toFixed(6),
      r[0].toFixed(6), r[1].toFixed(6), actual].join(','));
  }
  return 'data:text/csv;charset=utf-8,' + encodeURIComponent('\uFEFF' + lines.join('\r\n'));
}
const bounds = ([low,high]) => '<td class="bounds"><span>' + f2.format(low) +
  '</span><i aria-hidden="true"></i><em class="sr-only"> to </em><span>' + f2.format(high) + '</span></td>';
const rows = [];
for (let k = 1; k <= H; k++) {
  rows.push('<tr><th scope="row">+' + k + '</th>' + bounds(interval(anchor,k)) +
    bounds(interval(anchor,k,Z50)) + '<td>' + f2.format(price[anchor+k]) + '</td></tr>');
}

// ---- text ---------------------------------------------------------------------
const position = price[END] < lo ? 'below' : price[END] > hi ? 'above' : 'inside';
let crossing = 0;
for (let k = 1; k <= H; k++) {
  const [l, u] = interval(anchor,k);
  if (price[anchor+k] < l || price[anchor+k] > u) { crossing = k; break; }
}
let outcome = `After 20 observations: ${f2.format(price[END])} KRW per USD, ${position} that date’s 90% interval.`;
outcome += crossing ? ` First outside at step ${crossing} (${fmt(anchor + crossing)}).` : ' All 20 observations stayed inside.';
const summary = `Visible observations run from ${fmt(s)} to ${fmt(END)}, moving from ${f2.format(price[s])} to ${f2.format(price[END])} KRW per USD. Forecast origin: ${fmt(anchor)} at ${f2.format(price[anchor])}. The pointwise 20-step 90% interval is ${f2.format(lo)} to ${f2.format(hi)}. ${outcome}`;
// The small profile figure uses the same fixed origin and 90% band as the explorer.
function pathPreview(a) {
  if (a < 0) return '';
  const steps = Array.from({length:H+1}, (_,k) => k);
  const quotes = steps.map(k => price[a+k]), bands = steps.map(k => interval(a,k));
  const first = steps.find(k => quotes[k] < bands[k][0] || quotes[k] > bands[k][1]);
  const min = Math.min(bands[H][0], ...quotes), max = Math.max(bands[H][1], ...quotes);
  const x = k => 3 + 4*k, y = v => r2(3 + (max - v) / (max - min) * 28);
  const trace = (ks, value) => ks.map(k => x(k)+','+y(value(k))).join(' ');
  const upper = trace(steps,k => bands[k][1]), lower = trace(steps.slice().reverse(),k => bands[k][0]);
  const title = 'USD/KRW outside at +'+first+', inside at +20. Open the 20-step forecast.';
  return `<a class="case-link interactive" hidden href="usdkrw.html#example" aria-label="Example · ${fmt(a)}. ${title}" data-origin="${iso(a)}">
    <svg aria-hidden="true" class="preview" viewBox="0 0 86 34" fill="none">
     <polygon points="${upper} ${lower}" fill="var(--plot)" fill-opacity=".15"/>
     <path d="M${upper} M${lower}" stroke="var(--plot)" stroke-width=".9"/>
     <polyline points="${trace(steps,k => quotes[k])}" stroke="var(--ink)" stroke-width="1.5" stroke-linejoin="round"/>
     <circle cx="${x(first)}" cy="${y(quotes[first])}" r="2.7" fill="var(--rust)"/>
     <circle cx="${x(H)}" cy="${y(quotes[H])}" r="2.3" fill="var(--plot)"/>
    </svg>
    <span>Example · ${fmt(a)}</span><svg class="icon" aria-hidden="true"><use href="#right"/></svg></a>`;
}
const values = {
  ...theme,
  THEME: fs.readFileSync(path.join(here, 'theme.css'), 'utf8').trim(),
  EXAMPLE: String(example),
  DATA: dataTag,
  SOURCE_LINK: /FRED/.test(raw.source)
    ? '<a href="https://fred.stlouisfed.org/series/DEXKOUS">FRED DEXKOUS</a>'
    : '<a href="https://github.com/datasets/exchange-rates">Exchange Rates</a>',
  OUTCOME: outcome,
  ORIGIN: fmt(anchor),
  ORIGIN_ISO: iso(anchor),
  SLIDER_VALUE: String(anchor - s),
  ONE: pct(in90), FINAL: pct(finalHits), PATH: pct(pathHits),
  TOTAL: f0.format(count), HIT_ONE: f0.format(in90), HIT_END: f0.format(finalHits), HIT_PATH: f0.format(pathHits),
  FORECAST_CSV: forecastURL(anchor, H, iso, price, interval, Z50),
  CSV_FUNCTION: forecastURL.toString(),
  LOCAL_PYTHON: fs.readFileSync(path.join(here,'tools','usdkrw.py')).toString('base64'),
  STATIC_SVG: staticSvg,
  TABLE_ROWS: rows.join(''),
  LAST_ISO: iso(END),
  LAST_OBS: fmt(END),
  START: fmt(s),
  RATE: f2.format(price[anchor]),
  RANGE: `${f0.format(lo)}–${f0.format(hi)}`,
  RANGE_PCT: `${signed(lo / pa - 1)} to ${signed(hi / pa - 1)}`,
  VOL: f1.format(sa * ANNUAL * 100) + '%',
  SLIDER_MAX: String(END - s),
  VALUETEXT: esc(`${fmt(anchor)}, ${f2.format(pa)} KRW per USD. 20-step 90 percent interval ${f2.format(lo)} to ${f2.format(hi)}.`),
  SUMMARY: summary,
  CAPTION: `From ${fmt(anchor)} · KRW per USD`,
};

export const coverage={preview:pathPreview(example),end:values.FINAL,path:values.PATH,last:values.LAST_ISO};
let out = template;
for (const [k, v] of Object.entries(values)) out = out.split(`{{${k}}}`).join(v);
const left = out.match(/{{[A-Z0-9_]+}}/g);
if (left) throw new Error('Unfilled placeholders: ' + left.join(', '));
fs.writeFileSync(path.join(here, 'usdkrw.html'), out);
console.log(`usdkrw.html written: ${Buffer.byteLength(out)} bytes, ${N} observations, latest ${iso(END)}, window ${s}..${END}`);
