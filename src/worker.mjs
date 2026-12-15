import { createMarketService } from './market.mjs';
import { ASSETS } from './assets.generated.mjs';
const headers={
  'X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer','X-Frame-Options':'SAMEORIGIN',
  'Content-Security-Policy':"default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; font-src 'self'; connect-src 'self'; object-src 'none'; base-uri 'self'; form-action 'self'"
};
const cache = {
  async get(k){if(k==='mansa'||!globalThis.caches?.default)return null;const res=await caches.default.match('https://market-cache.invalid/v2-depth/'+k);return res?res.json():null},
  async set(k,v){if(k==='mansa'||!globalThis.caches?.default)return;await caches.default.put('https://market-cache.invalid/v2-depth/'+k,new Response(JSON.stringify(v),{headers:{'content-type':'application/json','cache-control':'public, max-age=86400'}}))}
};
const service=createMarketService({cache});
function json(data,status=200){return new Response(JSON.stringify(data),{status,headers:{...headers,'content-type':'application/json; charset=utf-8','cache-control':'no-store'}})}
export default {async fetch(request,env={}){
  const u=new URL(request.url);
  if(!['GET','HEAD'].includes(request.method))return json({error:'Method not allowed'},405);
  if(u.pathname==='/api/health')return json({status:'ok',version:2});
  if(u.pathname==='/api/market')return json(await service(env));
  const path=u.pathname==='/'?'/index.html':u.pathname;
  const asset=ASSETS[path];if(!asset)return json({error:'Not found'},404);
  return new Response(request.method==='HEAD'?null:asset.body,{headers:{...headers,'content-type':asset.type,'cache-control':'no-cache'}});
}};
