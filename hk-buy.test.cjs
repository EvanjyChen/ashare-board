const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const html = fs.readFileSync(__dirname + '/index.html', 'utf8');
const trade = html.slice(html.indexOf('function doTrade('), html.indexOf('/* ===', html.indexOf('function doTrade(')));

test('HK purchase with missing FX prompts before booking and accepts exact broker debit', () => {
  const details = {open:false};
  const fields = {tradeCode:{value:'00700'},tradePrice:{value:'10'},tradeQty:{value:'100'},
    hkBuyDebit:{value:'',validity:{valid:true},closest:()=>details,focus(){}},hkNetSettlement:{},sellFeeTotal:{}};
  const txs = [];
  const c = {state:{cash:900,rows:[]},quotes:{},connectFx:{},FxPolicy:require('./fx-policy'),
    $:id=>fields[id], normalizeCode:code=>'hk'+code, codeDigits:code=>code.slice(2),
    tradeDateIso:()=>'',tradeDateStr:()=>'2026-12-02',logTx:tx=>txs.push(tx),fmt:String};
  for (const name of ['toast','saveLocalOnly','pushNow','renderForm','renderAll','refreshQuotes']) c[name]=()=>{};
  vm.runInNewContext(trade,c);
  c.doTrade(true);
  assert.equal(details.open,true);
  assert.equal(c.state.cash,900);
  assert.equal(txs.length,0);
  fields.hkBuyDebit.value='846.21';
  c.doTrade(true);
  assert.equal(c.state.cash,53.79);
  assert.equal(c.state.rows[0].qty,100);
  assert.equal(txs[0].cashAmountCny,846.21);
  assert.equal(txs[0].fxStatus,'manual');
  assert.equal(fields.hkBuyDebit.value,'');
});
