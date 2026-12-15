import {test} from 'node:test';
import assert from 'node:assert/strict';
import {Readable} from 'node:stream';
import {localProvider} from '../src/local-provider.mjs';
import {SOURCES} from '../src/market.mjs';

function request(provider,key,remember=true){
  const body=Buffer.from(JSON.stringify(key?{action:'connect',key,remember}:{action:'disconnect'}));
  return Object.assign(Readable.from([body]),{method:'POST',headers:{
    host:'localhost:3000',origin:'http://localhost:3000','content-type':'application/json',
    'x-monitor-action':provider,'content-length':String(body.length)
  }});
}

for(const provider of ['mansa','monierate']){
  test(provider+' restores verified keys, keeps working credentials on failure and forgets on disconnect',async()=>{
    let saved=null,locked=false,calls=0;
    const store={
      getPassword:async()=>saved,
      setPassword:async value=>{if(locked)throw Error(value);saved=value},
      deletePassword:async()=>{if(locked)throw Error(saved);saved=null}
    };
    async function fetcher(url,{headers}){
      calls++;
      assert.equal(url,SOURCES[provider]);
      const key=headers.api_key??headers.authorization.slice(7);
      if(key==='invalid')return new Response('',{status:401});
      assert.match(key,/^dummy-/);
      return Response.json(provider==='mansa'
        ?{currency:'GHS',stablecoin:'USDT',buy:12,sell:13,mid:12.5,official:12,confidence:'ok',as_of:Date.now()}
        :{status:'success',data:{ticker:'usdtghs',platforms:[{code:'test',buy:12,last_updated:Date.now()}]}});
    }
    async function start(){
      const session=localProvider(provider,undefined,fetcher,async()=>store);
      await session.restore();
      return session;
    }
    let session=await start();
    assert.equal((await session.change(request(provider,'dummy-one'))).status,200);
    assert.equal(saved,'dummy-one');
    session=await start();
    assert.equal(calls,1);
    assert.equal((await session.current()).status,'current');
    assert.equal(calls,2);
    assert.equal(session.storage().saved,true);
    await session.change(request(provider,'invalid'));
    assert.equal(saved,'dummy-one');
    locked=true;
    for(const key of ['dummy-two',null]){
      const result=await session.change(request(provider,key));
      assert.equal(result.status,503);
      assert.doesNotMatch(JSON.stringify(result),/dummy-/);
    }
    assert.equal(saved,'dummy-one');
    locked=false;
    await session.change(request(provider,'dummy-two'));
    assert.equal(saved,'dummy-two');
    await session.change(request(provider,'dummy-two',false));
    assert.equal(saved,null);
    assert.equal((await session.current()).status,'current');
    await session.change(request(provider,'dummy-two'));
    await session.change(request(provider,null));
    assert.equal(saved,null);
    assert.equal((await (await start()).current()).status,'not-configured');
  });
}
test('inaccessible vault blocks persistence before calling a provider',async()=>{
  const session=localProvider('mansa',undefined,async()=>assert.fail(),async()=>{throw Error('locked')});
  await session.restore();
  assert.equal(session.storage().available,false);
  assert.equal((await session.change(request('mansa','dummy'))).status,503);
});
