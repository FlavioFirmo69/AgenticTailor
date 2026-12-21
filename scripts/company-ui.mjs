import {randomBytes} from 'node:crypto';
import {brandLink,brandStyles,serveBrand} from './company-brand.mjs';
import {hostname} from 'node:os';
import {policy} from './company-policy.mjs';
import {esc,theme,logoHTML,passwords,setupLink,wizard} from './company-wizard.mjs';
import {saveStep,Invalid,encodePassword,progress,field} from './company-setup.mjs';
const style=`
*{box-sizing:border-box}body{margin:0;font:15px/1.55 system-ui;color:#172e50;background:#f3f6fa}button,input,textarea,select{font:inherit;border:1px solid #ccd6e2;padding:11px 15px;border-radius:10px;color:inherit;background:white;max-width:100%}button{background:#17365d;color:white;border:0;cursor:pointer;font-weight:600}button:hover,a:hover{opacity:.8}a{color:inherit}input,textarea,select{display:block;width:100%;margin:5px 0 16px}small{font-size:11px;text-transform:uppercase;letter-spacing:1.6px;font-weight:700;color:#57718c}h1,h2,h3{line-height:1.22;letter-spacing:-.03em}h1{font-size:clamp(26px,3vw,38px)}p{overflow-wrap:anywhere;white-space:pre-wrap}header,section,article{background:white;border:1px solid #dde5ef;border-radius:18px;padding:24px}header,.row{display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap}header{border-radius:0;padding:16px 3vw}.brand{font-size:20px;letter-spacing:-.6px}.brand b{display:inline-grid;place-items:center;background:#17365d;color:white;width:40px;height:40px;border-radius:12px;margin-right:10px;font-size:15px}.gate{max-width:520px;margin:6vh auto;padding:20px}.gate section{box-shadow:0 12px 40px #1939570a;padding:32px}.tag{color:#106659;background:#e3f5ef;border-radius:20px;padding:6px 12px;font-size:13px}.grid{display:grid;grid-template-columns:230px minmax(0,1fr) auto;gap:20px;margin:24px auto;max-width:1540px;padding:0 2vw}nav a{display:block;text-decoration:none;padding:12px;border-radius:10px;margin-bottom:5px}nav a:hover,nav a.active{background:#e2ebf6}aside{width:280px}details{margin-top:20px}summary{cursor:pointer;font-weight:600}.soft,article{background:#f4f7fc;color:#254367}.msg{background:#fff3d8;padding:12px 20px;margin:0}article{margin:12px 0;padding:16px}.mine{margin-left:12%;background:#e4edf9}.chat{min-height:44vh}section>h1:first-child{margin-top:0}@media(max-width:980px){.grid{grid-template-columns:180px minmax(0,1fr)}aside{grid-column:1/-1;width:auto}}@media(max-width:680px){.grid{display:block;padding:0 12px;margin:12px auto}nav{display:flex;overflow:auto}nav a{white-space:nowrap}section,aside{margin-bottom:14px;padding:18px}.gate{margin:2vh auto}.gate section{padding:20px}}
`;
function page(title,body,notice,brand){
 title=brand.displayName??title;
 return `<!doctype html><html lang="it"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>${esc(title)} · AgenticTailor</title><style>${style}${theme(brand)}${brandStyles}</style></head><body>
 <header>${brandLink}<div class="row">${logoHTML(brand)}<strong>${esc(title)}</strong></div></header>
 ${notice?'<p role="status" class="msg">'+esc(notice)+'</p>':''}${body}</body></html>`;
}
const check='<form method="post" action="/check"><button class="soft">Verifica ora</button></form>';
import {context,home} from './company-home.mjs';
import {handleCad} from './company-cad.mjs';
import {homeAction} from './company-home-domain.mjs';
export function localUI({access,db,p,read,refresh,tickets,key,cad:initialCad,getCad=()=>initialCad}){
 const cookie='at_'+p.port;
 return async function handle(req,res){
  if(serveBrand(req,res))return;
  const row=await read(),status=policy(row),account=await access.read();
  const token=(req.headers.cookie??'').split('; ').find(x=>x.startsWith(cookie+'='))?.slice(cookie.length+1);
  const post=req.method==='POST',url=new URL(req.url,'http://127.0.0.1');
  const redirect=(to,session)=>{if(session!==undefined)res.setHeader('Set-Cookie',cookie+'='+session+'; Path=/; HttpOnly; SameSite=Strict'+(session?'':'; Max-Age=0'));res.writeHead(303,{Location:to}).end()};
  const brand=(await db.query("SELECT data->>'displayName' AS \"displayName\",data->>'logo' AS logo,data->>'primary' AS \"primary\",data->>'accent' AS accent FROM company.preferences WHERE id=$1",[p.id])).rows[0];
  const send=(content,notice)=>{res.writeHead(200,{'Content-Type':'text/html; charset=utf-8'});res.end(page(p.n,content,notice,brand))};
  let form=new URLSearchParams(),cadBody;
  if(post){
   const type=req.headers['content-type']??'';
   const upload=req.url==='/configura?step=2'&&type.startsWith('multipart/form-data;');
   const cadJson=url.pathname==='/api/cad-library'&&type.split(';')[0]==='application/json';
   if(req.headers.origin!=='http://127.0.0.1:'+p.port||(!cadJson&&!upload&&type!=='application/x-www-form-urlencoded'))return res.writeHead(403).end();
   if(upload&&(access.role(token)!=='consultant'||!access.valid(token,account.revision)))return res.writeHead(403).end();
   let size=0;const chunks=[];
   for await(const part of req){
    size+=part.length;
    if(size>(upload?2200000:180000))return res.writeHead(413,{'Content-Type':'text/plain; charset=utf-8'}).end('File o modulo troppo grande. Torna indietro e riduci le dimensioni.');
    chunks.push(part);
   }
   const bytes=Buffer.concat(chunks);
   try{if(cadJson)cadBody=JSON.parse(bytes.toString());else form=upload?await new Response(bytes,{headers:{'Content-Type':type}}).formData():new URLSearchParams(bytes.toString())}
   catch{return res.writeHead(400).end('Modulo non valido')}
   if(req.url==='/logout'){access.logout(token);return redirect('/','')}
   if(req.url==='/check'){await refresh();return redirect('/')}
  }else if(req.method!=='GET')return res.writeHead(405).end();
  const gate=content=>'<main class="gate"><section><small>Installazione locale · '+esc(hostname())+'</small><h1>'+esc(brand.displayName??p.n)+'</h1>'+content+'</section></main>';
  if(status.state==='Bloccata'){access.logout(token);return send(gate('<p>Accesso sospeso. Verifica la licenza per ripristinarlo.</p>'+check))}
  const messages={retry:'Codice non accettato o servizio indisponibile.',waiting:'Conferma il computer nella gestione centrale e riprova.',login:'Accesso non riuscito. Dopo cinque errori attendi un minuto.',saved:'Modifiche salvate.',conflict:'I dati sono cambiati. Controlla la versione corrente.'};
  const notice=messages[url.searchParams.get('msg')];
  if(!account.email){
   if(post&&req.url==='/pair'){
    const code=(form.get('code')??'').trim().toUpperCase();
    if(!/^[A-F0-9]{32}$/.test(code))return redirect('/?msg=retry');
    return redirect(await access.sync(code).catch(()=>false)?'/':'/?msg=retry');
   }
   if(post&&req.url==='/confirm'&&account.requested)return redirect(await access.sync().catch(()=>false)?'/':'/?msg=waiting');
   return send(gate(`<span class="tag">Licenza · ${esc(status.state)}</span>
    ${account.requested?'<h2>In attesa di conferma</h2><p>Autorizza questo computer da Aziende e licenze nel Personale.</p><form method="post" action="/confirm"><button>Controlla autorizzazione</button></form>':'<h2>Collega il computer</h2>'}
    <p>Genera un codice in Amministrazione → Aziende e licenze. Completa il collegamento entro 15 minuti.</p>
    <form method="post" action="/pair"><label>Codice monouso<input name="code" autocomplete="one-time-code" maxlength="32" required></label><button>Invia richiesta</button></form><hr>${check}`),notice);
  }
  if(tickets&&req.url==='/panel'&&!post){
   const nonce=randomBytes(18).toString('base64');
   res.setHeader('Content-Security-Policy',"default-src 'none'; script-src 'nonce-"+nonce+"'; frame-ancestors 'none'; form-action 'self'; base-uri 'none'");
   res.writeHead(200,{'Content-Type':'text/html; charset=utf-8','X-Panel-Instance':tickets.instance});
   return res.end(`<!doctype html><html lang="it"><title>AgenticTailor</title><form method="post" action="/panel-login"><input type="hidden" name="ticket"></form><script nonce="${nonce}">const t=location.hash.slice(1);history.replaceState(null,'','/panel');if(t){document.forms[0].elements.ticket.value=t;document.forms[0].submit()}else location.replace('/')</script></html>`);
  }
  if(tickets&&post&&req.url==='/panel-login'){
   if(!tickets.consume(form.get('ticket')??'',account.revision))return redirect('/?msg=login');
   access.logout(token);
   return redirect('/',access.openSession(account.revision));
  }
  const adminUser=await access.administrator();
  const isAdmin=access.role(token)==='admin';
  if(!access.valid(token,isAdmin?adminUser?.revision:account.revision,url.pathname!=='/agents/status')){
   if(post&&req.url==='/login'){
    const session=await access.login(form.get('email')??'',form.get('password')??'');
    return session?redirect('/',session):redirect('/?msg=login');
   }
   return send(gate('<h2>Accedi al tuo spazio</h2><form method="post" action="/login"><label>Email<input name="email" type="email" autocomplete="username" required></label><label>Password<input type="password" name="password" autocomplete="current-password" required></label><button>Accedi</button></form>'),notice);
  }
  if(isAdmin&&adminUser.temporary){
   const change=gate('<h2>Scegli la tua password</h2><p>Al primo accesso sostituisci la password temporanea.</p><form method="post" action="/password">'+passwords+'<button>Salva e accedi di nuovo</button></form><form method="post" action="/logout"><button class="soft">Esci</button></form>');
   if(post&&req.url==='/password'){
    try{
     const hash=await encodePassword(form,adminUser.verifier);
     const updated=await db.query('UPDATE company.administrator SET verifier=$1,temporary=false,revision=revision+1 WHERE id=$2 AND revision=$3 AND temporary',[hash,p.id,adminUser.revision]);
     access.logout(token);
     return redirect(updated.rowCount?'/?msg=saved':'/?msg=conflict','');
    }catch(error){if(error instanceof Invalid)return send(change,error.message);throw error}
   }
   return send(change);
  }
  const cad=getCad();
  const cadActive=Boolean(cad&&status.agents.includes('cad-blocks')&&(await db.query("SELECT enabled FROM company.assignments WHERE agent='cad-blocks'")).rows[0]?.enabled);
  if(req.method==='GET'&&url.pathname==='/agents/status'){
   res.writeHead(200,{'Content-Type':'application/json'});
   return res.end(JSON.stringify({cadActive}));
  }
  if(['/blocchi-cad','/api/cad-library','/cad/client.js','/cad/client.css'].includes(url.pathname)){
   if(!cadActive){res.writeHead(403,{'Content-Type':'application/json'});return res.end(JSON.stringify({error:'Blocchi CAD non abilitato.'}))}
   return handleCad(req,res,url,cadBody,cad,p);
  }
  if(isAdmin&&url.pathname==='/configura')return res.writeHead(403).end('Accesso riservato al consulente');
  const pref=(await db.query('SELECT data FROM company.preferences WHERE id=$1',[p.id])).rows[0].data;
  const version=pref.version??0;
  const hidden='<input type="hidden" name="version" value="'+version+'">';
  if(url.pathname==='/configura'){
   const step=Number(url.searchParams.get('step')??progress(pref,adminUser).next);
   if(!Number.isInteger(step)||step<1||step>6)return res.writeHead(404).end();
   if(post){
    try{
     const saved=await saveStep({db,p,data:structuredClone(pref),form,step,account,admin:adminUser,key});
     return redirect('/configura?step='+(saved?step+1:step)+'&msg='+(saved?'saved':'conflict'));
    }catch(e){
     if(e instanceof Invalid)return send(wizard(pref,adminUser,p,step,form),e.message);
     if(e.code==='23505')return redirect('/configura?step=4&msg=conflict');
     throw e;
    }
   }
   return send(wizard(pref,adminUser,p,step),notice);
  }
  const ctx=context(pref,isAdmin,adminUser,account,p,url);
  ctx.cadActive=cadActive;
  const {chat,personal,own:chats}=ctx;
  if(url.searchParams.has('chat')&&!chat)return res.writeHead(404).end('Chat non disponibile');
  if(post){
   let target='/';
   if(req.url==='/profile'){
    if(isAdmin&&form.has('rules'))return res.writeHead(403).end();
    try{
     for(const k of ['sector','description','organization','about','rules']){
      if(form.has(k))pref[k]=field(form,k,k==='about'?8000:4000);
     }
    }catch(e){if(e instanceof Invalid)return res.writeHead(400).end('Dati non validi');throw e}
    target='/admin';
   }else{
    try{target=homeAction(ctx,url.pathname,form)}
    catch(e){
     if(e instanceof Invalid)return res.writeHead(403,{'Content-Type':'text/plain; charset=utf-8'}).end(e.message);
     throw e;
    }
   }
   pref.version=version+1;
   const update=await db.query("UPDATE company.preferences SET data=$1 WHERE id=$2 AND coalesce((data->>'version')::int,0)=$3",[pref,p.id,form.get('version')]);
   return redirect(update.rowCount?target:'/?msg=conflict');
  }
  if(url.pathname==='/'){
   const nonce=randomBytes(18).toString('base64');
   res.setHeader('Content-Security-Policy',"default-src 'none'; script-src 'nonce-"+nonce+"'; connect-src 'self'; img-src 'self' data:; style-src 'unsafe-inline'; frame-ancestors 'none'; form-action 'self'; base-uri 'none'");
   return send(home(ctx,hidden,nonce),notice);
  }
  if(url.pathname!=='/admin')return res.writeHead(404).end();
  const content=`
<h1>Amministrazione</h1>${isAdmin?'':setupLink(pref,adminUser)}<article><strong>Licenza · ${esc(status.state)}</strong><p>Ultima verifica · ${row.license?new Date(row.license.checked_at).toLocaleString('it-IT',{timeZone:'Europe/Rome'}):'in attesa'}</p>${check}</article>
  ${cadActive?'<article><a href="/blocchi-cad">Blocchi CAD · v1.0.0 →</a></article>':''}
  <h2>Profilo aziendale</h2><form action="/profile" method="post">${hidden}
  <label>Settore<input name="sector" value="${esc(pref.sector)}"></label><label>Attività, prodotti e servizi<textarea rows="4" name="description">${esc(pref.description)}</textarea></label>
  <label>Organizzazione e reparti<textarea name="organization" maxlength="4000">${esc(pref.organization)}</textarea></label>
  <label>Informazioni aggiuntive · Markdown<textarea name="about" maxlength="8000">${esc(pref.about)}</textarea></label>
  ${isAdmin?'':'<label>Istruzioni riservate al consulente · Markdown<textarea rows="5" name="rules">'+esc(pref.rules)+'</textarea></label>'}<button>Salva profilo</button></form>`;
  send(`<main class="grid"><nav><a href="/" class="active">＋ Nuova chat</a><a href="/admin">Amministrazione</a>${isAdmin?'':'<a href="/configura">Configurazione</a>'}
  ${chats.map(c=>'<a href="/?chat='+c.id+'">'+esc(c.title)+'</a>').join('')}
  <form method="post" action="/logout"><button class="soft">Esci</button></form></nav><section>${content}</section>
  ${personal.closed?'':'<aside><section><small>Riepilogo</small><h2>'+esc(pref.displayName??p.n)+'</h2><p>'+esc(pref.sector)+'</p><p>'+esc(isAdmin?adminUser.email:account.email)+'</p><span class="tag">'+(isAdmin?'Amministratore':'Consulente')+'</span><hr><h3>Configurazione</h3><p>'+(pref.description?'Profilo compilato':'Profilo da completare')+'</p><p>Nessun agente attivo</p><a href="/admin">Gestisci azienda →</a></section></aside>'}</main>`,notice);
 };
}
