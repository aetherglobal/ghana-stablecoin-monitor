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
// Isolates cannot enforce a shared daily cap without durable coordination.
const service=createMarketService({cache,reserveMansa:()=>undefined});
export class MansaBudget {
  constructor(state,env){
    this.env=env;
    this.market=createMarketService({cache,reserveMansa:(day,limit)=>
      state.storage.transaction(async tx=>{
        const prior=await tx.get('budget');
        const used=prior?.day===day?prior.used:0;
        if(used>=limit)return null;
        await tx.put('budget',{day,used:used+1});
        return used+1;
      })});
  }
  async fetch(){return json(await this.market(this.env))}
}
function json(data,status=200){return new Response(JSON.stringify(data),{status,headers:{...headers,'content-type':'application/json; charset=utf-8','cache-control':'no-store'}})}
export default {async fetch(request,env={}){
  const u=new URL(request.url);
  if(!['GET','HEAD'].includes(request.method))return json({error:'Method not allowed'},405);
  if(u.pathname==='/api/health')return json({status:'ok',version:2});
  if(u.pathname==='/api/market'){
    if(env.MANSA_BUDGET&&env.MANSA_API_KEY&&String(env.MANSA_ENABLED).toLowerCase()==='true'){
      try{
        const id=env.MANSA_BUDGET.idFromName('monitor');
        return await env.MANSA_BUDGET.get(id).fetch('https://monitor.invalid/api/market');
      }catch{} // Serve other providers without making an uncounted Mansa request.
    }
    return json(await service(env));
  }
  const path=u.pathname==='/'?'/index.html':u.pathname;
  const asset=ASSETS[path];if(!asset)return json({error:'Not found'},404);
  return new Response(request.method==='HEAD'?null:asset.base64?Uint8Array.from(atob(asset.base64),c=>c.charCodeAt(0)):asset.body,{headers:{...headers,'content-type':asset.type,'cache-control':'no-cache'}});
}};
