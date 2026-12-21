'use client';
import {useActionState} from 'react';
export default function InstallWindows({generate}:{generate:()=>Promise<string>}){
 const [code,submit,pending]=useActionState(generate,'');
 return <details className="windows-setup">
  <summary>Installa su Windows</summary>
  <p>Per una nuova azienda, scarica il pacchetto sul PC del cliente. L’installer crea l’azienda e l’installazione con zero agenti. Non inserirle prima a mano.</p>
  <a href="/downloads/AgenticTailor-0.1.18-Windows.zip" download>Scarica installer Windows x64 · ZIP</a>
  <ol><li>Estrai lo ZIP e avvia <b>Installa.cmd</b>. Segui le istruzioni per PostgreSQL.</li>
  <li>Quando richiesto, genera il codice e inseriscilo nel programma sul PC del cliente.</li>
  <li>Ricarica questa pagina, seleziona l’azienda e autorizza il computer entro 15 minuti.</li></ol>
  <form action={submit}><button disabled={pending}>Genera codice di registrazione</button></form>
  {code&&<output aria-live="polite">{code==='error'?'Generazione non riuscita. Riprova.':<>Codice monouso valido 30 minuti <code>{code}</code></>}</output>}
 </details>
}
