import {createHmac,randomBytes,timingSafeEqual} from 'node:crypto';

function signature(key,id,instance,body){
 return createHmac('sha256',key).update(JSON.stringify(['company-panel-v1',id,instance,body])).digest();
}
export function issueTicket(key,id,instance,revision,now=Date.now()){
 if(!/^[a-f0-9]{32}$/.test(instance)||!Number.isSafeInteger(revision)||revision<1)throw Error('Profilo non valido');
 const body=[revision,now,randomBytes(24).toString('hex')].join('.');
 return body+'.'+signature(key,id,instance,body).toString('hex');
}
export function ticketReceiver(key,id){
 const instance=randomBytes(16).toString('hex');
 const used=new Map();
 function consume(ticket,revision,now=Date.now()){
  if(!/^\d{1,10}\.\d{13}\.[a-f0-9]{48}\.[a-f0-9]{64}$/.test(ticket))return false;
  const [rev,time,nonce,mac]=ticket.split('.');
  if(Number(rev)!==revision||now<Number(time)||now-Number(time)>=30000||used.has(nonce))return false;
  if(!timingSafeEqual(signature(key,id,instance,[rev,time,nonce].join('.')),Buffer.from(mac,'hex')))return false;
  for(const [k,end] of used)if(end<=now)used.delete(k);
  used.set(nonce,Number(time)+30000);
  return true;
 }
 return {instance,consume};
}
