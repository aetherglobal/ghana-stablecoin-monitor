import {test} from 'node:test';
import assert from 'node:assert/strict';
import {Readable} from 'node:stream';
import {localProvider} from '../src/local-provider.mjs';

function request(headers={}){
  const body=Buffer.from(JSON.stringify({action:'disconnect'}));
  return Object.assign(Readable.from([body]),{method:'POST',headers:{
    host:'localhost:3000',origin:'http://localhost:3000','content-type':'application/json',
    'x-monitor-action':'monierate','content-length':String(body.length),...headers
  }});
}

test('accept JSON with a UTF-8 parameter',async()=>{
  const session=localProvider('monierate');
  const result=await session.change(request({'content-type':'application/json; charset=UTF-8'}));
  assert.equal(result.status,200,result.message);
});

test('masked origin needs browser same-origin proof and a matching local token',async()=>{
  const session=localProvider('monierate');
  for(const origin of [undefined,'null']){
    const headers={origin,'sec-fetch-site':'same-origin','x-monitor-token':'example-token'};
    assert.equal((await session.change(request(headers),'example-token')).status,200);
    for(const extra of [{'sec-fetch-site':'cross-site'},{'sec-fetch-site':undefined},{'x-monitor-token':'wrong'},{origin:'https://other.example'}]){
      const result=await session.change(request({...headers,...extra}),'example-token');
      assert.equal(result.status,403);
      assert.ok(result.message);
    }
  }
});

test('bad local submissions always include actionable feedback',async()=>{
  const session=localProvider('monierate');
  for(const headers of [{'content-length':'9999'},{'content-type':'text/plain'},{'x-monitor-action':'mansa'}]){
    const result=await session.change(request(headers));
    assert.ok(result.status>=400);
    assert.ok(result.message);
  }
});
