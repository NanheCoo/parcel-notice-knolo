// SPDX-License-Identifier: Apache-2.0
// All MCP traffic stays between two local processes. No registry access.
import { strict as assert } from 'node:assert';
import { createHash } from 'node:crypto';
import { execFileSync, spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';
import { createInterface } from 'node:readline';
import {
  mkdirSync, mkdtempSync, readFileSync, writeFileSync, rmSync, copyFileSync, lstatSync
} from 'node:fs';
import { createKnowledgeImageV5, migrateV4ToV5, mountKnowledgeImageV5 } from '@knolo/core';

const root = fileURLToPath(new URL('.', import.meta.url));
const out = join(root, 'evidence');
mkdirSync(out, { recursive: true });
const work = mkdtempSync(join(out, '.run-'));
const cli = join(root, 'node_modules/@knolo/cli/bin/knolo.mjs');
const mcp = join(root, 'node_modules/@knolo/mcp/bin/knolo-mcp.mjs');
const imageId = 'icu-review';
const imageFile = imageId + '.knolo';
const config = 'knolo-mcp.json';
const policy = {version:1, default:'deny', rules:['query','read'].map(action =>
  ({effect:'allow', action, principal:'locale:reviewer'}))};
const queries = [
  {dir:'', file:'06-wire.md', query:'wire budget serialization'},
  {dir:'code', file:'07-code.md', query:'protected suffix provenance'},
  {dir:'fixtures', file:'08-fixtures.md', query:'adversarial fixtures coverage'}
];
const commands = [];
const read = path => readFileSync(join(work,path));
const save = (path, val) => writeFileSync(join(work,path), JSON.stringify(val,null,2)+'\n');
function run(...args) {
  commands.push(['knolo', ...args].join(' '));
  return execFileSync(process.execPath, [cli, ...args], {
    cwd:work, encoding:'utf8', timeout:30000
  });
}

// Minimal newline-framed MCP client. Each call waits for its own JSON-RPC id.
async function search() {
  commands.push('knolo-mcp --config knolo-mcp.json');
  const child = spawn(process.execPath, [mcp,'--config',join(work,config)], {
    cwd:work, stdio:['pipe','pipe','inherit']
  });
  const lines = createInterface({input:child.stdout})[Symbol.asyncIterator]();
  const timer = setTimeout(()=>child.kill(), 25000);
  let nextId=0;
  const send = msg => child.stdin.write(JSON.stringify({jsonrpc:'2.0', ...msg})+'\n');
  async function call(method,params) {
    const id=++nextId;
    send({id,method,params});
    for (;;) {
      const {done,value}=await lines.next();
      if (done) throw Error('MCP ended while awaiting '+method);
      const res=JSON.parse(value);
      if (res.id!==id) continue;
      if (res.error) throw Error(JSON.stringify(res.error));
      if (res.result.isError) throw Error(JSON.stringify(res.result.content));
      return res.result;
    }
  }
  async function tool(name,args) {
    const res=await call('tools/call',{name,arguments:args});
    return res.structuredContent ?? JSON.parse(res.content[0].text);
  }
  try {
    const init=await call('initialize',{protocolVersion:'2025-11-25',capabilities:{},
      clientInfo:{name:'locale-lab',version:'1.0.0'}});
    send({method:'notifications/initialized'});
    const {results}=await tool('knolo_verify',{imageId});
    assert.equal(results.length,1);
    assert.equal(results[0].valid,true);
    const noHit=await tool('knolo_search',{query:'rhinoceros',imageIds:[imageId]});
    assert.equal(noHit.hits.length,0);
    const receipts=[];
    for (const {dir,file,query} of queries) {
      const request={query,imageIds:[imageId],limit:3};
      const result=await tool('knolo_search',request);
      assert.equal(result.receipts.length,1);
      assert.equal(result.hits.length,1,'Expected exactly one card for '+query);
      const {objectId,stateRoot,receiptId,match}=result.hits[0];
      assert.equal(match,'all');
      const card=await tool('knolo_get',{imageId,objectId,stateRoot});
      assert.equal(card.content,read(join('rules',file)).toString());
      assert.equal(result.receipts[0].receiptId,receiptId);
      assert.equal(results[0].stateRoot,stateRoot);
      if (dir) mkdirSync(join(work,dir));
      save(join(dir,'query.json'),{server:init.serverInfo,request,result,card,
        source:'rules/'+file,negativeControlHits:noHit.hits.length});
      receipts.push({dir,receiptId});
    }
    return receipts;
  } finally {
    clearTimeout(timer);
    child.stdin.end();
    child.kill();
  }
}

try {
  // Explicit allowlist. Only eight authored cards can enter the image.
  mkdirSync(join(work,'rules'));
  const files=['01-branches.md','02-plurals.md','03-markup.md','04-arguments.md','05-review.md',
    ...queries.map(q=>q.file)];
  for (const file of files) {
    const source=join(root,'rules',file);
    assert.ok(lstatSync(source).isFile());
    writeFileSync(join(work,'rules',file),readFileSync(source,'utf8').replaceAll('\r\n','\n'));
  }
  save('knolo.config.json',{version:1,sources:[{name:'rules',path:'rules'}],output:{path:'source.knolo'}});
  save('policy.json',policy);
  run('build');
  // CLI 6.2.11 writes V4. Promote with core, retaining its linked sources and chunks.
  const migration=await migrateV4ToV5(new Uint8Array(read('source.knolo')));
  const {objects}=mountKnowledgeImageV5(migration.image);
  assert.equal(objects.filter(o=>o.kind==='chunk').length,files.length);
  const built=createKnowledgeImageV5({objects,policy,actor:'locale-lab'});
  writeFileSync(join(work,imageFile),built.bytes);
  const sha256=createHash('sha256').update(built.bytes).digest('hex');
  const mount=JSON.parse(run('mount','add','sha256:'+sha256,'--path',imageFile,
    '--config',config,'--id',imageId,'--policy','policy.json','--agent','mcp','--audit-dir','audit'));
  assert.equal(mount.sha256,sha256);
  assert.equal(mount.stateRoot,built.stateRoot);
  save('pin.json',{image:imageFile,sha256,stateRoot:mount.stateRoot});
  const receipts=await search();
  for (const {dir,receiptId} of receipts) {
    const bundle=join(dir,'bundle.json');
    run('receipt','export',receiptId,'--config',config,'--out',bundle);
    for (const action of ['verify','cite']) {
      const response=run('receipt',action,bundle,'--pack',imageFile);
      const data=JSON.parse(response);
      if (action==='verify') {
        assert.equal(data.ok,true);
        assert.equal(data.receiptId,receiptId);
        assert.equal(data.decision,'allow');
        assert.equal(data.stateRoot,built.stateRoot);
      } else {
        assert.equal(data.pack.byteSha256,sha256);
        assert.equal(data.pack.stateRoot,built.stateRoot);
        assert.equal(data.bundleSha256,'sha256-'+createHash('sha256').update(read(bundle)).digest('hex'));
      }
      writeFileSync(join(work,dir,action+'.json'),response);
    }
  }
  save('commands.json',{rebuild:'npm ci && node proof.mjs',workingDirectory:'per-run staging area',
    note:'The script migrates V4 to V5 and applies the read policy after build. It calls the local MCP server over stdio before export.',
    commands});
  for (const file of [imageFile,'policy.json','pin.json','commands.json']) {
    copyFileSync(join(work,file),join(out,file));
  }
  console.log(read('pin.json').toString());
  for (const {dir,query} of queries) {
    if (dir) mkdirSync(join(out,dir),{recursive:true});
    for (const file of ['query.json','bundle.json','verify.json','cite.json']) {
      copyFileSync(join(work,dir,file),join(out,dir,file));
    }
    console.log(query,read(join(dir,'verify.json')).toString(),read(join(dir,'cite.json')).toString());
  }
} finally {
  rmSync(work,{recursive:true,force:true});
}
