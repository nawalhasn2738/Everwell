import { test } from 'node:test';
import assert from 'node:assert/strict';
import { randomBytes, randomUUID, createHash } from 'node:crypto';
import { readFile, readdir } from 'node:fs/promises';
import { Readable } from 'node:stream';
import { setTimeout as delay } from 'node:timers/promises';
import pg from 'pg';
import session from 'express-session';
import request from 'supertest';
import { PGlite } from '@electric-sql/pglite';
import { vector } from '@electric-sql/pglite-pgvector';
import { createPgConfig } from '@electric-sql/pglite/node-postgres';
import { migrate } from '../scripts/migrate.js';
import { provisionRoles } from '../scripts/roles.js';
import { databaseTestCredentials } from './fixtures/database-credentials.js';
import { scopedLocalPool } from './e2e/lib/local-database.mjs';
import { createNeonUploadStore } from '../src/neon/storage.js';
import { createUploadRepository } from '../src/repositories/uploads.js';
import { createDirectUploadService, cleanupPendingUploads } from '../src/services/direct-uploads.js';
import { createIngestionService } from '../src/services/ingestion.js';
import { createSurveyRepository } from '../src/repositories/surveys.js';
import { createAnalysisRepository } from '../src/repositories/analyses.js';
import { analysisConfig } from '../src/analysis/config.js';
import { ingestionConfig } from '../src/ingestion/config.js';
import { createApp } from '../src/app.js';
import { withTenant } from '../src/db.js';
import { serializedSession, renewJobLease, startJobLease, requeueInterruptedJob } from '../src/worker/lease.js';
import { runWorker, workerHealth, verifyLocalModels } from '../src/worker/runtime.js';
import { processNextJob } from '../src/worker/queue.js';
import { testProvider } from './fixtures/analysis-provider.js';
import { hash, login, token } from './helpers.js';

const digest = bytes => createHash('sha256').update(bytes).digest('hex');
const storageSettings = () => ({ endpoint: 'https://storage.example.invalid', region: 'us-east-1', bucket: 'private-fixture', accessKeyId: randomBytes(20).toString('hex'), secretAccessKey: randomBytes(32).toString('hex'), maxFileBytes: 10485760 });

test('private POST signing binds exact namespace, size, MIME, digest and five-minute expiry without contacting storage', async () => {
  const settings = storageSettings(), store = createNeonUploadStore(settings), company = randomUUID(), key = `${randomUUID()}.csv`;
  const result = await store.signUpload(company,key,10485760,'a'.repeat(64));
  const policy = JSON.parse(Buffer.from(result.fields.Policy,'base64').toString());
  assert.equal(result.fields.key,`pending/${company}/${key}`);
  assert.equal(result.fields['Content-Type'],'text/csv');
  assert.ok(policy.conditions.some(c => JSON.stringify(c) === JSON.stringify(['content-length-range',10485760,10485760])));
  assert.ok(policy.conditions.some(c => JSON.stringify(c) === JSON.stringify(['eq','$Content-Type','text/csv'])));
  assert.ok(Math.abs(Date.parse(policy.expiration)-Date.now()-300000)<5000);
  await assert.rejects(store.signUpload('../foreign',key,20,'a'.repeat(64)));
  await assert.rejects(store.signUpload(company,key,10485761,'a'.repeat(64)));
  await assert.rejects(store.signUpload(company,key,20,'invalid'));
  const seen = [];
  const bounded = createNeonUploadStore(settings,{ client: { send: async command => { seen.push(command.input.Key); return { ContentLength: 3, Body: Readable.from([Buffer.from('abcdef')]) }; } } });
  await assert.rejects(bounded.getPending(company,key),/integrity/);
  await bounded.removePending(company,key);
  assert.equal(seen[1],`pending/${company}/${key}`);
});

