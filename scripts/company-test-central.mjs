import {createHash,timingSafeEqual} from 'node:crypto';
import {readFileSync,writeFileSync,renameSync} from 'node:fs';
import http from 'node:http';

const stateFile=process.env.COMPANY_TEST_STATE;
const id=process.env.COMPANY_INSTALLATION_ID;
const key=process.env.COMPANY_KEY;
const port=Number(process.env.COMPANY_TEST_PORT??4320);
if(!stateFile||!id||!/^[A-F0-9]{64}$/.test(key)||!Number.isInteger(port)||port<1024||port>65535)
 throw Error('Configurazione test centrale non valida.');

function readState(){
 const state=JSON.parse(readFileSync(stateFile,'utf8'));
 if(state.id!==id||!['pending','active','inactive'].includes(state.status)||
  state.keyHash!==createHash('sha256').update(key).digest('hex'))
  throw Error('Stato test centrale incoerente.');
 return state;
}

function writeState(state){
 const temp=stateFile+'.tmp';
 writeFileSync(temp,JSON.stringify(state),{encoding:'utf8',mode:0o600});
 renameSync(temp,stateFile);
}

function authorized(req){
 const supplied=req.headers.authorization?.match(/^Bearer ([A-F0-9]{64})$/)?.[1];
 if(!supplied)return false;
 const a=Buffer.from(supplied),b=Buffer.from(key);
 return a.length===b.length&&timingSafeEqual(a,b);
}

async function body(req){
 const chunks=[];let size=0;
 for await(const chunk of req){
  size+=chunk.length;
  if(size>2048)throw Error('Richiesta troppo grande.');
  chunks.push(chunk);
 }
 return JSON.parse(Buffer.concat(chunks).toString('utf8'));
}

function reply(res,status,data){
 res.writeHead(status,{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store'});
 res.end(JSON.stringify(data));
}

const server=http.createServer(async(req,res)=>{
 if(req.headers.host!=='127.0.0.1:'+port)return reply(res,403,{error:'Host non consentito.'});
 if(req.method==='GET'&&req.url==='/health'){
  try{return reply(res,200,{ok:true,status:readState().status})}
  catch{return reply(res,503,{error:'Stato test non disponibile.'})}
 }
 if(req.method!=='POST'||!['/api/license/check','/api/installations/activate','/api/installations/deactivate'].includes(req.url))
  return reply(res,404,{error:'Endpoint test non trovato.'});
 if(!authorized(req))return reply(res,401,{error:'Chiave test non valida.'});
 let state;
 try{state=readState()}catch{return reply(res,503,{error:'Stato test non disponibile.'})}
 if(req.url==='/api/license/check'){
  if(state.status!=='active')return reply(res,403,{error:'Installazione non attiva.'});
  return reply(res,200,{id,suspended:false,checked_at:new Date().toISOString(),agents:[]});
 }
 let input;
 try{input=await body(req)}catch{return reply(res,400,{error:'Richiesta test non valida.'})}
 if(input?.id!==id)return reply(res,404,{error:'Installazione test non trovata.'});
 const status=req.url.endsWith('/activate')?'active':'inactive';
 if(status==='active'&&state.status==='inactive')return reply(res,409,{error:'Installazione test già disattivata.'});
 state.status=status;
 state.updatedAt=new Date().toISOString();
 try{writeState(state)}catch{return reply(res,503,{error:'Stato test non aggiornabile.'})}
 return reply(res,200,{id,status});
});

server.listen(port,'127.0.0.1',()=>console.log('Local test central ready on '+port));
