const day=86400000;
export function policy(row,now=Date.now()){
 const l=row.license;
 const blocked={state:'Bloccata',agents:[]};
 if(row.denied)return blocked;
 if(!l)return {state:'Prima verifica in attesa',agents:[]};
 const age=now-Date.parse(l.checked_at);
 if(l.id!==row.id||l.suspended!==false||!Number.isFinite(age)||age < -300000||age>=30*day)return blocked;
 return {state:'Verificata',agents:l.agents.filter(a=>a.until===null||Date.parse(a.until)>now).map(a=>a.code)};
}
export function emergencyEnd(last,issued){
 return Math.min(last+30*day,issued+7*day);
}
