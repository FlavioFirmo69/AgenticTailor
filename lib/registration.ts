import type {Pool} from 'pg';
import {randomBytes,createHash} from 'node:crypto';
const digest=(s:string)=>createHash('sha256').update(s).digest('hex');
export async function invite(db:Pool,target:string|null=null){
 const token=randomBytes(16).toString('hex').toUpperCase();
 await db.query('INSERT INTO central.registration_codes(code_hash,target_company_id) VALUES($1,$2)',[digest(token),target]);
 return token;
}
type Registration={id:string;name:string;computer:string;deviceHash:string;keyHash:string};
export function validRequest(data:Registration){
 return !!data && [data.id,data.name,data.computer,data.deviceHash,data.keyHash].every(x=>typeof x==='string')
  && /^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/.test(data.id)
  && data.name.trim().length>0 && data.name.length<=120 && !/[\x00-\x1f\x7f]/.test(data.name)
  && /^[-A-Za-z0-9_.]{1,63}$/.test(data.computer)
  && [data.deviceHash,data.keyHash].every(x=>/^[a-f0-9]{64}$/.test(x));
}
export async function register(db:Pool,token:string,data:Registration){
 if(!/^[A-F0-9]{32}$/.test(token)||!validRequest(data))return 400;
 const {id,computer,deviceHash,keyHash}=data,name=data.name.trim();
 const c=await db.connect();
 try{
  await c.query('BEGIN');
  const hash=digest(token);
  const grant=(await c.query('SELECT installation_id,target_company_id,expires_at>now() valid FROM central.registration_codes WHERE code_hash=$1 FOR UPDATE',[hash])).rows[0];
  if(!grant?.valid){await c.query('ROLLBACK');return 403}
  if(grant.installation_id){
   const same=grant.installation_id===id&&(await c.query(`SELECT 1 FROM central.installations i
    JOIN central.companies co ON co.id=i.company_id JOIN central.pairings p ON p.installation_id=i.id
    WHERE i.id=$1 AND i.key_hash=$2 AND lower(trim(co.name))=lower($3) AND p.computer=$4 AND p.device_hash=$5`,
    [id,keyHash,name,computer,deviceHash])).rowCount===1;
   await c.query('ROLLBACK');return same?200:403;
  }
  await c.query('SELECT pg_advisory_xact_lock(73421818)');
  const created=grant.target_company_id
   ?await c.query('SELECT id FROM central.companies WHERE id=$1 AND lower(trim(name))=lower($2) FOR KEY SHARE',[grant.target_company_id,name])
   :await c.query('INSERT INTO central.companies(name) SELECT $1::text WHERE NOT EXISTS (SELECT 1 FROM central.companies WHERE lower(trim(name))=lower($1)) RETURNING id',[name]);
  if(!created.rowCount){await c.query('ROLLBACK');return 409}
  await c.query('INSERT INTO central.installations(id,company_id,name,key_hash) VALUES($1,$2,$3,$4)',[id,created.rows[0].id,computer,keyHash]);
  await c.query("INSERT INTO central.pairings(installation_id,device_hash,computer,expires_at) VALUES($1,$2,$3,now()+interval '15 minutes')",[id,deviceHash,computer]);
  await c.query('UPDATE central.registration_codes SET installation_id=$1,used_at=now() WHERE code_hash=$2',[id,hash]);
  const licenses=await c.query('SELECT 1 FROM central.entitlements WHERE installation_id=$1',[id]);
  if(licenses.rowCount)throw Error('Licenze inattese');
  await c.query('COMMIT');return 201;
 }catch(e){
  await c.query('ROLLBACK');
  if((e as {code?:string}).code==='23505')return 409;
  throw e;
 }finally{c.release()}
}
