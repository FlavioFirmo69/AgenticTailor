import {createHash,randomBytes,scrypt} from 'node:crypto';
import type {Pool} from 'pg';

export const digest=(value:string)=>createHash('sha256').update(value).digest('hex');

export async function verifier(password:string){
 if(password.length<12 || password.length>256 || !password.trim())throw Error('Password non valida');
 const salt=randomBytes(16).toString('hex');
 const hash=await new Promise<Buffer>((resolve,reject)=>
  scrypt(password,salt,64,{N:131072,r:8,p:1,maxmem:192*1024*1024},
   (err,result)=>err?reject(err):resolve(result)));
 return salt+'.'+hash.toString('hex');
}

export async function issue(db:Pool,id:string,previous:string){
 const code=randomBytes(16).toString('hex').toUpperCase();
 const result=await db.query(`INSERT INTO central.pairings(installation_id,code_hash,expires_at)
 SELECT id,$2,now()+interval '15 minutes' FROM central.installations
 WHERE id=$1 AND NOT suspended AND key_hash IS NOT NULL AND EXISTS(SELECT FROM central.consultant)
 AND ($3::uuid IS NULL OR EXISTS(SELECT FROM central.pairings WHERE installation_id=$1 AND request_id=$3))
 ON CONFLICT(installation_id) DO UPDATE SET code_hash=$2,request_id=gen_random_uuid(),
 expires_at=excluded.expires_at,computer=NULL,device_hash=NULL
 WHERE pairings.request_id=$3 AND pairings.approved_at IS NULL`,[id,digest(code),previous||null]);
 if(result.rowCount!==1)throw Error('Stato cambiato');
 return code;
}

export async function approve(db:Pool,id:string,request:string){
 return (await db.query(`UPDATE central.pairings p SET approved_at=now()
 FROM central.installations i WHERE i.id=p.installation_id AND NOT i.suspended
 AND i.id=$1 AND p.request_id=$2 AND p.device_hash IS NOT NULL
 AND p.approved_at IS NULL AND p.expires_at>now()`,[id,request])).rowCount;
}

export async function connectDevice(db:Pool,keyHash:string,device:string,computer:string,code:string){
 if(!/^[a-f0-9]{64}$/.test(device)||!/^[-A-Za-z0-9_.]{1,63}$/.test(computer))return null;
 const args=[keyHash,digest(device),computer];
 if(code){
  if(!/^[A-F0-9]{32}$/.test(code))return null;
  const result=await db.query(`UPDATE central.pairings p SET code_hash=NULL,device_hash=$2,computer=$3
   FROM central.installations i WHERE i.id=p.installation_id AND i.key_hash=$1
   AND NOT i.suspended AND p.code_hash=$4 AND p.expires_at>now()
   AND p.approved_at IS NULL AND p.device_hash IS NULL`,[...args,digest(code)]);
  return result.rowCount===1?{state:'pending'}:null;
 }
 const result=await db.query(`SELECT i.id,c.email,c.verifier,c.revision FROM central.installations i
 JOIN central.pairings p ON p.installation_id=i.id CROSS JOIN central.consultant c
 WHERE i.key_hash=$1 AND NOT i.suspended AND p.device_hash=$2 AND p.computer=$3
 AND p.approved_at IS NOT NULL`,args);
 return result.rows[0]?{state:'approved',...result.rows[0]}:{state:'waiting'};
}
