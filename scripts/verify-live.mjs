// Deliberately separate from deterministic CI. Run against the local service
// inside the deployment or pipe an authenticated API response into stdin.
import assert from 'node:assert/strict';
import {json} from 'node:stream/consumers';
import {POLICY} from '../src/market.mjs';

const market=process.argv.includes('--stdin')
  ?await json(process.stdin)
  :await (async()=>{
    const r=await fetch('http://127.0.0.1:'+(Number(process.env.PORT)||3000)+'/api/market',
      {redirect:'error',signal:AbortSignal.timeout(25000)});
    assert.equal(r.status,200,'Market request failed. For protected instances use --stdin');
    return r.json();
  })();
assert.equal(market.schemaVersion,2);
const {quidax,book,bog}=market.sources;
for(const key of ['quidax','book','bog']){
  const {status,data,error}=market.sources[key];
  console.log(key,status,data?.time??data?.date??'no source time',error??'');
}
for(const key of ['quidax','book','bog']){
  const {status,data}=market.sources[key];
  assert.equal(status,'current',key+' is not current');
  const age=Date.now()-Date.parse(key==='bog'?data.date:data.time);
  assert.ok(age>=-120000&&age<POLICY[key].maxAge,key+' source time outside policy');
}
const {buy:ask,sell:bid,mid}=quidax.data;
const bestAsk=book.data.asks[0]?.[0],bestBid=book.data.bids[0]?.[0];
console.log({bid,ask,mid,bestBid,bestAsk,official:bog.data.mid});
assert.ok([bid,ask,bestBid,bestAsk,bog.data.mid].every(x=>Number.isFinite(x)&&x>0));
assert.ok(ask>=bid&&bestAsk>=bestBid&&mid===(ask+bid)/2);
assert.ok(bid===bestBid&&ask===bestAsk,'Ticker and depth differ. Recheck after cache expiry before signing off');
