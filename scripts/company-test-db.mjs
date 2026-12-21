import {randomBytes,scrypt} from 'node:crypto';
import {promisify} from 'node:util';
import pg from 'pg';
import {accessStore} from './company-access.mjs';

const id=process.env.COMPANY_INSTALLATION_ID;
const adminPassword=process.env.POSTGRES_ADMIN_PASSWORD;
const appPassword=process.env.COMPANY_DB_PASSWORD;
const key=process.env.COMPANY_KEY;
const email=process.env.COMPANY_TEST_EMAIL?.trim().toLowerCase();
const loginPassword=process.env.COMPANY_TEST_PASSWORD;
const name='InstallerTest',database='AgenticTailor_InstallerTest',user='at_installertest';
if(!/^[0-9a-f-]{36}$/i.test(id)||!adminPassword||!/^[A-F0-9]{64}$/.test(appPassword)||
 !/^[A-F0-9]{64}$/.test(key)||!email||!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)||
 typeof loginPassword!=='string'||loginPassword.length<12||loginPassword.length>256)
 throw Error('Dati locali di test non validi.');

const admin=new pg.Client({host:'127.0.0.1',port:5432,user:'postgres',password:adminPassword,
 database:'postgres',connectionTimeoutMillis:10000});
let roleCreated=false,databaseCreated=false;
try{
 await admin.connect();
 const role=await admin.query('SELECT 1 FROM pg_roles WHERE rolname=$1',[user]);
 const db=await admin.query('SELECT 1 FROM pg_database WHERE datname=$1',[database]);
 if(role.rowCount||db.rowCount)throw Error('Risorse test già presenti; non sovrascritte.');
 await admin.query('SELECT set_config($1,$2,false)',['agentic_tailor.test_db_password',appPassword]);
 await admin.query(`DO $do$ BEGIN
  EXECUTE format('CREATE ROLE at_installertest LOGIN PASSWORD %L',
   current_setting('agentic_tailor.test_db_password'));
 END $do$`);
 roleCreated=true;
 await admin.query('SELECT set_config($1,$2,false)',['agentic_tailor.test_db_password','']);
 await admin.query('CREATE DATABASE "AgenticTailor_InstallerTest" OWNER at_installertest');
 databaseCreated=true;
 await admin.query('REVOKE ALL ON DATABASE "AgenticTailor_InstallerTest" FROM PUBLIC');
}catch(error){
 console.error('Creazione risorse PostgreSQL di test non completata.',error instanceof Error?error.name:'Unknown error');
 throw error;
}finally{
 await admin.end();
}

const local=new pg.Client({host:'127.0.0.1',port:5432,user,database,password:appPassword,connectionTimeoutMillis:10000});
try{
 await local.connect();
 await local.query(`CREATE SCHEMA company AUTHORIZATION at_installertest;
  CREATE TABLE company.installation(singleton boolean PRIMARY KEY DEFAULT true CHECK(singleton),
   id uuid UNIQUE NOT NULL,license jsonb,denied boolean NOT NULL DEFAULT false);
  CREATE TABLE company.assignments(agent text PRIMARY KEY,enabled boolean NOT NULL DEFAULT false)`);
 await local.query('INSERT INTO company.installation(id) VALUES($1)',[id]);
 await accessStore(local,id,key);
 const salt=randomBytes(16).toString('hex');
 const hash=await promisify(scrypt)(loginPassword,salt,64,{N:131072,r:8,p:1,maxmem:192*1024*1024});
 await local.query(`UPDATE company.connection SET email=$2,verifier=$3,revision=1,requested=false
  WHERE id=$1`,[id,email,salt+'.'+hash.toString('hex')]);
 console.log('Database isolato e account locale di test creati.');
}catch(error){
 console.error('Inizializzazione database locale non completata.',error instanceof Error?error.name:'Unknown error');
 if(databaseCreated||roleCreated)console.error('Risorse parziali mantenute per la rimozione esplicita con l’uninstaller di test.');
 throw error;
}finally{
 await local.end();
}
