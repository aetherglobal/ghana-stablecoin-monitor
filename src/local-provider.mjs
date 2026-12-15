import {createMarketService} from './market.mjs';

export function localProvider(provider,reserveMansa,fetcher=fetch){
  if(!['mansa','monierate'].includes(provider))throw Error('Unsupported provider');
  const name=provider==='mansa'?'Mansa':'Monierate';
  let active=null,checking=false,lastBudget;
  const disconnected={status:'not-configured',data:null,error:null,checkedAt:null};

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
    if(body?.action==='disconnect'){
      active=null;
      return {status:200};
    }
    const key=body?.key;
    if(body?.action!=='connect'||typeof key!=='string'||!/^[\x21-\x7e]{1,2048}$/.test(key))
      return {status:400,message:'Enter only the API key, without spaces.'};
    if(active?.key===key)return {status:200};
    checking=true;
    try{
      const service=createMarketService({reserveMansa,fetcher});
      const read=provider==='mansa'
        ?()=>service.getMansa({MANSA_ENABLED:'true',MANSA_API_KEY:key})
        :()=>service.getMonierate({MONIERATE_ENABLED:'true',MONIERATE_API_KEY:key});
      const quote=await read();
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
      active={key,read};
      return {status:200};
    }finally{checking=false}
  }
  return {change,current};
}
