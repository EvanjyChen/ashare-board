// Research and technical ranks are computed independently. All joins use the A-share code.
const Fusion=(()=>{
let book,trail=[],model,stockIndex,byGroup,source,stamp='',loading='',warn='',focus='',product='',board='',mode='',onlyPool=false,chosen=new Set(),options={sell:true,rise:true,steady:true}
const categories=['低关注','技术先行','潜伏酝酿','产业技术共振']
const tones=['#475569','#0068ff','#8935d9','#ed163d','#ff8500']
const stageNames=['未确认','临近突破','无人问津','主升阶段','人声鼎沸']
const labels=['份额增幅','机构','覆盖周数','持续产品','份额上升产品','头条日','双证公司']
const caps=[25,15,15,15,10,10,10]
const tests=['仅酝酿池','B1','J＜−13','DEA 正且绿柱收窄','诅咒线三揉','临近突破','红肥绿瘦','机构增加且价格未涨','产品双证','潜伏转共振']
const median=a=>{a.sort((x,y)=>x-y);return a.length?(a[Math.floor(a.length/2)]+a[Math.floor((a.length-1)/2)])/2:null}
const six=code=>code.slice(0,6)
const scoreText=v=>v==null?'—':v.toFixed(1)
const signed=v=>v==null?'—':(v>0?'+':'')+v.toFixed(2)
const link=(url,title)=>/^https?:\/\//i.test(url||'')?'<a rel="noopener noreferrer" target="_blank" href="'+esc(url)+'">'+esc(title)+' ↗</a>':esc(title)
const option=(v,t,sel)=>'<option value="'+esc(v)+'" '+(sel===v?'selected':'')+'>'+esc(t)+'</option>'
function compute(D,ranks){
 const uniq=(items,fn)=>new Set(items.map(fn)).size
function summarize(reports,news,options={}){
  let data=reports.filter(r=>(!options.sell||r[8])&&(!options.clean||!r[6])&&
    (!options.full||r[9]<12)&&(!options.type||(options.type==='stock')===Boolean(r[4])))
  const bucket=()=>Array(13).fill(0)
  let base=bucket()
  data.forEach(r=>base[r[9]]++)
  function delta(w){
    const share=i=>{
      let total=base.slice(i,i+4).reduce((a,b)=>a+b,0)
      return total&&base.slice(i,i+4).every(Boolean)?100*w.slice(i,i+4).reduce((a,b)=>a+b,0)/total:null
    }
    const a=share(4),b=share(8)
    return a===null||b===null?null:b-a
  }
  function metrics(rows){
    const weeks=bucket()
    rows.forEach(r=>weeks[r[9]]++)
    const firms=uniq(rows,r=>r[2]),pairs=uniq(rows,r=>r[2]+'|'+r[9])
    const spans=[0,4,8].filter(i=>weeks.slice(i,i===8?13:i+4).some(Boolean)).length
    return {rows,weeks,firms,pairs,spans,n:rows.length,active:weeks.filter(Boolean).length,
      stock:rows.filter(r=>r[4]).length,change:delta(weeks)}
  }
  function topics(rows){
    const table=new Map()
    for(let r of rows)for(let p of r[5]){
      if(!table.has(p))table.set(p,[])
      table.get(p).push(r)
    }
    return Array.from(table,([name,set])=>({name,...metrics(set)}))
      .sort((a,b)=>b.firms-a.firms||b.n-a.n||b.active-a.active)
  }
  let sec=Object.keys(D.sectors).map(key=>{
    const rows=data.filter(r=>r[1]===key), info=metrics(rows)
    const hits=news.filter(r=>r[3].includes(key))
    const days=uniq(hits,r=>r[0])
    const products=topics(rows)
    const eligible=key!=='?'&&days>=(options.days??2)&&info.firms>=(options.firms??5)&&
      info.active>=(options.weeks??8)&&info.spans===3
    return {key,name:D.sectors[key],hits,days,...info,products,eligible}
  }).filter(s=>s.n||s.days)
  sec.sort((a,b)=>b.n-a.n||b.firms-a.firms)
  sec.forEach((s,i)=>s.rank=i+1)
  return {data,base,sec,topics:topics(data)}
}

// Only company reports carry a stock code. Company disclosures are parallel
// evidence and must never inflate the number of mentions or institutions.
function indexStocks(data,roles){
  const index=new Map()
  for(const r of data){
    const code=r[4]
    if(!code)continue
    if(!index.has(code))index.set(code,{code,name:r[3]||code,key:r[1],rows:[],links:new Map()})
    const s=index.get(code)
    s.rows.push(r)
    if(s.name===code && r[3])s.name=r[3]
    for(const word of new Set(r[5])){
      if(!s.links.has(word))s.links.set(word,{word,rows:[]})
      s.links.get(word).rows.push(r)
    }
  }
  for(const info of roles){
    const s=index.get(info.code)
    if(!s)continue
    const word=info.product
    if(!s.links.has(word))s.links.set(word,{word,rows:[]})
    s.links.get(word).info=info
  }
  for(const s of index.values()){
    s.rows.sort((a,b)=>b[9]-a[9]||b[0].localeCompare(a[0]))
    s.firms=uniq(s.rows,r=>r[2])
    s.n=s.rows.length
    s.active=uniq(s.rows,r=>r[9])
    s.recent=s.rows.filter(r=>r[9]>=9).length
    s.last=s.rows[0][9]
    for(const v of s.links.values())v.firms=uniq(v.rows,r=>r[2])
  }
  return index
}
function pickStocks(index,{sector='',word='',proof='',min=1,query='',order='direct',poolKeys=null}={}){
  const results=[]
  for(const s of index.values()){
    if((sector&&sector!==s.key)||(poolKeys&&!poolKeys.has(s.key))||s.firms<min)continue
    if(word&&!s.links.has(word))continue
    const links=Array.from(s.links.values()).filter(v=>{
      if(word&&word!==v.word)return false
      if(proof==='both')return v.info&&v.rows.length
      if(proof==='info')return v.info
      if(proof==='title')return v.rows.length
      return true
    }).sort((a,b)=>b.firms-a.firms||b.rows.length-a.rows.length||Number(!!b.info)-Number(!!a.info))
    if(proof&&!links.length)continue
    const sources=links.filter(v=>v.info)
    const direct=[...new Set(links.flatMap(v=>v.rows))]
    if(query&&![s.name,s.code,D.sectors[s.key],...links.flatMap(v=>[v.word,v.info?.role||''])].some(t=>t.toLowerCase().includes(query)))continue
    results.push({...s,matched:links,hits:direct.length,by:uniq(direct,r=>r[2]),verified:sources.length})
  }
  return results.sort((a,b)=>(order==='direct'?0:b[order]-a[order])||
    b.by-a.by||b.hits-a.hits||b.verified-a.verified||b.firms-a.firms||b.n-a.n||b.last-a.last||a.code.localeCompare(b.code))
}

// Keep the on-screen grouping and both exports on the same evidence set.
function poolGroups(sectors,index,{steadyOnly=true,growing=false,query='',proof='',min=1,industry=false}={}){
  const groups=[]
  for(const sector of sectors){
    const lines=[]
    const sectorMatch=sector.name.toLowerCase().includes(query)
    for(const product of sector.products){
      if((steadyOnly||growing)&&(product.spans<2||product.firms<3))continue
      if(growing&&!(product.change>0))continue
      const word=product.name
      const stocks=industry?[]:pickStocks(index,{sector:sector.key,word,proof,min,query})
      if(!stocks.length&&(!industry&&(proof||min>1)||(!sectorMatch&&!word.toLowerCase().includes(query))))continue
      lines.push({product,stocks})
    }
    if(!lines.length&&(!sectorMatch||(!industry&&(proof||min>1))))continue
    groups.push({sector,lines,count:uniq(lines.flatMap(l=>l.stocks),x=>x.code)})
  }
  return groups
}

function poolExport(groups){
  const rows=[['板块','板块份额变化(百分点)','产品词','公司','A股代码','关联依据','个股标题命中篇数','命中机构数','命中机构','标题命中时段','研报目录','公司披露内容','披露出处','该公司全部研报篇数','该公司全部机构数','最近个股研报']]
  const when=r=>r[0].startsWith('W')?D.labels[r[9]]+' 当周':r[0]
  const join=xs=>[...new Set(xs)].join(' | ')
  for(const {sector,lines} of groups)for(const {product,stocks} of lines)for(const x of stocks){
    const {info,rows:reports}=x.matched[0]
    rows.push([sector.name,sector.change?.toFixed(2)??'',product.name,x.name,x.code,info?(x.hits?'标题与公司披露':'仅公司披露'):'仅个股标题',
      x.hits,x.by,join(reports.map(r=>r[2])),join(reports.map(when)),join(reports.map(r=>D.urls[r[7]]||r[7])),
      info?.role||'',info?.url||'',x.n,x.firms,when(x.rows[0])])
  }
  return rows
}

 const out=summarize(D.reports,D.news,options),stocks=indexStocks(out.data,D.roles),count=Object.keys(ranks).length
 const sectors=[],profiles=new Map()
 for(const s of out.sec){
  if(s.key==='?')continue
  const steady=s.products.filter(p=>p.spans>=2&&p.firms>=3)
  s.pool=s.eligible&&(!options.rise||s.change>0)&&(!options.steady||steady.length>0)&&(!options.growing||steady.some(p=>p.change>0))
  s.words=steady
  const names=new Set(steady.map(p=>p.name))
  const companies=[...stocks.values()].filter(t=>t.key===s.key)
  const firms=(i)=>new Set(s.rows.filter(r=>r[9]>=i&&r[9]<i+4).map(r=>r[2])).size
  s.more=firms(8)>firms(4)
  let double=0
  s.ids=[]
  for(const t of companies){
   const all=[...t.links.values()],links=all.filter(v=>names.has(v.word))
   const dual=links.some(v=>v.info&&v.rows.length)
   if(dual)double++
   profiles.set(t.code,{s,t,all,links,dual,pooled:s.pool&&links.length>0})
   if(ranks[t.code])s.ids.push(t.code)
  }
  s.parts=[(s.change||0)/4,s.firms/50,s.active/13,steady.length/5,steady.filter(p=>p.change>0).length/3,s.days/8,double/3].map((v,i)=>Math.max(0,Math.min(1,v))*caps[i])
  s.y=s.parts.reduce((a,b)=>a+b,0)
  s.x=median(s.ids.map(k=>100*(count-ranks[k])/Math.max(count-1,1)))
  s.quad=s.x==null?-1:(s.x>=50?1:0)+(s.y>=50?2:0)
  sectors.push(s)
 }
 return {sectors:sectors.sort((a,b)=>b.y-a.y),profiles}
}
function rebuild(){
 if(!book?.reports||!data.items)return
 source=data
 stockIndex=new Map(data.items.filter(t=>!t.st).map(t=>[six(t.code),t]))
 const ranks=Object.fromEntries([...stockIndex].map(([k,t])=>[k,t.rank]))
 model=compute(book,ranks)
 byGroup=new Map()
 for(const g of data.sectors)for(const [code] of g.members){
  const k=six(code)
  if(!byGroup.has(k))byGroup.set(k,[])
  byGroup.get(k).push(g)
 }
 const prev=trail.filter(d=>d.date<data.date).slice(-4).map(d=>compute(d.book,d.ranks).sectors)
 for(const s of model.sectors){
  s.b1=s.ids.filter(k=>stockIndex.get(k).kind.some(t=>t.startsWith('B1'))).length
  s.path=prev.map(a=>a.find(t=>t.key===s.key)).filter(t=>t?.x!=null)
  s.moved=s.quad===3&&s.path.some(t=>t.quad===2)
  s.related=related(s.ids)
  const g=s.related[0]?.g
  s.color=g?.stage==='人声鼎沸'?4:g?.early?1:Math.max(0,stageNames.indexOf(g?.stage))
 }
 if(!model.sectors.some(s=>s.key===focus))focus=(model.sectors.find(s=>s.pool&&s.ids.length)||model.sectors[0])?.key||''
}
function related(ids){
 const hits=new Map()
 for(const k of ids)for(const g of byGroup.get(k)||[])hits.set(g,(hits.get(g)||0)+1)
 return [...hits].map(([g,n])=>({g,n,match:n/Math.sqrt(g.members.length*Math.max(ids.length,1))})).sort((a,b)=>b.match-a.match||b.n-a.n||b.g.score-a.g.score)
}
async function sync(version){
 if(!version||stamp===version||loading)return
 loading=version
 try{
  const b=await get('/industry')
  if(!b.reports)throw Error()
  book=b
  trail=await get('/trail').catch(()=>[])
  stamp=version;warn='';rebuild()
 }catch{warn='产业更新暂不可用，保留已有样本。';stamp=version}
 loading=''
 if([0,15].includes(tab))render()
}
function reset(){
 focus='';product='';board='';mode='';onlyPool=false;chosen.clear()
 options={sell:true,rise:true,steady:true};rebuild();render()
}
function pool(){
 $('label').textContent='板块酝酿'
 $('controls').innerHTML='<button onclick="go(15)">查看共振</button><a href="ast/classic.html" target="_blank">原始离线快照 ↗</a>'
 $('note').textContent='本页调整的研究口径同步到市场全景和每日观察。筛选、明细和导出沿用原工具。'
 $('more').innerHTML=''
 if(!$('grid').querySelector?.('iframe'))$('grid').innerHTML='<iframe id="researchFrame" title="板块酝酿完整筛选器" src="ast/pool.html?'+esc(new URLSearchParams(options).toString())+'" style="border:0;width:100%;height:85vh"></iframe>'
}
if(typeof window!=='undefined')window.addEventListener('message',e=>{
 if(e.origin!==location.origin||e.source!==$('researchFrame')?.contentWindow)return
 if(e.data?.type==='researchCriteria'){options=e.data.options;rebuild()}
 if(e.data?.type==='researchStock'){
  const x=stockIndex?.get(e.data.code)
  if(x)openChart(x.code)
  else $('note').textContent='该股本轮没有可用的普通股行情。'
 }
})
function choose(key,word='',group=''){
 focus=key;product=word;board=group;render()
}
function setMode(v){mode=v;render()}
function toggle(name){chosen.has(name)?chosen.delete(name):chosen.add(name);limit=100;render()}
function filters(){
 return '<div class="row rxChecks">'+tests.map((t,i)=>'<button class="'+(chosen.has(i)?'active':'')+'" onclick="Fusion.toggle('+i+')">'+(chosen.has(i)?'✓ ':'')+t+'</button>').join('')+'<button onclick="Fusion.clear()">清除条件</button></div>'
}
function clear(){chosen.clear();render()}
function profile(x){return model?.profiles.get(six(x.code))}
function pass(x){
 if(!chosen.size)return true
 const p=profile(x)
 return [...chosen].every(i=>[
 p?.pooled,x.kind.some(v=>v.startsWith('B1')),x.j< -13,x.chart.momentum==='零轴上绿柱收窄',x.chart.rub.count===3,
 byGroup?.get(six(x.code))?.some(g=>g.early),x.chart.volume27?.ratio>1,p?.s.more&&x.chart.five<=0,p?.dual,p?.s.moved
 ][i])
}
function proof(v){return v.info?(v.rows.length?'双证':'公司披露'):'标题提及'}
function cells(x){
 const p=profile(x)
 if(!p)return ['—','—','—','—']
 const links=p.links.length?p.links:p.all
 return [esc(p.s.name)+'<br><small>'+scoreText(p.s.y)+' 分 · '+(p.s.pool?'入池':'池外')+'</small>',links.length?links.slice(0,3).map(v=>esc(v.word)).join(' / '):'仅行业归属',
  links.length?[...new Set(links.map(proof))].join(' / ')+'<br><small>标题机构 '+new Set(links.flatMap(v=>v.rows.map(r=>r[2]))).size+' 家</small>':'—',categories[p.s.quad]||'—']
}
function evidence(x){
 const p=profile(x)
 if(!p)return ''
 const links=p.all.map(v=>'<p><b>'+esc(v.word)+'</b> · '+proof(v)+' · '+v.firms+' 家标题机构 '+(v.info?link(v.info.url,v.info.role):'')+'</p>').join('')
 return '<details class="rxEvidence"><summary>产业证据 · '+esc(p.s.name)+'　'+p.t.firms+' 家机构 · '+p.t.n+' 篇个股研报</summary>'+links+
 '<b>个股研报</b>'+p.t.rows.map(r=>'<p>'+link(book.urls[r[7]]||r[7],r[0]+' '+r[2]+' '+(r[11]||r[5].join(' / ')||'目录'))+'</p>').join('')+
 '<b>行业头条 · 非个股证据</b>'+p.s.hits.map(r=>'<p>'+link(r[4],r[0]+' '+r[2])+'</p>').join('')+'</details>'
}
function scatter(rows){
 const X=s=>55+s.x*5.88,Y=s=>337-s.y*3.05
 const color=i=>tones[i]
 const t=(x,y,v)=>'<text x="'+x+'" y="'+y+'" font-size="12" fill="#52716f">'+v+'</text>'
 const pinned=rows.filter(s=>s.key===focus||s.pool).slice(0,9)
 const used=[]
 const marks=rows.filter(s=>s.x!=null).sort((a,b)=>(a.key===focus)-(b.key===focus)).map(s=>{
 const x=X(s),y=Y(s),r=7+Math.sqrt(s.b1)*2,selected=focus===s.key
 const trailLine=s.path.length?'<polyline points="'+[...s.path,s].map(z=>X(z)+','+Y(z)).join(' ')+'" stroke="'+color(s.color)+'" stroke-width="'+(selected?2.5:1.2)+'" opacity=".6" fill="none"/>':''
 let label=''
 if(selected||pinned.includes(s)){
 const tx=x>495?x-r-6:x+r+6
 const ty=[y+4,y-r-5,y+r+13].find(v=>used.every(([a,b])=>Math.abs(tx-a)>92||Math.abs(v-b)>15))
 if(ty||selected){used.push([tx,ty||y+4]);label='<text x="'+tx+'" y="'+(ty||y+4)+'" text-anchor="'+(tx<x?'end':'start')+'" fill="#123e40" font-size="12" stroke="white" stroke-width="3" paint-order="stroke">'+esc(s.name)+'</text>'}
 }
 return '<g role="button" tabindex="0" style="cursor:pointer" onclick="Fusion.choose(\''+s.key+'\')" onkeydown="if(event.key===\'Enter\')this.onclick()"><title>'+esc(s.name)+' · '+stageNames[s.color]+' · 产业 '+scoreText(s.y)+' · 技术 '+scoreText(s.x)+' · B1 '+s.b1+'</title>'+trailLine+'<circle cx="'+x+'" cy="'+y+'" r="'+r+'" fill="'+color(s.color)+'" opacity="1" stroke="'+(selected?'#15383c':'white')+'" stroke-width="'+(selected?3:1.4)+'"/>'+label+'</g>'
 }).join('')
 return '<svg viewBox="0 0 685 383" style="width:100%" aria-label="产业技术四象限"><rect x="55" y="32" width="588" height="305" rx="6" fill="#f1f6f5"/><rect x="349" y="32" width="294" height="152.5" fill="#ddf3eb"/><path d="M349 32V337M55 184.5H643" stroke="#8faeac" stroke-dasharray="5 4"/>'+t(55,18,'产业酝酿分 ↑')+t(68,51,categories[2])+t(548,51,categories[3])+t(68,327,categories[0])+t(570,327,categories[1])+[0,50,100].map(v=>t(22,341-3.05*v,v)+t(49+5.88*v,356,v)).join('')+t(257,378,'个股技术排名百分位中位数 →')+marks+'</svg>'
}
function track(key){
 let a=[]
 try{a=JSON.parse(localStorage.getItem('ast-watch')||'[]')}catch{}
 if(key){
  a=a.includes(key)?a.filter(k=>k!==key):[...a,key]
  localStorage.setItem('ast-watch',JSON.stringify(a));render()
 }
 return a
}
function showStocks(){
 go(0)
}
function renderHome(){
 $('label').textContent='产业与技术共振'
 $('more').innerHTML=''
 $('controls').innerHTML='<button onclick="go(16)">调整酝酿条件</button><button onclick="Fusion.reset()">恢复默认</button>'
 if(!model){$('note').textContent=warn||'正在匹配产业线索与本轮行情…';$('grid').innerHTML='';return}
 const all=model.sectors,stars=track(),pool=all.filter(s=>s.pool)
 const hits=[...model.profiles].filter(([k,p])=>p.pooled&&stockIndex.has(k))
 const selected=all.filter(s=>s.x!=null&&(!onlyPool||s.pool)&&(mode===''|| (mode==='moved'?s.moved:mode==='fav'?stars.includes(s.key):s.quad===Number(mode))))
 let s=selected.find(t=>t.key===focus)
 if(!s&&selected.length){s=selected.find(t=>t.pool)||selected[0];focus=s.key;board=product=''}
 $('note').innerHTML='<div>行情 '+esc(data.date)+' · '+esc(data.slot)+'　研报 '+book.start+' 至 '+book.end+'　早报截至 '+(book.news.at(-1)?.[0]||'缺失')+'　快讯 '+(book.flash[0]?.[0]||'暂无')+'</div>'+
 '<div class="rxTiles">'+[['酝酿板块',pool.length,'go(16)'],['强势板块',data.sectors.filter(g=>g.strong).length,"go(12);filter=\'强板块\';$(\'filter\').value=filter;render()"],['临近突破',data.sectors.filter(g=>g.early).length,"go(12);filter=\'临近突破\';$(\'filter\').value=filter;render()"],['酝酿产品关联股',hits.length,'Fusion.onlyHits()']].map(([k,n,ev])=>'<button onclick="'+ev+'">'+k+' ↗<b>'+n+'</b></button>').join('')+'</div>'+
 '<details><summary>口径和更新 · '+num(book.reports.length)+' 篇研报 · '+(options.sell?'券商口径':'所有机构')+' · '+(book.error.length?'部分来源异常':'已同步')+'</summary>'+
 '<p>横轴取研究行业内有个股研报、能匹配当轮普通股的公司技术排名百分位中位数。纵轴为七项独立产业分。两轴以 50 分分区，不改变技术分。气泡大小表示 B1 数，颜色取成分重合度最高的行情板块状态。关联度＝重合数 ÷ 两组规模乘积的平方根。轨迹仅用已有日终记录，最多五个交易日，潜伏转共振要求此前位于左上、当前位于右上。</p>'+
 '<p>产业各项按完成比例线性计分并封顶。份额增幅 4 个百分点、50 家机构、13 周、5 个持续词、3 个份额上升的持续词、8 个头条日、3 家双证公司分别对应满分 25、15、15、15、10、10、10。持续词须跨至少两段且有至少三家机构。机构增加比较第 9–12 周与第 5–8 周，价格未涨指近 5 日涨幅 ≤ 0。入池关联股要求持续词命中标题或公司披露。仅行业归属不推断产品。</p>'+
 '<p>同步检查 '+esc(book.checked||'—')+' · 新浪滚动目录增补 '+book.extra+' 条，分类来自代码或标题词，目录可能截断。财联社前三条独立维护，同花顺快讯不计头条分。'+esc(book.error.join('、'))+' '+esc(warn)+'</p></details>'
 const tools='<div class="row"><select aria-label="四象限筛选" onchange="Fusion.setMode(this.value)">'+option('','所有象限',mode)+categories.map((v,i)=>option(String(i),v,mode)).join('')+option('moved','潜伏转共振',mode)+option('fav','我的关注',mode)+'</select><label><input type="checkbox" style="width:auto" '+(onlyPool?'checked':'')+' onchange="Fusion.poolOnly(this.checked)"> 仅入池</label><select aria-label="研究行业" onchange="Fusion.choose(this.value)">'+selected.map(v=>option(v.key,v.name,focus)).join('')+'</select></div>'
 let body='<div class="rxLayout"><div>'+tools+scatter(selected)+'<div class="row sub">'+stageNames.map((v,i)=>'<span class="phaseKey"><i style="background:'+tones[i]+'"></i>'+v+'</span>').join('')+'</div><small>已记录 '+(1+trail.filter(t=>t.date<data.date).length)+' / 5 个交易日 · '+(selected.length?'点击气泡或下表切换行业':'没有匹配的行业，可切换象限或取消仅入池')+'</small></div>'
 if(!s){$('grid').innerHTML=body+'</div>';return}
 const words=s.words
 const idx=words.findIndex(t=>t.name===product)
 if(idx<0)product=''
 const ids=s.ids.filter(k=>!product||model.profiles.get(k).t.links.has(product))
 const groups=related(ids)
 const g=groups.find(t=>t.g.code===board)?.g||groups[0]?.g
 if(board&&!groups.some(t=>t.g.code===board))board=''
 const stocks=ids.map(k=>stockIndex.get(k)).filter(x=>(!board||byGroup.get(six(x.code))?.some(t=>t.code===board))&&pass(x)).sort((a,b)=>a.rank-b.rank)
 body+='<div class="rxSide"><div class="row between"><h2>'+esc(s.name)+'</h2><button onclick="Fusion.track(\''+s.key+'\')">'+(stars.includes(s.key)?'★ 关注中':'☆ 加入关注')+'</button></div>'+
 '<p>'+tags([categories[s.quad],s.pool?'已入池':'池外',s.moved?'潜伏转共振':'技术百分位 '+scoreText(s.x)])+'</p><b>酝酿强度 '+scoreText(s.y)+' / 100</b><p>份额变化 '+signed(s.change)+' 个百分点 · '+s.firms+' 家机构 · '+s.active+' 周 · '+s.days+' 个头条日</p>'+
 s.parts.map((v,i)=>'<div class="rxBar"><span>'+labels[i]+'</span><span><i style="width:'+100*v/caps[i]+'%"></i></span><span>'+scoreText(v)+' / '+caps[i]+'</span></div>').join('')+
 '<p>匹配 '+s.ids.length+' 只 · B1 '+s.b1+' 只 · '+s.n+' 篇研报</p>'+
 '<details><summary>相关新闻与研报出处</summary>'+s.hits.slice().reverse().map(r=>'<p>'+link(r[4],r[0]+' '+r[2])+'</p>').join('')+s.rows.slice().sort((a,b)=>b[9]-a[9]).slice(0,10).map(r=>'<p>'+link(book.urls[r[7]]||r[7],r[0]+' '+r[2]+' '+(r[11]||r[5].join(' / ')||'公开目录'))+'</p>').join('')+'</details></div></div>'
 body+='<div class="rxDetail"><div><h2>产品线索 · '+esc(s.name)+'</h2><p class="row"><button class="'+(!product?'active':'')+'" onclick="Fusion.choose(\''+s.key+'\')">全部公司</button>'+words.map((v,i)=>'<button class="'+(v.name===product?'active':'')+'" onclick="Fusion.word('+i+')">'+esc(v.name)+' · '+v.firms+' 家</button>').join('')+'</p>'+
 '<h2>关联行情板块</h2><small>按成分重合度排列 · 数字为匹配股票数</small><p class="row"><button class="'+(!board?'active':'')+'" onclick="Fusion.group(\'\')">全部</button>'+groups.slice(0,10).map(({g,n})=>'<button class="'+(board===g.code?'active':'')+'" onclick="Fusion.group(\''+g.code+'\')">'+esc(g.name)+' '+n+'</button>').join('')+'</p>'+
 '<select aria-label="所有关联行情板块" onchange="Fusion.group(this.value)">'+option('','全部 '+groups.length+' 个关联板块',board)+groups.map(({g,n})=>option(g.code,g.name+' · '+n,board)).join('')+'</select></div>'+
 '<div class="rxSide">'+(g?'<div class="row between"><b>'+esc(g.name)+' · '+g.stage+'</b><button onclick="openChart(\''+g.code+'\')">完整 K 线 ↗</button></div><small>板块分 '+fmt(g.score)+' · 5日 '+pct(g.chart.five)+' · B1 '+g.b1+' 只 · '+tags([g.chart.momentum])+'</small><div>第一盈亏比 '+rrCells(g.chart)[0]+'　加权盈亏比 '+rrCells(g.chart)[1]+'</div><div id="rxMini">读取日 K…</div>':'没有可核验的公司与行情板块关联')+'</div></div>'
 body+='<h2>交叉观察 · '+stocks.length+' 只</h2>'+filters()+'<div class="rxScroll"><table><thead><tr>'+['个股 / 全市场排名','证据','关联产品','技术综合分',...rrHeads,'5日','J','MACD','形态与提示'].map(v=>'<th>'+v+'</th>').join('')+'</tr></thead><tbody>'+stocks.map(x=>{
  const p=profile(x),links=product?[p.t.links.get(product)]:p.links
  return '<tr class="pick" data-code="'+x.code+'"><td>'+esc(x.name)+'　#'+x.rank+'</td><td>'+([...new Set(links.map(proof))].join(' / ')||'仅行业归属')+'</td><td>'+esc(links.map(v=>v.word).join(' / '))+'</td><td>'+fmt(x.best.score)+'</td><td>'+rrCells(x.chart).join('</td><td>')+'</td><td>'+pct(x.chart.five)+'</td><td>'+fmt(x.j)+'</td><td>'+tags([x.chart.momentum])+'</td><td>'+tags(x.kind)+tags(x.chart.flags,'bad')+tags(x.chart.signs,'score')+'</td></tr>'
 }).join('')+'</tbody></table></div>'+(stocks.length?'':'<p>未匹配到公司，请放宽交叉条件或切换产品。</p>')
 body+='<div class="rxDetail"><div><h2>行业对照 · '+selected.length+'</h2><div class="rxScroll"><table><thead><tr><th>研究行业</th><th>酝酿分</th><th>技术分位</th><th>B1</th></tr></thead><tbody>'+selected.map(v=>'<tr class="pick" onclick="Fusion.choose(\''+v.key+'\');document.getElementById(\'panel\').scrollIntoView()"><td>'+esc(v.name)+(v.pool?' · 入池':'')+'</td><td>'+scoreText(v.y)+'</td><td>'+scoreText(v.x)+'</td><td>'+v.b1+'</td></tr>').join('')+'</tbody></table></div></div><div class="rxSide"><h2>同花顺快讯 · 独立更新</h2><small>不计入头条与当前行情评分</small><div class="rxScroll">'+book.flash.slice(0,30).map(t=>'<p>'+link(t[2],t[0]+' '+t[1])+'</p>').join('')+'</div></div></div>'
 $('grid').innerHTML=body
 if(g)mini(g)
}
async function mini(g){
 const root=$('rxMini')
 try{
 const a=(await get('/bars/'+g.code+(selected?'?'+selected:''))).slice(-34)
 if(!a.length)throw Error()
 const min=Math.min(...a.map(t=>t[3])),max=Math.max(...a.map(t=>t[2])),y=v=>10+115*(max-v)/(max-min||1)
 root.innerHTML='<svg viewBox="0 0 430 155">'+a.map(([d,o,h,l,c],i)=>{
 const x=10+12.2*i,clr=c>=o?'#ba5240':'#138272'
 return '<g stroke="'+clr+'"><title>'+d+' '+fmt(c)+'</title><path d="M'+x+' '+y(h)+'V'+y(l)+'"/><rect x="'+(x-3)+'" y="'+y(Math.max(c,o))+'" width="6" height="'+Math.max(1,Math.abs(y(c)-y(o)))+'" fill="'+clr+'"/></g>'}).join('')+'<text x="6" y="148" font-size="12">'+a[0][0]+'</text><text x="342" y="148" font-size="12">'+a.at(-1)[0]+'</text></svg>'
 }catch{if(root)root.textContent='暂无行情'}
}
return {sync,reset,clear,toggle,filters,cells,pass,evidence,track,choose,setMode,pool,renderHome,
 prepare(){if(source!==data)rebuild()},poolOnly(v){onlyPool=v;render()},onlyHits(){chosen=new Set([0]);watchBoard='';go(0)},
 word(i){choose(focus,model.sectors.find(t=>t.key===focus).words[i].name)},group(k){choose(focus,product,k)}}
})()
