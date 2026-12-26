// SPDX-License-Identifier: Apache-2.0
// Invented transport contract. This program does not transmit any messages.
import {parse,TYPE as K} from '@formatjs/icu-messageformat-parser';
import {auditPair} from './audit.mjs';
import {readFileSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
const bytes=s=>Buffer.byteLength(s,'utf8');
function check(x,msg){if(!x) throw new Error(msg)}
function validateText(s){return typeof s==='string' && s.isWellFormed() && !!s.trim()}

// Keep the code slot distinct from the rendered text. A shop name might contain
// an identical run of digits, braces or a dollar expression.
function render(template,store,code) {
  check(validateText(template),'invalid template');
  const ast=parse(template);
  const args=ast.filter(t=>t.type===K.argument).map(t=>t.value).sort();
  check(ast.every(t=>t.type===K.literal || t.type===K.argument) &&
     JSON.stringify(args)==='["code","store"]','expected two plain slots');
  check(ast.at(-1).type===K.argument&&ast.at(-1).value==='code'&&
     ast.at(-2)?.type===K.literal&&/[ :：]$/u.test(ast.at(-2).value),'unprotected code suffix');
  return ast.map(t=>t.type===K.literal?t.value:t.value==='code'?code:store).join('');
}

export function measure(locale,body){
  check(locale==='zh-Hans'||locale==='en','unsupported locale');
  check(validateText(body),'invalid body');
  const packet=JSON.stringify({topic:'pickup',locale,body});
  return {units:body.length, bodyBytes:bytes(body), packetBytes:bytes(packet)};
}
export function decide(job){
  try{
    const {source,locale,primary,compact,limit,store,code}=job;
    check(Number.isSafeInteger(limit)&&limit>0,'invalid limit');
    check(typeof code==='string' && /^[0-9]{6}$/.test(code),'invalid code');
    check(validateText(store),'invalid store');
    render(source,store,code);
    function candidate(template){
      const rendered=render(template,store,code);
      check(!auditPair(source,template).length,'source mismatch');
      const measures=measure(locale,rendered);
      return {...measures,spare:limit-measures.packetBytes};
    }
    const first=candidate(primary);
    if(first.spare>=0) return {action:'primary',first};
    if(!Object.hasOwn(job,'compact'))return {action:'hold',first,reason:'no approved short template'};
    const short=candidate(compact);
    return short.spare>=0?{action:'compact',first,short}:{action:'hold',first,short,reason:'both over limit'};
  }catch(err){
    // Do not leak dynamic inputs or parser diagnostics containing actual messages.
    const allow=['invalid template','expected two plain slots','unprotected code suffix','source mismatch',
      'unsupported locale','invalid limit','invalid code','invalid store','invalid body'];
    return {action:'hold',reason:allow.includes(err.message)?err.message:'invalid fixture or syntax'};
  }
}
export function run(data) {
  const {templates,cases}=data;
  const ids=new Set();
  check(Array.isArray(cases)&&cases.length,'need at least one case');
  return cases.map(({id,profile,store,code,limit})=>{
    check(validateText(id)&&!ids.has(id),'invalid or duplicate id'); ids.add(id);
    check(typeof profile==='string'&&Object.hasOwn(templates,profile),'unknown profile');
    return {id,profile,limit,...decide({...templates[profile],store,code,limit})};
  });
}
if(process.argv[1] && import.meta.url===pathToFileURL(process.argv[1]).href){
  const data=JSON.parse(readFileSync(process.argv[2]||'demo/notices.json','utf8'));
  console.log(JSON.stringify(run(data),null,2));
}
