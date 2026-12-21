import {createHash} from 'node:crypto';
import {centralDb} from '@/lib/central-db';

import {connectDevice,digest} from '@/lib/company-link';


export async function POST(req:Request){
 const key=req.headers.get('authorization')?.match(/^Bearer ([A-F0-9]{64})$/)?.[1];
 const url=process.env.CENTRAL_DATABASE_URL;
 if(!url||req.headers.get('host')!=='agentic-tailor.vercel.app')return new Response(null,{status:404});
 if(!key)return new Response(null,{status:401});
 try{
  const db=centralDb();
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
  if(req.headers.get('x-agent-package')==='cad-blocks/1.0.0'){
   if(!rows[0].agents.some((a:{code:string})=>a.code==='cad-blocks'))return new Response(null,{status:403});
   const approved=await db.query('SELECT 1 FROM central.pairings WHERE installation_id=$1 AND approved_at IS NOT NULL',[rows[0].id]);
   if(!approved.rowCount)return new Response(null,{status:403});
   const {default:bundle}=await import('./cad-1.json');
   return new Response(Uint8Array.from(Buffer.from(bundle.payload,'base64')),{headers:{'Cache-Control':'private, no-store','Content-Type':'application/octet-stream'}});
  }
  if(!rows[0].suspended&&process.env.AT_AGENT_STUDIO==='1'){
   const trials=await db.query(`SELECT v.code,v.version,v.name,v.instructions,v.fields FROM central.agent_trials t
    JOIN central.agent_versions v USING(code,version)
    WHERE t.installation_id=$1 ORDER BY v.code`,[rows[0].id]);
   rows[0].trials=trials.rows;
  }
  return Response.json(rows[0],{headers:{'Cache-Control':'no-store'}});
 }catch{return new Response(null,{status:503})}
}
