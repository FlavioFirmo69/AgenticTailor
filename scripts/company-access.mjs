import {randomBytes,timingSafeEqual,scrypt} from 'node:crypto';
import {promisify} from 'node:util';
import {hostname} from 'node:os';

export async function accessStore(db,id,key,{testMode=false}={}){
 await db.query(`CREATE TABLE IF NOT EXISTS company.connection(
  id uuid PRIMARY KEY REFERENCES company.installation(id),
  device text NOT NULL, email text, verifier text, revision integer DEFAULT 0,
  requested boolean NOT NULL DEFAULT false);
 CREATE TABLE IF NOT EXISTS company.administrator(
  id uuid PRIMARY KEY REFERENCES company.installation(id),name text NOT NULL,email text NOT NULL,
  verifier text NOT NULL, temporary boolean NOT NULL DEFAULT true,revision integer NOT NULL DEFAULT 1);
 CREATE TABLE IF NOT EXISTS company.preferences(
  id uuid PRIMARY KEY REFERENCES company.installation(id), data jsonb NOT NULL DEFAULT '{}')`);
 await db.query('INSERT INTO company.connection(id,device) VALUES($1,$2) ON CONFLICT DO NOTHING',[id,randomBytes(32).toString('hex')]);
 await db.query('INSERT INTO company.preferences(id) VALUES($1) ON CONFLICT DO NOTHING',[id]);
 const read=async()=> (await db.query('SELECT * FROM company.connection WHERE id=$1',[id])).rows[0];
 async function sync(code=''){
  const local=await read();
  if(!code&&!local.requested)return;
  if(testMode)throw Error('Pairing is disabled in local test mode.');
  if(code&&local.email)return false;
  const response=await fetch('https://agentic-tailor.vercel.app/api/license/check',{
   method:'POST',redirect:'error',signal:AbortSignal.timeout(15000),
   headers:{Authorization:'Bearer '+key,'x-company-device':local.device,'x-company-computer':hostname(),'x-company-code':code}
  });
  if(!response.ok)return false;
  const info=await response.json();
  if(info.state==='pending'&&code){
   await db.query('UPDATE company.connection SET requested=true WHERE id=$1',[id]);
   return true;
  }
  if(info.state!=='approved'||info.id!==id||!Number.isInteger(info.revision)||
     typeof info.email!=='string'||!/^([a-f0-9]{32})\.([a-f0-9]{128})$/.test(info.verifier))return false;
  await db.query('UPDATE company.connection SET requested=true,email=$2,verifier=$3,revision=$4 WHERE id=$1 AND revision<$4',[id,info.email,info.verifier,info.revision]);
  return true;
 }
 const administrator=async()=> (await db.query('SELECT name,email,verifier,temporary,revision FROM company.administrator WHERE id=$1',[id])).rows[0];
 const sessions=new Map();
 let failures=0,until=0,busy=false;
 async function login(email,password){
  if(busy||Date.now()<until||password.length>256)return null;
  busy=true;
  try{
   const consultant=await read();
   if(!consultant.verifier)return null;
   const admin=await administrator();
   const isAdmin=admin&&admin.email!==consultant.email&&email.trim().toLowerCase()===admin.email;
   const local=isAdmin?admin:consultant;
   const [salt,hash]=local.verifier.split('.');
   const derived=await promisify(scrypt)(password,salt,64,{N:131072,r:8,p:1,maxmem:192*1024*1024});
   if(!timingSafeEqual(derived,Buffer.from(hash,'hex'))||email.trim().toLowerCase()!==local.email){
    if(++failures>=5){until=Date.now()+60000;failures=0}
    return null;
   }
   failures=0;
   return openSession(local.revision,isAdmin?'admin':'consultant');
  }finally{busy=false}
 }
 function openSession(revision,role='consultant'){
  const token=randomBytes(32).toString('hex');
  sessions.set(token,{revision,role,last:Date.now()});
  return token;
 }
 function valid(token,revision,touch=true){
  const session=sessions.get(token);
  if(!session||session.revision!==revision||Date.now()-session.last>=1800000){sessions.delete(token);return false}
  if(touch)session.last=Date.now();
  return true;
 }
 return {read,sync,login,valid,openSession,administrator,role:token=>sessions.get(token)?.role,logout:token=>sessions.delete(token)};
}
