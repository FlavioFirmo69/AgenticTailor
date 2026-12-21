import {Pool} from 'pg';
import path from 'node:path';
let pool:Pool|undefined;
export function centralDb(){
 const url=process.env.CENTRAL_DATABASE_URL??'';
 if(!pool){
  const u=new URL(url);
  if(u.protocol!=='postgresql:' || u.username!=='at_central.bdjwzlesqtpkydyudktu' ||
    u.host!=='aws-1-eu-west-1.pooler.supabase.com:5432'||u.pathname!=='/postgres') throw Error('Registro non configurato');
  u.search='';
  u.searchParams.set('sslmode','verify-full');
  u.searchParams.set('sslrootcert',path.join(process.cwd(),'database','supabase-ca.crt'));
  pool=new Pool({connectionString:u.href,max:2,connectionTimeoutMillis:8000,idleTimeoutMillis:5000});
  pool.on('error',()=>console.error('Registro non disponibile'));
 }
 return pool;
}
