'use client';
import {useActionState} from 'react';

export default function PairCode({action,id,previous,company}:{company:string;action:(state:string,form:FormData)=>Promise<string>,id:string,previous:string}){
 const [code,submit,pending]=useActionState(action,'');
 return <form action={submit}>
  <input type="hidden" name="id" value={id}/>
  <input type="hidden" name="previous" value={previous}/>
  <button disabled={pending}>{previous?'Sostituisci richiesta':'Genera codice monouso'}</button>
  {code&&<output aria-live="polite">{code==='error'?'Richiesta non salvata. Ricarica la pagina.':
   <>Copia entro 15 minuti e conferma il computer prima della scadenza. <code>{code}</code> <a href={'/commerciale?azienda='+company}>Controlla richiesta</a></>}</output>}
 </form>
}
