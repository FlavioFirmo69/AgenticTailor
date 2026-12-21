import {emblem} from './company-brand.mjs';
import {esc,setupLink} from './company-wizard.mjs';
import {progress} from './company-setup.mjs';
import {boardItems,listChats,widgets} from './company-home-domain.mjs';
import {readFileSync} from 'node:fs';

const css=readFileSync(new URL('./company-home.css',import.meta.url),'utf8');
const client=readFileSync(new URL('./company-home-client.js',import.meta.url),'utf8');
const paths={
 plus:'M12 5v14M5 12h14',search:'M17 10a7 7 0 1 1-14 0 7 7 0 1 1 14 0M15 15l6 6',
 chat:'M4 3h16v13H9l-5 5z',archive:'M3 4h18v4H3zM5 8v12h14V8m-9 4h4',
 users:'M14 8a4 4 0 1 1-8 0 4 4 0 1 1 8 0M3 20v-2q0-4 7-4t7 4v2M17 5q5 3 0 6m2 3q3 1 3 5',
 board:'M4 3h16v18H4zM8 8h8M8 12h8M8 16h4',panel:'M2 4h20v16H2zM15 4v16',
 settings:'M4 6h5m5 0h6M4 12h9m5 0h2M4 18h3m5 0h8M9 4v4m5 2v4m-6 2v4',
 company:'M3 21h18M5 21V4h10v17m0-12h5v12M8 8h4m-4 4h4m-4 4h4',
 exit:'M10 4H4v16h6m-1-8h12m-5-5 5 5-5 5',arrow:'M12 20V4m-7 7 7-7 7 7',
 menu:'M3 6h18M3 12h18M3 18h18',close:'M5 5l14 14M19 5 5 19',
 bell:'M4 17h16l-2-4V9a6 6 0 0 0-12 0v4zM10 20q2 2 4 0',
 shield:'M12 2 4 5v7q0 6 8 10 8-4 8-10V5zM8 12l3 3 5-6',
 today:'M4 5h16v15H4zM8 3v4m8-4v4M4 10h16',account:'M16 8a4 4 0 1 1-8 0 4 4 0 1 1 8 0M4 21q0-7 8-7t8 7',
};
function icon(k){return `<svg aria-hidden="true" width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="${paths[k]}"/></svg>`}
const date=t=>new Date(t).toLocaleDateString('it-IT',{day:'numeric',month:'short',timeZone:'Europe/Rome'});
const dialog=(id,title,body)=>`<dialog id="${id}" aria-label="${title}"><div class="row"><h2>${title}</h2><button class="soft" type="button" data-close aria-label="Chiudi">${icon('close')}</button></div>${body}</dialog>`;
export function context(pref,isAdmin,adminUser,account,p,url){
 const {own,shared:others}=listChats(pref,isAdmin,adminUser);
 const id=url.searchParams.get('chat');
 const chat=[...own,...others].find(c=>c.id===id);
 const view=url.searchParams.get('view');
 const tab=chat?(chat.archived?'archive':others.includes(chat)?'shared':'home'):['shared','archive','board'].includes(view)?view:'home';
 const personal=isAdmin?(pref.adminSpace??={}):pref;
 return {pref,personal,isAdmin,adminUser,account,own,others,tab,chat,shared:others.includes(chat),name:pref.displayName??p.n,
 current:chat?'/?chat='+chat.id:tab==='home'?'/':'/?view='+tab};
}
export function home(ctx,hidden,nonce){
 const {pref,personal,isAdmin,adminUser,account,own,others,tab,chat,shared,name,current}=ctx;
 const role=isAdmin?'Amministratore':'Consulente',email=isAdmin?adminUser.email:account.email;
 const recipient=isAdmin?'Consulente':adminUser?.name;
 const layout=personal.layout??{},order=layout.order??Object.keys(widgets);
 const visible=layout.visible??order;
 const posts=boardItems(pref),seen=personal.seen??[],unread=posts.filter(p=>!seen.includes(p.id));
 const search=tab==='archive'?own.filter(c=>c.archived):tab==='shared'?others:own.filter(c=>!c.archived);
 const list=[...search].sort((a,b)=>(b.updated??0)-(a.updated??0));
 const qs=current.slice(1);
 const form=(action,body)=>`<form method="post" action="/${action}${qs}">${hidden}${body}</form>`;
 const link=(key,label,href)=>`<a class="item ${href===current?'selected':''}" href="${href}">${icon(key)}${label}</a>`;
 const chatLink=c=>`<a class="item thread ${chat===c?'selected':''}" href="/?chat=${c.id}">${icon(c.share?'users':'chat')}<span>${esc(c.title)}</span></a>`;
 const filters=[['home','Recenti','/'],['shared','Condivise','/?view=shared'],['archive','Archiviate','/?view=archive']];
 const nav=`<nav id="rail" aria-label="Menu aziendale">
 <a href="/" class="cta new">${icon('plus')}Nuova chat</a>
 <label class="find">${icon('search')}<input type="search" aria-label="Cerca nelle chat" placeholder="Cerca nelle chat"></label>
 <div class="filters">${filters.map(([id,text,href])=>`<a class="${id===tab?'chosen':''}" href="${href}">${text}</a>`).join('')}</div>
 <div class="history">${list.map(c=>`<div data-search="${esc([c.title,...c.messages.flatMap(m=>m.slice(0,2))].join(' '))}">${chatLink(c)}</div>`).join('')}
 <p id="empty" ${list.length?'hidden':''}>${list.length?'Nessun risultato.':tab==='shared'?'Nessuna chat ricevuta.':tab==='archive'?'Nessuna chat archiviata.':'Le nuove conversazioni appariranno qui.'}</p></div>
 <div class="bottom">${link('board','Bacheca'+(unread.length?' ('+unread.length+')':''),'/?view=board')}
 <div id="cadLink" ${ctx.cadActive?'':'hidden'}>${link('panel','Blocchi CAD','/blocchi-cad')}</div>
 ${link('company','Amministrazione','/admin')}${isAdmin?'':link('settings','Configurazione','/configura')}
 <div class="identity"><b>${esc(email[0].toUpperCase())}</b><div><strong>${role}</strong><span title="${esc(email)}">${esc(email)}</span></div>
 <form action="/logout" method="post"><button class="soft" title="Esci" aria-label="Esci">${icon('exit')}</button></form></div></div></nav>`;
 const setup=!isAdmin&&progress(pref,adminUser).count<5?setupLink(pref,adminUser):'';
 const prompts=[['shield','Come verifico la licenza?'],['company','Come aggiorno il profilo?'],['users','Come condivido una chat?']];
 const welcome=`<div class="welcome"><div class="mark">${emblem}</div><h1>Benvenuto in ${esc(name)}</h1>
 <p>Come posso aiutarti?</p>${setup}
 <div class="prompts">${prompts.map(([key,q])=>`<button class="soft" data-prompt="${q}">${icon(key)}<span>${q}</span></button>`).join('')}</div></div>`;
 const messages=chat?.messages.map(([q,a,author,time])=>{
  const viewer=isAdmin?'admin':'consultant';
  const owner=chat.owner??(shared?(isAdmin?'consultant':'admin'):viewer);
  const mine=(author??owner)===viewer;
  return `<div class="bubble ${mine?'out':''}"><small>${mine?'Tu':esc(recipient)}${time?' · '+date(time):''}</small><p>${esc(q)}</p></div>
  <div class="answer">${emblem}<div><strong>Agentic Tailor</strong><p>${esc(a)}</p></div></div>`;
 }).join('');
 const manage=chat&&!shared?dialog('manage','Gestisci chat',
 form('chat',`<label>Titolo<input name="title" maxlength="100" required value="${esc(chat.title)}"></label><button name="op" value="rename">Rinomina</button>`)+
 (!chat.archived?(recipient?form('chat',`<label>Accesso per ${esc(recipient)}<select name="share">${[['private','Privata · nessun accesso'],['read','Sola lettura'],['write','Partecipazione']].map(([value,label])=>`<option value="${value}" ${chat.share===value?'selected':''}>${label}</option>`).join('')}</select></label>
 <p>La condivisione comprende la cronologia e i messaggi futuri. Seleziona Privata per revocare l’accesso.</p><button name="op" value="share">Salva accesso</button>`):'<p>La chat è privata. Per condividerla serve un secondo account aziendale.</p>'):'')+
 form('chat',chat.archived?'<button name="op" value="restore">Ripristina chat</button>':'<button name="op" value="archive" class="soft">Archivia e interrompi la condivisione</button>')):'';
 const readonly=chat?.archived||shared&&chat.share==='read';
 const composer=readonly?`<p class="quiet">${chat.archived?'Chat archiviata. Ripristinala da Gestisci chat per scrivere.':'Chat condivisa in sola lettura.'}</p>`:
 `<div class="composer"><form action="/ask${chat?qs:''}" method="post">${hidden}
 <textarea name="question" aria-label="Messaggio" placeholder="Scrivi alla guida locale…" required rows="2" maxlength="1000"></textarea>
 <button aria-label="Invia" title="Invia">${icon('arrow')}</button></form><div class="foot">Guida locale · ${pref.ai?.mode&&pref.ai.mode!=='guide'?'Servizio AI salvato, non attivo':'AI non attiva'} · Maiusc + Invio per andare a capo</div></div>`;
 const board=`<div class="feed"><div class="row"><h1>Bacheca</h1><button data-dialog="publish">${icon('plus')}Nuovo avviso</button></div>
 ${posts.map(p=>`<article>${p.urgent?'<span class="tag">Priorità alta</span>':''}<h3>${esc(p.title)}</h3><small>${p.author==='admin'?'Amministratore':'Consulente'} · ${date(p.created)}${p.expires?' · fino al '+esc(p.expires):''}</small><p>${esc(p.body)}</p>
 ${!seen.includes(p.id)?form('seen',`<button class="soft" name="id" value="${p.id}">${p.ack?'Conferma lettura':'Segna come letto'}</button>`):p.ack&&p.author===(isAdmin?'admin':'consultant')?((isAdmin?pref:pref.adminSpace)?.seen?.includes(p.id)?'Lettura confermata':'In attesa di conferma'):'Letto'}</article>`).join('')||'<p>Non ci sono comunicazioni aziendali. Pubblica il primo avviso per gli utenti di questa installazione.</p>'}
 ${dialog('publish','Nuovo avviso',form('publish','<p>Visibile a tutti gli utenti di questa azienda.</p><label>Titolo<input name="title" maxlength="100" required></label><label>Comunicazione<textarea name="body" rows="4" maxlength="3000" required></textarea></label><label>Scadenza facoltativa<input type="date" name="expires"></label><label><input type="checkbox" name="urgent">Priorità alta</label><label><input type="checkbox" name="ack">Richiedi conferma di lettura</label><button>Pubblica in bacheca</button>'))}</div>`;
 const parts={
  today:['today','Oggi','<strong id="clock"></strong><p id="day"></p>'],
  company:['company','Azienda',`<strong>${esc(name)}</strong><p>${esc(pref.sector||'Settore da specificare')}</p><span id="cadStatus" class="tag">${ctx.cadActive?'Blocchi CAD attivo':'Nessun agente attivo'}</span>`],
  account:['account','Account',`<strong>${role}</strong><p>${esc(email)}</p>`],
  shared:['users','Condivise con te',others.length?others.slice(0,3).map(chatLink).join(''):'<p>Nessuna chat condivisa</p>'],
  board:['board','Bacheca',`<a href="/?view=board">${posts.length?esc(posts[0].title):'Apri la bacheca'} →</a>`],
  alerts:['bell','Notifiche',unread.length?`<a href="/?view=board">${unread.length} avvisi da leggere →</a>`:'<p>Nessun nuovo avviso</p>']
 };
 const aside=`<aside id="summary"><div class="row"><h2>Riepilogo</h2><button class="soft" data-dialog="layout" title="Personalizza" aria-label="Personalizza">${icon('settings')}</button></div>
 ${order.filter(k=>visible.includes(k)).map(k=>`<div class="widget"><h3>${icon(parts[k][0])}${parts[k][1]}</h3>${parts[k][2]}</div>`).join('')||'<p>Usa Personalizza per aggiungere riquadri.</p>'}</aside>`;
 const prefs=dialog('layout','Preferenze',form('layout',`<label>Aspetto della home<select name="theme">${[['light','Chiaro'],['dark','Scuro'],['auto','Sistema']].map(([value,label])=>`<option value="${value}" ${layout.theme===value?'selected':''}>${label}</option>`).join('')}</select></label>
 <h3>Riepilogo personale</h3><p>Seleziona i riquadri e usa le frecce per ordinarli.</p>
 <div id="order">${order.map(k=>`<div class="sort"><input type="hidden" name="order" value="${k}"><label><input type="checkbox" name="visible" value="${k}" ${visible.includes(k)?'checked':''}>${widgets[k]}</label><button class="soft" type="button" data-move="up" aria-label="Sposta su ${widgets[k]}">↑</button><button type="button" class="soft" data-move="down" aria-label="Sposta giù ${widgets[k]}">↓</button></div>`).join('')}</div>
 <button>Salva preferenze</button>`));
 const label=chat?chat.title:tab==='board'?'Comunicazioni aziendali':tab==='shared'?'Condivise con te':tab==='archive'?'Archiviate':'Guida locale';
 const main=tab==='board'?board:!chat&&['shared','archive'].includes(tab)?`<div class="feed"><h1>${label}</h1>${list.map(chatLink).join('')||'<p>Nessuna conversazione in questa sezione.</p>'}</div>`:
 `<div id="conversation" class="feed ${chat?'messages':'start'}">${chat?messages:welcome}</div>${composer}`;
 return `<style>${css}</style><main class="workspace ${personal.closed?'compact':''}" data-mode="${layout.theme??'light'}">
 ${nav}<button type="button" id="shade" aria-label="Chiudi menu"></button>
 <section class="center"><div class="tools">
 <button class="soft" id="menuToggle" aria-label="Menu">${icon('menu')}</button>
 <strong>${esc(label)}</strong>
 ${chat&&!shared?'<button class="soft" data-dialog="manage" aria-label="Gestisci chat" title="Gestisci chat">•••</button>':''}
 <a class="notify" href="/?view=board" aria-label="Notifiche">${icon('bell')}${unread.length?'<i></i>':''}</a>
 <button class="soft" data-dialog="layout" title="Preferenze" aria-label="Preferenze">${icon('settings')}</button>
 ${form('panel',`<button class="soft" id="rightToggle" title="${personal.closed?'Mostra':'Nascondi'} riepilogo" aria-label="Riepilogo">${icon('panel')}</button>`)}
 </div>${main}</section>${aside}${manage}${prefs}</main><script nonce="${nonce}">${client}</script>`;
}
