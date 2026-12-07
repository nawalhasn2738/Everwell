import { test } from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';
import { fixture, login, token, password } from './helpers.js';

test('anonymous access redirects; login rotates session and logout invalidates it', async () => {
  const { app } = fixture();
  await request(app).get('/documents').expect(302).expect('Location', '/login');
  const agent = request.agent(app);
  const initial = await agent.get('/login').expect(200);
  const oldCookie = initial.headers['set-cookie'][0].split(';')[0];
  const signedIn = await agent.post('/login').type('form').send({ company: 'alpha', email: 'admin@test.local', password, _csrf: token(initial) }).expect(302);
  const cookie = signedIn.headers['set-cookie'][0];
  assert.notEqual(cookie.split(';')[0], oldCookie);
  assert.match(cookie, /HttpOnly/); assert.match(cookie, /SameSite=Lax/);
  const home = await agent.get('/').expect(200);
  await request(app).get('/').set('Cookie', oldCookie).expect(302);
  await agent.post('/logout').type('form').send({ _csrf: token(home) }).expect(302);
  await request(app).get('/').set('Cookie', cookie.split(';')[0]).expect(302).expect('Location', '/login');
});

test('wrong password, unknown company and inactive account are rejected without disclosure', async () => {
  const { app, users } = fixture();
  const agent = request.agent(app);
  const csrf = token(await agent.get('/login'));
  const bodies = [];
  for (const data of [{ company: 'alpha', password: 'wrong' }, { company: 'unknown', password }]) {
    const response = await agent.post('/login').type('form').send({ ...data, email: 'admin@test.local', _csrf: csrf }).expect(401);
    bodies.push(response.text);
  }
  users[0].active = false;
  bodies.push((await agent.post('/login').type('form').send({ company: 'alpha', password, email: 'admin@test.local', _csrf: csrf }).expect(401)).text);
  assert.equal(new Set(bodies).size, 1);
});

test('CSRF protection covers login and writes; no GET logout', async () => {
  const { app } = fixture();
  await request(app).post('/login').type('form').send({ company: 'alpha', email: 'admin@test.local', password }).expect(403);
  const { agent } = await login(app);
  await agent.post('/documents').type('form').send({ title: 'No token', content: '' }).expect(403);
  await agent.post('/logout').expect(403);
  await agent.get('/logout').expect(404);
});

test('active sessions pick up role changes and account deactivation immediately', async () => {
  const { app, users } = fixture();
  const { agent } = await login(app);
  await agent.get('/admin/users').expect(200);
  users[0].role = 'viewer';
  await agent.get('/admin/users').expect(403);
  users[0].active = false;
  await agent.get('/').expect(302).expect('Location', '/login');
});

test('absolute session expiry forces reauthentication', async () => {
  const { app, store } = fixture();
  const { agent } = await login(app);
  for (const key of Object.keys(store.sessions)) {
    const data = JSON.parse(store.sessions[key]);
    if (data.identity) { data.authenticatedAt = Date.now() - 13 * 60 * 60 * 1000; store.sessions[key] = JSON.stringify(data); }
  }
  await agent.get('/').expect(302).expect('Location', '/login');
});

test('login rate limit rejects repeated guesses', async () => {
  const { app } = fixture();
  const agent = request.agent(app);
  const csrf = token(await agent.get('/login'));
  for (let i = 0; i < 20; i++) {
    await agent.post('/login').type('form').send({ _csrf: csrf, company: 'alpha', email: 'admin@test.local', password: 'wrong' }).expect(401);
  }
  await agent.post('/login').type('form').send({ _csrf: csrf, company: 'alpha', email: 'admin@test.local', password: 'wrong' }).expect(429);
});
