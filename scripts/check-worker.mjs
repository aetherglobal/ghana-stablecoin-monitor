import assert from 'node:assert/strict';

// Stub before importing the bundle because it captures fetch at initialization.
globalThis.fetch=async()=>new Response('blocked',{status:403});
const {default:worker,MansaBudget}=await import('../dist/server/index.js');
const request=(path,method='GET')=>worker.fetch(new Request('https://monitor.invalid'+path,{method}));
assert.equal((await request('/api/health')).status,200);
assert.match(await (await request('/')).text(),/Ghana Stablecoin Monitor/i);
for(const path of ['/live.js','/app.js','/style.css'])assert.equal((await request(path)).status,200);
assert.equal((await request('/api/market','POST')).status,405);
const font=await request("/inter.woff2");
assert.equal(font.headers.get("content-type"),"font/woff2");
assert.equal(Buffer.from(await font.arrayBuffer()).toString("ascii",0,4),"wOF2");
const response=await request('/api/market');
assert.equal(response.headers.get('cache-control'),'no-store');
const {schemaVersion,sources}=await response.json();
assert.equal(schemaVersion,2);
for(const key of ['quidax','book','bog']){
  assert.equal(sources[key].status,'unavailable');
  assert.equal(sources[key].data,null);
}
assert.equal(sources.mansa.status,'not-configured');
console.log('Worker smoke checks passed');

const env={MANSA_ENABLED:'true',MANSA_API_KEY:'test-only'};
const marketRequest=new Request('https://monitor.invalid/api/market');
const unbound=await (await worker.fetch(marketRequest,env)).json();
assert.equal(unbound.sources.mansa.error,'Mansa request counter unavailable');
const records=new Map();
const storage={transaction:fn=>fn({get:key=>records.get(key),put:(key,value)=>records.set(key,value)})};
for(const used of [1,2]){
  const instance=new MansaBudget({storage},env);
  const response=await instance.fetch();
  const result=await response.json();
  assert.equal(result.sources.mansa.budget.used,used);
  assert.equal(result.sources.mansa.error,'upstream HTTP 403');
}
console.log('Worker budget checks passed');
