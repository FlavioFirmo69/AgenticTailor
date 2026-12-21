'use client';
import {useActionState} from 'react';
export default function InstallWindows({generate}:{generate:()=>Promise<string>}){
 const [code,submit,pending]=useActionState(generate,'');
 return <details className="windows-setup">
  <summary>Installa su Windows</summary>
  <p>Per una nuova azienda, scarica il pacchetto sul PC del cliente. L’installer crea l’azienda e l’installazione con zero agenti. Non inserirle prima a mano.</p>
  <a href="/downloads/AgenticTailor-Setup-0.1.19.exe" download>Scarica Agentic Tailor 0.1.19 · Windows x64 (.exe)</a>
  <p>Windows 10 o 11 x64, Internet e 1,8 GB liberi. Il file non è firmato digitalmente. Usalo solo per una nuova installazione.</p>
  <ol><li>Avvia il file .exe con l’account Windows che userà il programma. Inserisci la ragione sociale e scegli <b>Installa</b>. Il programma scarica Node.js e PostgreSQL in una cartella privata.</li>
  <li>Quando richiesto, genera il codice e inseriscilo nel programma sul PC del cliente.</li>
  <li>Ricarica questa pagina, seleziona l’azienda e autorizza il computer entro 15 minuti.</li></ol>
  <form action={submit}><button disabled={pending}>Genera codice di registrazione</button></form>
  {code&&<output aria-live="polite">{code==='error'?'Generazione non riuscita. Riprova.':<>Codice monouso valido 30 minuti <code>{code}</code></>}</output>}
 </details>
}
