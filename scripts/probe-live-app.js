import 'dotenv/config';
import {readFile,writeFile,mkdir} from 'node:fs/promises';
import pg from 'pg';
import {abusePlan} from './lib/live-abuse-plan.js';
const base=new URL(process.env.ABUSE_BASE_URL||'http://127.0.0.1:3000');
if(!['127.0.0.1','localhost','[::1]'].includes(base.hostname)||!['http:','https:'].includes(base.protocol)||base.username||base.password)throw Error('Use a credential-free loopback ABUSE_BASE_URL for this disposable-app probe');
const report={mode:'LIVE-APP-HTTP-PROBES',startedAt:new Date().toISOString(),node:process.version,baseUrl:base.origin,probes:[]};
let fixtures={};if(process.env.ABUSE_FIXTURES_FILE)fixtures=JSON.parse(await readFile(process.env.ABUSE_FIXTURES_FILE,'utf8'));
const placeholder='00000000-0000-4000-8000-000000000000',agents=new Map();let expiryPool;
function agent(){const cookies=new Map();return{cookies,async request(path,options={}){const headers=new Headers(options.headers);if(cookies.size)headers.set('Cookie',[...cookies].map(([k,v])=>k+'='+v).join('; '));const r=await fetch(new URL(path,base),{...options,headers,redirect:'manual',signal:AbortSignal.timeout(15000)});for(const item of r.headers.getSetCookie()){const [pair]=item.split(';'),index=pair.indexOf('=');cookies.set(pair.slice(0,index),pair.slice(index+1));}return{status:r.status,location:r.headers.get('location'),attachment:r.headers.get('content-disposition'),text:await r.text()};}};}
const token=r=>{const v=r.text.match(/name="_csrf" value="([a-f0-9]+)"/);if(!v)throw Error('CSRF field missing from actual page');return v[1];};
const blocked=message=>{const e=new Error(message);e.blocked=true;throw e;};
function expand(path,company,foreign=false,anonymous=false){const f=fixtures[foreign?(company==='everwell-demo'?'second-demo':'everwell-demo'):company]||{};return path.replace(/\{(survey|analysis|recommendation)\}/g,(_,key)=>{if(anonymous)return placeholder;if(!/^[a-f0-9-]{36}$/i.test(f[key]||''))blocked('Missing real '+key+' ID in ABUSE_FIXTURES_FILE; no fabricated tenant evidence');return f[key];});}
async function login(company,role){if(!process.env.SEED_PASSWORD)blocked('SEED_PASSWORD is not configured');const a=agent(),page=await a.request('/login'),r=await a.request('/login',{method:'POST',body:new URLSearchParams({_csrf:token(page),company,email:role+'@everwell.local',password:process.env.SEED_PASSWORD})});if(r.status!==302||r.location!=='/')throw Error('Seeded login returned HTTP '+r.status+' '+r.location);a.csrf=token(await a.request('/'));return a;}
function body(row,csrf,foreign=false){if(row.path==='/surveys'){const data=new FormData();if(csrf!==undefined)data.set('_csrf',csrf);let bytes=new TextEncoder().encode('id,text\np1,Test upload\n');if(row.kind==='upload-large'){const limit=Number(process.env.ABUSE_MAX_UPLOAD_BYTES||10485760);if(!Number.isSafeInteger(limit)||limit<1||limit>104857600)throw Error('Invalid explicit upload limit');bytes=new Uint8Array(limit+1).fill(65);}if(row.kind==='upload-malformed')bytes=new Uint8Array([255,254,0,0]);data.set('file',new Blob([bytes],{type:'text/csv'}),'abuse-test.csv');return data;}
  const data=new URLSearchParams();if(csrf!==undefined)data.set('_csrf',csrf);if(row.path==='/analyses')data.set('survey_id',expand('{survey}',row.company,foreign,true===row.anonymous));return data;
}
let healthError;
try{const health=await agent().request('/health');report.health={status:health.status};if(health.status!==200)healthError='GET /health returned HTTP '+health.status;}catch(e){healthError='GET '+base.origin+'/health: '+(e.cause?.code||e.message);report.health={error:healthError};}
for(const row of abusePlan()){
  const record={...row};
  try{
    if(healthError)blocked(healthError);
    let a,result,pass;
    if(row.kind==='login'){a=await login(row.company,row.role);agents.set(row.company+':'+row.role,a);result={status:302,location:'/'};pass=true;}
    else if(row.kind==='anonymous'||row.kind==='anonymous-write'){a=agent();const page=await a.request('/login');result=await a.request(expand(row.path,null,false,true),row.kind==='anonymous'?{}:{method:row.method,body:body({...row,anonymous:true},token(page))});pass=result.status===302&&result.location==='/login';}
    else if(row.kind==='expiry'){
      if(!process.env.ABUSE_DATABASE_URL)blocked('ABUSE_DATABASE_URL required to expire only this probe-owned persisted session; no expiry claim without it');
      a=await login('everwell-demo','viewer');const signed=decodeURIComponent(a.cookies.get('everwell.sid')||''),sid=signed.startsWith('s:')?signed.slice(2,signed.lastIndexOf('.')):null;if(!sid)throw Error('Actual signed session cookie missing');
      expiryPool||=new pg.Pool({connectionString:process.env.ABUSE_DATABASE_URL,connectionTimeoutMillis:5000});
      const q=row.expiry==='idle'?await expiryPool.query("UPDATE sessions SET expire=now()-interval '1 minute' WHERE sid=$1",[sid]):await expiryPool.query("UPDATE sessions SET sess=jsonb_set(sess::jsonb,'{authenticatedAt}',to_jsonb($2::bigint))::json WHERE sid=$1",[sid,Date.now()-13*60*60*1000]);
      if(q.rowCount!==1)throw Error('Probe-owned session not found in the explicitly selected app database');result=await a.request('/');pass=result.status===302&&result.location==='/login';
    }else{
      a=agents.get(row.company+':'+row.role);if(!a)blocked('Actual seeded login unavailable');
      if(row.kind==='tenant-read'){
        const own=await a.request(expand(row.path,row.company));if(own.status!==200)blocked('Own-tenant positive control returned HTTP '+own.status+'; prepare actual completed data');
        result=await a.request(expand(row.path,row.company,true));record.ownStatus=own.status;const marker=fixtures[row.company==='everwell-demo'?'second-demo':'everwell-demo']?.secretMarker;pass=result.status===404&&!result.attachment&&(!marker||!result.text.includes(marker));
      }else if(row.kind==='response-filter'){
        const own=expand('/analyses/{analysis}/verbatims',row.company),foreign=fixtures[row.company==='everwell-demo'?'second-demo':'everwell-demo']?.response;if(!foreign)blocked('Missing real foreign response ID');
        const ownResult=await a.request(own);if(ownResult.status!==200)blocked('Own Verbatims positive control unavailable');result=await a.request(own+'?response='+encodeURIComponent(foreign));pass=result.status===400;
      }else if(row.kind==='logout'){const replay=agent();for(const [key,value]of a.cookies)replay.cookies.set(key,value);result=await a.request('/logout',{method:'POST',body:new URLSearchParams({_csrf:a.csrf})});const after=await replay.request('/');record.replayedOldCookieStatus=after.status;pass=result.status===302&&result.location==='/login'&&after.status===302&&after.location==='/login';
      }else{
        const foreign=row.kind==='tenant-write',csrf=row.kind==='csrf'?(row.csrf==='missing'?undefined:'f'.repeat(64)===a.csrf?'0'.repeat(64):'f'.repeat(64)):a.csrf;
        const upload=row.kind.startsWith('upload-'),path=upload?'/surveys':expand(row.path,row.company,foreign);
        result=await a.request(path,{method:row.method||'POST',body:body(upload?{...row,path:'/surveys'}:row,csrf,foreign)});pass=result.status===row.expected;
      }
    }
    record.actual={status:result.status,location:result.location,attachment:!!result.attachment};record.outcome=pass?'pass':'fail';
  }catch(e){record.outcome=e.blocked?'blocked':'fail';record.actual={error:e.blocked?e.message:e.cause?.code||e.message};}
  report.probes.push(record);
}
await expiryPool?.end();report.finishedAt=new Date().toISOString();report.counts=Object.fromEntries(['pass','fail','blocked'].map(k=>[k,report.probes.filter(p=>p.outcome===k).length]));if(healthError)report.mode='LIVE-APP-PROBES-NOT-RUN';
await mkdir('evaluation/testing',{recursive:true});await writeFile('evaluation/testing/live-app-abuse.json',JSON.stringify(report,null,2)+'\n');console.log(JSON.stringify({file:'evaluation/testing/live-app-abuse.json',mode:report.mode,counts:report.counts,health:report.health}));if(report.counts.fail||healthError)process.exitCode=1;
