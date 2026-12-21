import {AgentStudio} from './AgentStudio';
import {headers} from 'next/headers';
import {NextRequest} from 'next/server';
import {notFound, redirect} from 'next/navigation';
import {Pool} from 'pg';
import path from 'node:path';
import {authenticatedAdmin} from '@/lib/supabase-auth';
import './commerciale.css';
import PairCode from './PairCode';
import {approve,issue,verifier} from '@/lib/company-link';

async function generate(_:string,form:FormData){
 'use server';
 const db=await access(true);
 try{return await issue(db,String(form.get('id')),String(form.get('previous')))}
 catch{return 'error'}
}

let pool:Pool|undefined;
const origin='https://agentic-tailor.vercel.app';
async function access(write=false){
 const h=await headers();
 const url=process.env.CENTRAL_DATABASE_URL;
 if(!url || h.get('host')!==new URL(origin).host || (write && h.get('origin')!==origin)
   || !await authenticatedAdmin(new NextRequest(origin,{headers:new Headers(h)}))) notFound();
 if(!pool){
  const u=new URL(url);
  if(u.protocol!=='postgresql:' || u.username!=='at_central.bdjwzlesqtpkydyudktu' ||
    u.host!=='aws-1-eu-west-1.pooler.supabase.com:5432'||u.pathname!=='/postgres') notFound();
  u.search='';
  u.searchParams.set('sslmode','verify-full');
  u.searchParams.set('sslrootcert',path.join(process.cwd(),'database','supabase-ca.crt'));
  pool=new Pool({connectionString:u.href,max:2,connectionTimeoutMillis:8000});
 }
 return pool;
}

async function save(form:FormData){
 'use server';
 const db=await access(true);
 const get=(k:string)=>String(form.get(k)??'').trim();
 const op=get('op'),id=get('id'),name=get('name'),rev=get('revision');
 let result='error', selected=get('azienda');
 try{
  let count=0;
  if(['version','trial','withdraw'].includes(op)&&process.env.AT_AGENT_STUDIO!=='1')throw Error();
  const code=get('code'),base=Number(get('base'));
  if(op==='version'){
   const fields=get('fields').split(/\r?\n/).map(x=>x.trim()).filter(Boolean);
   if(!name||!get('instructions')||fields.some(x=>x.length>80)||new Set(fields.map(x=>x.toLowerCase())).size!==fields.length)throw Error();
   count=(await db.query(`INSERT INTO central.agent_versions(code,version,name,instructions,fields)
   SELECT $1,$2::int+1,$3,$4,$5 WHERE $2::int=(SELECT coalesce(max(version),0) FROM central.agent_versions WHERE code=$1)`,
   [code,base,name,get('instructions'),fields])).rowCount??0;
  }
  if(op==='trial'){
   count=(await db.query(base===0?
    'INSERT INTO central.agent_trials(installation_id,code,version) SELECT id,$2,$3 FROM central.installations WHERE id=$1 AND NOT suspended AND key_hash IS NOT NULL':
    'UPDATE central.agent_trials t SET version=$3,sent_at=now() FROM central.installations i WHERE i.id=$1 AND NOT i.suspended AND i.key_hash IS NOT NULL AND t.installation_id=i.id AND t.code=$2 AND t.version=$4',
    base===0?[id,code,get('version')]:[id,code,get('version'),base])).rowCount??0;
  }
  if(op==='withdraw')count=(await db.query('DELETE FROM central.agent_trials WHERE installation_id=$1 AND code=$2 AND version=$3',[id,code,base])).rowCount??0;
  if(op==='consultant'){
   const email=get('email').toLowerCase(),password=String(form.get('password')??'');
   if(email.length>254||!/^\S+@[^@\s]+\.\S+$/.test(email)||password!==form.get('confirm'))throw Error();
   const hash=await verifier(password);
   count=(await db.query(rev?
    'UPDATE central.consultant SET email=$1,verifier=$2,revision=revision+1 WHERE revision=$3':
    'INSERT INTO central.consultant(email,verifier) VALUES($1,$2)',
    rev?[email,hash,rev]:[email,hash])).rowCount??0;
  }
  if(op==='approve')count=await approve(db,id,get('request'))??0;
  if(op==='company' && name && name.length<=120)
   {
    const created=await db.query('INSERT INTO central.companies(name) SELECT $1::text WHERE NOT EXISTS (SELECT 1 FROM central.companies WHERE lower(trim(name))=lower($1)) RETURNING id',[name]);
    count=created.rowCount??0;
    if(count)selected=created.rows[0].id;
   }
  if(op==='install' && name && name.length<=120)
   count=(await db.query('INSERT INTO central.installations(company_id,name) VALUES($1,$2)',[id,name])).rowCount??0;
  if(op==='toggle'&&rev&&get('confirm')==='yes')
   count=(await db.query('UPDATE central.installations SET suspended=NOT suspended,revision=revision+1 WHERE id=$1 AND revision=$2',[id,rev])).rowCount??0;
  if(op==='enable'||op==='disable'){
   count=(await db.query('UPDATE central.entitlements SET enabled=$4,revision=revision+1 WHERE installation_id=$1 AND agent_code=$2 AND revision=$3 AND enabled<>$4',[id,get('agent'),rev,op==='enable'])).rowCount??0;
  }
  if(op==='license'){
   if(!rev&&get('formula')&&get('formula')!=='perpetual')throw Error();
   const terms=rev===''?'perpetual':get('formula'),date=terms==='perpetual'?null:get('date');
   if(!['perpetual','subscription','maintenance'].includes(terms)||(terms!=='perpetual'&&!date))throw Error();
   const args=[id,get('agent'),terms,date,get('enabled')==='on'];
   count=(await db.query(rev===''?
    'INSERT INTO central.entitlements(installation_id,agent_code,formula,deadline,enabled) VALUES($1,$2,$3,$4,$5)':
    'UPDATE central.entitlements SET formula=$3,deadline=$4,enabled=$5,revision=revision+1 WHERE installation_id=$1 AND agent_code=$2 AND revision=$6',
    rev===''?args:[...args,rev])).rowCount??0;
  }
  if(count===1)result='ok';
 }catch{result='error'}
 redirect('/commerciale?esito='+result+'&azienda='+encodeURIComponent(selected)+(['version','trial','withdraw'].includes(op)?'&studio=1':''));
}

