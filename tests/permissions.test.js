import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fixture, login, token } from './helpers.js';

for (const role of ['admin', 'analyst', 'viewer']) {
  test(`${role} has the specified read/write and user-directory permissions`, async () => {
    const { app, documents, jobs } = fixture();
    const { agent } = await login(app, role);
    const csrf = token(await agent.get('/').expect(200));
    await agent.get('/documents').expect(role === 'viewer' ? 403 : 200);
    await agent.get('/jobs').expect(role === 'viewer' ? 403 : 200);
    if (role === 'viewer') {
      await agent.get(`/documents/${documents[0].id}`).expect(403);
      const home = await agent.get('/').expect(200);
      assert.doesNotMatch(home.text, /Foundation tools|href="\/documents"|href="\/jobs"/);
    }
    await agent.get('/admin/users').expect(role === 'admin' ? 200 : 403);
    const expected = role === 'viewer' ? 403 : 302;
    await agent.post('/documents').type('form').send({ _csrf: csrf, title: 'Draft', content: 'Text' }).expect(expected);
    await agent.post('/jobs').type('form').send({ _csrf: csrf }).expect(expected);
    assert.equal(documents.length, role === 'viewer' ? 2 : 3);
    assert.equal(jobs.length, role === 'viewer' ? 0 : 1);
  });
}

test('tenant IDs in request input cannot change the tenant; foreign IDs return 404', async () => {
  const { app, documents, companies, users } = fixture();
  const { agent } = await login(app);
  const listing = await agent.get(`/documents?company_id=${companies[1].id}`).expect(200);
  assert.match(listing.text, /alpha secret/); assert.doesNotMatch(listing.text, /beta secret/);
  await agent.get(`/documents/${documents[1].id}`).expect(404);
  await agent.get('/documents/not-a-uuid').expect(404);
  const csrf = token(await agent.get('/'));
  await agent.post('/documents').type('form').send({ _csrf: csrf, company_id: companies[1].id, created_by: users[3].id, title: 'Injected', content: '' }).expect(302);
  assert.equal(documents.at(-1).company_id, companies[0].id);
  assert.equal(documents.at(-1).created_by, users[0].id);
});

test('document content is escaped and invalid drafts are rejected', async () => {
  const { app, documents } = fixture();
  const { agent } = await login(app, 'analyst');
  const page = await agent.get(`/documents/${documents[0].id}`).expect(200);
  assert.match(page.text, /&lt;script&gt;/); assert.doesNotMatch(page.text, /<script>/);
  await agent.post('/documents').type('form').send({ _csrf: token(page), title: ' ', content: '' }).expect(400);
});