test('migration 008 upgrade/repeat/recovery and private upload isolation on restricted SQL roles', async t => {
  const db = new PGlite({ extensions: { vector } }), backing = new pg.Pool({ ...createPgConfig(db), max: 1 });
  const owner = scopedLocalPool(backing,'postgres'), app = scopedLocalPool(backing,'everwell_app'), worker = scopedLocalPool(backing,'everwell_worker');
  const settings = ingestionConfig({});
  const pending = new Map(), approved = new Map(); let failDelete = false;
  const objectKey = (company,key) => `${company}/${key}`;
  const store = {
    async signUpload(company,key,bytes,sha256) { return { url: 'https://storage.example.invalid/private-fixture', fields: { key: `pending/${objectKey(company,key)}`, bytes, sha256 } }; },
    async getPending(company,key) { const value = pending.get(objectKey(company,key)); if (!value) throw Error('Missing pending object'); return value; },
    async put(company,key,bytes) { if (approved.has(objectKey(company,key))) throw Error('Immutable object already exists'); approved.set(objectKey(company,key),Buffer.from(bytes)); },
    async get(company,key) { const value = approved.get(objectKey(company,key)); if (!value) throw Error('Missing approved object'); return value; },
    async removePending(company,key) { if (failDelete) throw Error('Transient storage failure'); pending.delete(objectKey(company,key)); },
    async remove(company,key) { approved.delete(objectKey(company,key)); },
  };
  let company, user, other, direct, repository, service, smallId, smallBytes;
  try {
    await db.exec('CREATE TABLE schema_migrations(name text PRIMARY KEY,applied_at timestamptz NOT NULL DEFAULT now())');
    for (const file of (await readdir(new URL('../migrations/',import.meta.url))).filter(f => f.endsWith('.sql') && f<'008').sort()) {
      await db.exec(await readFile(new URL(`../migrations/${file}`,import.meta.url),'utf8')); await db.query('INSERT INTO schema_migrations(name) VALUES($1)',[file]);
    }
    company = (await owner.query("INSERT INTO companies(slug,name) VALUES('completion','Preserved company') RETURNING id")).rows[0].id;
    const foreignCompany = (await owner.query("INSERT INTO companies(slug,name) VALUES('foreign','Foreign company') RETURNING id")).rows[0].id;
    for (const cid of [company,foreignCompany]) for (const role of ['admin','analyst','viewer']) {
      const row = (await owner.query('INSERT INTO users(company_id,email,password_hash,role) VALUES($1,$2,$3,$4) RETURNING id',[cid,`${role}@test.local`,hash,role])).rows[0];
      if (role==='admin') { if (cid===company) user={id:row.id,company_id:cid,role}; else other={id:row.id,company_id:cid,role}; }
    }
    const document = (await owner.query("INSERT INTO documents(company_id,created_by,title) VALUES($1,$2,'Preserved original') RETURNING *",[company,user.id])).rows[0];
    await owner.query('CREATE ROLE everwell_app LOGIN NOSUPERUSER NOBYPASSRLS NOCREATEDB NOCREATEROLE');
    const migration8 = await readFile(new URL('../migrations/008_shared_rate_limits.sql',import.meta.url),'utf8');
    await db.exec('BEGIN'); await db.exec(migration8);
    await assert.rejects(db.query('SELECT 1/0'),/division by zero/); await db.exec('ROLLBACK');
    assert.equal((await owner.query("SELECT to_regclass('rate_limit_buckets') AS table_name")).rows[0].table_name,null);
    assert.deepEqual((await owner.query('SELECT * FROM documents WHERE id=$1',[document.id])).rows[0],document);
    await db.exec(migration8); await db.query('INSERT INTO schema_migrations(name) VALUES($1)',['008_shared_rate_limits.sql']);
    await t.test('existing-schema upgrade preserves records, role password and only grants limiter execution',async()=>{
      assert.deepEqual((await owner.query('SELECT * FROM documents WHERE id=$1',[document.id])).rows[0],document);
      assert.deepEqual((await owner.query("SELECT rolpassword IS NULL AS unchanged,has_function_privilege('everwell_app','consume_rate_limit(text,integer)','EXECUTE') AS granted FROM pg_authid WHERE rolname='everwell_app'")).rows[0],{unchanged:true,granted:true});
      await app.query('SELECT * FROM consume_rate_limit($1,900000)',['b'.repeat(64)]);
      const before = (await owner.query('SELECT * FROM rate_limit_buckets')).rows;
      await db.exec('BEGIN'); await assert.rejects(db.exec(migration8),/already exists/); await db.exec('ROLLBACK');
      assert.deepEqual((await owner.query('SELECT * FROM rate_limit_buckets')).rows,before);
    });
    // Exercise the new cleanup function under a real NOLOGIN non-BYPASSRLS
    // migration owner, rather than relying on PGlite's superuser bypass.
    await db.exec('CREATE ROLE completion_owner NOLOGIN NOSUPERUSER NOBYPASSRLS; GRANT USAGE,CREATE ON SCHEMA public TO completion_owner; GRANT REFERENCES ON companies,users,surveys TO completion_owner; SET ROLE completion_owner');
    await db.exec(await readFile(new URL('../migrations/009_direct_upload_intents.sql',import.meta.url),'utf8'));
    await db.exec('RESET ROLE'); await db.query('INSERT INTO schema_migrations(name) VALUES($1)',['009_direct_upload_intents.sql']);
    await migrate(owner); await migrate(owner); await provisionRoles(owner,databaseTestCredentials({}));
    await t.test('ledger repeats do not change counters, old rows, RLS or role boundaries',async()=>{
      app.tenantTimeouts=true;
      await withTenant(app,company,async db=>{
        assert.equal((await db.query("SELECT current_setting('statement_timeout') AS timeout,current_setting('lock_timeout') AS lock")).rows[0].timeout,'30s');
        assert.equal((await db.query("SELECT current_setting('lock_timeout') AS lock")).rows[0].lock,'5s');
      });
      assert.equal((await owner.query('SELECT count(*)::int AS n FROM schema_migrations')).rows[0].n,9);
      assert.deepEqual((await owner.query('SELECT * FROM documents WHERE id=$1',[document.id])).rows[0],document);
      assert.equal((await owner.query('SELECT total_hits FROM rate_limit_buckets')).rows[0].total_hits,1);
      assert.equal((await app.query('SELECT * FROM documents')).rowCount,0);
      assert.equal((await withTenant(app,foreignCompany,db=>db.query('SELECT * FROM documents'))).rowCount,0);
      await assert.rejects(worker.query('SELECT * FROM rate_limit_buckets'),/permission denied/);
      await assert.rejects(app.query('SELECT * FROM claim_upload_cleanup(1)'),/permission denied/);
      await assert.rejects(worker.query('SELECT * FROM upload_intents'),/permission denied/);
    });
    repository=createSurveyRepository(app); service=createIngestionService(repository,settings,'./uploads',store);
    direct=createDirectUploadService(createUploadRepository(app),store,settings);
    const requestFor = bytes => direct.request(user,{filename:'source.csv',contentType:'text/csv',bytes:bytes.length,sha256:digest(bytes),referenceYear:2026});
    smallBytes=Buffer.from('id,text\n1,The interface feels cluttered.\n2,The interface feels cluttered.');
    await t.test('size, MIME, filename, permissions and integrity are validated before publication',async()=>{
      const body={filename:'source.csv',contentType:'text/csv',bytes:smallBytes.length,sha256:digest(smallBytes),referenceYear:2026};
      for (const override of [{filename:'../x.csv'},{contentType:'application/octet-stream'},{bytes:settings.maxFileBytes+1},{sha256:'invalid'},{referenceYear:2050}]) await assert.rejects(direct.request(user,{...body,...override}));
      await assert.rejects(direct.request({...user,role:'viewer'},body),/Permission denied/);
      const intent=await requestFor(smallBytes); smallId=intent.id;
      pending.set(objectKey(company,`${smallId}.csv`),Buffer.from('wrong bytes'));
      await assert.rejects(direct.complete(user,smallId),/integrity/);
      assert.equal(await repository.find(company,smallId),undefined);
      await assert.rejects(direct.complete(other,smallId),/Not found/);
      assert.equal((await withTenant(app,foreignCompany,db=>db.query('SELECT * FROM upload_intents'))).rowCount,0);
      pending.set(objectKey(company,`${smallId}.csv`),smallBytes);
      // Simulate a durable object copy followed by a failed SQL/transport step.
      approved.set(objectKey(company,`${smallId}.csv`),smallBytes);
      assert.equal(await direct.complete(user,smallId),smallId);
      pending.set(objectKey(company,`${smallId}.csv`),Buffer.from('replacement'));
      assert.equal(await direct.complete(user,smallId),smallId);
      assert.equal(digest(await store.get(company,`${smallId}.csv`)),digest(smallBytes));
      assert.equal((await repository.find(company,smallId)).status,'uploaded');
    });
    await t.test('malformed CSV and expired tickets never become surveys',async()=>{
      const malformed=Buffer.from('id,text\n1,"broken'); const ticket=await requestFor(malformed);
      pending.set(objectKey(company,`${ticket.id}.csv`),malformed);
      await assert.rejects(direct.complete(user,ticket.id),/MALFORMED_CSV/);
      await owner.query("UPDATE upload_intents SET expires_at=now()-interval '2 minutes' WHERE id=$1",[ticket.id]);
      await assert.rejects(direct.complete(user,ticket.id),/expired/);
      assert.equal(await repository.find(company,ticket.id),undefined);
    });
    await t.test('abandoned cleanup is leased, retried and cannot delete approved survey objects',async()=>{
      const orphan=await requestFor(smallBytes);
      approved.set(objectKey(company,`${orphan.id}.csv`),smallBytes);
      await owner.query("UPDATE upload_intents SET expires_at=now()-interval '2 minutes',cleanup_after=now()-interval '1 minute'");
      const count=approved.size; failDelete=true;
      assert.equal(await cleanupPendingUploads(worker,store,10),0);
      const claimed=(await owner.query('SELECT id,cleanup_token FROM upload_intents ORDER BY id')).rows;
      assert.ok(claimed.every(row=>row.cleanup_token));
      assert.equal(await cleanupPendingUploads(worker,store,10),0);
      await owner.query("UPDATE upload_intents SET cleanup_until=now()-interval '1 second'");
      failDelete=false; assert.equal(await cleanupPendingUploads(worker,store,10),claimed.length);
      for(const row of claimed) assert.equal((await worker.query('SELECT finish_upload_cleanup($1,$2) AS done',[row.id,row.cleanup_token])).rows[0].done,false);
      assert.equal(approved.size,count-1); assert.equal(pending.size,0);
      assert.equal((await repository.find(company,smallId)).status,'uploaded');
      // A transfer admitted before ticket expiry may finish late. Revisit
      // terminal intents daily so a late temporary object cannot persist forever.
      pending.set(objectKey(company,`${smallId}.csv`),Buffer.from('late temporary upload'));
      await owner.query("UPDATE upload_intents SET cleanup_after=now()-interval '1 second' WHERE id=$1",[smallId]);
      assert.equal(await cleanupPendingUploads(worker,store,1),1);
      assert.equal(pending.size,0); assert.equal(approved.size,count-1);
    });
    await t.test('full 10 MiB direct source maps and reaches the normal validated queue gate',async()=>{
      const target=10485760, lines=['id,text,unused\n']; let remaining=target-lines[0].length;
      for(let n=1;remaining>0;n++) {
        const prefix=`${n},The interface feels cluttered.,`, length=Math.min(9000,remaining);
        assert.ok(length>prefix.length); const row=prefix+'x'.repeat(length-prefix.length-1)+'\n'; lines.push(row); remaining-=Buffer.byteLength(row);
      }
      const bytes=Buffer.from(lines.join('')); assert.equal(bytes.length,target);
      const intent=await requestFor(bytes); pending.set(objectKey(company,`${intent.id}.csv`),bytes);
      await direct.complete(user,intent.id);
      await service.map(user,intent.id,{respondent_id:'id',text:'text'});
      const ready=await service.requireReadyForAnalysis(user,intent.id);
      assert.equal(ready.status,'ready'); assert.equal(ready.file_bytes,target); assert.ok(ready.statistics.respondents>1000);
      await assert.rejects(service.requireReadyForAnalysis(other,intent.id),/Not found/);
      const analysis=await createAnalysisRepository(app).enqueue(user,intent.id,{...analysisConfig({LLM_PROVIDER:'ollama'}),provenanceVersion:undefined});
      assert.ok(analysis);
      // This large-source transport check does not claim large live inference.
      await owner.query("UPDATE jobs SET available_at=now()+interval '1 day' WHERE survey_id=$1",[intent.id]);
    });
    await t.test('HTTP private upload authorization, JSON CSRF, mapping and original immutable source access',async()=>{
      const web=createApp({config:{sessionSecret:randomBytes(40).toString('hex'),cookieSecure:false,trustProxy:false,production:false,ingestion:settings},pool:app,uploadStore:store,sessionStore:new session.MemoryStore()});
      await request(web).post('/surveys/direct').send({}).expect(302);
      const {agent}=await login(web,'admin','completion'), csrf=token(await agent.get('/surveys').expect(200));
      await agent.post('/surveys/direct').send({}).expect(403);
      const {agent:viewer}=await login(web,'viewer','completion'); await viewer.post('/surveys/direct').send({}).expect(403);
      const ticket=(await agent.post('/surveys/direct').send({_csrf:csrf,filename:'http.csv',contentType:'text/csv',bytes:smallBytes.length,sha256:digest(smallBytes),referenceYear:2026}).expect(201)).body;
      pending.set(objectKey(company,`${ticket.id}.csv`),smallBytes);
      const {agent:foreign}=await login(web,'admin','foreign'), foreignCsrf=token(await foreign.get('/surveys').expect(200));
      await foreign.post(`/surveys/direct/${ticket.id}/complete`).send({_csrf:foreignCsrf}).expect(404);
      const result=await agent.post(`/surveys/direct/${ticket.id}/complete`).send({_csrf:csrf}).expect(200);
      await agent.get(result.body.location).expect(200);
      await agent.post(`/surveys/${ticket.id}/mapping`).type('form').send({_csrf:csrf,map_respondent_id:'id',map_text:'text'}).expect(302);
      await agent.get(`/surveys/${ticket.id}/validation`).expect(200);
    });
    await t.test('shutdown cancels active inference, requeues without an attempt charge and restart completes from durable state',async()=>{
      await service.map(user,smallId,{respondent_id:'id',text:'text'});
      const analyses=createAnalysisRepository(app), params={...analysisConfig({LLM_PROVIDER:'ollama'}),provenanceVersion:undefined};
      const id=await analyses.enqueue(user,smallId,params), controller=new AbortController(); let entered;
      const started=new Promise(resolve=>{entered=resolve;});
      const running=processNextJob(worker,{signal:controller.signal,heartbeatMs:10,providerFactory:(saved,{signal})=>({embed:async()=>{entered(); await new Promise((resolve,reject)=>signal.addEventListener('abort',()=>reject(Error('Cancelled')),{once:true}));}})});
      await started; await delay(50); controller.abort(); await running;
      const job=(await owner.query('SELECT * FROM jobs WHERE survey_id=$1',[smallId])).rows[0];
      assert.equal(job.status,'pending'); assert.equal(job.attempts,0); assert.equal(job.lock_token,null);
      assert.equal((await analyses.find(company,id)).status,'queued');
      await processNextJob(worker,{providerFactory:()=>testProvider(768),heartbeatMs:10});
      assert.equal((await analyses.find(company,id)).status,'completed');
    });
    await t.test('heartbeat serializes tenant transactions, renews leases and detects stale ownership',async()=>{
      const job=(await owner.query("INSERT INTO jobs(company_id,requested_by,type,status,locked_at,lock_token) VALUES($1,$2,'foundation_check','running',now()-interval '4 minutes',gen_random_uuid()) RETURNING *",[company,user.id])).rows[0];
      const client=await worker.connect(), reserved=serializedSession(client);
      try {
        const heartbeat=startJobLease(reserved,job,{heartbeatMs:10});
        await Promise.all(Array.from({length:3},()=>withTenant(reserved,company,async db=>{await delay(15); await db.query('SELECT 1');})));
        await heartbeat.stop();
        const age=(await client.query('SELECT extract(epoch FROM now()-locked_at)::float AS age FROM jobs WHERE id=$1',[job.id])).rows[0]?.age;
        // No tenant context leaks after COMMIT.
        assert.equal(age,undefined);
        await renewJobLease(reserved,job);
        await withTenant(reserved,company,db=>db.query('UPDATE jobs SET lock_token=gen_random_uuid() WHERE id=$1',[job.id]));
        const lost=startJobLease(reserved,job,{heartbeatMs:10}); await delay(60); await lost.stop();
        assert.equal(lost.lost,true); assert.equal(lost.signal.aborted,true);
        assert.equal(await requeueInterruptedJob(reserved,job),false);
      } finally {client.release();}
      assert.ok((await owner.query('SELECT extract(epoch FROM now()-locked_at)::float AS age FROM jobs WHERE id=$1',[job.id])).rows[0].age<2);
    });
  } finally {await backing.end(); await db.close();}
});

