import {test} from 'node:test';
import assert from 'node:assert/strict';
import {migrate} from '../scripts/migrate.js';

function setup(query){const released=[];return{released,pool:{connect:async()=>({query,release:value=>released.push(value)})}};}
test('migration releases its client without unlocking when advisory lock acquisition fails',async()=>{
  const failure=new Error('lock acquisition failed'),calls=[],s=setup(async sql=>{calls.push(sql);throw failure;});
  await assert.rejects(migrate(s.pool),e=>e===failure);assert.equal(calls.length,1);assert.deepEqual(s.released,[undefined]);
});
test('migration destroys its client when advisory unlock fails',async()=>{
  const failure=new Error('unlock failed'),s=setup(async sql=>{if(sql.includes('pg_advisory_unlock'))throw failure;return{rowCount:1,rows:[]};});
  await assert.rejects(migrate(s.pool),e=>e===failure);assert.deepEqual(s.released,[true]);
});
test('migration preserves its original error when cleanup also fails',async()=>{
  const original=new Error('schema setup failed'),cleanup=new Error('cleanup failed'),s=setup(async sql=>{if(sql.startsWith('CREATE TABLE'))throw original;if(sql.includes('pg_advisory_unlock'))throw cleanup;return{rowCount:1,rows:[]};});
  await assert.rejects(migrate(s.pool),e=>e===original);assert.deepEqual(s.released,[true]);
});
test('a failed rollback cannot replace the migration error or return a broken connection to the pool',async()=>{
  const original=new Error('migration SQL failed'),cleanup=new Error('rollback failed'),s=setup(async sql=>{if(sql.startsWith('CREATE EXTENSION'))throw original;if(sql==='ROLLBACK')throw cleanup;return{rowCount:sql.startsWith('SELECT 1 FROM schema_migrations')?0:1,rows:[]};});
  await assert.rejects(migrate(s.pool),e=>e===original);assert.deepEqual(s.released,[true]);
});
