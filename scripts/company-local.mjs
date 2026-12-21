import {ticketReceiver} from './company-ticket.mjs';
import {accessStore} from './company-access.mjs';
import {localUI} from './company-ui.mjs';
import pg from 'pg';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import {provisionCad} from './company-provision-cad.mjs';
import {policy} from './company-policy.mjs';

const n=process.argv[2];
if(typeof n!=='string'||!/^[A-Za-z0-9][A-Za-z0-9_-]{0,62}$/.test(n))throw Error('Profilo sconosciuto');
const installRoot=process.env.COMPANY_INSTALL_ROOT??path.join(process.env.LOCALAPPDATA,'AgenticTailor','Collaudo');
const p=JSON.parse(fs.readFileSync(path.join(installRoot,n,'profile.json')));
if(p.n!==n||p.user!=='at_'+n.toLowerCase()||p.database!=='AgenticTailor_'+n||
 !Number.isInteger(p.port)||p.port<1024||p.port>65535)throw Error('Profilo incoerente');
const cfg={user:p.user,database:p.database,host:'127.0.0.1',port:p.pgPort??5432,password:process.env.COMPANY_DB,connectionTimeoutMillis:5000};
const key=process.env.COMPANY_KEY;
const testMode=process.env.COMPANY_TEST_MODE==='1';
const licenseUrl=testMode?process.env.COMPANY_LICENSE_URL:'https://agentic-tailor.vercel.app/api/license/check';
if(testMode){
 const parsed=new URL(licenseUrl);
 if(parsed.protocol!=='http:'||!['127.0.0.1','localhost','[::1]'].includes(parsed.hostname))
  throw Error('Il test deve usare il servizio locale isolato.');
}
delete process.env.COMPANY_DB;
delete process.env.COMPANY_KEY;
const db=new pg.Pool({...cfg,max:2});
db.on('error',()=>console.error('Connessione locale interrotta'));
async function read(){
 const row=(await db.query('SELECT * FROM company.installation')).rows[0];
 if(row.id!==p.id)throw Error('Identità non valida');
 return row;
}
let online=false,pending;
async function sync(){
 await read();
 online=false;
 const r=await fetch(licenseUrl,{
  method:'POST',headers:{Authorization:'Bearer '+key},redirect:'error',signal:AbortSignal.timeout(15000)
 });
 if([401,403].includes(r.status)){
  await db.query('UPDATE company.installation SET denied=true');
  return;
 }
 if(!r.ok)throw Error();
 const l=await r.json();
 if(l.id!==p.id||typeof l.suspended!=='boolean'||!Array.isArray(l.agents)||!Number.isFinite(Date.parse(l.checked_at)))throw Error();
 await db.query('UPDATE company.installation SET license=$1,denied=false WHERE id=$2',[l,p.id]);
 online=true;
}
function refresh(){
 return pending??=sync().catch(()=>console.error(n,'Verifica indisponibile')).finally(()=>{pending=null});
}
if(process.argv.includes('--test')){
 const other=new pg.Client({...cfg,database:'AgenticTailor_'+(n==='Sigma'?'Ortofrutta':'Sigma')});
 try{await other.connect();throw Error('Isolamento fallito')}catch(e){if(e.code!=='42501')throw e}finally{await other.end()}
 await refresh();
 const status=policy(await read());
 console.log(n,'isolamento OK',online,status.state,status.agents.length);
 await db.end();
 if(!online)process.exitCode=1;
}else{
 const addr='127.0.0.1:'+p.port;
 await read();
 const access=await accessStore(db,p.id,key,{testMode});
 const update=async()=>{await refresh();if(policy(await read()).state!=='Bloccata')await access.sync().catch(()=>false)};
 const base=path.join(installRoot,n);
 let cad;
 const pool=new pg.Pool({...cfg,max:4,options:'-c search_path=company,pg_catalog'});
 pool.on('error',()=>console.error('Connessione CAD interrotta'));
 async function activate(){
  if(!cad&&policy(await read()).agents.includes('cad-blocks')&&
     (online||fs.existsSync(path.join(base,'cad-v1','release.json'))))
   cad=await provisionCad(base,p,pool,licenseUrl,key);
 }
 let job;
 const run=(full=false)=>job??=(full?update():refresh()).then(activate).catch(e=>console.error('Aggiornamento non disponibile',e.code??e.name)).finally(()=>{job=null});
 const handle=localUI({access,db,p,key,read,getCad:()=>cad,refresh:()=>run(true),tickets:ticketReceiver(key,p.id)});
 http.createServer(async(req,res)=>{
  res.setHeader('Cache-Control','no-store');
  res.setHeader('Content-Security-Policy',"default-src 'none'; img-src 'self' data:; style-src 'unsafe-inline'; frame-ancestors 'none'; form-action 'self'; base-uri 'none'");
  res.setHeader('Referrer-Policy','same-origin');
  if(req.headers.host!==addr)return res.writeHead(403).end();
  if(req.url==='/health/installation'&&req.method==='GET'){
   res.setHeader('Content-Type','text/plain');
   return res.end(p.id);
  }
  try{await handle(req,res)}catch{res.writeHead(503).end('Servizio locale non disponibile')}
 }).listen(p.port,'127.0.0.1');
 void run(true);
 setInterval(()=>run(true),86400000);
 setInterval(run,45000);
}
