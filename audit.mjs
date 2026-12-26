// SPDX-License-Identifier: Apache-2.0
// English -> Simplified Chinese ICU resource audit. No network or telemetry.
import {parse, TYPE as K} from '@formatjs/icu-messageformat-parser';
import {readFileSync} from 'node:fs';
import {pathToFileURL} from 'node:url';

export function readCatalog(raw) {
  // Only flat JSON string dictionaries. Re-read their token stream to reject
  // duplicate keys, including "x" and "\u0078", before relying on JSON.parse.
  raw=raw.replace(/^\uFEFF/, '');
  const map=JSON.parse(raw);
  if (!map || typeof map!=='object' || Array.isArray(map) ||
      Object.values(map).some(v=>typeof v!=='string')) {
    throw Error('Expected a flat object of string messages');
  }
  const seen=new Set();
  for(const m of raw.matchAll(/"(?:[^"\\]|\\.)*"\s*:/g)) {
    const key=JSON.parse(m[0].slice(0,-1));
    if(seen.has(key)) throw Error('Duplicate catalog key '+JSON.stringify(key));
    seen.add(key);
  }
  if (seen.size!==Object.keys(map).length) throw Error('Unexpected key syntax');
  return map;
}

const byName=x=>x.value;
const kind=x=>K[x.type];
const isGroup=x=>[K.tag,K.select,K.plural].includes(x.type);
const policy={syntax:'syntax',empty:'syntax',missing:'catalog',extra:'catalog',
  selector:'scope',branch:'branch',argument:'argument',style:'argument',
  plural:'plural',ambiguous:'scope',pound:'plural',tag:'scope'};

function segments(nodes) {
  const groups=new Map();
  for(const x of nodes) {
    if(x.type===K.literal) continue;
    const id=JSON.stringify([kind(x),byName(x)]);
    if(!groups.has(id)) groups.set(id,[]);
    groups.get(id).push(x);
  }
  return groups;
}
function styles(xs){return xs.map(x=>JSON.stringify(x.style??null)).sort()}
// Detect payload specific to a source-only named category. A count in English
// can be a literal "one" instead of #. Never ignore a different named argument.
function payload(nodes){
  return JSON.stringify(nodes.filter(x=>![K.literal,K.pound].includes(x.type)).map(x=>
    [kind(x),x.value,x.style,x.offset,x.pluralType,x.children&&payload(x.children),
     x.options&&Object.keys(x.options).sort().map(k=>[k,payload(x.options[k].value)])]
  ).map(a=>JSON.stringify(a)).sort());
}
export function auditPair(source,target) {
  const issues=[];
  const note=(code,at,detail,severity='error')=>issues.push({severity,rule:policy[code],code,at,detail});
  const trees=[];
  for (const [lang,txt] of [['en',source],['zh-Hans',target]]) {
    if(!txt.trim()) note('empty','/',lang+' is blank');
    try {trees.push(parse(txt,{requiresOtherClause:true}));}
    catch(err){note('syntax','/',lang+' '+err.message+' @'+(err.location?.start?.offset??'?'));}
  }
  if(issues.length) return issues;
  function compare(a,b,path){
    const left=segments(a), right=segments(b);
    for(const id of new Set([...left.keys(),...right.keys()])){
      const aa=left.get(id)||[],bb=right.get(id)||[],x=aa[0]||bb[0];
      const loc=path+'/'+kind(x)+'('+ (x.value??'#') +')';
      if(aa.length!==bb.length){
        note(x.type===K.pound?'pound':x.type===K.tag?'tag':isGroup(x)?'selector':'argument',
            loc,'expected '+aa.length+', found '+bb.length);
        continue;
      }
      if(!isGroup(x)){
        if(JSON.stringify(styles(aa))!==JSON.stringify(styles(bb)))
          note('style',loc,'format changed; compare units, currency and precision','review');
        continue;
      }
      if(aa.length!==1){
        note('ambiguous',loc,'same container repeated; compare occurrences manually','review'); continue;
      }
      const y=bb[0];
      if(x.type===K.tag){compare(x.children,y.children,loc);continue;}
      if(x.pluralType!==y.pluralType||x.offset!==y.offset)
        note('plural',loc,'plural type or offset changed');
      for(const choice of new Set([...Object.keys(x.options),...Object.keys(y.options)])){
        const p=loc+'['+choice+']';
        const s=Object.hasOwn(x.options,choice),t=Object.hasOwn(y.options,choice);
        const named=x.type===K.plural && !choice.startsWith('=') && choice!=='other';
        if(named){
          if(t) note('plural',p,'Chinese normally selects other; check unused category','review');
          if(!['one','two','few'].includes(choice) || (x.pluralType==='cardinal'&&choice!=='one'))
            note('plural',p,'unexpected named category for English','review');
          if(s&&payload(x.options[choice].value)!==payload(x.options.other.value))
            note('plural',p,'branch-specific payload may be lost in Chinese other','review');
          if(s&&t) compare(x.options[choice].value,y.options[choice].value,p);
          continue;
        }
        if(!s||!t){note('branch',p,s?'missing case':'unexpected case');continue;}
        compare(x.options[choice].value,y.options[choice].value,p);
      }
    }
  }
  compare(trees[0],trees[1],'');
  return issues;
}
export function audit(en,zh) {
  const rows=[];
  for(const key of [...new Set([...Object.keys(en),...Object.keys(zh)])].sort()){
    const absent=!Object.hasOwn(en,key)?'extra':!Object.hasOwn(zh,key)?'missing':null;
    const issues=absent?[{severity:absent==='missing'?'error':'review',rule:'catalog',code:absent,at:'/',detail:absent+' target key'}]:auditPair(en[key],zh[key]);
    const verdict=issues.some(i=>i.severity==='error')?'error':issues.length?'review':'pass';
    rows.push({key,verdict,issues});
  }
  return {totals:Object.fromEntries(['pass','review','error'].map(k=>[k,rows.filter(r=>r.verdict===k).length])),rows};
}
if(process.argv[1] && import.meta.url===pathToFileURL(process.argv[1]).href){
  try{
    const args=process.argv.slice(2);
    if(args.length!==2) throw Error('Usage: node audit.mjs en.json zh-Hans.json');
    const out=audit(...args.map(path=>readCatalog(readFileSync(path,'utf8'))));
    console.log(JSON.stringify(out,null,2));
    process.exitCode=out.totals.error?1:out.totals.review?2:0;
  }catch(err){console.error(err.message);process.exitCode=3;}
}
