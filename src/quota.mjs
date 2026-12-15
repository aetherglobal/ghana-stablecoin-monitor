import {mkdir,open,readdir,unlink} from 'node:fs/promises';
import {join} from 'node:path';

// Exclusive creation reserves an attempt even if the process crashes during fetch.
// Only empty markers are persisted. Concurrent processes must share this directory.
export function fileBudget(directory){
  let cleaned;
  return async (day,limit)=>{
    await mkdir(directory,{recursive:true,mode:0o700});
    if(cleaned!==day){
      for(const name of await readdir(directory)){
        if(/^\d{4}-\d\d-\d\d-\d+\.slot$/.test(name)&&name.slice(0,10)<day)
          await unlink(join(directory,name)).catch(()=>{});
      }
      cleaned=day;
    }
    for(let n=1;n<=limit;n++){
      try{
        const slot=await open(join(directory,day+'-'+n+'.slot'),'wx',0o600);
        await slot.close();
        return n;
      }catch(error){
        if(error.code!=='EEXIST')throw error;
      }
    }
    return null;
  };
}
