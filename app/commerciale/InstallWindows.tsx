'use client';
import {useActionState,useState} from 'react';
type Generate=(state:string,form:FormData)=>Promise<string>;
function Code({generate,target}:{generate:Generate;target:string}){
 const [code,submit,pending]=useActionState(generate,'');
 return <form action={submit}>
  <input type="hidden" name="target" value={target}/>
  <button disabled={pending}>Genera codice di registrazione</button>
  {code&&<output aria-live="polite">{code==='error'?'Generazione non riuscita. Riprova.':<>Codice monouso valido 30 minuti <code>{code}</code></>}</output>}
 </form>
}
export default function InstallWindows({generate,companies}:{generate:Generate;companies:{id:string;name:string}[]}){
 const [target,setTarget]=useState('');
 const selected=companies.find(c=>c.id===target);
 return <details className="windows-setup">
  <summary>Installa su Windows</summary>
  <label>Destinazione <select value={target} onChange={e=>setTarget(e.target.value)}>
   <option value="">Scegli come installare</option>
   <option value="new">Nuova azienda</option>
   <optgroup label="Aggiungi un PC a un'azienda esistente">
    {companies.map(c=><option key={c.id} value={c.id}>{c.name}</option>)}
   </optgroup>
  </select></label>
  {selected?<p>Nuovo PC per <strong>{selected.name}</strong>. Inserisci esattamente questo nome nel programma. Il database parte vuoto, con zero agenti. Gli altri PC restano attivi e i dati non vengono sincronizzati.</p>:target==='new'?<p>Il programma crea una nuova azienda con zero agenti. Evita di crearla prima a mano.</p>:null}
  <a href="/downloads/AgenticTailor-Setup-0.1.20.exe" download>Scarica Agentic Tailor 0.1.20 · Windows x64 (.exe)</a>
  <p>Windows 10 o 11 x64, Internet e 1,8 GB liberi. Il file non è firmato digitalmente. Usalo solo per una nuova installazione.</p>
  <ol><li>Avvia il file .exe con l’account Windows che userà il programma. Inserisci la ragione sociale e scegli <b>Installa</b>. Il programma scarica Node.js e PostgreSQL in una cartella privata.</li>
  <li>Quando richiesto, genera il codice e inseriscilo nel programma sul PC del cliente.</li>
  <li>Ricarica questa pagina, seleziona l’azienda e autorizza il computer entro 15 minuti.</li></ol>
  {(selected||target==='new')&&<Code key={target} target={target} generate={generate}/>}
 </details>
}
