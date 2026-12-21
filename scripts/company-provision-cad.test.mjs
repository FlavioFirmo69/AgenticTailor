import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {unpack} from './company-provision-cad.mjs';
import {createHash} from 'node:crypto';
test('CAD 1.0.0: pacchetto integro senza percorsi del PC di sviluppo',()=>{
 const bytes=Buffer.from(JSON.parse(readFileSync(new URL('../app/api/license/check/cad-1.json',import.meta.url))).payload,'base64');
 const files=unpack(bytes);
 const manifest=JSON.parse(Buffer.from(files['release.json'],'base64'));
 assert.equal(manifest.code,'cad-blocks');
 for(const [name,hash] of Object.entries(manifest.hashes))assert.equal(createHash('sha256').update(Buffer.from(files[name],'base64')).digest('hex'),hash);
 assert.deepEqual(JSON.parse(Buffer.from(files['data/cad-engine.json'],'base64')),{});
 bytes[50]^=1;
 assert.throws(()=>unpack(bytes));
});
