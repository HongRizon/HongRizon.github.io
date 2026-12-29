// No package installation is needed to build the two HTML pages.
import fs from 'node:fs'
import {fileURLToPath} from 'node:url'
import {theme} from './src/theme.mjs'
import {ridges} from './tools/terrain.mjs'
import {execFileSync} from 'node:child_process'
process.chdir(fileURLToPath(new URL('.',import.meta.url)))
const read=f=>fs.readFileSync(f,'utf8')
const csv=read('data/usdkrw.csv'), data=JSON.parse(read('data/usdkrw.json'))
let cents=data.firstCents, t=Date.parse(data.start+'T00:00:00Z')
const rows=csv.trim().split(/\r?\n/).slice(1), deltas=data.deltaCents36.split(',')
if(rows.length!==deltas.length+1||rows.length!==data.gaps.length+1)throw Error('CSV & compressed data disagree on row count')
rows.forEach((row,i)=>{
 if(i){cents+=parseInt(deltas[i-1],36);t+=parseInt(data.gaps[i-1],36)*86400000}
 if(row!==new Date(t).toISOString().slice(0,10)+','+(cents/100).toFixed(2))throw Error('Data mismatch at row '+(i+2))
})
const last=rows.at(-1).split(',')[0], yr=last.slice(0,4), v=rows.filter(r=>r.startsWith(yr+'-')).map(r=>+r.split(',')[1])
const fmt=v=>v.toLocaleString('en-US',{minimumFractionDigits:2, maximumFractionDigits:2})
const {coverage}=await import('./tools/build-fx.mjs')
if(coverage.last!==last)throw Error('Forecast snapshot mismatch')
const inserts={
 ...theme,
 'INTERESTS':'AI in Finance, Optimization and Time Series Forecasting',
 'PATH_PREVIEW':coverage.preview,'AT_END':coverage.end,'WHOLE_PATH':coverage.path,
 'STYLE':(read('theme.css')+read('src/profile.css')).replace(/\/\*[\s\S]*?\*\//g,'').replace(/url\((assets\/[\w.-]+\.woff2)\)/g,(_,asset)=>'url(data:font/woff2;base64,'+fs.readFileSync(asset).toString('base64')+')'), 'SCRIPT':read('src/profile.js').replace(/^\s*\/\/.*$/gm,''), 'RIDGES': ridges(csv),
 'MARK':read('assets/mark.svg').trim().replaceAll('#bc7120','currentColor').replace('<svg ','<svg aria-hidden="true" class="mark" '),
 'LAST':last,'YEAR':yr,'START':data.start.slice(0,4),'YEAR_RANGE':fmt(Math.min(...v))+'–'+fmt(Math.max(...v)),
 'LAST_DATE':new Date(t).toLocaleDateString('en-GB',{day:'numeric',month:'short',year:'numeric',timeZone:'UTC'})
}
const out=read('src/index.template.html').replace(/\{\{([A-Z_]+)\}\}/g,(m,k)=>{if(!(k in inserts))throw Error('Missing '+m);return inserts[k]})
const rendered=out.replace(/class="bib" href="(assets\/[\w.-]+\.bib)"/g,(tag,path)=>{
 const text=read(path).replaceAll('&','&amp;').replaceAll('"','&quot;').replaceAll('<','&lt;').replaceAll('\n','&#10;')
 return tag+' data-citation="'+text+'"'
})
fs.writeFileSync('index.html',rendered.replace(/^[ \t]+/gm,'').replace(/\n{2,}/g,'\n'))
console.log('Built profile with '+rows.length+' observations through '+last)
if(!process.argv.includes('--profile')){
 execFileSync(process.execPath,['tools/portable.mjs'],{stdio:'inherit'})
}
