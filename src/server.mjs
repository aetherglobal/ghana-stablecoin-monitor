import http from 'node:http';
import {readFile} from 'node:fs/promises';
import {resolve} from 'node:path';
import {timingSafeEqual,randomBytes} from 'node:crypto';
import {createMarketService} from './market.mjs';
import {fileBudget} from './quota.mjs';
import {credentialEntry} from './credentials.mjs';
import {localProvider} from './local-provider.mjs';
const reserveMansa=fileBudget(resolve('.mansa-budget'));
const market=createMarketService({reserveMansa});
const host=process.env.HOST||'127.0.0.1',port=Number(process.env.PORT||3000);
const user=process.env.AUTH_USER,password=process.env.AUTH_PASSWORD;
if((user&&!password)||(!user&&password))throw Error('Set both AUTH_USER and AUTH_PASSWORD');
if(!['127.0.0.1','::1','localhost'].includes(host)&&!(user&&password)&&process.env.TRUST_REVERSE_PROXY!=='true')throw Error('Non-loopback bind requires auth or TRUST_REVERSE_PROXY=true');
function equals(a,b){const x=Buffer.from(a),y=Buffer.from(b);return x.length===y.length&&timingSafeEqual(x,y)}
const local=['127.0.0.1','localhost','::1'].includes(host)&&process.env.TRUST_REVERSE_PROXY!=='true';
const sessions=new Map();
const localToken=randomBytes(32).toString('hex');
if(local&&!process.env.MANSA_API_KEY)sessions.set('mansa',localProvider('mansa',reserveMansa,fetch,credentialEntry));
if(local&&!process.env.MONIERATE_API_KEY)sessions.set('monierate',localProvider('monierate',undefined,fetch,credentialEntry));
for(const session of sessions.values())await session.restore();
const types={'/inter.woff2':'font/woff2','/OFL.txt':'text/plain','/':'text/html; charset=utf-8','/index.html':'text/html; charset=utf-8','/style.css':'text/css; charset=utf-8','/app.js':'text/javascript; charset=utf-8','/live.js':'text/javascript; charset=utf-8'};
http.createServer(async(req,res)=>{
  const send=(status,type,body,extra={})=>{res.writeHead(status,{'Content-Type':type,'Cache-Control':'no-store','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer','Content-Security-Policy':"default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; connect-src 'self'; img-src 'self' data:; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none'",...extra});res.end(req.method==='HEAD'?undefined:body)};
  try{
    if(user&&password&&!equals(req.headers.authorization||'','Basic '+Buffer.from(user+':'+password).toString('base64'))) return send(401,'text/plain','Unauthorized',{'WWW-Authenticate':'Basic realm="Ghana Stablecoin Monitor"'});
    if(sessions.size){
      const localPort=req.socket.localPort;
      const allowed=['localhost','127.0.0.1','[::1]'].map(name=>name+(localPort===80?'':':'+localPort));
      if(!allowed.includes(req.headers.host)||!['127.0.0.1','::1'].includes(req.socket.remoteAddress))
        return send(403,'text/plain','Local access only');
      const provider=req.url.match(/^\/api\/local\/(mansa|monierate)$/)?.[1];
      const session=sessions.get(provider);
      if(provider&&!session)return send(409,'application/json',JSON.stringify({
        message:'This provider has a startup key. Remove its environment or terminal override, restart npm start and reload.'
      }));
      if(session){
        const result=await session.change(req,localToken);
        return send(result.status,'application/json',JSON.stringify(result));
      }
    }
    if(!['GET','HEAD'].includes(req.method))return send(405,'application/json','{"error":"Method not allowed"}');
    const url=new URL(req.url,'http://localhost'),path=url.pathname;
    if(path==='/api/health')return send(200,'application/json','{"status":"ok","version":2}');
    if(path==='/api/market'){
      const entries=[...sessions];
      const [data,...quotes]=await Promise.all([market(process.env),...entries.map(([,session])=>session.current())]);
      entries.forEach(([provider],index)=>{
        data.sources[provider]={...quotes[index],storage:sessions.get(provider).storage()};
        data[provider==='mansa'?'localMansa':'localMonierate']=true;
      });
      data.generatedAt=new Date().toISOString();
      return send(200,'application/json',JSON.stringify(data),sessions.size?{'X-Monitor-Token':localToken}:{});
    }
    if(!(path in types))return send(404,'text/plain','Not found');
    const file=path==='/'?'index.html':path.slice(1);
    return send(200,types[path],await readFile(resolve('public',file)));
  }catch(e){console.error('[server] request failed');return send(500,'application/json','{"error":"Request failed"}')}
}).listen(port,host,()=>console.log('Ghana Stablecoin Monitor listening at http://'+host+':'+port));
