import {createHash} from 'node:crypto';
import {gunzipSync} from 'node:zlib';
import {mkdir,mkdtemp,writeFile,readFile,rename,rm} from 'node:fs/promises';
import {existsSync} from 'node:fs';
import path from 'node:path';
import {cadHash} from './company-release.mjs';
import {loadCad} from './company-cad.mjs';

export function unpack(bytes){
 if(createHash('sha256').update(bytes).digest('hex')!==cadHash)throw Error('Pacchetto CAD non verificato');
 return JSON.parse(gunzipSync(bytes,{maxOutputLength:4000000}));
}
export async function provisionCad(base,p,pool,url,key){
 const target=path.join(base,'cad-v1');
 const identity=await pool.query('SELECT id,current_database() AS db FROM company.installation');
 if(identity.rowCount!==1||identity.rows[0].id!==p.id||identity.rows[0].db!==p.database)throw Error('Profilo CAD errato');
 if(!existsSync(target)){
  const response=await fetch(url,{method:'POST',headers:{Authorization:'Bearer '+key,'X-Agent-Package':'cad-blocks/1.0.0'},redirect:'error',signal:AbortSignal.timeout(20000)});
  if(!response.ok)throw Error('Download CAD non autorizzato');
  const files=unpack(Buffer.from(await response.arrayBuffer()));
  const tmp=await mkdtemp(path.join(base,'cad-stage-'));
  try{
   for(const [name,data] of Object.entries(files)){
    const file=path.resolve(tmp,name);
    if(!file.startsWith(tmp+path.sep))throw Error('Percorso CAD non valido');
    await mkdir(path.dirname(file),{recursive:true});
    await writeFile(file,Buffer.from(data,'base64'),{flag:'wx'});
   }
   const root=path.join(base,'Libreria CAD');
   await mkdir(root,{recursive:true});
   await writeFile(path.join(tmp,'data/cad-library-disk.json'),JSON.stringify({root}),{flag:'wx'});
   await rename(tmp,target);
  }finally{await rm(tmp,{recursive:true,force:true})}
 }
 const c=await pool.connect();
 try{
  await c.query('BEGIN');
  if(!(await c.query("SELECT to_regclass('company.tailor_cad_catalog_imports') AS existing")).rows[0].existing){
   const sql=await readFile(path.join(target,'schema.sql'),'utf8');
   if(createHash('sha256').update(sql).digest('hex')!=='e34725a5ec48712acac095f5ae0a0614779d465e169945550af3b43562de66c7')throw Error('Schema CAD non valido');
   await c.query(sql);
  }
  await c.query("INSERT INTO company.assignments(agent,enabled) VALUES('cad-blocks',true) ON CONFLICT(agent) DO NOTHING");
  await c.query('COMMIT');
 }catch(e){await c.query('ROLLBACK');throw e}finally{c.release()}
 return loadCad(base,p,pool);
}
