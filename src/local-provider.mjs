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

  async function change(req){
    if(req.method!=='POST')return {status:405};
    if(req.headers.origin!=='http://'+req.headers.host||
       req.headers['content-type']!=='application/json'||
       req.headers['x-monitor-action']!==provider)return {status:403};
    if(checking)return {status:409,message:'Another key is being checked. Try again shortly.'};
    const length=Number(req.headers['content-length']);
    if(!Number.isInteger(length)||length<1||length>4096)return {status:400};
    let body;
    try{
      const chunks=[];
      for await(const chunk of req)chunks.push(chunk);
      body=JSON.parse(Buffer.concat(chunks).toString('utf8'));
    }catch{return {status:400}}
    if(checking)return {status:409};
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
