(()=>{
 const root=document.querySelector('.workspace');
 async function agents(){
  try{
   const r=await fetch('/agents/status',{cache:'no-store'});
   if(!r.ok)return;
   const {cadActive}=await r.json();
   document.getElementById('cadLink').hidden=!cadActive;
   const label=document.getElementById('cadStatus');
   if(label)label.textContent=cadActive?'Blocchi CAD attivo':'Nessun agente attivo';
  }catch{}
 }
 setInterval(agents,10000);
 const scheme=matchMedia('(prefers-color-scheme: dark)');
 if(root.dataset.mode==='auto'){
  const adapt=()=>root.dataset.mode=scheme.matches?'dark':'light';
  adapt();scheme.addEventListener('change',adapt);
 }
 const one=selector=>root.querySelector(selector);
 const clock=()=>{
  const now=new Date(),format=options=>now.toLocaleString('it-IT',{timeZone:'Europe/Rome',...options});
  if(one('#clock')){
   one('#clock').textContent=format({hour:'2-digit',minute:'2-digit'});
   one('#day').textContent=format({weekday:'long',day:'numeric',month:'long',year:'numeric'});
  }
 };
 clock();setInterval(clock,15000);
 const search=one('.find input');
 search.oninput=()=>{
  const key=search.value.trim().toLocaleLowerCase('it');
  let matches=0;
  for(const item of root.querySelectorAll('[data-search]')){
   item.hidden=!item.dataset.search.toLocaleLowerCase('it').includes(key);
   if(!item.hidden)matches++;
  }
  one('#empty').hidden=matches>0;
 };
 const area=one('.composer textarea');
 if(area){
  area.onkeydown=e=>{
   if(e.key==='Enter'&&!e.shiftKey&&!e.isComposing){e.preventDefault();area.form.requestSubmit()}
  };
  if(one('.messages'))one('.messages').scrollTop=one('.messages').scrollHeight;
 }
 const dismiss=()=>root.classList.remove('leftOpen','rightOpen');
 document.addEventListener('keydown',e=>{if(e.key==='Escape')dismiss()});
 root.addEventListener('click',e=>{
  const btn=e.target.closest('button');
  if(!btn)return;
  if(btn.id==='shade')dismiss();
  if(btn.id==='menuToggle'){dismiss();root.classList.add('leftOpen');search.focus()}
  if(btn.id==='rightToggle'&&area?.value&&!matchMedia('(max-width:1050px)').matches){
   e.preventDefault();root.classList.toggle('compact');
   btn.title=root.classList.contains('compact')?'Mostra riepilogo':'Nascondi riepilogo';
   return;
  }
  if(btn.id==='rightToggle'&&matchMedia('(max-width:1050px)').matches){
   e.preventDefault();dismiss();root.classList.add('rightOpen')
  }
  if(btn.dataset.dialog)one('#'+btn.dataset.dialog).showModal();
  if(btn.hasAttribute('data-close'))btn.closest('dialog').close();
  if(btn.dataset.prompt&&area){area.value=btn.dataset.prompt;area.focus()}
  if(btn.dataset.move){
   const item=btn.parentElement;
   if(btn.dataset.move==='up')item.previousElementSibling?.before(item);
   else item.nextElementSibling?.after(item);
   btn.focus()
  }
 });
})();