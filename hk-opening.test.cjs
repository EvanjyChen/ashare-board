const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'), vm=require('node:vm');
const html=fs.readFileSync(__dirname+'/index.html','utf8');
const today='2026-12-30', yesterday='2026-12-29';
const sh={date:today,price:12,prevClose:10};
const old={date:yesterday,price:100,prevClose:90};
const live={price:108,prevClose:100,time:Date.parse(today+'T09:46:00+08:00')};

function board(){
  const nodes={}, cache=new Map();
  const c=vm.createContext({
    state:{rows:[{code:'hk09992',qty:10,cost:80},{code:'sz000001',qty:100,cost:10}],txs:[],pool:[],lists:[],cash:0},
    quotes:{}, $:key=>nodes[key] ||= {}, FxPolicy:require('./fx-policy'),
    localStorage:{getItem:k=>cache.get(k),setItem:(k,v)=>cache.set(k,v)},
    setTimeout,clearTimeout,toast(){},autoFillNames(){},maybeSnapshot(){},renderAll(){c.renderOverview()}
  });
  function run(from,to){vm.runInContext(html.slice(html.indexOf(from),html.indexOf(to)),c)}
  run('function fmt(', 'let toastTimer');
  run('function beijingDate(', '// 编辑模式下：');
  run('function isTodayStockTrade(', 'function renderAll()');
  run('function renderOverview()', '// 简单环形进度');
  c.loadFxArchive=async()=>{};
  c.applyFxPolicy=()=>{};
  c.chinaDate=()=>today;
  vm.runInContext("hkCalendar={from:'2026-12-01',through:'2026-12-31',dates:['2026-12-29','2026-12-30','2026-12-31']};hkdCny=.85;",c);
  return c;
}

test('delayed HK opening retries only incomplete symbols and keeps newer quotes',async()=>{
  const c=board(), calls=[];
  let backup=live;
  c.getProviderChain=()=>[
    ['primary',async()=>({hk09992:old,sz000001:sh})],
    ['backup',async codes=>{calls.push([...codes]);return {hk09992:backup}}]
  ];
  await c.refreshQuotes();
  assert.deepEqual(calls,[['hk09992']]);
  assert.equal(c.calc().items[0].dayPnl,68);
  assert.equal(c.calc().todayPnl,268);
  assert.equal(c.$('todayPnl').textContent,'+268.00');
  backup=old;
  await c.refreshQuotes();
  assert.equal(c.quotes.hk09992.date,today);
  assert.equal(c.calc().todayPnl,268);
});

test('waiting for HK quotes shows a labelled subtotal, then the full total automatically',async()=>{
  const c=board();
  let quote=old;
  c.getProviderChain=()=>[['primary',async()=>({hk09992:quote,sz000001:sh})],['backup',async()=>{throw Error('offline')}]];
  await c.refreshQuotes();
  assert.equal(c.calc().todayPnl,null);
  assert.equal(c.calc().items[0].dayPnl,null);
  assert.equal(c.calc().items[0].hkPending,true);
  assert.match(c.$('todayPnl').textContent,/200.00.*小计/);
  assert.match(c.$('pnlCalculation').textContent,/港股.*待报价/);
  c.quotes.sz000001.date=yesterday;
  c.renderOverview();
  assert.doesNotMatch(c.$('todayPnl').textContent,/小计/);
  quote={...live,price:98};
  await c.refreshQuotes();
  assert.equal(c.calc().todayPnl,183);
  assert.equal(c.$('todayPnl').textContent,'+183.00');
  assert.doesNotMatch(c.$('pnlCalculation').textContent,/待报价/);
});

test('missing last price, date or previous close never fabricates HK profit',async()=>{
  for(const quote of [{date:today,price:0,prevClose:100},{price:108,prevClose:100},{date:today,price:108}]){
    const c=board();
    c.mergeQuotes({hk09992:old});
    let retries=0;
    c.getProviderChain=()=>[['primary',async()=>({hk09992:quote,sz000001:sh})],['backup',async()=>{retries++;return {}}]];
    await c.refreshQuotes();
    assert.equal(retries,1);
    assert.equal(c.calc().items[0].dayPnl,null);
    assert.equal(c.calc().todayPnl,null);
  }
});

test('a holiday skips retries and excludes prior-session price changes',async()=>{
  const c=board();
  c.chinaDate=()=> '2026-12-25';
  let retries=0;
  c.getProviderChain=()=>[['primary',async()=>({hk09992:{...old,date:'2026-12-24'},sz000001:{...sh,date:c.chinaDate()}})],['backup',async()=>{retries++;return {}}]];
  await c.refreshQuotes();
  assert.equal(retries,0);
  assert.equal(c.calc().items[0].hkClosed,true);
  assert.equal(c.calc().todayPnl,200);
});

test('Tencent prior close falls back to Eastmoney JSONP and switches back on first current quote',async()=>{
  const c=board(), requests=[];
  c.CONFIG={TENCENT_API:'https://primary.test/',EASTMONEY_API:'https://backup.test/'};
  c.window={};
  let fresh=false;
  c.document={createElement:()=>({remove(){}}),head:{appendChild(s){
    const url=new URL(s.src);
    requests.push(url.hostname);
    if (url.hostname==='primary.test'){
      const raw=(price,prevClose,stamp)=>{
        const f=Array(31).fill('');
        f[3]=price; f[4]=prevClose; f[30]=stamp;
        return f.join('~');
      };
      c.window.v_hk09992=fresh?raw(102,100,'2026/12/30 09:51:00'):raw(100,90,'2026/12/29 16:00:00');
      c.window.v_sz000001=raw(12,10,'20261230095000');
    } else {
      assert.equal(url.searchParams.get('secids'),'116.09992');
      c.window[url.searchParams.get('cb')]({rc:0,data:{diff:[{f12:'09992',f13:'116',f2:108,f18:100,f124:live.time/1000}]}});
    }
    s.onload();
  }}};
  await c.refreshQuotes();
  assert.equal(c.calc().todayPnl,268);
  fresh=true;
  await c.refreshQuotes();
  assert.equal(c.calc().todayPnl,217);
  assert.deepEqual(requests,['primary.test','backup.test','primary.test']);
});

test('an unresponsive quote script cannot stall the refresh loop',async()=>{
  const c=board();
  c.setTimeout=callback=>setTimeout(callback,1);
  c.CONFIG={TENCENT_API:'https://primary.test/'};
  c.document={createElement:()=>({remove(){}}),head:{appendChild(){}}};
  c.getProviderChain=()=>[['primary',c.fetchTencent],['backup',async()=>({hk09992:live,sz000001:sh})]];
  await c.refreshQuotes();
  assert.equal(c.calc().todayPnl,268);
  assert.equal(vm.runInContext('fetching',c),false);
});
