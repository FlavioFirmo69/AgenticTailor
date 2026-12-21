import {randomUUID} from 'node:crypto';
import {field,Invalid} from './company-setup.mjs';

export const widgets={today:'Data e ora',company:'Azienda',shared:'Chat condivise',board:'Bacheca',account:'Account',alerts:'Notifiche'};
export function listChats(data,isAdmin,admin){
 const own=isAdmin?data.adminSpace:data;
 const other=isAdmin?data:data.adminSpace;
 const shared=admin?(other?.chats??[]).filter(c=>!c.archived&&['read','write'].includes(c.share)):[];
 return {own:own?.chats??[],shared};
}
export function boardItems(data,now=Date.now()){
 return (data.posts??[]).filter(p=>!p.expires||p.expires>=new Intl.DateTimeFormat('sv-SE',{timeZone:'Europe/Rome'}).format(now))
 .sort((a,b)=>Number(b.urgent)-Number(a.urgent)||b.created-a.created);
}
export function guide(q,name,cadActive=false){
 if(cadActive&&/\b(cad|dwg|blocchi|agenti?)\b/i.test(q))return 'Blocchi CAD è attivo. Apri Blocchi CAD dal menu, scegli una famiglia e seleziona il simbolo per compilare gli attributi e scaricare una copia DWG.';
 if(/licenz|verific/i.test(q))return 'Apri Amministrazione e seleziona Verifica ora per aggiornare la licenza.';
 if(/agent/i.test(q))return 'Non ci sono agenti attivi. Il consulente gestisce le attivazioni. L’amministratore può assegnare gli agenti già attivati.';
 if(/profil|aziend/i.test(q))return 'Per modificare il profilo di '+name+', apri Amministrazione. Le istruzioni riservate sono accessibili al consulente.';
 if(/condivi|collegh/i.test(q))return 'Apri una conversazione e scegli Gestisci chat. Se è presente un secondo account, puoi concedere la sola lettura o la partecipazione e revocare l’accesso in seguito.';
 if(/archiv/i.test(q))return 'Apri Gestisci chat per archiviare la conversazione. La ritrovi in Archiviate, dove puoi ripristinarla.';
 if(/bacheca|comunicazion/i.test(q))return 'Apri Bacheca nel menu per leggere gli avvisi aziendali. Puoi indicare una priorità e una scadenza quando pubblichi.';
 return 'La guida locale risponde su profilo aziendale, licenze, agenti, bacheca, archivio e condivisione delle chat. Per una conversazione libera occorre un servizio AI attivo.';
}
export function homeAction(ctx,action,form){
 const {personal,pref,isAdmin,adminUser,chat,shared,current,name}=ctx;
 const owner=chat&&!shared;
 const check=ok=>{if(!ok)throw new Invalid('Operazione non disponibile.')};
 const get=(k,max)=>field(form,k,max,true);
 const now=Date.now();
 if(action==='/panel'){personal.closed=!personal.closed;return current}
 if(action==='/layout'){
  const order=form.getAll('order'),visible=form.getAll('visible');
  check(order.length===Object.keys(widgets).length&&new Set(order).size===order.length&&order.every(k=>Object.hasOwn(widgets,k)));
  check(visible.every(k=>order.includes(k))&&['light','dark','auto'].includes(form.get('theme')));
  personal.layout={order,visible,theme:form.get('theme')};
  return current;
 }
 if(action==='/ask'){
  check(!chat||(!chat.archived&&(!shared||chat.share==='write')));
  const q=get('question',1000);
  const thread=chat??{id:randomUUID(),title:q.slice(0,52),messages:[],owner:isAdmin?'admin':'consultant'};
  if(!chat)(personal.chats??=[]).unshift(thread);
  thread.messages.push([q,guide(q,name,ctx.cadActive),isAdmin?'admin':'consultant',now]);
  thread.updated=now;
  return '/?chat='+thread.id;
 }
 if(action==='/chat'){
  check(owner);
  switch(form.get('op')){
   case 'rename':chat.title=get('title',100);break;
   case 'archive':chat.archived=true;delete chat.share;return '/?view=archive';
   case 'restore':chat.archived=false;break;
   case 'share':{
    const mode=get('share',8);
    check(adminUser&&!chat.archived&&['read','write','private'].includes(mode));
    if(mode==='private')delete chat.share;else chat.share=mode;
    break;
   }
   default:check(false);
  }
  return current;
 }
 if(action==='/publish'){
  const expires=field(form,'expires',10);
  if(expires){
   const date=new Date(expires+'T00:00:00Z');
   check(Number.isFinite(+date)&&date.toISOString().slice(0,10)===expires&&expires>=new Intl.DateTimeFormat('sv-SE',{timeZone:'Europe/Rome'}).format(now));
  }
  const id=randomUUID();
  (pref.posts??=[]).unshift({id,title:get('title',100),body:get('body',3000),urgent:form.has('urgent'),ack:form.has('ack'),expires,created:now,author:isAdmin?'admin':'consultant'});
  (personal.seen??=[]).push(id);
  return '/?view=board';
 }
 if(action==='/seen'){
  const id=get('id',40);
  check(boardItems(pref).some(p=>p.id===id));
  personal.seen=[...new Set([...(personal.seen??[]),id])];
  return '/?view=board';
 }
 check(false);
}
