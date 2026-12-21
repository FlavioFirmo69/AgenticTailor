import type {Pool} from 'pg';
type Save=(form:FormData)=>Promise<void>;
export async function AgentStudio({db,save}:{db:Pool,save:Save}){
 const versions=(await db.query('SELECT code,version,name,instructions,fields FROM central.agent_versions ORDER BY code,version DESC')).rows;
 const targets=(await db.query(`SELECT i.id,c.name AS company,i.name FROM central.installations i JOIN central.companies c ON c.id=i.company_id WHERE NOT i.suspended AND i.key_hash IS NOT NULL ORDER BY c.name,i.name`)).rows;
 const trials=(await db.query('SELECT installation_id,code,version FROM central.agent_trials')).rows;
 function editor(v?:typeof versions[number]){
  return <form action={save} className="agent-edit">
   <label>Codice identificativo<input name="code" required pattern="[a-z][a-z0-9\-]{1,48}" readOnly={!!v} defaultValue={v?.code} placeholder="es. controllo-distinte"/></label>
   <input type="hidden" name="base" value={v?.version??0}/>
   <label>Nome dell’agente<input name="name" required maxLength={100} defaultValue={v?.name}/></label>
   <label>Istruzioni generali<textarea name="instructions" rows={6} required maxLength={8000} defaultValue={v?.instructions}/></label>
   <label>Campi della scheda di prova · uno per riga<textarea name="fields" required rows={5} defaultValue={v?.fields.join('\n')}/></label>
   <button name="op" value="version">{v?'Salva nuova versione':'Crea versione 1'}</button>
  </form>
 }
 return <div id="agenti">
  <h2>Creazione e rilascio agenti</h2>
  <p>Prepara le istruzioni e la scheda di lavoro. Ogni versione salvata rimane disponibile. Il rilascio di prova si riceve alla sincronizzazione locale e non attiva una licenza.</p>
  <details><summary>＋ Crea agente</summary>{editor()}</details>
  {versions.filter((v,i)=>!i||versions[i-1].code!==v.code).map(v=><section className="agent-version" key={v.code}>
   <h3>{v.name} · v{v.version}</h3>
   <small>{v.code} · Configurazione senza motore</small>
   <p style={{whiteSpace:'pre-wrap'}}>{v.instructions}</p>
   <p>{v.fields.join(' · ')}</p>
   <details><summary>Modifica e crea una versione</summary>{editor(v)}</details>
   <details><summary>Versioni salvate</summary>{versions.filter(x=>x.code===v.code).map(x=><article key={x.version}><b>v{x.version} · {x.name}</b><p>{x.instructions}</p><p>{x.fields.join(' · ')}</p></article>)}</details>
   <h4>Rilascio di prova</h4>
   {targets.map(t=>{
    const current=trials.find(x=>x.code===v.code&&x.installation_id===t.id);
    return <form key={t.id} action={save}>
     <input type="hidden" name="id" value={t.id}/><input type="hidden" name="code" value={v.code}/>
     <input type="hidden" name="base" value={current?.version??0}/>
     <strong>{t.company} · {t.name}</strong><span>{current?'Disponibile al cliente · v'+current.version:'Nessun rilascio'}</span>
     <label>Versione<select name="version" defaultValue={v.version}>{versions.filter(x=>x.code===v.code).map(x=><option key={x.version} value={x.version}>v{x.version}</option>)}</select></label>
     <button name="op" value="trial">Invia in prova a {t.company}</button>
     {current&&<button name="op" value="withdraw">Ritira prova</button>}
    </form>
   })}
  </section>)}
 </div>
}
