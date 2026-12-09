import {test} from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import pg from 'pg';
import {migrate} from '../scripts/migrate.js';
import {assertRuntimeRole} from '../src/db.js';

test('native PostgreSQL: two worker connections skip a locked queue claim without duplicate ownership', {skip:!process.env.TEST_DATABASE_URL,timeout:20000}, async()=>{
  // Explicit disposable TEST_DATABASE_URL only; never substitute DATABASE_URL or PGlite.
  const pool=new pg.Pool({connectionString:process.env.TEST_DATABASE_URL,max:3,connectionTimeoutMillis:5000});
  const company=randomUUID(),user=randomUUID(),ids=[randomUUID(),randomUUID()];let a,b;
  try{
    await migrate(pool);
    assert.ok((await pool.query("SELECT 1 FROM pg_roles WHERE rolname='everwell_worker'")).rowCount,'Provision roles on this disposable database with npm run db:setup first');
    assert.ok((await pool.query("SELECT 1 FROM pg_extension WHERE extname='vector'")).rowCount);
    await pool.query("INSERT INTO companies(id,slug,name) VALUES($1,$2,'Native concurrency fixture')",[company,'queue-test-'+company]);
    await pool.query("INSERT INTO users(id,company_id,email,password_hash,role) VALUES($1,$2,'queue-test@example.invalid','not-a-login-hash','admin')",[user,company]);
    for(let i=0;i<2;i++)await pool.query("INSERT INTO jobs(id,company_id,requested_by,type,created_at,available_at) VALUES($1,$2,$3,'foundation_check',$4,'1900-01-01')",[ids[i],company,user,`1900-01-0${i+1}`]);
    a=await pool.connect();b=await pool.connect();
    for(const client of [a,b]){await client.query('BEGIN');await client.query('SET LOCAL ROLE everwell_worker');await client.query("SET LOCAL statement_timeout='2000ms'");await assertRuntimeRole(client);}
    assert.notEqual((await a.query('SELECT pg_backend_pid() AS id')).rows[0].id,(await b.query('SELECT pg_backend_pid() AS id')).rows[0].id);
    const first=(await a.query('SELECT * FROM claim_job()')).rows[0];assert.equal(first.id,ids[0]);
    // A remains uncommitted and holds its row lock. B must skip it, not wait or claim it twice.
    const second=(await b.query('SELECT * FROM claim_job()')).rows[0];assert.equal(second.id,ids[1]);assert.notEqual(first.id,second.id);
    assert.notEqual(first.lock_token,second.lock_token);assert.equal(first.attempts,1);assert.equal(second.attempts,1);
    await a.query('COMMIT');await b.query('COMMIT');
    const rows=(await pool.query('SELECT id,status,attempts FROM jobs WHERE company_id=$1',[company])).rows;
    assert.equal(rows.length,2);assert.ok(rows.every(r=>r.status==='running'&&r.attempts===1));
  }finally{
    for(const client of [a,b])if(client){await client.query('ROLLBACK').catch(()=>{});client.release();}
    // Remove only fixtures owned by this test. Never drop schemas/databases or touch other jobs.
    await pool.query('DELETE FROM jobs WHERE company_id=$1',[company]).catch(()=>{});
    await pool.query('DELETE FROM users WHERE company_id=$1',[company]).catch(()=>{});
    await pool.query('DELETE FROM companies WHERE id=$1',[company]).catch(()=>{});await pool.end();
  }
});
