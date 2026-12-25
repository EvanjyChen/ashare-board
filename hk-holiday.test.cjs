const {test} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const html = fs.readFileSync(__dirname + '/index.html', 'utf8');
const calendar = {
  version:1, validFrom:'2026-12-23', validThrough:'2026-12-29',
  sessions:['2026-12-23','2026-12-24','2026-12-28','2026-12-29'].map(date=>({date}))
};
const holiday = '2026-12-25', previous = '2026-12-24';

function board(cache = new Map(), source = calendar) {
  const nodes = {};
  const c = vm.createContext({
    state: {cash:0, rows:[{code:'hk09992',qty:10,cost:90},{code:'sz000001',qty:100,cost:10}], txs:[]},
    quotes: {hk09992:{price:108,prevClose:100,date:previous}, sz000001:{price:12,prevClose:10,date:holiday}},
    normalizeCode: x=>x, $: id=>nodes[id] ||= {}, FxPolicy:require('./fx-policy'),
    localStorage:{getItem:key=>cache.get(key),setItem:(key,v)=>cache.set(key,v)},
    AbortSignal, fetch:async url=>{
      if (!source || !url.includes('data/hkd-cny.json')) throw Error('offline');
      return {ok:true,json:async()=>source};
    },
  });
  function run(from,to) { vm.runInContext(html.slice(html.indexOf(from),html.indexOf(to)),c); }
  run('function fmt(', 'let toastTimer');
  run('function isTodayStockTrade(', 'function renderAll()');
  run('function renderOverview()', '// 简单环形进度');
  c.chinaDate=()=>holiday;
  vm.runInContext('hkdCny=.85',c);
  return c;
}

test('HK holiday excludes closed positions, leaving A-share PnL and last price intact after reload',async()=>{
  const cache=new Map();
  for (const source of [calendar,null]) {
    const c=board(cache,source);
    await c.loadHkCalendar();
    const result=c.calc();
    assert.equal(result.items[0].dayPnl,null);
    assert.equal(result.items[0].dayPnlPct,null);
    assert.equal(result.items[0].hkClosed,true);
    assert.equal(result.items[0].pnl,153);
    assert.equal(result.items[0].value,918);
    assert.equal(result.items[0].q.date,previous);
    assert.equal(result.todayPnl,200);
    c.renderOverview();
    assert.equal(c.$('todayPnl').textContent,'+200.00');
    assert.equal(c.$('quoteDate').textContent,previous+' / '+holiday);
    assert.match(c.$('pnlCalculation').textContent,/港股休市.*不计入/);
    c.state.rows.pop();
    c.renderOverview();
    assert.equal(c.$('todayPnl').textContent,'0.00');
  }
});

test('half day uses actual PnL and next session rejects stale quotes',async()=>{
  const c=board();
  await c.loadHkCalendar();
  c.state.rows.pop();
  c.chinaDate=()=>previous;
  assert.equal(c.calc().todayPnl,68);
  c.chinaDate=()=> '2026-12-28';
  assert.equal(c.calc().todayPnl,null);
  c.quotes.hk09992.date='2026-12-28';
  assert.equal(c.calc().todayPnl,68);
});

test('missing, expired or broken calendars do not suppress missing quotes',async()=>{
  for(const data of [null,{}, {...calendar,validThrough:previous},{...calendar,sessions:[]}]){
    const c=board(new Map(),data);
    await c.loadHkCalendar();
    assert.equal(c.calc().todayPnl,null);
  }
});

test('missing or stale HK quotes, FX and trades never block open markets on a holiday',async()=>{
  const c=board();
  await c.loadHkCalendar();
  c.quotes.hk09992.date='2026-12-23';
  assert.equal(c.calc().todayPnl,200);
  c.quotes.hk09992.date=holiday;
  c.state.txs=[{tradeDate:holiday,type:'买入',qty:10,price:105,code:'hk09992'}];
  assert.equal(c.calc().todayPnl,200);
  delete c.quotes.hk09992;
  c.currencyRate=code=>code.startsWith('hk') ? null : 1;
  assert.equal(c.calc().todayPnl,200);
  assert.ok(Number.isNaN(c.calc().totalAsset));
  c.state.rows.shift();
  assert.equal(c.calc().todayPnl,200);
  delete c.quotes.sz000001;
  assert.equal(c.calc().todayPnl,null);
});

test('A-share losses and same-day sales count during HK holidays',async()=>{
  const c=board();
  await c.loadHkCalendar();
  delete c.quotes.hk09992;
  c.quotes.sz000001.price=9;
  assert.equal(c.calc().todayPnl,-100);
  c.state.rows.pop();
  c.state.txs=[{tradeDate:holiday,type:'卖出',qty:100,price:9,code:'sz000001',sellFee:5}];
  assert.equal(c.calc().todayPnl,-105);
});
