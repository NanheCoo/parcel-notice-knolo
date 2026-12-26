// SPDX-License-Identifier: Apache-2.0
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {readFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {createHash} from 'node:crypto';
import {mountKnowledgeImageV5} from '@knolo/core';
import {run} from './parcel.mjs';
const root=fileURLToPath(new URL('.',import.meta.url));
const raw=f=>readFileSync(new URL(f,import.meta.url));
const json=f=>JSON.parse(raw(f));
const pin=json('evidence/pin.json');
const image='evidence/icu-review.knolo';
const bytes=raw(image);
assert.equal(createHash('sha256').update(bytes).digest('hex'),pin.sha256);
const topics=[['','06-wire.md'],['code/','07-code.md'],['fixtures/','08-fixtures.md']];
const cards=mountKnowledgeImageV5(new Uint8Array(bytes)).objects.filter(x=>x.kind==='chunk');
assert.equal(cards.length,8);
const digests=new Set();
for(const [dir,file] of topics){
  const base='evidence/'+dir;
  const bundle=json(base+'bundle.json');
  const retrieved=json(base+'query.json');
  const replay=action=>JSON.parse(execFileSync(process.execPath,[
    'node_modules/@knolo/cli/bin/knolo.mjs','receipt',action,base+'bundle.json','--pack',image],{cwd:root,timeout:20000}));
  const v=replay('verify'), c=replay('cite');
  assert.deepEqual(v,json(base+'verify.json'));assert.deepEqual(c,json(base+'cite.json'));
  assert.equal(v.ok,true);assert.equal(v.integrity,'record-and-replay');assert.equal(v.decision,'allow');
  assert.equal(v.stateRoot,pin.stateRoot);assert.equal(v.byteSha256,pin.sha256);
  assert.equal(v.receiptId,bundle.receipt.receiptId);
  assert.equal(bundle.receipt.returned.length,1);
  const id=bundle.receipt.returned[0].objectId;
  assert.equal(retrieved.card.objectId,id);
  assert.equal(retrieved.result.hits[0].receiptId,v.receiptId);
  const rule=raw('rules/'+file).toString().replaceAll('\r\n','\n');
  assert.equal(retrieved.card.content,rule);
  const object=cards.find(x=>x.id===id);
  assert.ok(object,'Missing rule in pack'); assert.equal(Buffer.from(object.bytes).toString(),rule);
  assert.equal(retrieved.negativeControlHits,0);
  digests.add(id);
  console.log([file,bundle.receipt.query,v.receiptId,v.integrity,v.decision].join(' | '));
}
assert.equal(digests.size,3);
const results=run(json('demo/notices.json'));
assert.deepEqual(results,json('demo/results.json'));
console.table(results.map(({id,limit,first,short,action})=>({id,limit,primary:first?.packetBytes??'-',compact:short?.packetBytes??'-',action})));