test('worker health is loopback-only, generic and closes; model inventory and idle shutdown fail safely',async()=>{
  const state={ready:true,stopping:false,lastActivity:Date.now()}, server=await workerHealth(state,0);
  try {
    assert.equal(server.address().address,'127.0.0.1');
    const origin=`http://127.0.0.1:${server.address().port}`;
    assert.deepEqual(await (await fetch(origin+'/health')).json(),{status:'ok'});
    state.stopping=true; assert.equal((await fetch(origin+'/health')).status,503);
    state.stopping=false; state.lastActivity=0; assert.equal((await fetch(origin+'/health')).status,503);
  } finally {await new Promise(resolve=>server.close(resolve));}
  const config={ollamaBaseUrl:'http://127.0.0.1:11434',model:'qwen2.5:7b-instruct',embeddingModel:'nomic-embed-text'};
  await verifyLocalModels(config,async()=>({ok:true,json:async()=>({models:[{name:config.model},{name:'nomic-embed-text:latest'}]})}));
  await assert.rejects(verifyLocalModels(config,async()=>({ok:true,json:async()=>({models:[]})})),/missing/);
  await assert.rejects(verifyLocalModels(config,async()=>{throw Error('private internal value');}),/unavailable/);
  const controller=new AbortController(); let claims=0;
  await runWorker({pool:{},state,signal:controller.signal,pollMs:10,processJob:async()=>{claims++;controller.abort();return false;},reportError:()=>assert.fail('No idle shutdown error should be logged')});
  assert.equal(claims,1);
});
