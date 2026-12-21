import pg from 'pg';
import {hostname} from 'node:os';
import {createHash} from 'node:crypto';
import {accessStore} from './company-access.mjs';
import {readFileSync} from 'node:fs';

const profile=JSON.parse(readFileSync(process.argv[2],'utf8'));
const {id,n,name,user,database}=profile;
const password=process.env.COMPANY_DB,key=process.env.COMPANY_KEY;
if(!/^AT_[a-f0-9]{12}$/.test(n)||user!=='at_'+n.toLowerCase()||database!=='AgenticTailor_'+n||
 !/^[0-9a-f-]{36}$/.test(id)||n!=='AT_'+id.replaceAll('-','').slice(0,12)||
 !/^[A-F0-9]{64}$/.test(password)||!/^[A-F0-9]{64}$/.test(key)||!name?.trim()||name.length>120)
 throw Error('Profilo non valido');
const local={host:'127.0.0.1',port:profile.pgPort??5432,connectionTimeoutMillis:10000};
const hash=x=>createHash('sha256').update(x).digest('hex');
const url='https://agentic-tailor.vercel.app/api/license/';
async function setup(){
 const admin=new pg.Client({...local,user:'postgres',database:'postgres',password:process.env.POSTGRES_ADMIN_PASSWORD});
 try{
  await admin.connect();
  const exists=await admin.query('SELECT 1 FROM pg_roles WHERE rolname=$1 UNION ALL SELECT 1 FROM pg_database WHERE datname=$2',[user,database]);
  if(exists.rowCount){
   if(!profile.pgPort)throw Error('Database o ruolo già presente. Nessuna sovrascrittura.');
   // Resume only the dedicated local cluster after a partial first run.
   const owner=await admin.query("SELECT pg_get_userbyid(datdba) owner FROM pg_database WHERE datname=$1",[database]);
   if(owner.rowCount&&owner.rows[0].owner!==user)throw Error('Database già presente.');
  }
  if(!(await admin.query('SELECT 1 FROM pg_roles WHERE rolname=$1',[user])).rowCount){
  await admin.query("SELECT set_config('agentic_tailor.db_password',$1,false)",[password]);
  await admin.query(`DO $do$ BEGIN EXECUTE format('CREATE ROLE ${user} LOGIN PASSWORD %L',current_setting('agentic_tailor.db_password')); END $do$`);
  }
  if(!(await admin.query('SELECT 1 FROM pg_database WHERE datname=$1',[database])).rowCount)
  await admin.query(`CREATE DATABASE "${database}" OWNER ${user}`);
  await admin.query(`REVOKE ALL ON DATABASE "${database}" FROM PUBLIC`);
 }finally{await admin.end()}
}
async function run(){
 const init=process.argv[3]==='init';
 if(init)await setup();
 const db=new pg.Client({...local,user,database,password});
 try{
  await db.connect();
  if(init){
   if(profile.pgPort&&(await db.query("SELECT to_regclass('company.installation') existing")).rows[0].existing){
    const same=await db.query("SELECT id FROM company.installation WHERE id=$1",[id]);
    if(same.rowCount===1)return;
    throw Error('Identità locale diversa.');
   }
   await db.query('BEGIN');
   await db.query(`CREATE SCHEMA company AUTHORIZATION ${user};
    CREATE TABLE company.installation(singleton boolean PRIMARY KEY DEFAULT true CHECK(singleton),id uuid UNIQUE NOT NULL,license jsonb,denied boolean NOT NULL DEFAULT false);
    CREATE TABLE company.assignments(agent text PRIMARY KEY,enabled boolean NOT NULL DEFAULT false)`);
   await db.query('INSERT INTO company.installation(id) VALUES($1)',[id]);
   await accessStore(db,id,key);
   await db.query("UPDATE company.preferences SET data=jsonb_build_object('displayName',$1::text,'legalName',$1::text) WHERE id=$2",[name,id]);
   await db.query('COMMIT');
   console.log('Database aziendale creato con zero agenti.');
   return;
  }
  const row=(await db.query('SELECT device FROM company.connection WHERE id=$1',[id])).rows[0];
  if(!row)throw Error('Identità locale mancante');
  const code=process.env.COMPANY_REGISTRATION_CODE;
  if(!/^[A-F0-9]{32}$/.test(code))throw Error('Codice non valido');
  const computer=hostname();
  const result=await fetch(url+'register',{method:'POST',redirect:'error',signal:AbortSignal.timeout(30000),
   headers:{Authorization:'Bearer '+code,'Content-Type':'application/json'},
   body:JSON.stringify({name,id,computer,keyHash:hash(key),deviceHash:hash(row.device)})});
  if(result.status===409)throw Error('Controlla la ragione sociale e il tipo di codice. Per un secondo PC seleziona su Vercel la stessa azienda.');
  if(result.status===403)throw Error('Codice scaduto, inesistente o già utilizzato.');
  if(!result.ok||(await result.json()).id!==id)throw Error('Registrazione non confermata, HTTP '+result.status);
  await db.query('UPDATE company.connection SET requested=true WHERE id=$1',[id]);
  const check=await fetch(url+'check',{method:'POST',headers:{Authorization:'Bearer '+key},redirect:'error',signal:AbortSignal.timeout(30000)});
  if(!check.ok)throw Error('Registrazione salvata. Verifica licenze non disponibile.');
  const license=await check.json();
  if(license.id!==id||license.suspended!==false||!Array.isArray(license.agents)||license.agents.length!==0)
   throw Error('Controlla lo stato iniziale in Aziende e licenze.');
  await db.query('UPDATE company.installation SET license=$1 WHERE id=$2',[license,id]);
  console.log('Registrazione confermata da Vercel. Agenti assegnati: 0. Autorizza il computer nella console.');
 }finally{await db.end()}
}
run().catch(e=>{console.error(e.code?'Errore PostgreSQL '+e.code:e.message);process.exitCode=1});
