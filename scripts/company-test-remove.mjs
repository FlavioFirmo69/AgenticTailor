import pg from 'pg';

const password=process.env.POSTGRES_ADMIN_PASSWORD;
if(!password)throw Error('Password amministratore PostgreSQL non disponibile.');

const db=new pg.Client({host:'127.0.0.1',port:5432,user:'postgres',password,database:'postgres',connectionTimeoutMillis:10000});
try{
 await db.connect();
 const exists=await db.query('SELECT datname FROM pg_database WHERE datname=$1',['AgenticTailor_InstallerTest']);
 if(exists.rowCount)await db.query('DROP DATABASE "AgenticTailor_InstallerTest" WITH (FORCE)');
 const role=await db.query('SELECT 1 FROM pg_roles WHERE rolname=$1',['at_installertest']);
 if(role.rowCount)await db.query('DROP ROLE at_installertest');
 console.log('Database e ruolo applicativo di test rimossi.');
}catch(error){
 console.error('Rimozione risorse PostgreSQL di test non completata.',error instanceof Error?error.name:'Unknown error');
 throw error;
}finally{
 await db.end();
}
