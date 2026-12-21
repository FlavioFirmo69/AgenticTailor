import assert from 'node:assert/strict';
import test from 'node:test';
import {accessStore} from './company-access.mjs';

test('local test mode never attempts remote pairing',async()=>{
 let requestedUrl=false;
 const originalFetch=globalThis.fetch;
 globalThis.fetch=async()=>{requestedUrl=true;throw Error('Unexpected network request')};
 const db={query:async sql=>{
  if(sql.includes('SELECT * FROM company.connection'))
   return {rows:[{id:'7f1368b0-48f1-4cc7-9e10-802a93112b95',requested:true,email:null}]};
  return {rows:[],rowCount:1};
 }};
 try{
  const access=await accessStore(db,'7f1368b0-48f1-4cc7-9e10-802a93112b95','A'.repeat(64),{testMode:true});
  await assert.rejects(access.sync('A'.repeat(32)),/Pairing is disabled/);
  await assert.rejects(access.sync(),/Pairing is disabled/);
  assert.equal(requestedUrl,false);
 }finally{
  globalThis.fetch=originalFetch;
 }
});
