import assert from 'node:assert/strict';

// Stub before importing the bundle because it captures fetch at initialization.
globalThis.fetch=async()=>new Response('blocked',{status:403});
const {default:worker}=await import('../dist/server/index.js');
const request=(path,method='GET')=>worker.fetch(new Request('https://monitor.invalid'+path,{method}));
assert.equal((await request('/api/health')).status,200);
assert.match(await (await request('/')).text(),/Ghana Stablecoin Monitor/i);
for(const path of ['/live.js','/app.js','/style.css'])assert.equal((await request(path)).status,200);
assert.equal((await request('/api/market','POST')).status,405);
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
