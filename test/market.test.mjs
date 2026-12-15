import {test} from 'node:test';
import assert from 'node:assert/strict';
import {parseTicker,parseBog,parseOrderBook,parseMansa,estimateFill,createMarketService,toIso,SOURCES} from '../src/market.mjs';
const now='2026-12-15T18:00:00Z', ts=Date.parse(now);
const ticker={status:'success',data:{market:'usdtghs',at:ts,ticker:{buy:'12.4',sell:'12.5',last:'12.45',vol:'1000',high:'12.6',low:'12.3'}}};
const bog='<table><tr><th>Date</th><th>Currency</th><th>Currency Pair</th><th>Buying</th><th>Selling</th><th>Mid Rate</th></tr><tr><td>15 Dec 2026</td><td>US Dollar</td><td>USDGHS</td><td>11.8941</td><td>11.9060</td><td>11.9000</td></tr></table>';
const book={status:'success',data:{asks:[{price:'12.6',volume:'100'}, {price:'12.5',volume:'200'}],bids:[['12.3','100'],['12.4','300']]}};
const mansa={currency:'GHS',stablecoin:'USDT',buy:12.4,sell:12.6,mid:12.5,official:11.9,official_source_kind:'central_bank',sample_size:23,depth_usd:100000,confidence:'ok',as_of:now};
test('ticker maps venue bid to the customer sell side, ask to customer buy side',()=>{const t=parseTicker(ticker,now);assert.equal(t.buy,12.5);assert.equal(t.sell,12.4);assert.equal(t.mid,12.45);assert.equal(t.time,'2026-12-15T18:00:00.000Z')});
test('ticker rejects wrong and crossed markets; handles absent and zero prices',()=>{assert.throws(()=>parseTicker({...ticker,data:{...ticker.data,market:'usdtngn'}},now));assert.throws(()=>parseTicker({...ticker,data:{...ticker.data,ticker:{buy:12.7,sell:12.4}}},now));assert.throws(()=>parseTicker({...ticker,data:{...ticker.data,ticker:{buy:0,sell:0,last:0}}},now))});
test('date supports seconds and milliseconds without inventing timestamps',()=>{assert.equal(toIso(ts/1000),toIso(ts));assert.equal(toIso(null),null);assert.equal(parseTicker({...ticker,data:{...ticker.data,at:null}},now).time,null)});
test('BoG selects the USDGHS mid rate and preserves its reference date',()=>{assert.equal(parseBog(bog,now).mid,11.9);assert.equal(parseBog(bog,now).date,'2026-12-15');assert.throws(()=>parseBog(bog.replace('USDGHS','EURGHS'),now));assert.throws(()=>parseBog(bog.replace('11.9000','20.0'),now))});
test('order book sorts best levels first and computes full and partial VWAP',()=>{const b=parseOrderBook(book,now);assert.equal(b.asks[0][0],12.5);assert.equal(b.bids[0][0],12.4);let x=estimateFill(b,'buy',250);assert.equal(x.complete,true);assert.equal(x.total,3130);assert.equal(x.vwap,12.52);x=estimateFill(b,'sell',500);assert.equal(x.complete,false);assert.equal(x.filled,400);assert.equal(x.remaining,100);assert.equal(estimateFill(b,'sell',0),null)});
test('Mansa normalizes documented response and rejects no-consensus/conflicting data',()=>{let x=parseMansa(mansa,now);assert.equal(x.sell,12.4);assert.equal(x.buy,12.6);assert.equal(x.mid,12.5);assert.equal(x.depth,100000);assert.throws(()=>parseMansa({...mansa,confidence:'no_consensus'},now));assert.throws(()=>parseMansa({...mansa,mid:13},now))});
test('market service caches, retains stale previous observation on failure and protects secrets',async()=>{let t=ts,calls=[],fail=false;const f=async(url,opts)=>{calls.push({url,opts});if(fail&&url===SOURCES.quidax)return new Response('',{status:503});const data=url===SOURCES.quidax?ticker:url===SOURCES.book?book:url===SOURCES.mansa?mansa:bog;return new Response(typeof data==='string'?data:JSON.stringify(data),{status:200})};const service=createMarketService({fetcher:f,clock:()=>t});let s=await service({});assert.equal(s.sources.quidax.status,'current');assert.equal(s.sources.mansa.status,'not-configured');assert.equal(calls.length,3);await service({});assert.equal(calls.length,3);s=await service({MANSA_ENABLED:'true',MANSA_API_KEY:'test_secret'});assert.equal(calls.length,4);assert.equal(calls.at(-1).opts.headers.authorization,'Bearer test_secret');assert.ok(!JSON.stringify(s).includes('test_secret'));t+=61000;fail=true;s=await service({MANSA_ENABLED:'true',MANSA_API_KEY:'test_secret'});assert.equal(s.sources.quidax.status,'stale');assert.equal(s.sources.quidax.data.mid,12.45);assert.equal(s.sources.quidax.error,'upstream HTTP 503');assert.equal(s.sources.bog.status,'current');});
test('initial failure is unavailable and never fabricates exchange rate',async()=>{let service=createMarketService({fetcher:async()=>new Response('',{status:403}),clock:()=>ts});let s=await service({});assert.equal(s.sources.quidax.status,'unavailable');assert.equal(s.sources.quidax.data,null);assert.equal(s.sources.bog.data,null);assert.equal(s.sources.mansa.status,'not-configured')});

