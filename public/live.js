(()=>{
'use strict';
const el=id=>document.getElementById(id);
const fmt=(n,d=2)=>Number.isFinite(n)?n.toLocaleString('en-GH',{minimumFractionDigits:d,maximumFractionDigits:d}):'—';
const cash=n=>Number.isFinite(n)?'GH₵'+fmt(n,4):'—';
const percent=n=>Number.isFinite(n)?(n>=0?'+':'')+fmt(n,2)+'%':'—';
const when=t=>t?new Date(t).toLocaleString('en-GB',{dateStyle:'medium',timeStyle:'short',timeZone:'Africa/Accra'})+' GMT':'Timestamp not supplied';
const set=(id,value)=>el(id).textContent=value;
const statusText={current:'Current',retrieved:'Retrieved just now',stale:'Stale',unavailable:'Unavailable','not-configured':'Not configured','timestamp-unverified':'Timestamp unverified'};
let latestData=null, busy=false, active=true, lastFetch=null;
function tag(id,state){let x=el(id);x.textContent=statusText[state]||'Connecting';x.className='tag '+(state==='current'||state==='retrieved'?'good':'amber')}
// Age against the server clock even when automatic polling is paused.
let lastMonierateCheck=0;
function expireQuotes(){
 if(!latestData)return;
 const now=Date.parse(latestData.generatedAt)+Math.max(0,Date.now()-lastFetch);
 let changed=false;
 for(const source of Object.values(latestData.sources)){
   if(['current','retrieved'].includes(source.status)&&Date.parse(source.expiresAt)<=now){
     source.status='stale';
     changed=true;
   }
 }
 if(changed)render();
 else if(latestData.sources.monierate?.status==='current'&&latestData.sources.monierate.data.platforms.some(q=>{
   const expiry=Date.parse(q.expiresAt);
   return expiry<=now&&expiry>lastMonierateCheck;
 }))renderMonierate();
 lastMonierateCheck=now;
}
function ready(source){return source?.status==='current'&&source.data}
// A manually observed FX reference is independent of the live API and workspace exports.
const bbKey='ghana-monitor.bloomberg.usdghs.v1';
const bbLifetime=5*60_000;
const bbDialog=el('bbDialog');
function validBloomberg(q){
 return Number.isFinite(q?.rate)&&q.rate>=0.0001&&Number.isFinite(q.time)&&q.time>0&&q.time<=Date.now();
}
function readBloomberg(){
 try{
  const q=JSON.parse(localStorage.getItem(bbKey));
  return validBloomberg(q)?q:null;
 }catch{return null}
}
let bloomberg=readBloomberg();
function premiumVs(source,rate){
 const mid=ready(source)?.mid;
 return Number.isFinite(mid)&&mid>0&&Number.isFinite(rate)&&rate>0
   ?percent((mid/rate-1)*100):'—';
}
function renderBenchmarks(){
 const q=bloomberg;
 const stale=!!q&&(!validBloomberg(q)||Date.now()-q.time>=bbLifetime);
 const {quidax,mansa,bog}=latestData?.sources??{};
 const spot=stale?null:q?.rate;
 const official=ready(bog)?.mid;
 set('bbRate',cash(q?.rate));
 set('bbTime',q?(stale?'Stale · ':'')+when(q.time):'No quote recorded');
 el('bbTime').classList.toggle('stale',stale);
 set('bbPremium',premiumVs(quidax,spot));
 set('mansaPremium',premiumVs(mansa,mansa?.data?.official));
 set('mansaBogPremium',premiumVs(mansa,official));
 set('mansaBbPremium',premiumVs(mansa,spot));
 set('mansaBogRate',official?cash(official)+' / USD':bog?.status==='stale'?'Stale reference':'Reference unavailable');
 set('mansaBbRate',spot?cash(spot)+' / USD · Manual':stale?'Stale quote':'Enter a spot quote above');
 set('bbOpen',q?'Update quote':'Enter quote');
}
el('bbOpen').onclick=()=>{
 set('bbError','');
 el('bbInput').value=bloomberg?.rate??'';
 el('bbDate').value=bloomberg?new Date(bloomberg.time).toISOString().slice(0,16):'';
 el('bbClear').hidden=!bloomberg;
 bbDialog.showModal();
};
function storeBloomberg(q){
 try{
  if(q)localStorage.setItem(bbKey,JSON.stringify(q));
  else localStorage.removeItem(bbKey);
 }catch{
  set('bbError','Unable to update this quote. Check browser storage permissions.');
  return;
 }
 bloomberg=q;
 expireQuotes();
 renderBenchmarks();
 bbDialog.close();
}
el('bbForm').onsubmit=event=>{
 event.preventDefault();
 const q={rate:el('bbInput').valueAsNumber,time:Date.parse(el('bbDate').value+'Z')};
 if(!validBloomberg(q)){
  set('bbError','Enter a positive rate and a GMT quote time no later than now.');
  return;
 }
 storeBloomberg(q);
};
el('bbCancel').onclick=()=>bbDialog.close();
el('bbClear').onclick=()=>storeBloomberg(null);
window.addEventListener('storage',event=>{
 if(event.key===bbKey||event.key===null){
  bloomberg=readBloomberg();
  renderBenchmarks();
 }
});
function depth(){const source=latestData?.sources?.book,book=source?.data;tag('bookStatus',source?.status);set('depthTime',book?'Quidax · '+(book.time?when(book.time):'Retrieved '+when(book.retrievedAt)):'Quidax · displayed levels only');const usable=source?.status==='current'||source?.status==='retrieved';
 if(!book||!usable){set('bidDepth','—');set('askDepth','—');set('depthResult',book?'Displayed order-book observation is stale or timestamp-unverified. Refresh before estimating a fill.':'Order book unavailable. No depth is assumed.');return}
 const sum=x=>x.reduce((n,v)=>n+v[1],0);set('bidDepth',fmt(sum(book.bids),2));set('askDepth',fmt(sum(book.asks),2));
 const amount=Number(el('depthAmount').value),side=el('depthSide').value;
 if(!(amount>0&&Number.isFinite(amount))){set('depthResult','Enter a positive USDT amount.');return}
 let remaining=amount,total=0,filled=0;
 for(const [price,vol] of (side==='buy'?book.asks:book.bids)){let take=Math.min(remaining,vol);total+=take*price;filled+=take;remaining-=take;if(remaining<1e-9)break}
 if(filled===0){set('depthResult','No available levels on this side.');return}
 const result='Estimated '+(side==='sell'?'proceeds':'cost')+': GH₵'+fmt(total,2)+' · VWAP '+cash(total/filled)+' / USDT. '+(remaining>1e-9?'Partial fill: '+fmt(filled)+' of '+fmt(amount)+' USDT.':'Full amount visible in sampled levels.');
 set('depthResult',result);
}
function renderMonierate(){
 const feed=latestData?.sources?.monierate;
 const panel=el('monieratePanel');
 panel.hidden=!feed||feed.status==='not-configured';
 if(panel.hidden)return;
 const now=Date.parse(latestData.generatedAt)+Math.max(0,Date.now()-lastFetch);
 const rows=el('monierateRows');
 rows.replaceChildren();
 const reason=feed.error==='upstream HTTP 400'?'USDT/GHS may be unavailable.':
   ['upstream HTTP 401','upstream HTTP 403'].includes(feed.error)?'Check the Monierate key and account access.':feed.error;
 set('monierateNote',(!feed.data||feed.status==='stale'?'No current quotes. ':'')+
   (reason?reason+' ':'')+'Buy and sell follow Monierate’s labels. Times are in GMT.');
 for(const quote of feed.data?.platforms??[]){
   const row=rows.insertRow();
   const current=feed.status==='current'&&now<Date.parse(quote.expiresAt);
   for(const value of [quote.code,quote.mode,cash(quote.buy),cash(quote.sell),when(quote.time),current?'Current':'Stale'])
     row.insertCell().textContent=value;
 }
}
function render(){
 renderMonierate();
 const sources=latestData?.sources??{}, q=sources.quidax, b=sources.bog, m=sources.mansa, t=q?.data,o=b?.data;
 const qReady=ready(q), bReady=ready(b);
 const label=el('liveStatus');label.className='connection '+(qReady?'live':'error');label.innerHTML='<i></i>';label.append(document.createTextNode(qReady?'Exchange feed current':q?.status==='stale'?'Stale exchange feed':'Exchange feed unavailable'));
 set('liveTimestamp',t?'Market timestamp: '+when(t.time)+' · '+(statusText[q.status]||'Unknown'):'No validated exchange ticker');
 set('liveSell',cash(t?.sell));set('liveBuy',cash(t?.buy));set('liveMid',cash(t?.mid));set('liveSellNote',statusText[q?.status]||'Unavailable');set('liveBuyNote',statusText[q?.status]||'Unavailable');
 set('liveSpread',Number.isFinite(t?.spread)?'Spread '+cash(t.spread)+(Number.isFinite(t.mid)?' ('+fmt(t.spread/t.mid*100,2)+'%)':''):'Spread unavailable');
 set('liveBog',cash(o?.mid));set('liveBogDate',o?'Reference date: '+o.date+' · '+statusText[b.status]:'Official reference unavailable');
 set('livePremium',qReady&&bReady&&Number.isFinite(t.mid)&&Number.isFinite(o.mid)?percent((t.mid/o.mid-1)*100):'—');
 let notes=[];
 if(qReady){notes.push('Public Quidax venue quotation, not a market-wide P2P benchmark.')}
 else{notes.push(q?.status==='stale'?'Last validated quotation shown; do not use it as a current quote.':'No validated live exchange rate; recorded benchmarks below remain separate.');if(q?.error)notes.push(q.error+'.')}
 if(!bReady)notes.push('Official benchmark unavailable or stale; premium withheld.');
 if(latestData?.generatedAt)notes.push('Server checked '+when(latestData.generatedAt)+'.');
 set('liveNotice',notes.join(' '));el('useLiveCalc').disabled=!(qReady&&(Number.isFinite(t.sell)||Number.isFinite(t.buy)));
 tag('quidaxSourceStatus',q?.status);tag('bogSourceStatus',b?.status);
 depth();
 renderBenchmarks();
 tag('mansaStatus',m?.status);set('mansaMid',cash(m?.data?.mid));
 set('mansaDetail',m?.data?'Observation '+when(m.data.time)+' · '+statusText[m.status]+' · '+fmt(m.data.offers,0)+' sampled offers · '+(Number.isFinite(m.data.depth)?'US$'+fmt(m.data.depth,0):'unreported')+' sampled depth. Source: Mansa Markets.':m?.status==='not-configured'?'Enable the licensed Mansa data API via server-side configuration (MANSA_ENABLED and MANSA_API_KEY).':'Composite feed unavailable; no synthetic benchmark is generated.');
 el('recordMansa').disabled=!ready(m);
}
async function refresh(){
 if(busy)return;
 busy=true;el('refreshLive').disabled=true;el('refreshLive').textContent='Checking…';
 try{const r=await fetch('/api/market',{cache:'no-store',signal:AbortSignal.timeout(20000)});if(!r.ok)throw Error('HTTP '+r.status);const d=await r.json();if(d.schemaVersion!==2||!d.sources)throw Error('Invalid response');latestData=d;lastFetch=Date.now();render()}
 catch(e){if(latestData){for(const v of Object.values(latestData.sources)){if(v.data)v.status='stale';else if(v.status!=='not-configured')v.status='unavailable'}render()}else{set('liveStatus','Feed unavailable');el('liveStatus').className='connection error';set('liveTimestamp','Could not connect to the data service.');set('liveNotice','No valid response received. Use the recorded market intelligence section only as historical context.');} }
 finally{busy=false;el('refreshLive').disabled=false;el('refreshLive').textContent='Refresh rates'}
}
el('refreshLive').onclick=refresh;
el('depthSide').onchange=depth;el('depthAmount').oninput=depth;
el('useLiveCalc').onclick=()=>{
 const t=latestData?.sources?.quidax?.data,b=latestData?.sources?.bog?.data;expireQuotes();if(!ready(latestData?.sources?.quidax))return;
 const side=el('calcSide').value,rate=t[side];if(!Number.isFinite(rate)){toast('No live quote for that side.');return}
 el('calcRate').value=rate;if(ready(latestData.sources.bog))el('calcOfficial').value=b.mid;go('pricing');calculate();
};
// Existing manual capture is explicitly separate from live venue observations.
el('recordMansa').onclick=()=>{
 expireQuotes();
 const x=latestData?.sources?.mansa?.data;if(!x||!ready(latestData.sources.mansa))return;
 if(state.history.some(r=>r.time===x.time&&r.source===x.source)){toast('This observation is already recorded.');return}
 state.history.push({time:x.time,buy:x.buy,sell:x.sell,mid:x.mid,official:x.official,offers:x.offers,depth:x.depth,venues:null,source:x.source,url:x.url});save();
};
el('autoRefresh').onchange=()=>{active=el('autoRefresh').checked;if(active)refresh()};
document.addEventListener('visibilitychange',()=>{expireQuotes();if(!document.hidden&&active)refresh()});
setInterval(()=>{
 expireQuotes();
 if(bloomberg && Date.now()>=bloomberg.time+bbLifetime && !el('bbTime').classList.contains('stale'))renderBenchmarks();
},1000);
renderBenchmarks();
setInterval(()=>{if(active&&!document.hidden)refresh()},60000);
refresh();
})();
