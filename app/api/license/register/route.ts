import {centralDb} from '@/lib/central-db';
import {register,validRequest} from '@/lib/registration';
export async function POST(req:Request){
 if(req.headers.get('host')!=='agentic-tailor.vercel.app')return new Response(null,{status:404});
 const code=req.headers.get('authorization')?.match(/^Bearer ([A-F0-9]{32})$/)?.[1];
 if(!code)return new Response(null,{status:401});
 if(!req.headers.get('content-type')?.startsWith('application/json')||Number(req.headers.get('content-length'))>2048)return new Response(null,{status:400});
 const data=await req.json().catch(()=>null);
 if(!validRequest(data))return new Response(null,{status:400});
 try{
  const status=await register(centralDb(),code,data);
  if(status>=400)return new Response(null,{status});
  return Response.json({id:data.id},{status,headers:{'Cache-Control':'no-store'}});
 }catch{return new Response(null,{status:503})}
}
