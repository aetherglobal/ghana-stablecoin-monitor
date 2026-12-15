import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';

test('Mansa premiums use independent reference rates and freshness',async()=>{
  const html=readFileSync('public/index.html','utf8');
  const elements=Object.fromEntries([...html.matchAll(/id="([^"]+)"/g)].map(([,id])=>[
    id,{append(){},classList:{toggle(){}}}
  ]));
  const sources={
    quidax:{status:'unavailable'},book:{status:'unavailable'},
    bog:{status:'current',data:{mid:12,date:'2026-12-15'}},
    mansa:{status:'current',data:{mid:12.6,official:12.6}}
  };
  let quote={rate:14,time:Date.now()};
  let onStorage;
  runInNewContext(readFileSync('public/live.js','utf8'),{
    document:{getElementById:id=>elements[id],addEventListener(){},createTextNode:t=>t},
    window:{addEventListener(type,handler){if(type==='storage')onStorage=handler}},
    localStorage:{getItem:()=>JSON.stringify(quote)},
    setInterval(){},AbortSignal,
    fetch:async()=>({ok:true,json:async()=>({schemaVersion:2,sources})})
  });
  await new Promise(resolve=>setImmediate(resolve));
  const premiums=()=>['mansaPremium','mansaBogPremium','mansaBbPremium'].map(id=>elements[id].textContent);
  assert.deepEqual(premiums(),['+0.00%','+5.00%','-10.00%']);
  quote.time-=301000;
  onStorage({key:null});
  assert.deepEqual(premiums(),['+0.00%','+5.00%','—']);
  quote={rate:12,time:Date.now()};
  onStorage({key:null});
  sources.bog.status='stale';
  await elements.refreshLive.onclick();
  assert.deepEqual(premiums(),['+0.00%','—','+5.00%']);
  sources.bog.status='current';
  sources.mansa.status='stale';
  await elements.refreshLive.onclick();
  assert.deepEqual(premiums(),['—','—','—']);
});
