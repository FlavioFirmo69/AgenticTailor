import {steps,progress,modes} from './company-setup.mjs';
export const esc=value=>String(value??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
const palette=c=>/^#[a-f0-9]{6}$/i.test(c)?c:'#17365d';
function ink(color){
 const [r,g,b]=color.slice(1).match(/../g).map(x=>parseInt(x,16)/255).map(v=>v<=.04045?v/12.92:((v+.055)/1.055)**2.4);
 return .2126*r+.7152*g+.0722*b>.179?'#000':'#fff';
}
export function theme(data){
 const primary=palette(data.primary),accent=palette(data.accent??'#11675e');
 return `
 :root{--primary:${primary};--accent:${accent};--ink:${ink(primary)};--contrast:${ink(accent)}}
 button:not(.soft),.brand b,.cta{background:var(--primary);color:var(--ink)}
 header{border-top:4px solid var(--primary)}.logo{max-width:145px;max-height:52px;object-fit:contain}
 .wizard{max-width:1080px;padding:14px 24px;margin:0 auto}.wizard h1{margin:8px 0 4px;font-size:clamp(24px,2.4vw,30px)}
 body:has(.wizard) header{padding-block:8px}
 .wizard progress{display:block;margin-top:6px}
 .wizard p{margin:6px 0 12px}.wizard .hint{margin:10px 0 0;font-size:13px}
 .wizard article{margin:8px 0;padding:12px}.wizard article p{margin-bottom:0}
 .wizard .steps a:last-child{border-top:1px solid #d5dfeb;border-radius:0;margin-top:8px;padding-left:54px}
 .steps a:last-child[aria-current]{color:var(--contrast);background:var(--accent)}
 .steps a:last-child[aria-current] small{color:inherit}
 .wizard section{min-width:0;padding:18px 22px}.wizard h2{margin:3px 0 8px}
 .wizardGrid{display:grid;grid-template-columns:246px minmax(0,1fr);gap:18px;margin-top:14px}
 .steps a{display:flex;align-items:center;gap:12px;padding:9px 10px;text-decoration:none;border-radius:12px;margin-bottom:5px}
 .steps a[aria-current],.steps a:hover{background:white;box-shadow:0 2px 6px #1635590c}
 .steps b{display:grid;place-items:center;background:#e2eaf4;border-radius:50%;width:32px;height:32px}
 .steps .done b,.steps a[aria-current] b{color:var(--contrast);background:var(--accent)}
 .steps small{display:block;font-size:10px}.wizard progress,.setup progress{width:100%;height:9px;accent-color:var(--accent)}
 .wizard label{display:block;font-weight:600}.wizard input,.wizard textarea,.wizard select{font-weight:400;padding:7px 10px;margin:3px 0 10px}
 .wizard textarea{min-height:64px;height:76px;resize:vertical}.wizard label{min-width:0}
 .wizard .identity{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));column-gap:16px}
 .wizard input[type=color]{height:52px;padding:5px}.wizard input[type=checkbox]{display:inline;width:auto;margin-right:8px}
 .wizard .actions{margin-top:6px;padding-top:12px;border-top:1px solid #dfe7ef}
 .duo{display:grid;grid-template-columns:1fr 1fr;gap:14px}.wizard :is(input,textarea,select):focus{outline:2px solid var(--accent)}
 .cta{display:inline-block;border-radius:10px;text-decoration:none;padding:10px 16px;font-weight:600}
 .wizard p,.setup p{color:#486079}.wizard .tag{display:inline-block}.wizard .row a{font-weight:600}
 .wizard .preview{border-top:5px solid var(--primary)}
 .wizard form:has(option[value=guide]:checked) .provider{display:none}
 @media(max-width:780px){.wizard .identity{grid-template-columns:1fr}.wizard .steps a:last-child{border:0;margin-top:0;padding:9px 10px}.wizard section{padding:16px}.wizard{padding:12px;margin:0 auto}.wizardGrid{grid-template-columns:1fr;gap:8px}.steps{display:flex;overflow:auto}.steps a{flex:none}.steps small{display:none}.duo{grid-template-columns:1fr;gap:0}.wizard .row{gap:16px}}
 `;
}
export const logoHTML=data=>data.logo?'<img class="logo" alt="Logo aziendale" src="data:image/png;base64,'+esc(data.logo)+'">':'';
export const passwords='<label>Password · minimo 12 caratteri<input type="password" name="password" autocomplete="new-password" minlength="12" maxlength="256" required></label><label>Ripeti password<input type="password" name="confirm" autocomplete="new-password" minlength="12" maxlength="256" required></label>';
export function setupLink(data,admin){
 const {count,next}=progress(data,admin);
 return `<article class="setup"><div class="row"><strong>Configurazione aziendale</strong><small>${count} / 5</small></div>
 <progress value="${count}" max="5"></progress>
 <p>${count===5?'Configurazione completata':esc(steps[next-1])+' · prossimo passaggio'}</p>
 <a class="cta" href="/configura?step=${next}">${count===5?'Rivedi impostazioni':count?'Riprendi':'Inizia configurazione'}</a></article>`;
}
export function wizard(data,admin,p,step,draft){
 const {count,done,skipped}=progress(data,admin);
 const deferred=skipped.filter(Boolean).length;
 const prior=(key,value)=>typeof draft?.get(key)==='string'?draft.get(key):value;
 const input=(key,label,value,max=100,required=false,type='text')=>`<label>${label}<input type="${type}" name="${key}" value="${esc(prior(key,value))}" maxlength="${max}" ${required?'required':''}></label>`;
 const area=(key,label,max=4000,required=false)=>`<label>${label}<textarea name="${key}" rows="4" maxlength="${max}" ${required?'required':''}>${esc(prior(key,data[key]))}</textarea></label>`;
 const ai=data.ai??{};
 const fields=[
  `<p>Il nome visibile appare anche nella pagina di accesso. Il collegamento alla licenza resta associato a ${esc(p.n)}.</p>
   <div class="identity">${input('displayName','Nome visibile *',data.displayName??p.n,100,true)}
   ${input('legalName','Ragione sociale',data.legalName,160)}
   ${input('address','Sede',data.address,240)}${input('taxId','Partita IVA o codice fiscale',data.taxId,32)}</div>`,
  `<article class="row preview">${logoHTML(data)}<strong>${esc(data.displayName??p.n)}</strong><span>Anteprima salvata</span></article>
   <label>Logo · PNG o JPEG, massimo 2 MB<input type="file" name="logo" accept="image/png,image/jpeg"></label>
   ${data.logo?'<label><input type="checkbox" name="removeLogo">Rimuovi il logo attuale</label>':''}
   <p>Puoi mantenere i colori predefiniti e aggiungere il logo in seguito.</p>
   <div class="duo">${input('primary','Colore principale',data.primary??'#17365d',7,true,'color')}${input('accent','Colore secondario',data.accent??'#11675e',7,true,'color')}</div>`,
  `<p>Descrivi il lavoro dell’azienda. L’amministratore potrà aggiornare le informazioni descrittive.</p>
   ${input('sector','Settore *',data.sector,4000,true)}${area('description','Attività, prodotti e servizi *',4000,true)}
   ${area('organization','Organizzazione e reparti')}${area('about','Informazioni aggiuntive · Markdown',8000)}
   <hr>${area('rules','Istruzioni riservate al consulente · Markdown')}`,
  admin?`<article><strong>${esc(admin.name)}</strong><p>${esc(admin.email)}</p><span class="tag">${admin.temporary?'Cambio password in attesa':'Account attivo'}</span></article>`:
   `<p>Crea un account locale distinto dal consulente. Comunica la password temporanea all’amministratore tramite un canale sicuro. Dovrà cambiarla al primo accesso.</p>
   ${input('name','Nome e cognome *','',100,true)}${input('email','Email aziendale *','',254,true,'email')}${passwords}`,
  `<p>La guida locale resta disponibile senza agenti attivi. Questo passaggio salva la configurazione. Non esegue richieste al provider.</p>
   <label>Modalità<select name="mode">${Object.entries(modes).map(([v,label])=>`<option value="${v}" ${prior('mode',ai.mode)===v?'selected':''}>${label}</option>`).join('')}</select></label>
   <div class="provider">${input('endpoint','Indirizzo base API compatibile OpenAI',ai.endpoint,500,false,'url')}
   ${input('model','Nome del modello',ai.model,160)}
   <label>Chiave API · facoltativa per il modello locale<input type="password" name="apiKey" maxlength="4096" autocomplete="off"></label>
   <p class="hint">Per un modello locale usa localhost o 127.0.0.1. Per i servizi remoti usa HTTPS. La chiave viene cifrata prima del salvataggio.</p></div>
   ${ai.secret?'<p>Chiave già salvata. Lascia vuoto per conservarla a parità di servizio e indirizzo. Passando alla sola guida locale verrà rimossa.</p>':''}`
 ];
 const summary=step===6;
 return `<main class="wizard"><div class="row"><a href="/">← Torna allo spazio aziendale</a><a href="/admin">Amministrazione</a></div>
 <h1>Configurazione aziendale</h1><div class="row"><span>${esc(p.n)} · Installazione locale</span><strong>${count} di 5${deferred?' · '+(count-deferred)+' completati, '+deferred+(deferred===1?' saltato':' saltati'):' completati'}</strong></div>
 <progress value="${count}" max="5"></progress>
 <div class="wizardGrid"><div class="steps">${[...steps,'Riepilogo'].map((label,i)=>`<a href="/configura?step=${i+1}" class="${done[i]?'done':''}" ${step===i+1?'aria-current="step"':''}>${i===steps.length?'':'<b>'+(done[i]?'✓':i+1)+'</b>'}<span>${label}<small>${i===5?'Verifica finale':done[i]?'Completato':skipped[i]?'Saltato':'Da completare'}</small></span></a>`).join('')}</div>
 <section>${summary?`<small>Riepilogo</small><h2>${count===5?'Configurazione completata':'Puoi riprendere in qualsiasi momento'}</h2>
 ${[data.displayName,data.primary?(data.logo?'Logo e colori':'Colori senza logo'):null,data.sector,admin?.email,modes[ai.mode]].map((v,i)=>`<article><div class="row"><strong>${steps[i]}</strong><a href="/configura?step=${i+1}">${done[i]?'Rivedi':'Completa'}</a></div><p>${esc(skipped[i]?'Saltato · puoi completarlo in seguito':v||'Da completare')}</p></article>`).join('')}
 <p>Nessun agente attivo. La guida locale resta disponibile.</p><a class="cta" href="/">Vai alla home</a>`:
 `<small>Passaggio ${step} di 5</small><h2>${steps[step-1]}</h2>
 <form hidden id="skip-step" method="post" action="/configura?step=${step}"><input type="hidden" name="version" value="${data.version??0}"><input type="hidden" name="action" value="skip"></form>
 <form method="post" autocomplete="off" action="/configura?step=${step}" ${step===2?'enctype="multipart/form-data"':''}>
 <input type="hidden" name="version" value="${data.version??0}">
 ${fields[step-1]}<div class="row actions">
 ${step>1?`<a href="/configura?step=${step-1}">Indietro</a>`:''}
 ${done[step-1]||skipped[step-1]?`<a href="/configura?step=${step+1}">Prosegui senza modifiche</a>`:'<button type="submit" class="soft" form="skip-step">Salta per ora</button>'}
 ${step===4&&admin?'':'<button>'+(step===4?'Crea amministratore':step===5?'Salva e riepiloga':'Salva e continua')+'</button>'}</div>
 <p class="hint">* Campi richiesti per salvare questo passaggio. I passaggi salvati restano disponibili anche se esci.</p></form>`}
 </section></div></main>`;
}
