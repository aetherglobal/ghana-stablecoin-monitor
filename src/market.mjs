export const SOURCES = Object.freeze({
  quidax: 'https://openapi.quidax.io/exchange-open-api/api/v1/markets/tickers/usdtghs',
  book: 'https://openapi.quidax.io/exchange-open-api/api/v1/markets/usdtghs/depth?limit=20',
  bog: 'https://www.bog.gov.gh/treasury-and-the-markets/daily-interbank-fx-rates/',
  monierate: 'https://api.monierate.com/core/rates/platforms.json?ticker=usdtghs',
  mansa: 'https://mansaapi.com/api/v1/stablecoins/rates/GHS'
});
export const DOCUMENTATION = Object.freeze({
  quidax:'https://docs.quidax.io/reference/fetch-a-market-ticker',
  book:'https://docs.quidax.io/reference/fetch-depth-data-for-a-market',
  bog:SOURCES.bog,
  monierate:'https://docs.monierate.com/api-reference/rates/platforms',
  mansa:'https://www.mansamarkets.com/stablecoins/methodology'
});
const numeric = x => typeof x==='number'||(typeof x==='string'&&x.trim()!=='');
const positive = x => numeric(x) && Number.isFinite(Number(x)) && Number(x)>0 ? Number(x) : null;
const nonnegative = x => numeric(x) && Number.isFinite(Number(x)) && Number(x)>=0 ? Number(x) : null;
export function toIso(x) {
  if(x===null||x===undefined||x==='')return null;
  if(typeof x==='number'|| /^\d{10,13}$/.test(String(x))) {
    const a=Number(x); x=a<1e12?a*1000:a;
  }
  const d=new Date(x);
  return Number.isFinite(+d)?d.toISOString():null;
}
function validatedTime(x, now) {
  const t=toIso(x); if(!t||Date.parse(t)>Date.parse(now)+120000) return null; return t;
}
function standard({buy,sell,mid,last}) {
  buy=positive(buy); sell=positive(sell); mid=positive(mid); last=positive(last);
  const crossed=buy!==null&&sell!==null&&buy<sell;
  if(crossed)throw Error('crossed quote: ask below bid');
  return {buy,sell,mid:mid??(buy!==null&&sell!==null?(buy+sell)/2:null),last,spread:buy!==null&&sell!==null?buy-sell:null};
}
export function parseTicker(j, retrievedAt) {
  const keyed=j?.data?.usdtghs;
  const x=keyed??j?.data, t=x?.ticker;
  const market=x?.market??(keyed?'usdtghs':null);
  if(j?.status!=='success'||!t||String(market).toLowerCase()!=='usdtghs') throw Error('unexpected Quidax response or wrong market');
  // Quidax buy = market-maker bid (customer sells); sell = ask (customer buys).
  const q=standard({buy:t.sell,sell:t.buy,last:t.last});
  if(q.mid===null&&q.last===null&&q.buy===null&&q.sell===null) throw Error('no valid price in Quidax ticker');
  return {...q,time:validatedTime(x.at,retrievedAt),retrievedAt,volume24h:nonnegative(t.vol),high:positive(t.high),low:positive(t.low),source:'Quidax exchange ticker',url:DOCUMENTATION.quidax,market:'USDT/GHS'};
}
function levels(input,isBid) {
  if(!Array.isArray(input))return [];
  // Only explicit price and base volume fields, or documented tuple [price, volume].
  return input.filter(x=>!x?.state||['WAIT','OPEN'].includes(x.state)).map(x=>Array.isArray(x)?[positive(x[0]),positive(x[1])]:[positive(x?.price),positive(x?.volume??x?.amount)])
    .filter(x=>x[0]!==null&&x[1]!==null)
    .sort((a,b)=>isBid?b[0]-a[0]:a[0]-b[0]).slice(0,20);
}
export function parseOrderBook(j,retrievedAt) {
  const x=j?.data;
  if(j?.status!=='success'||!x||!Array.isArray(x.asks)||!Array.isArray(x.bids))throw Error('unexpected Quidax order-book schema');
  if(x.market&&String(x.market).toLowerCase()!=='usdtghs')throw Error('wrong order book');
  const asks=levels(x.asks,false),bids=levels(x.bids,true);
  if(!asks.length&&!bids.length)throw Error('no valid order-book levels');
  if(asks.length&&bids.length&&asks[0][0]<bids[0][0]) throw Error('crossed order book');
  const timestamp=x.timestamp??x.at??j.at;
  const time=validatedTime(timestamp,retrievedAt);
  return {asks,bids,retrievedAt,time,timestampInvalid:timestamp!=null&&!time,source:'Quidax aggregated depth',url:DOCUMENTATION.book};
}
const strip=x=>x.replace(/<[^>]*>/g,' ').replace(/&nbsp;|&#160;/gi,' ').replace(/&amp;/gi,'&').replace(/\s+/g,' ').trim();
export function parseBog(html,retrievedAt) {
  const found=[];
  for(const m of html.matchAll(/<tr(?:\s[^>]*)?>[\s\S]*?<\/tr>/gi)){
    let cols=[...m[0].matchAll(/<t[dh](?:\s[^>]*)?>([\s\S]*?)<\/t[dh]>/gi)].map(c=>strip(c[1]));
    const i=cols.findIndex(c=>c.replace(/[^A-Za-z]/g,'').toUpperCase()==='USDGHS');
    if(i<2||cols.length<i+4||!/US Dollar|United States Dollar/i.test(cols[i-1])) continue;
    const dateText=cols[i-2]; const dt=toIso(dateText+' UTC');
    const buy=positive(cols[i+1].replace(/,/g,'')),sell=positive(cols[i+2].replace(/,/g,'')),mid=positive(cols[i+3].replace(/,/g,''));
    if(!dt||Date.parse(dt)>Date.parse(retrievedAt)||mid===null||buy===null||sell===null||buy>sell||mid<buy||mid>sell)continue;
    found.push({date:dt.slice(0,10),mid,buy,sell,source:'Bank of Ghana daily interbank reference',url:SOURCES.bog,retrievedAt});
  }
  if(!found.length)throw Error('USD/GHS reference row not found or invalid');
  return found.sort((a,b)=>b.date.localeCompare(a.date))[0];
}
export function parseMonierate(j,retrievedAt){
  const data=j?.data;
  if(j?.status!=='success'||data?.ticker?.toLowerCase()!=='usdtghs'||!Array.isArray(data.platforms))
    throw Error('unexpected Monierate market');
  const platforms=[];
  for(const row of data.platforms){
    const time=validatedTime(row?.last_updated,retrievedAt);
    const buy=positive(row?.buy),sell=positive(row?.sell);
    if(!time||(!buy&&!sell)||typeof row?.code!=='string'||!row.code.trim())continue;
    const mode=['manual','automated'].includes(row.rate_mode)?row.rate_mode:'unknown';
    platforms.push({code:row.code.trim(),mode,buy,sell,time,expiresAt:new Date(Date.parse(time)+POLICY.monierate.maxAge).toISOString()});
  }
  if(!platforms.length)throw Error('no timestamped Monierate quotes');
  platforms.sort((a,b)=>b.time.localeCompare(a.time));
  return {time:platforms[0].time,retrievedAt,platforms,source:'Monierate USDT/GHS',url:DOCUMENTATION.monierate};
}
export function parseMansa(j,retrievedAt){
  const x=j?.data??j;
  if(x.currency!=='GHS'||x.stablecoin!=='USDT'||x.confidence!=='ok')throw Error('no valid consensus in Mansa response');
  // API documentation defines buy as bid and sell as ask.
  const q=standard({buy:x.sell,sell:x.buy,mid:x.mid});
  const official=positive(x.official),time=validatedTime(x.as_of,retrievedAt);
  if(q.mid===null||q.buy===null||q.sell===null||official===null||time===null||q.mid<q.sell||q.mid>q.buy)throw Error('incomplete or inconsistent Mansa response');
  return {...q,official,time,retrievedAt,officialSourceKind:typeof x.official_source_kind==='string'?x.official_source_kind:null,offers:nonnegative(x.sample_size),depth:nonnegative(x.depth_usd),source:'Mansa Markets Stablecoin Premium Index',url:DOCUMENTATION.mansa};
}
export function estimateFill(book,side,amount) {
  if(!book||!['buy','sell'].includes(side)||!positive(amount))return null;
  let remaining=Number(amount),total=0,filled=0;
  for(const [price,vol] of (side==='buy'?book.asks:book.bids)){
    const take=Math.min(remaining,vol); total+=take*price; filled+=take; remaining-=take;
    if(remaining<1e-9)break;
  }
  return {requested:Number(amount),filled,remaining:Math.max(0,remaining),total,vwap:filled?total/filled:null,complete:remaining<1e-9};
}
export const POLICY = Object.freeze({quidax:{ttl:60_000,maxAge:5*60_000},book:{ttl:60_000,maxAge:5*60_000},bog:{ttl:15*60_000,maxAge:96*3600000},monierate:{ttl:60_000,maxAge:300_000},mansa:{ttl:60*60_000,maxAge:2*3600000}});
function freshness(k,data,now){
  if(!data)return 'unavailable';
  const ref=k==='bog'?data.date+'T00:00:00Z':data.time;
  if(data.timestampInvalid)return 'timestamp-unverified';
  if(!ref)return k==='book'&&Date.parse(data.retrievedAt)>=now-POLICY[k].maxAge?'retrieved':'timestamp-unverified';
  return now-Date.parse(ref)>=POLICY[k].maxAge?'stale':'current';
}
function classify(k,entry,now) {
  if(!entry)return {status:'unavailable',data:null};
  let status=freshness(k,entry.data,now);
  if(entry.error&&entry.data)status='stale';
  if(entry.error&&!entry.data)status='unavailable';
  const ref=k==='bog'?entry.data?.date:entry.data?.time??entry.data?.retrievedAt;
  const expiresAt=['current','retrieved'].includes(status)
    ?new Date(Date.parse(ref)+POLICY[k].maxAge).toISOString():null;
  return {status,expiresAt,...(entry.budget?{budget:entry.budget}:{}),data:entry.data??null,checkedAt:entry.checkedAt?new Date(entry.checkedAt).toISOString():null,error:entry.error??null};
}
const dailyLimit=30;
function processBudget(){
  let day,used=0;
  return (date,limit)=>{
    if(day!==date){day=date;used=0}
    return used<limit?++used:null;
  };
}
export function createMarketService({fetcher=fetch,clock=Date.now,cache=null,reserveMansa=processBudget()}={}){
  const memory=new Map(), inflight=new Map();
  async function pull(k,env){
    const privateFeed=k==='mansa'||k==='monierate';
    const prefix=k.toUpperCase();
    if(privateFeed&&!(String(env[prefix+'_ENABLED']).toLowerCase()==='true'&&env[prefix+'_API_KEY']))return {status:'not-configured',data:null,checkedAt:null,error:null};
    const now=clock(),ttl=POLICY[k].ttl;let entry=memory.get(k);
    if(!entry&&cache&&!privateFeed){try{entry=await cache.get(k)}catch{}if(entry)memory.set(k,entry)}
    if(entry&&now<(entry.retryAt??entry.checkedAt+ttl))return classify(k,entry,now);
    if(inflight.has(k))return inflight.get(k);
    const work=(async()=>{
      let budget;
      if(k==='mansa'){
        const day=new Date(now).toISOString().slice(0,10);
        const resetAt=Date.parse(day+'T00:00:00Z')+86400000;
        let used;
        try{used=await reserveMansa(day,dailyLimit)}catch{used=undefined}
        budget={day,limit:dailyLimit,used:used===null?dailyLimit:used??null};
        if(!Number.isInteger(used)||used<1||used>dailyLimit){
          const blocked={data:entry?.data??null,checkedAt:now,budget,
            error:used===null?'Mansa daily limit reached':'Mansa request counter unavailable',
            retryAt:used===null?resetAt:now+60000};
          memory.set(k,blocked);
          return classify(k,blocked,clock());
        }
      }
      let next;const retrieved=()=>new Date(clock()).toISOString();
      try{
        const headers={accept:k==='bog'?'text/html':'application/json'};
        if(k==='mansa')headers.authorization='Bearer '+env.MANSA_API_KEY;
        if(k==='monierate')headers.api_key=env.MONIERATE_API_KEY;
        const res=await fetcher(SOURCES[k],{method:'GET',headers,signal:AbortSignal.timeout(8000),redirect:privateFeed?'error':'follow'});
        if(!res.ok)throw Error('upstream HTTP '+res.status);
        const declared=Number(res.headers?.get?.('content-length'));
        if(Number.isFinite(declared)&&declared>5_000_000)throw Error('upstream response too large');
        const raw=await res.text();if(raw.length>5_000_000)throw Error('upstream response too large');
        const t=retrieved();
        const data=k==='bog'?parseBog(raw,t):k==='quidax'?parseTicker(JSON.parse(raw),t):k==='book'?parseOrderBook(JSON.parse(raw),t):k==='monierate'?parseMonierate(JSON.parse(raw),t):parseMansa(JSON.parse(raw),t);
        next={data,checkedAt:clock(),error:null};
      }catch(e){
        // No arbitrary upstream body or token in logs/client response.
        const message=String(e?.message||''); const status=message.match(/^upstream HTTP (\d{3})$/);
        const safe=status||message==='upstream response too large'?message:
          e?.name==='TimeoutError'?'upstream timeout':
          ['ECONNREFUSED','ENOTFOUND','EAI_AGAIN','ENETUNREACH','UND_ERR_CONNECT_TIMEOUT'].includes(e?.cause?.code)?'upstream connection failed':
          /^(CERT_|ERR_TLS_|UNABLE_TO_VERIFY|SELF_SIGNED)/.test(e?.cause?.code)?'upstream TLS verification failed':
          'upstream request or data validation failed';
        console.warn('[market]',k,safe);
        next={data:entry?.data??null,checkedAt:clock(),error:safe};
      }
      if(budget)next.budget=budget;
      memory.set(k,next);if(cache&&!privateFeed){try{await cache.set(k,next)}catch{}}
      return classify(k,next,clock());
    })().finally(()=>inflight.delete(k));
    inflight.set(k,work);return work;
  }
  async function market(env={}){
    const keys=['quidax','book','bog','mansa','monierate'];
    const results=await Promise.all(keys.map(k=>pull(k,env)));
    return {schemaVersion:2,generatedAt:new Date(clock()).toISOString(),sources:Object.fromEntries(keys.map((k,i)=>[k,results[i]])),pollSeconds:60};
  };
  market.getMansa=env=>pull('mansa',env);
  market.getMonierate=env=>pull('monierate',env);
  return market;
}
