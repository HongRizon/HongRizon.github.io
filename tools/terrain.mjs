// Smoothed distributions of observed price levels, one row per calendar year.
// Counts normalize within years. An identical vertical scale is used for every year.
// Heights encode density. Horizontal position is KRW per USD.
// Keep the original 181 kernel samples. Fit straight segments only when
// every intermediate y coordinate is within 0.12 SVG units of the line.
function trace(samples) {
 const kept=[0]
 function visit(a,b){
  let error=.12,mid=-1
  for(let j=a+1;j<b;j++){
   const e=Math.abs(samples[j][1]-(samples[a][1]+(samples[b][1]-samples[a][1])*(samples[j][0]-samples[a][0])/(samples[b][0]-samples[a][0])))
   if(e>error){error=e;mid=j}
  }
  if(mid<0)kept.push(b)
  else {visit(a,mid);visit(mid,b)}
 }
 visit(0,samples.length-1)
 // Encode relative deltas in tenths of a pixel. The transform restores the
 // original coordinates and vector-effect keeps line weights independent.
 let x=0,y=0
 return kept.map((i,j)=>{
  const a=Math.round(samples[i][0]*10),b=Math.round(samples[i][1]*10)
  const dx=a-x,dy=b-y
  x=a;y=b
  return (j===0?'M':j===1?'l':' ')+dx+(dy<0?'':' ')+dy
 }).join('')
}
export function ridges(csv) {
 const map = new Map()
 for (const row of csv.trim().split(/\r?\n/).slice(1)) {
  const [date,quote]=row.split(','), y=+date.slice(0,4)
  if(!map.has(y))map.set(y,[])
  map.get(y).push(Number(quote))
 }
 const years=[...map.keys()], data=[...map.values()]
 const values=data.flat(), low=Math.floor((Math.min(...values)-40)/100)*100,high=Math.ceil((Math.max(...values)+40)/100)*100
 const top=50, bottom=259, w=438, n=180, bw=16
 const yearY=i=>top+(bottom-top)*i/(years.length-1)
 const rowX=63 // One shared price axis, even when years overlap.
 const density=data.map(row=>Array.from({length:n+1},(_,j)=>{
   const price=low+(high-low)*j/n
   return row.reduce((s,v)=>s+Math.exp(-.5*((v-price)/bw)**2),0)/row.length
 }))
 const peak=Math.max(...density.flat()),round=v=>Math.round(v*10)/10
 const lines=data.map((row,i)=>{
   const y=yearY(i),x=rowX,c0=round(x),mid=round(y),yr=years[i]
   const path=trace(density[i].map((v,j)=>[round(x+j*w/n),round(y-v*87/peak)]))
   const yLab=(i===0||i===years.length-1||yr%5===0&&i>2&&i<years.length-3)
   const label=yLab?'<text x="'+(c0-12)+'" y="'+(mid+4)+'" text-anchor="end">'+yr+'</text>':''
   return '<g class="ridge'+(i===years.length-1?' chosen':'')+'" data-year="'+yr+'" data-lo="'+Math.min(...row).toFixed(2)+'" data-hi="'+Math.max(...row).toFixed(2)+'" data-count="'+row.length+'"><path class="trace" transform="scale(.1)" d="'+path+'"/>'+label+'</g>'
 }).join('\n')
 let ticks=''
 for(let val=low;val<=high;val+=200) {
   const x=round(rowX+w*(val-low)/(high-low))
   ticks+='<path d="M'+x+' 264v4" stroke="currentColor"/><text y="283" x="'+x+'" text-anchor="middle">'+val.toLocaleString('en-US')+'</text>'
 }
 return '<svg id="ridges" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 530 294" aria-hidden="true" focusable="false">'+lines+ticks+'</svg>'
}
