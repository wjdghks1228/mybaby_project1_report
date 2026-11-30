import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {database} from './helpers/db.mjs';
import {handle} from '../cloud/worker.js';
const schema=await readFile(new URL('../cloud/schema.sql',import.meta.url),'utf8'),site='https://synthetic-detail.example';

test('간식·기저귀 상세·측정 부위를 두 기기에서 유지하고 구버전 조회와 덮어쓰기를 차단한다',async()=>{
 const env=database(schema);
 async function call(path,body,access){const response=await handle(new Request(site+path,{method:body?'POST':'GET',headers:{Origin:site,...(body?{'Content-Type':'application/json'}:{}),...(access?{Authorization:'Bearer '+access}:{})},body:body?JSON.stringify(body):undefined}),env);return {status:response.status,data:await response.json()};}
 try{
  const child={id:crypto.randomUUID(),name:'가상 상세 검증',date:'2026-01-01',unborn:false},pin='2345';
  const a=(await call('/api/families',{child,pin,label:'가상 A',consent:true})).data;
  const invite=(await call('/api/invites',{},a.accessToken)).data;
  const b=(await call('/api/join',{invite:invite.invite,pin,label:'가상 B'})).data;
  const records=[{type:'snack',kind:'물',snackName:'물',amount:20,unit:'mL'},{type:'diaper',kind:'소변 + 대변',urineColor:'연한 노랑',stoolColor:'노랑',stoolConsistency:'묽은 변'},{type:'temperature',value:36.5,measurementSite:'겨드랑이'}].map(record=>({...record,id:crypto.randomUUID(),child_id:child.id,at:1,memo:null}));
  const ops=records.map(record=>({id:crypto.randomUUID(),key:record.id,entity:'record',action:'put',baseRevision:0,record}));
  assert.equal((await call('/api/push',{protocol:6,recordEpoch:0,operations:ops},a.accessToken)).status,200);
  const old=await call('/api/pull?protocol=5',null,b.accessToken);assert.equal(old.status,426);assert.equal(old.data.code,'UPDATE_REQUIRED');
  const fresh=await call('/api/pull?protocol=6',null,b.accessToken);assert.equal(fresh.status,200);
  for(const record of records){const actual=fresh.data.changes.find(entry=>entry.id===record.id).record;for(const key of Object.keys(record))assert.deepEqual(actual[key],record[key]);}
  const lost={...records[1]};delete lost.urineColor;delete lost.stoolColor;delete lost.stoolConsistency;
  const attempted={...ops[1],id:crypto.randomUUID(),baseRevision:1,record:lost};
  assert.equal((await call('/api/push',{recordEpoch:0,operations:[attempted]},b.accessToken)).status,426);
  const edited={...ops[1],id:crypto.randomUUID(),baseRevision:1,record:{...records[1],stoolColor:'초록'}};
  assert.equal((await call('/api/push',{protocol:6,recordEpoch:0,operations:[edited]},b.accessToken)).status,200);
  const changed=await call('/api/pull?protocol=6&cursor='+fresh.data.cursor,null,a.accessToken);assert.equal(changed.data.changes[0].record.stoolColor,'초록');
  const removed={...ops[0],id:crypto.randomUUID(),baseRevision:1,action:'delete',record:null};
  assert.equal((await call('/api/push',{protocol:6,recordEpoch:0,operations:[removed]},b.accessToken)).status,200);
  const deleted=await call('/api/pull?protocol=6&cursor='+changed.data.cursor,null,a.accessToken);assert.equal(deleted.data.changes[0].deleted,true);
 }finally{env.close();}
});
