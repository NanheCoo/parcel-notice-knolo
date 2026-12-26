import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {auditPair as pair, readCatalog, audit} from './audit.mjs';
import {run,measure,decide} from './parcel.mjs';
const read=name=>JSON.parse(readFileSync(new URL(name,import.meta.url)));
const data=read('demo/notices.json');
const item={...data.templates.zh,store:'北门店',code:'042716',limit:103};
const go=changes=>decide({...item,...changes});
const named=(name,src,dst,expected)=>test(name,()=>{
  const out=pair(src,dst);
  if(expected)assert(out.some(i=>i.code===expected),JSON.stringify(out));
  else assert.deepEqual(out,[]);
});
test('10-case transcript is reproducible',()=>{
 const rows=run(data);assert.deepEqual(rows,read('demo/results.json'));
 assert.deepEqual(rows.map(r=>r.action),['primary','compact','primary','compact','compact','compact','compact','hold','hold','hold']);
});
test('AB and A" have equal JS and body byte counts; the JSON bytes differ',()=>{
 const [x,y]=run(data).slice(2,4);assert.equal(x.first.units,y.first.units);
 assert.equal(x.first.bodyBytes,y.first.bodyBytes);
 assert.equal(x.first.packetBytes,103);assert.equal(y.first.packetBytes,104);
});
test('key collision fools rendered suffix and variable-count checks',()=>{
 const wrong=data.templates.wrong; assert.deepEqual(pair(wrong.source,wrong.primary),[]);
 assert.equal(go({store:item.code,primary:wrong.primary}).reason,'unprotected code suffix');
});
test('source and target share slots yet only the source fits',()=>{
 const [a,b]=run(data);assert.deepEqual(pair(item.source,item.primary),[]);
 assert.deepEqual([a.first.packetBytes,b.first.packetBytes,b.short.packetBytes],[76,110,74]);
});
test('truncation is never the fallback',()=>{
 const x={...item};delete x.compact;assert.equal(decide(x).action,'hold');
 assert.equal(go({compact:'码：{code}'}).action,'hold');
});
test('input is a literal rather than a second template',()=>{
 const store='{code}$&';assert.equal(go({store}).short.packetBytes,
    measure('zh-Hans',store+'取件码：042716').packetBytes);
});
test('bad inputs cannot silently yield a usable message',()=>{
 for (const bad of [{limit:0},{limit:-1},{limit:12.5},{limit:'103'},{store:''},{store:'\ud800'},
  {code:42716},{code:'１２３４５６'},{code:'12345\n'},{code:'0123456'},{locale:'x'},{primary:'{broken'},
  {primary:'{store}{code}'},{primary:'{store}: {code}.'},{primary:'{store}: {code} {code}'}])
    assert.equal(go(bad).action,'hold',JSON.stringify(bad));
});
test('results avoid the raw shop, code and rendered text',()=>{
 const out=JSON.stringify(run(data));for(const s of ['北门店','042716','包裹'])assert(!out.includes(s));
});
test('1020 wire decisions against independent UTF-8 TextEncoder oracle',()=>{
 const places=['A','A"','北门','北\n店','A\\','e\u0301','é','🧑‍🚀','{code}','\u0000x'];
 for(const store of places) for(let limit=48;limit<150;limit++){
  const size=body=>new TextEncoder().encode(JSON.stringify({topic:'pickup',locale:'zh-Hans',body})).length;
  const p=size('您的包裹已送达'+store+'，请凭取件码领取：042716');
  const s=size(store+'取件码：042716');
  const x=go({store,limit});assert.equal(x.action,p<=limit?'primary':s<=limit?'compact':'hold');
  assert.equal(x.first.packetBytes,p);
 }
});
test('reject duplicate case names',()=>assert.throws(()=>run({...data,cases:[data.cases[0],data.cases[0]]})));
test('duplicate JSON keys and invalid values rejected',()=>{
 for(const raw of ['{"x":"1","\\u0078":"2"}','{"x":1}','null','[]','{"x":{}}']) assert.throws(()=>readCatalog(raw));
 assert.equal(readCatalog('{"x":"a: b"}').x,'a: b');
});
test('catalog key union and saved issues match',()=>{
 assert.deepEqual(audit(read('demo/en.json'),read('demo/zh-Hans.json')),read('demo/findings.json'));
 assert.equal(audit({},JSON.parse('{"__proto__":"x"}')).totals.review,1);
});
named('word order alone','{a} {b}','{b} {a}');
named('literal brace',"'{'name'}'",'{name}','argument');
named('mismatched types','{a, date}','{a}','argument');
named('incomplete message','{a}','{a','syntax');
named('missing other','{a}','{n, select, x {A}}','syntax');
named('select keys are exact','{m,select,one {x} other {z}}','{m,select,other {z}}','branch');
named('plural collapse','{n,plural,one {One} other {# boxes}}','{n,plural,other {# 箱}}');
named('plural-specific argument','{n,plural,one {{sku}} other {#}}','{n,plural,other {#}}','plural');
named('duplicate argument','{q}{q}','{q}','argument');
named('repeated tag asks for human','<a>x</a><a>y</a>','<a>甲</a><a>乙</a>','ambiguous');
named('explicit zero','{n,plural,=0 {None} other {#}}','{n,plural,other {#}}','branch');
named('tag boundary','<a>{n}</a>','<a>打开</a>{n}','argument');
named('offset','{n,plural,offset:1 other {#}}','{n,plural,other {#}}','plural');
named('pound dropped','{n,plural,other {#}}','{n,plural,other {有}}','pound');
named('formatter style','{n,number,::currency/USD}','{n,number,::currency/CNY}','style');
named('selector swap','{m,select,x {{n}} other {{y}}}','{m,select,x {{y}} other {{n}}}','argument');
named('nested order','{m,select,x {<a>{n}</a>} other {{y}}}','{m,select,other {{y}} x {<a>{n}</a>}}');
test('run the exact example from cards 06 and 07',()=>{
 const en='Collect at {store}. Code: {code}';
 const cfg={...item,limit:110,source:en,store:'星"桥\n东',primary:'您的包裹已送达{store}，请凭此取件码领取 {code}',compact:'{store} 取件码 {code}'};
 const z=decide(cfg),e=decide({...cfg,primary:en,locale:'en'});
 assert.deepEqual([e.first.packetBytes,z.first.packetBytes,z.short.packetBytes],[80,115,77]);
 assert.equal(z.first.bodyBytes,66);assert.equal(z.action,'compact');
});
