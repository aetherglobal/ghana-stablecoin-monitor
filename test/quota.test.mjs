import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,readdir,rm} from 'node:fs/promises';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {fileBudget} from '../src/quota.mjs';
import {createMarketService,SOURCES} from '../src/market.mjs';

const env={MANSA_ENABLED:'true',MANSA_API_KEY:'dummy'};
const midnight=Date.parse('2026-12-15T00:00:00Z');
function harness(){
  let now=midnight,calls=0;
  const fetcher=async url=>{
    if(url===SOURCES.mansa){
      calls++;
      return Response.json({currency:'GHS',stablecoin:'USDT',confidence:'ok',buy:12,sell:13,mid:12.5,official:12,as_of:now});
    }
    if(url===SOURCES.bog)return new Response('<tr><td>15 Dec 2026</td><td>US Dollar</td><td>USDGHS</td><td>11</td><td>13</td><td>12</td></tr>');
    if(url===SOURCES.book)return Response.json({status:'success',data:{asks:[[13,10]],bids:[[12,10]],timestamp:now}});
    return Response.json({status:'success',data:{market:'usdtghs',ticker:{buy:12,sell:13},at:now}});
  };
  return {fetcher,clock:()=>now,advance:ms=>now+=ms,count:()=>calls};
}

test('minute polling and concurrent tabs use 24 Mansa requests in a full day',async()=>{
  const h=harness(),market=createMarketService(h);
  for(let minute=0;minute<1440;minute++){
    await Promise.all([market(env),market(env)]);
    h.advance(60000);
  }
  assert.equal(h.count(),24);
});

test('shared file budget survives restarts, races and failures and resets at UTC midnight',async t=>{
  const dir=await mkdtemp(join(tmpdir(),'mansa-budget-'));
  t.after(()=>rm(dir,{recursive:true,force:true}));
  const h=harness();
  const restart=()=>createMarketService({...h,reserveMansa:fileBudget(dir)});
  const failed=createMarketService({...h,reserveMansa:fileBudget(dir),fetcher:async url=>
    url===SOURCES.mansa?new Response('',{status:429}):h.fetcher(url)});
  assert.equal((await failed(env)).sources.mansa.budget.used,1);
  const responses=await Promise.all(Array.from({length:36},()=>restart()(env)));
  assert.equal(responses.filter(r=>r.sources.mansa.status==='current').length,29);
  assert.equal(h.count(),29);
  assert.equal((await readdir(dir)).length,30);
  h.advance(86400000-1000);
  const market=restart();
  const blocked=await market(env);
  assert.equal(blocked.sources.mansa.budget.used,30);
  assert.equal(blocked.sources.mansa.status,'unavailable');
  assert.equal(blocked.sources.quidax.status,'current');
  assert.equal(h.count(),29);
  h.advance(1000);
  assert.equal((await market(env)).sources.mansa.budget.used,1);
  assert.equal(h.count(),30);
});

test('unavailable counter prevents upstream calls and retains stale data',async()=>{
  const h=harness();
  const market=createMarketService({...h,reserveMansa:()=>{if(h.count())throw Error('disk');return 1}});
  await market(env);
  h.advance(3600000);
  const {sources}=await market(env);
  assert.equal(h.count(),1);
  assert.equal(sources.mansa.status,'stale');
  assert.equal(sources.mansa.budget.used,null);
  assert.equal(sources.mansa.data.mid,12.5);
});
