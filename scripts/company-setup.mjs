import {randomBytes,scrypt,createCipheriv,hkdfSync} from 'node:crypto';
import {promisify} from 'node:util';
import sharp from 'sharp';

export const steps=['Identità aziendale','Logo e colori','Profilo aziendale','Amministratore','Servizio AI'];
export const modes={guide:'Solo guida locale',consultant:'Servizio del consulente',customer:'Provider aziendale',local:'Modello locale'};
export function progress(data,admin){
 const done=[!!data.displayName,!!data.primary,!!(data.description&&data.sector),!!admin,!!data.ai?.mode];
 const skipped=done.map((complete,i)=>!complete&&data.skippedSteps?.includes(i+1)===true);
 const resolved=done.map((complete,i)=>complete||skipped[i]);
 return {done,skipped,count:resolved.filter(Boolean).length,next:resolved.indexOf(false)+1||6};
}
export class Invalid extends Error{}
function requireValue(test,message){if(!test)throw new Invalid(message)}
export function field(form,key,max,required=false){
 const value=form.get(key)??'';
 requireValue(typeof value==='string'&&!value.includes('\0')&&value.length<=max,'Controlla lunghezza e formato dei campi.');
 requireValue(!required||value.trim(),'Compila i campi obbligatori.');
 return value.trim();
}
export async function encodePassword(form,previous){
 const value=form.get('password');
 requireValue(typeof value==='string'&&value.trim().length>=12&&value.length<=256&&value===form.get('confirm'),'Inserisci due password uguali di almeno 12 caratteri.');
 const derive=salt=>promisify(scrypt)(value,salt,64,{N:131072,r:8,p:1,maxmem:192*1024*1024});
 if(previous){
  const [salt,expected]=previous.split('.');
  requireValue((await derive(salt)).toString('hex')!==expected,'Scegli una password diversa da quella temporanea.');
 }
 const salt=randomBytes(16).toString('hex');
 return salt+'.'+(await derive(salt)).toString('hex');
}
async function logo(file){
 requireValue(file.size<=2*1024*1024,'Il logo supera 2 MB.');
 try{
  const bytes=Buffer.from(await file.arrayBuffer());
  if(bytes.readUInt32BE(0)!==0x89504e47&&bytes.readUInt16BE(0)!==0xffd8)throw Error();
  const image=sharp(bytes,{limitInputPixels:16000000,failOn:'warning'});
  const data=await image.rotate().resize({width:480,height:240,fit:'inside',withoutEnlargement:true}).png().toBuffer();
  return data.toString('base64');
 }catch{throw new Invalid('Scegli un file PNG o JPEG valido, fino a 16 megapixel.')}
}
function configureAI(form,old,key,id){
 const mode=field(form,'mode',20,true);
 requireValue(Object.hasOwn(modes,mode),'Scegli il servizio AI.');
 if(mode==='guide')return {mode};
 const model=field(form,'model',160,true);
 let url;
 try{url=new URL(field(form,'endpoint',500,true))}catch{throw new Invalid('Inserisci un indirizzo API completo.')}
 const loopback=['localhost','127.0.0.1','[::1]'].includes(url.hostname);
 requireValue(!url.username&&!url.password&&!url.search&&!url.hash&&
  (mode==='local'?loopback&&['http:','https:'].includes(url.protocol):url.protocol==='https:'&&!loopback),
  'Usa HTTPS per i servizi remoti oppure localhost per il modello locale. Escludi credenziali e parametri.');
 const endpoint=url.href.replace(/\/$/,'');
 let secret=old?.mode===mode&&old.endpoint===endpoint?old.secret:undefined;
 const token=field(form,'apiKey',4096);
 if(token){
  const iv=randomBytes(12);
  const cipher=createCipheriv('aes-256-gcm',hkdfSync('sha256',key,id,'company-ai-v1',32),iv);
  cipher.setAAD(Buffer.from(mode+'|'+endpoint));
  const content=Buffer.concat([cipher.update(token,'utf8'),cipher.final()]);
  secret=Buffer.concat([iv,cipher.getAuthTag(),content]).toString('base64');
 }
 requireValue(mode==='local'||secret,'Inserisci la chiave del servizio selezionato.');
 return {mode,model,endpoint,secret};
}
export async function saveStep({db,p,data,form,step,account,admin,key}){
 const version=field(form,'version',12,true);
 requireValue(/^\d{1,9}$/.test(version),'Versione mancante. Ricarica la pagina.');
 if(Number(version)!==(data.version??0))return false;
 let create;
 const remaining=(data.skippedSteps??[]).filter(n=>n!==step);
 if(form.get('action')==='skip'){
  requireValue(Number.isInteger(step)&&step>=1&&step<=steps.length&&!progress(data,admin).done[step-1],'Passaggio non rinviabile.');
  data.skippedSteps=[...remaining,step];
 }else{
 if(data.skippedSteps)data.skippedSteps=remaining;
 switch(step){
 case 1:
  data.displayName=field(form,'displayName',100,true);
  data.legalName=field(form,'legalName',160);
  data.address=field(form,'address',240);
  data.taxId=field(form,'taxId',32);
  break;
 case 2:{
  for(const name of ['primary','accent']){
   const color=field(form,name,7,true);
   requireValue(/^#[a-f0-9]{6}$/i.test(color),'Scegli entrambi i colori.');
   data[name]=color;
  }
  const file=form.get('logo');
  if(form.has('removeLogo'))delete data.logo;
  else if(file?.size)data.logo=await logo(file);
  break;
 }
 case 3:
  data.sector=field(form,'sector',4000,true);
  data.description=field(form,'description',4000,true);
  data.organization=field(form,'organization',4000);
  data.about=field(form,'about',8000);
  data.rules=field(form,'rules',4000);
  break;
 case 4:{
  requireValue(!admin,'Esiste già un amministratore aziendale.');
  const email=field(form,'email',254,true).toLowerCase();
  requireValue(/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)&&email!==account.email,'Usa una email valida, distinta da quella del consulente.');
  create=[field(form,'name',100,true),email,await encodePassword(form)];
  break;
 }
 case 5:data.ai=configureAI(form,data.ai,key,p.id);break;
 default:throw new Invalid('Passaggio non valido.');
 }
 }
 data.version=Number(version)+1;
 const update="UPDATE company.preferences SET data=$1 WHERE id=$2 AND coalesce((data->>'version')::int,0)=$3 RETURNING id";
 const result=await db.query(create?`WITH changed AS (${update})
  INSERT INTO company.administrator(id,name,email,verifier) SELECT id,$4,$5,$6 FROM changed`:update,
  [data,p.id,version,...(create??[])]);
 return result.rowCount===1;
}