test('public keyed ticker agrees with the direction and timestamp of aggregated depth',()=>{
  const row={at:ts,ticker:{buy:12.36,sell:12.55}};
  const quote=parseTicker({status:'success',data:{usdtghs:row}},now);
  const depth=parseOrderBook({status:'success',data:{
    timestamp:ts,asks:[[12.55,27.97]],bids:[[12.36,27.8]]
  }},now);
  assert.equal(quote.sell,depth.bids[0][0]);
  assert.equal(quote.buy,depth.asks[0][0]);
  assert.equal(depth.time,new Date(ts).toISOString());
  assert.equal(quote.time,depth.time);
  assert.throws(()=>parseTicker({status:'success',data:{usdtngn:row}},now));
  assert.throws(()=>parseTicker({status:'success',data:{usdtghs:{...row,market:'usdtngn'}}},now));
});

test('invalid depth timestamps cannot silently become retrieved quotes',async()=>{
  for(const [timestamp,expected] of [[ts-301000,'stale'],[ts+180000,'timestamp-unverified'],[undefined,'retrieved']]){
    const service=createMarketService({clock:()=>ts,fetcher:async url=>{
      if(url===SOURCES.book)return Response.json({...book,data:{...book.data,timestamp}});
      return new Response('',{status:403});
    }});
    assert.equal((await service()).sources.book.status,expected);
  }
});

test('BoG never uses a future publication date',()=>{
  assert.throws(()=>parseBog(bog.replace('15 Dec','16 Dec'),now));
});

test('malformed prices and closed orders are not liquidity',()=>{
  assert.throws(()=>parseOrderBook({status:'success',data:{bids:[],asks:[
    {price:1,volume:13,state:'FILLED'},[true,1],[1,[2]]
  ]}},now));
});

test('expiry follows source time and a 403 preserves only stale data until recovery',async()=>{
  let t=ts,blocked=false;
  const service=createMarketService({clock:()=>t,fetcher:async url=>{
    if(blocked||url!==SOURCES.quidax)return new Response('private error',{status:403});
    return Response.json({status:'success',data:{usdtghs:{ticker:ticker.data.ticker,at:t-10000}}});
  }});
  let q=(await service()).sources.quidax;
  assert.equal(Date.parse(q.expiresAt),ts+290000);
  blocked=true;
  t+=61000;
  q=(await service()).sources.quidax;
  assert.equal(q.status,'stale');
  assert.equal(q.expiresAt,null);
  assert.equal(q.error,'upstream HTTP 403');
  assert.equal(q.data.mid,12.45);
  blocked=false;
  t+=61000;
  assert.equal((await service()).sources.quidax.status,'current');
});

test('network diagnostics never expose credentials or proxy URLs',async()=>{
  const service=createMarketService({fetcher:async()=>{
    throw new TypeError('private proxy details',{cause:{code:'ECONNREFUSED'}});
  }});
  const response=await service();
  assert.equal(response.sources.bog.error,'upstream connection failed');
  assert.ok(!JSON.stringify(response).includes('private proxy details'));
});

test('Monierate isolates credentials and preserves per-platform labels and timestamps',async()=>{
  const options=[];
  const shared=new Map();
  const service=createMarketService({clock:()=>ts,cache:shared,fetcher:async(url,opts)=>{
    options.push([url,opts]);
    if(url!==SOURCES.monierate)return new Response('',{status:403});
    return Response.json({status:'success',data:{ticker:'USDTGHS',platforms:[
      {code:'old',buy:12,sell:11,last_updated:ts-400000},
      {code:'sample',buy:12.3,sell:12,rate_mode:'automated',last_updated:ts},
      {code:'invalid',buy:12}
    ]}});
  }});
  assert.equal((await service()).sources.monierate.status,'not-configured');
  const response=await service({MONIERATE_ENABLED:'true',MONIERATE_API_KEY:'test-only-key'});
  const feed=response.sources.monierate;
  assert.equal(feed.status,'current');
  assert.equal(feed.data.platforms.length,2);
  assert.equal(feed.data.platforms[0].buy,12.3);
  assert.ok(Date.parse(feed.data.platforms[1].expiresAt)<ts);
  assert.equal(shared.has('monierate'),false);
  assert.ok(!JSON.stringify(response).includes('test-only-key'));
  for(const [url,opts] of options){
    assert.equal(opts.headers.api_key,url===SOURCES.monierate?'test-only-key':undefined);
    if(url===SOURCES.monierate)assert.equal(opts.redirect,'error');
  }
});
test('Monierate rejects other currency pairs and empty platform lists',async()=>{
  for(const data of [{ticker:'usdtngn',platforms:[{code:'a',buy:1,last_updated:ts}]},{ticker:'usdtghs',platforms:[]}]){
    const service=createMarketService({clock:()=>ts,fetcher:async url=>url===SOURCES.monierate?
      Response.json({status:'success',data}):new Response('',{status:403})});
    const result=await service({MONIERATE_ENABLED:'true',MONIERATE_API_KEY:'dummy'});
    assert.equal(result.sources.monierate.status,'unavailable');
  }
});
