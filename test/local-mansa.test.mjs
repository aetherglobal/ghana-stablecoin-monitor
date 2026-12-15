import {test} from 'node:test';
import assert from 'node:assert/strict';
import {Readable} from 'node:stream';
import {localProvider} from '../src/local-provider.mjs';

function request(key,headers={}){
  const body=Buffer.from(JSON.stringify(key===null?{action:'disconnect'}:{action:'connect',key}));
  return Object.assign(Readable.from([body]),{method:'POST',headers:{
    host:'localhost:3000',origin:'http://localhost:3000','content-type':'application/json',
    'x-monitor-action':'mansa','content-length':String(body.length),...headers
  }});
}

test('web session checks once, preserves a working connection and clears it on disconnect',async()=>{
  let count=0;
  const session=localProvider('mansa',()=>++count,async(url,{headers})=>{
    if(headers.authorization!=='Bearer test-good')return new Response('test-bad',{status:401});
    return Response.json({currency:'GHS',stablecoin:'USDT',buy:12,sell:13,mid:12.5,
      official:12,confidence:'ok',as_of:Date.now()});
  });
  assert.equal((await session.change(request('test-good'))).status,200);
  assert.equal((await session.current()).status,'current');
  assert.equal((await session.change(request('test-good'))).status,200);
  assert.equal(count,1);
  const failed=await session.change(request('test-bad'));
  assert.equal(failed.status,422);
  const quote=await session.current();
  assert.equal(quote.status,'current');
  assert.equal(quote.budget.used,2);
  assert.doesNotMatch(JSON.stringify([failed,quote]),/test-good|test-bad/);
  await session.change(request(null));
  assert.equal((await session.current()).status,'not-configured');
  assert.equal(count,2);
});

test('unsafe posts and quota exhaustion never forward a key',async()=>{
  let calls=0,checks=0;
  const session=localProvider('mansa',()=>{checks++;return null},async()=>{calls++});
  for(const headers of [{origin:'https://example.com'},{'content-type':'text/plain'},{'x-monitor-action':''}]){
    assert.equal((await session.change(request('dummy',headers))).status,403);
  }
  assert.equal((await session.change(request('bad input'))).status,400);
  assert.equal(checks,0);
  assert.equal((await session.change(request('dummy'))).status,422);
  assert.equal(checks,1);
  assert.equal(calls,0);
});