export default async function Commerciale({searchParams}:{searchParams:Promise<{azienda?:string;esito?:string;studio?:string}>}){
 const db=await access();
 const {azienda,esito,studio}=await searchParams;
 if(studio==='1'&&process.env.AT_AGENT_STUDIO==='1')return <main className="sales"><a href="/">← Spazio personale</a> · <a href="/commerciale">Aziende e licenze</a>
 {esito&&<p role="status">{esito==='ok'?'Modifica salvata.':'Operazione non riuscita. Controlla i campi e la versione corrente.'}</p>}
 <AgentStudio db={db} save={save}/></main>;
 const companies=(await db.query('SELECT id,name FROM central.companies ORDER BY name')).rows;
 const ready=(await db.query("SELECT to_regclass('central.pairings') IS NOT NULL AS ready")).rows[0].ready;
 const consultant=ready?(await db.query('SELECT email,revision FROM central.consultant')).rows[0]:null;
 const installs=(await db.query(ready?`SELECT i.id,i.company_id,i.name,i.revision,i.suspended,i.checked_at,i.key_hash IS NOT NULL provisioned,
  p.request_id,p.computer,p.approved_at,p.expires_at<=now() expired
  FROM central.installations i LEFT JOIN central.pairings p ON p.installation_id=i.id ORDER BY i.name`:
  'SELECT id,company_id,name,revision,suspended FROM central.installations ORDER BY name')).rows;
 const agents=(await db.query('SELECT * FROM central.agents ORDER BY name')).rows;
 const licenses=(await db.query("SELECT *,to_char(deadline,'YYYY-MM-DD') AS day,deadline < (now() at time zone 'Europe/Rome')::date AS expired FROM central.entitlements")).rows;
 const chosen=companies.find(c=>c.id===azienda)??companies.find(c=>installs.some(i=>i.company_id===c.id&&licenses.some(l=>l.installation_id===i.id&&l.enabled)))??companies[0];
 const current=chosen?.id??'';
 const context=<input type="hidden" name="azienda" value={current}/>;
 const date=(day:string)=>day.split('-').reverse().join('/');
 return <main className="sales license-hub">
  <a href="/admin">← Amministrazione</a>
  <div className="hub-title"><h1>Aziende e licenze</h1><span>{companies.length} aziende · {installs.length} installazioni</span></div>
  <div className="hub-tools">{process.env.AT_AGENT_STUDIO==='1'&&<a href="/commerciale?studio=1">Creazione e rilascio agenti →</a>}
   <details><summary>＋ Nuova azienda</summary>
  <form action={save}><label>Nuova azienda<input name="name" required maxLength={120}/></label><button name="op" value="company">Registra azienda</button></form>

   </details>
  {ready&&<details><summary>Accesso consulente</summary>
   <p>Credenziali comuni alle aziende collegate. La modifica si applica alla prossima sincronizzazione.</p>
   <form action={save}>{context}
    <input type="hidden" name="revision" value={consultant?.revision??''}/>
    <label>Email consulente<input type="email" name="email" autoComplete="username" required defaultValue={consultant?.email}/></label>
    <label>Nuova password · minimo 12 caratteri<input type="password" autoComplete="new-password" name="password" minLength={12} maxLength={256} required/></label>
    <label>Ripeti password<input type="password" autoComplete="new-password" name="confirm" required/></label>
    <button name="op" value="consultant">Salva credenziali</button>
   </form>
  </details>}

  </div>
  <nav className="hub-tabs" aria-label="Seleziona azienda">{companies.map(c=><a key={c.id} aria-current={c.id===current?'page':undefined} href={'/commerciale?azienda='+c.id}>{c.name}</a>)}</nav>
  {esito&&<p role="status" className={esito==='ok'?'hub-ok':'hub-error'}>{esito==='ok'?'Modifica salvata.':'Modifica non salvata. Controlla i dati e ricarica se la versione è cambiata.'}</p>}
  {companies.filter(c=>c.id===current).map(c=><div key={c.id}>
   {installs.filter(i=>i.company_id===c.id).map(i=>{
    const assigned=licenses.filter(l=>l.installation_id===i.id);
    const available=agents.filter(a=>!assigned.some(l=>l.agent_code===a.code));
    const active=assigned.filter(l=>!i.suspended&&l.enabled&&!(l.expired&&l.formula==='subscription'));
    const controls=(code:string,revision:number|string)=><>{context}<input type="hidden" name="id" value={i.id}/><input type="hidden" name="agent" value={code}/><input type="hidden" name="revision" value={revision}/></>;
    return <section key={i.id} className="hub-install">
     <div className="hub-title"><h2>{c.name} · {i.name}</h2><span className={'hub-pill '+(i.suspended?'off':'')}>{i.suspended?'Installazione sospesa':'Installazione attiva'}</span></div>
     <p className="hub-meta">{i.approved_at?'Computer autorizzato · '+i.computer:'Computer da collegare'} · Ultima verifica {i.checked_at?new Date(i.checked_at).toLocaleString('it-IT',{dateStyle:'short',timeStyle:'short',timeZone:'Europe/Rome'}):'in attesa'}</p>
     {!i.provisioned&&<p className="hub-meta">Installazione registrata. Il collegamento del PC richiede la configurazione locale.</p>}
     <h3>Licenze assegnate · {active.length} attive su {assigned.length}</h3>
     {!assigned.length&&<p>Nessuna licenza assegnata. Puoi aggiungere un agente quando serve.</p>}
     {agents.map(a=>{
      const l=assigned.find(x=>x.agent_code===a.code);
      if(!l)return null;
      const state=!l.enabled?'Disattivato':i.suspended?'Sospeso':l.expired&&l.formula==='subscription'?'Scaduto':'Attivo';
      return <div key={a.code} className="hub-license">
       <div className="hub-row">
        <b>{a.name}</b>
        <span className={'hub-pill '+(state==='Attivo'?'':'off')}>{state}</span>
        <span>{l.formula==='perpetual'?'Perpetua':l.formula==='maintenance'?'Perpetua · manutenzione'+(l.expired?' scaduta':' fino al'):'Abbonamento fino al'} {l.day&&date(l.day)}</span>
        <form action={save}>{controls(a.code,l.revision)}
         <button className={l.enabled?'hub-stop':''} name="op" value={l.enabled?'disable':'enable'} aria-label={(l.enabled?'Disattiva ':'Attiva ')+a.name+' per '+c.name}>{l.enabled?'Disattiva':'Attiva'}</button>
        </form>
       </div>
       <details><summary>Modifica licenza</summary>
        <form action={save}>{controls(a.code,l.revision)}
         <input type="hidden" name="enabled" value={l.enabled?'on':'off'}/>
         <label>Formula<select name="formula" defaultValue={l.formula}><option value="perpetual">Perpetua</option><option value="subscription">Abbonamento</option><option value="maintenance">Perpetua + manutenzione</option></select></label>
         <label>Fine abbonamento o manutenzione<input type="date" name="date" defaultValue={l.day??''}/></label>
         <button name="op" value="license">Salva modifiche</button>
        </form>
        <small>La data è obbligatoria per abbonamento e manutenzione. Alla fine della manutenzione resta la licenza perpetua.</small>
       </details>
      </div>
     })}
     {assigned.length>0&&<p className="hub-meta">Le modifiche si applicano alla prossima verifica locale. La disattivazione conserva i dati.</p>}
     {!!available.length&&<details className="hub-more" open={!assigned.length}><summary>Assegna una licenza · {available.length} agenti disponibili</summary>
      <form action={save}>{context}<input type="hidden" name="id" value={i.id}/><label><input type="checkbox" name="enabled"/> Attiva subito</label>
       <label>Agente<select name="agent" required defaultValue=""><option disabled value="">Scegli agente</option>{available.map(a=><option key={a.code} value={a.code}>{a.name}</option>)}</select></label>
       <button name="op" value="license">Assegna licenza perpetua</button>
      </form><small>La prima licenza è perpetua. Senza la spunta resta disattivata. Il pacchetto software si installa separatamente.</small>
     </details>}
     <details className="hub-more" open={Boolean(i.provisioned&&!i.approved_at)}><summary>Gestisci installazione e computer</summary>
    {ready&&i.provisioned&&<div>
     <h4>Collegamento del computer</h4>
     {i.approved_at?<p>Autorizzato · {i.computer}</p>:i.suspended?<p>Installazione sospesa</p>:!consultant?<p>Configura prima le credenziali del consulente.</p>:<>
      {i.expired?<p>Richiesta scaduta</p>:i.computer?<form action={save}>{context}
       <input type="hidden" name="id" value={i.id}/><input type="hidden" name="request" value={i.request_id}/>
       <button name="op" value="approve">Autorizza {i.computer} per {c.name} · {i.name}</button>
      </form>:i.request_id?<p>In attesa del computer. Ricarica dopo aver inserito il codice.</p>:null}
      <PairCode company={current} key={i.request_id??i.id} action={generate} id={i.id} previous={i.request_id??''}/>
     </>}
    </div>}

      <form action={save}>{context}<input type="hidden" name="id" value={i.id}/><input type="hidden" name="revision" value={i.revision}/>
       {i.suspended&&<input type="hidden" name="confirm" value="yes"/>}{!i.suspended&&<label><input type="checkbox" name="confirm" value="yes" required/> Confermo il blocco dell’intera installazione</label>}
       <button className={i.suspended?'':'hub-stop'} name="op" value="toggle">{i.suspended?'Riattiva':'Sospendi'} installazione</button>
      </form>
     </details>
    </section>
   })}
   <details className="hub-more" open={!installs.some(i=>i.company_id===c.id)}><summary>＋ Aggiungi installazione a {c.name}</summary>
   <form action={save}>{context}<input type="hidden" name="id" value={c.id}/><label>Nome installazione<input name="name" required maxLength={120}/></label><button name="op" value="install">Aggiungi installazione</button></form>

   </details>
  </div>)}
  {!chosen&&<p>Registra la prima azienda per iniziare.</p>}
 </main>
}
