import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID,randomBytes} from 'node:crypto';
import {validRequest,register} from '../lib/registration.ts';
import type {Pool} from 'pg';
const data={id:randomUUID(),name:'Esempio',computer:'PC-UFFICIO',deviceHash:randomBytes(32).toString('hex'),keyHash:randomBytes(32).toString('hex')};
const code=randomBytes(16).toString('hex').toUpperCase();
test('Registrazione Windows: convalida identità e nome',()=>{
 assert.ok(validRequest(data));
 for(const invalid of [{name:' '},{name:'a'.repeat(121)},{computer:'pc/'},{id:'invalid'},{keyHash:'bad'},{deviceHash:''}])
  assert.equal(validRequest({...data,...invalid}),false);
});
function mock(grant:object,fail=false){
 const queries:string[]=[];
 const db={connect:async()=>({release(){queries.push('release')},query:async(sql:string)=>{
  queries.push(sql);
  if(sql.includes('FOR UPDATE'))return {rows:[grant]};
  if(sql.includes('FOR KEY SHARE'))return {rowCount:fail?0:1,rows:[{id:randomUUID()}]};
  if(sql.includes('INSERT INTO central.companies'))return {rowCount:1,rows:[{id:randomUUID()}]};
  if(fail&&sql.includes('INSERT INTO central.pairings'))throw Error('interruzione');
  return {rowCount:0};
 }})} as unknown as Pool;
 return {db,queries};
}
test('Codice scaduto o già usato da altro PC: nessuna scrittura',async()=>{
 for(const g of [{valid:false},{valid:true,installation_id:randomUUID()}]){
  const {db,queries}=mock(g);
  assert.equal(await register(db,code,data),403);
  assert.equal(queries.some(q=>q.startsWith('INSERT')),false);
  assert.deepEqual(queries.slice(-2),['ROLLBACK','release']);
 }
});
test('Nessuna licenza iniziale e ripristino in caso di interruzione',async()=>{
 const ok=mock({valid:true});
 assert.equal(await register(ok.db,code,data),201);
 assert.equal(ok.queries.some(q=>q.includes('INSERT INTO central.entitlements')),false);
 const failed=mock({valid:true},true);
 await assert.rejects(register(failed.db,code,data));
 assert.deepEqual(failed.queries.slice(-2),['ROLLBACK','release']);
});

test('Secondo PC: solo nuova installazione, senza modifiche agli altri PC',async()=>{
 const grant={valid:true,target_company_id:randomUUID()};
 const ok=mock(grant);
 assert.equal(await register(ok.db,code,data),201);
 assert.ok(ok.queries.some(q=>q.startsWith('INSERT INTO central.installations')));
 assert.ok(!ok.queries.some(q=>/INSERT INTO central.(companies|entitlements)|UPDATE central.installations/.test(q)));
 const mismatch=mock(grant,true);
 assert.equal(await register(mismatch.db,code,data),409);
 assert.ok(!mismatch.queries.some(q=>q.startsWith('INSERT')));
});
