import { test, expect } from '@playwright/test';
import { randomBytes, createHash } from 'node:crypto';
import { createServer } from 'node:http';
import { Readable } from 'node:stream';
import pg from 'pg';
import session from 'express-session';
import bcrypt from 'bcryptjs';
import pino from 'pino';
import { PGlite } from '@electric-sql/pglite';
import { vector } from '@electric-sql/pglite-pgvector';
import { createPgConfig } from '@electric-sql/pglite/node-postgres';
import { migrate } from '../../scripts/migrate.js';
import { provisionRoles } from '../../scripts/roles.js';
import { databaseTestCredentials } from '../fixtures/database-credentials.js';
import { scopedLocalPool } from './lib/local-database.mjs';
import { createApp } from '../../src/app.js';
import { ingestionConfig } from '../../src/ingestion/config.js';

test('private direct 10 MiB CSV upload verifies and maps through the real browser without proxying file bytes',async({page})=>{
  test.skip(process.env.E2E_LOCAL_QA!=='1','Disposable local storage and database fixture only');
  const db=new PGlite({extensions:{vector}}), backing=new pg.Pool({...createPgConfig(db),max:1});
  const owner=scopedLocalPool(backing,'postgres'), appPool=scopedLocalPool(backing,'everwell_app');
  const pending=new Map(), approved=new Map(), tickets=new Map(); let webOrigin, storageServer, webServer, storagePosts=0, fileProxyPosts=0;
  const listen=server=>new Promise(resolve=>server.listen(0,'127.0.0.1',()=>resolve(`http://127.0.0.1:${server.address().port}`)));
  const close=server=>server&&new Promise(resolve=>server.close(resolve));
  try {
    await migrate(owner); await provisionRoles(owner,databaseTestCredentials({}));
    const company=(await owner.query("INSERT INTO companies(slug,name) VALUES('direct-browser','Synthetic direct upload') RETURNING id")).rows[0].id;
    await owner.query("INSERT INTO users(company_id,email,password_hash,role) VALUES($1,'admin@test.local',$2,'admin')",[company,await bcrypt.hash(process.env.E2E_LOCAL_PASSWORD,4)]);
    storageServer=createServer(async(req,res)=>{
      // Local fixture emulates the signature policy boundary; actual SigV4
      // policy construction is separately verified offline in completion.test.
      try {
        if(req.headers.origin!==webOrigin||req.method!=='POST') {res.writeHead(403).end();return;}
        res.setHeader('Access-Control-Allow-Origin',webOrigin);
        const data=await new Request('http://127.0.0.1/upload',{method:'POST',headers:req.headers,body:Readable.toWeb(req),duplex:'half'}).formData();
        const ticket=tickets.get(data.get('capability')), file=data.get('file');
        if(!ticket||ticket.expires<Date.now()||data.get('key')!==ticket.key||data.get('Content-Type')!=='text/csv'||!file||file.size!==ticket.bytes) {res.writeHead(403).end();return;}
        const bytes=Buffer.from(await file.arrayBuffer());
        if(createHash('sha256').update(bytes).digest('hex')!==ticket.digest) {res.writeHead(403).end();return;}
        pending.set(ticket.key,bytes); storagePosts++; res.writeHead(204).end();
      } catch {res.writeHead(400).end();}
    });
    const storageOrigin=await listen(storageServer);
    const store={
      async signUpload(cid,key,bytes,digest) {const capability=randomBytes(32).toString('hex'), objectKey=`${cid}/${key}`;tickets.set(capability,{key:objectKey,bytes,digest,expires:Date.now()+300000});return {url:storageOrigin,fields:{key:objectKey,'Content-Type':'text/csv',capability}};},
      async getPending(cid,key) {return pending.get(`${cid}/${key}`);},
      async put(cid,key,bytes) {const id=`${cid}/${key}`;if(approved.has(id))throw Error('Immutable');approved.set(id,Buffer.from(bytes));},
      async get(cid,key) {return approved.get(`${cid}/${key}`);},
      async remove(cid,key) {approved.delete(`${cid}/${key}`);},
    };
    const config={sessionSecret:randomBytes(40).toString('hex'),cookieSecure:false,trustProxy:false,production:false,ingestion:ingestionConfig({}),neon:{storage:{endpoint:storageOrigin}}};
    const web=createApp({config,pool:appPool,sessionStore:new session.MemoryStore(),uploadStore:store,httpLogger:pino({enabled:false})});
    webServer=createServer(web); webOrigin=await listen(webServer);
    page.on('request',req=>{if(req.method()==='POST'&&req.url()===webOrigin+'/surveys')fileProxyPosts++;});
    await page.goto(webOrigin+'/login'); await page.getByLabel('Company slug').fill('direct-browser');
    await page.getByLabel('Email').fill('admin@test.local'); await page.getByLabel('Password').fill(process.env.E2E_LOCAL_PASSWORD);
    await page.getByRole('button',{name:'Log in',exact:true}).click();
    await page.goto(webOrigin+'/surveys');
    const lines=['id,text,unused\n']; let remaining=10485760-lines[0].length;
    for(let i=1;remaining>0;i++) {const prefix=`${i},The interface feels cluttered.,`,length=Math.min(9000,remaining);lines.push(prefix+'x'.repeat(length-prefix.length-1)+'\n');remaining-=length;}
    await page.getByLabel('CSV file').setInputFiles({name:'synthetic-10mib.csv',mimeType:'text/csv',buffer:Buffer.from(lines.join(''))});
    await page.getByRole('button',{name:'Upload and map columns'}).click();
    await expect(page).toHaveURL(/\/surveys\/[a-f0-9-]{36}\/mapping$/,{timeout:60000});
    await page.locator('[name="map_respondent_id"]').selectOption('id'); await page.locator('[name="map_text"]').selectOption('text');
    await page.getByRole('button',{name:'Validate and save responses'}).click();
    await expect(page.getByRole('button',{name:'Start background analysis'})).toBeVisible({timeout:60000});
    expect(storagePosts).toBe(1); expect(fileProxyPosts).toBe(0); expect(approved.size).toBe(1);
    expect([...approved.values()][0].length).toBe(10485760);
  } finally {await close(webServer);await close(storageServer);await backing.end();await db.close();}
});
