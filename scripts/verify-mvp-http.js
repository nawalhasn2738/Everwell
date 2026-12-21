import 'dotenv/config';
import { readFile, writeFile } from 'node:fs/promises';
import assert from 'node:assert/strict';
const small = JSON.parse(await readFile('tmp/ollama-small-results.json', 'utf8'));
const phase2 = JSON.parse(await readFile('tmp/mvp-phase2-results.json', 'utf8'));
const results = { method: 'real HTTP, not browser automation', checks: [] };
const base = 'http://127.0.0.1:3001';
function browser() {
  const cookies = new Map();
  return async (path, init = {}) => {
    const res = await fetch(base + path, { ...init, redirect: 'manual', signal: AbortSignal.timeout(30000), headers: { ...init.headers, Cookie: [...cookies].map(([k,v]) => `${k}=${v}`).join('; ') } });
    for (const c of res.headers.getSetCookie()) { const first = c.split(';')[0], i = first.indexOf('='); cookies.set(first.slice(0,i), first.slice(i+1)); }
    return res;
  };
}
const csrf = text => text.match(/name="_csrf" value="([a-f0-9]+)"/)[1];
async function login(role, company = 'everwell-demo') {
  const send = browser(); const page = await send('/login'); assert.equal(page.status, 200);
  const response = await send('/login', { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams({ _csrf: csrf(await page.text()), company, email: `${role}@everwell.local`, password: process.env.SEED_PASSWORD }) });
  assert.equal(response.status, 302); return send;
}
const admin = await login('admin');
for (const [screen, path] of [
  ['questionnaire', '/questionnaire'], ['upload', '/surveys'], ['mapping', `/surveys/${small.surveyId}/mapping`],
  ['validation', `/surveys/${small.surveyId}/validation`], ['analysis', `/analyses/${small.analysisId}`],
  ['results', `/analyses/${small.analysisId}/results`], ['verbatims', `/analyses/${small.analysisId}/verbatims`],
  ['recommendations', `/recommendations/${phase2.recommendationId}`],
]) {
  const res = await admin(path); assert.equal(res.status, 200, screen); const html = await res.text();
  assert.match(html, /<main/); results.checks.push({ screen, http: res.status });
  if (screen === 'recommendations') { assert.match(html, /Coverage and uncertainty/); assert.match(html, /Evidence-backed gap comparisons/); }
  if (screen === 'analysis') assert.match(html, /id="company-context"/);
}
const latest = await admin(`/analyses/latest/${small.surveyId}`); assert.equal(latest.status, 302); assert.equal(latest.headers.get('location'), `/analyses/${small.analysisId}/results`);
results.checks.push({ name: 'latest completed per survey', http: 302 });
const viewer = await login('viewer');
for (const path of ['/documents', '/jobs', '/questionnaire', '/surveys']) { const res = await viewer(path); assert.equal(res.status, 403); }
results.checks.push({ name: 'Viewer restricted reads', http: 403 });
const other = await login('admin', 'second-demo'); assert.equal((await other(`/analyses/latest/${small.surveyId}`)).status, 404);
results.checks.push({ name: 'foreign latest completed denied', http: 404 });
results.status = 'passed'; await writeFile('tmp/mvp-http-results.json', JSON.stringify(results, null, 2));
console.log(JSON.stringify(results));
