import {createMarketService} from './market.mjs';

export function localProvider(provider,reserveMansa,fetcher=fetch,openStore){
  if(!['mansa','monierate'].includes(provider))throw Error('Unsupported provider');
  const name=provider==='mansa'?'Mansa':'Monierate';
  let active=null,checking=false,lastBudget;
  const disconnected={status:'not-configured',data:null,error:null,checkedAt:null};

  let store=null,saved=false;
  const validKey=key=>typeof key==='string'&&/^[\x21-\x7e]{1,2048}$/.test(key);
  function connectionFor(key){
    const service=createMarketService({reserveMansa,fetcher});
    const read=provider==='mansa'
      ?()=>service.getMansa({MANSA_ENABLED:'true',MANSA_API_KEY:key})
      :()=>service.getMonierate({MONIERATE_ENABLED:'true',MONIERATE_API_KEY:key});
    return {key,read};
  }
  async function restore(){
    if(!openStore)return;
    try{
      const entry=await openStore(provider);
      const key=await entry.getPassword();
      if(key!==null){
        if(!validKey(key))throw Error('Invalid saved credential');
        active=connectionFor(key);
        saved=true;
      }
      store=entry;
    }catch{
      // A locked store must never disable the rest of the dashboard.
      store=null;
    }
  }
  const storage=()=>({available:!!store,saved});

  async function current(){
    const connection=active;
    if(!connection)return {...disconnected,budget:lastBudget};
    const result=await connection.read();
    // A disconnect or replacement during a pending poll invalidates its result.
    if(active!==connection)return current();
    if(provider!=='mansa')return result;
    const prior=lastBudget?.day===result.budget?.day&&lastBudget?.used>result.budget?.used;
    if(!prior)lastBudget=result.budget;
    return {...result,budget:lastBudget};
  }

  async function change(req,localToken){
    if(req.method!=='POST')return {status:405,message:'Use the dashboard connection button.'};
    const {origin,host}=req.headers;
    const site=req.headers['sec-fetch-site'];
    // Some browsers suppress Origin under a restrictive referrer policy.
    // Never accept an explicit foreign origin, even with the server token.
    const masked=(origin===undefined||origin==='null')&&site==='same-origin'&&
      !!localToken&&req.headers['x-monitor-token']===localToken;
    if((site&&site!=='same-origin')||(origin!=='http://'+host&&!masked))
      return {status:403,message:'Local origin check failed. Open the dashboard directly at the address printed by npm start and reload.'};
    if(req.headers['x-monitor-action']!==provider)
      return {status:403,message:'Provider selection is missing or outdated. Reload the dashboard and try again.'};
    if(!/^application\/json(?:\s*;\s*charset\s*=\s*(?:utf-8|"utf-8"))?$/i.test(req.headers['content-type']?.trim()??''))
      return {status:403,message:'The server requires JSON. Reload the dashboard before submitting.'};
    const busy={status:409,message:'Another key is being checked. Try again shortly.'};
    if(checking)return busy;
    const tooLarge={status:413,message:'Request too large. Paste only the API key.'};
    if(Number(req.headers['content-length'])>4096)return tooLarge;
    let body;
    try{
      const chunks=[];
      let size=0;
      for await(const chunk of req){
        size+=chunk.length;
        if(size<=4096)chunks.push(chunk);
      }
      if(size>4096)return tooLarge;
      body=JSON.parse(Buffer.concat(chunks).toString('utf8'));
    }catch{return {status:400,message:'Incomplete request. Reload the dashboard and try again.'}}
    if(checking)return busy;
    const key=body?.key;
    const disconnect=body?.action==='disconnect';
    if(!disconnect&&(body?.action!=='connect'||!validKey(key)))
      return {status:400,message:'Enter only the API key, without spaces.'};
    const remember=!disconnect&&body.remember===true;
    if(remember&&!store)return {status:503,message:'Secure storage unavailable. Unlock it and restart, or use session only.'};
    checking=true;
    try{
      let candidate=null;
      if(!disconnect){
        candidate=active?.key===key?active:connectionFor(key);
      }
      if(candidate&&candidate!==active){
        const quote=await candidate.read();
        lastBudget=quote.budget;
        if(!quote.data){
          const refused=['upstream HTTP 401','upstream HTTP 403'].includes(quote.error);
          const message=refused?name+' rejected access. Check your key and plan.':
            provider==='monierate'&&quote.error==='upstream HTTP 400'?'Monierate may not cover USDT/GHS for this account.':
            provider==='monierate'&&quote.error==='upstream request or data validation failed'?'No valid USDT/GHS quotes received. Check coverage and try again.':
            quote.error==='Mansa daily limit reached'?'Daily limit reached. Try again after midnight UTC.':
            'Could not verify the key. '+quote.error;
          return {status:422,message,budget:lastBudget};
        }
      }
      // Commit only a verified replacement. Never return a native error or key.
      try{
        if(remember&&(!saved||candidate!==active))await store.setPassword(key);
        if(!remember&&saved)await store.deletePassword();
      }catch{
        return {status:503,message:'Could not update the system credential store. Check access and retry. Connection unchanged.',budget:lastBudget};
      }
      saved=remember;
      active=candidate;
      return {status:200};
    }finally{checking=false}
  }
  return {change,current,restore,storage};
}
