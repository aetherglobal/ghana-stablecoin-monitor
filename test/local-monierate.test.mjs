import {test} from 'node:test';
import assert from 'node:assert/strict';
import {Readable} from 'node:stream';
import {localProvider} from '../src/local-provider.mjs';
import {SOURCES} from '../src/market.mjs';

function request(key,headers={}){
  const body=Buffer.from(JSON.stringify(key===null?{action:'disconnect'}:{action:'connect',key}));
  return Object.assign(Readable.from([body]),{method:'POST',headers:{
    host:'localhost:3000',origin:'http://localhost:3000','content-type':'application/json',
    'x-monitor-action':'monierate','content-length':String(body.length),...headers
  }});
}

test('Monierate key validation uses only the platform endpoint and isolates replacement caches',async()=>{
  let reservations=0;
  const calls=[];
  const session=localProvider('monierate',()=>++reservations,async(url,{headers,redirect})=>{
    calls.push([url,headers.api_key,headers.authorization,redirect]);
    if(headers.api_key==='bad')return new Response('bad',{status:403});
    const buy=headers.api_key==='dummy-old'?12:13;
    return Response.json({status:'success',data:{ticker:'usdtghs',platforms:[
      {code:'test',buy,sell:11,last_updated:Date.now()}
    ]}});
  });
  assert.equal((await session.current()).status,'not-configured');
  assert.equal((await session.change(request('dummy-old'))).status,200);
  assert.equal((await session.change(request('dummy-old'))).status,200);
  assert.equal((await session.change(request('bad'))).status,422);
  assert.equal((await session.current()).data.platforms[0].buy,12);
  assert.equal((await session.change(request('dummy-new'))).status,200);
  const fresh=await session.current();
  assert.equal(fresh.data.platforms[0].buy,13);
  assert.doesNotMatch(JSON.stringify(fresh),/dummy-/);
  await session.change(request(null));
  assert.equal((await session.current()).status,'not-configured');
  assert.deepEqual(calls,['dummy-old','bad','dummy-new'].map(key=>[SOURCES.monierate,key,undefined,'error']));
  assert.equal(reservations,0);
});

test('Monierate blocks other origins and provider actions, and reports unavailable coverage',async()=>{
  let calls=0;
  const session=localProvider('monierate',undefined,async()=>{
    calls++;
    return new Response('dummy-key',{status:400});
  });
  for(const headers of [{origin:'https://example.org'},{'x-monitor-action':'mansa'}]){
    assert.equal((await session.change(request('dummy-key',headers))).status,403);
  }
  const result=await session.change(request('dummy-key'));
  assert.match(result.message,/USDT\/GHS/);
  assert.doesNotMatch(JSON.stringify(result),/dummy-key/);
  assert.equal(calls,1);
  assert.equal((await session.current()).status,'not-configured');
});
