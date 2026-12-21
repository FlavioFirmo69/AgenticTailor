import {createHash} from 'node:crypto';
import {Pool} from 'pg';
import path from 'node:path';
import {connectDevice,digest} from '@/lib/company-link';

let db:Pool|undefined;
export async function POST(req:Request){
 const key=req.headers.get('authorization')?.match(/^Bearer ([A-F0-9]{64})$/)?.[1];
 const url=process.env.CENTRAL_DATABASE_URL;
 if(!url||req.headers.get('host')!=='agentic-tailor.vercel.app')return new Response(null,{status:404});
 if(!key)return new Response(null,{status:401});
 try{
  if(!db){
   const u=new URL(url);
   if(u.protocol!=='postgresql:'||u.username!=='at_central.bdjwzlesqtpkydyudktu'||u.host!=='aws-1-eu-west-1.pooler.supabase.com:5432'||u.pathname!=='/postgres')throw Error();
   u.search='';
   u.searchParams.set('sslmode','verify-full');
   u.searchParams.set('sslrootcert',path.join(process.cwd(),'database','supabase-ca.crt'));
   db=new Pool({connectionString:u.href,max:2,connectionTimeoutMillis:8000});
  }
  if(req.headers.has('x-company-device')){
   const result=await connectDevice(db,digest(key),req.headers.get('x-company-device')??'',
    req.headers.get('x-company-computer')??'',req.headers.get('x-company-code')??'');
   return result?Response.json(result,{headers:{'Cache-Control':'private, no-store'}}):new Response(null,{status:403});
  }
  const {rows}=await db.query(`WITH i AS (
   UPDATE central.installations SET checked_at=now() WHERE key_hash=$1 RETURNING id,suspended,checked_at
  ) SELECT i.*,coalesce((SELECT json_agg(json_build_object('code',agent_code,'until',
   CASE WHEN formula='subscription' THEN (deadline+1)::timestamp AT TIME ZONE 'Europe/Rome' END))
   FROM central.entitlements WHERE installation_id=i.id AND enabled AND NOT i.suspended
   AND (formula<>'subscription' OR deadline >= (now() AT TIME ZONE 'Europe/Rome')::date)), '[]') agents FROM i`,
   [createHash('sha256').update(key).digest('hex')]);
  if(!rows.length)return new Response(null,{status:403});
  if(!rows[0].suspended&&process.env.AT_AGENT_STUDIO==='1'){
   const trials=await db.query(`SELECT v.code,v.version,v.name,v.instructions,v.fields FROM central.agent_trials t
    JOIN central.agent_versions v USING(code,version)
    WHERE t.installation_id=$1 ORDER BY v.code`,[rows[0].id]);
   rows[0].trials=trials.rows;
  }
  return Response.json(rows[0],{headers:{'Cache-Control':'no-store'}});
 }catch{return new Response(null,{status:503})}
}
