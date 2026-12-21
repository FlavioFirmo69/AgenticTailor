import {readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import path from 'node:path';
import {pathToFileURL} from 'node:url';
import {esc} from './company-wizard.mjs';
export async function loadCad(base,p,pool){
 const out=path.join(base,'cad-v1');
 const release=JSON.parse(await readFile(path.join(out,'release.json'),'utf8'));
 if(release.code!=='cad-blocks'||release.version!=='1.0.0')throw Error('Versione CAD non valida');
 for(const file of ['client.js','client.css','server.mjs','schema.sql','scripts/cad-export-family.py','data/cad-engine.json']){
  if(createHash('sha256').update(await readFile(path.join(out,file))).digest('hex')!==release.hashes[file])throw Error('File CAD non valido');
 }
 const {rows}=await pool.query('SELECT id,current_database() AS database FROM company.installation');
 if(rows.length!==1||rows[0].id!==p.id||rows[0].database!==p.database)throw Error('Identità CAD non valida');
 const api=await import(pathToFileURL(path.join(out,'server.mjs')).href);
 api.bind(pool,p.database);
 return {api,out,version:release.version};
}
export async function handleCad(req,res,url,body,cad,p){
 const reply=(type,data)=>{res.writeHead(200,{'Content-Type':type+'; charset=utf-8'});res.end(data)};
 if(req.method==='GET'&&url.pathname==='/blocchi-cad'){
  res.setHeader('Content-Security-Policy',"default-src 'none'; script-src 'self'; connect-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; frame-ancestors 'none'; base-uri 'none'; form-action 'self'");
  return reply('text/html',`<!doctype html><html lang="it"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Blocchi CAD · ${esc(p.n)}</title>
  <link rel="stylesheet" href="/cad/client.css"><style>*{box-sizing:border-box}body{margin:0 auto;padding:12px;max-width:1700px;font:15px/1.45 system-ui;color:#17365d}a{color:#08685f}button,input,select{font:inherit}button{cursor:pointer}button:disabled{opacity:.55}.primary{border:0;background:#17365d;color:white;padding:10px 14px;border-radius:10px}nav{display:flex;justify-content:space-between;gap:12px;flex-wrap:wrap;margin:0 4px 12px}</style>
  <nav><a href="/">← Torna a ${esc(p.n)}</a><strong>Blocchi CAD · v${cad.version}</strong></nav><main id="cad"></main><script src="/cad/client.js"></script></html>`);
 }
 if(req.method==='GET'&&['/cad/client.js','/cad/client.css'].includes(url.pathname))return reply(url.pathname.endsWith('.js')?'text/javascript':'text/css',await readFile(path.join(cad.out,path.basename(url.pathname))));
 if(url.pathname!=='/api/cad-library')return res.writeHead(404).end();
 const response=await cad.api.serve(req.method,url,body);
 res.writeHead(response.status,Object.fromEntries(response.headers));
 res.end(Buffer.from(await response.arrayBuffer()));
}