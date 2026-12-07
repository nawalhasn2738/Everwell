import bcrypt from 'bcryptjs';
import session from 'express-session';
import request from 'supertest';
import { randomUUID } from 'node:crypto';
import { createApp } from '../src/app.js';

export const password = 'Testing-password-123!';
export const hash = await bcrypt.hash(password, 4);
export function fixture() {
  const companies = ['alpha', 'beta'].map(slug => ({ id: randomUUID(), slug, name: slug }));
  const users = companies.flatMap(company => ['admin', 'analyst', 'viewer'].map(role => ({
    id: randomUUID(), company_id: company.id, email: `${role}@test.local`, role, active: true, password_hash: hash,
  })));
  const documents = companies.map(company => ({ id: randomUUID(), company_id: company.id, title: `${company.slug} secret`, content: '<script>alert(1)</script>', status: 'draft' }));
  const jobs = [];
  const repositories = {
    companies: { findBySlug: async slug => companies.find(c => c.slug === slug) },
    users: {
      findByEmail: async (cid, email) => users.find(u => u.company_id === cid && u.email === email),
      findById: async (cid, id) => users.find(u => u.company_id === cid && u.id === id),
      list: async cid => users.filter(u => u.company_id === cid),
    },
    documents: {
      list: async cid => documents.filter(d => d.company_id === cid),
      find: async (cid, id) => documents.find(d => d.company_id === cid && d.id === id),
      create: async (cid, actor, title, content) => {
        const document = { id: randomUUID(), company_id: cid, created_by: actor, title, content, status: 'draft' };
        documents.push(document); return document;
      },
    },
    jobs: {
      list: async cid => jobs.filter(j => j.company_id === cid),
      enqueue: async (cid, actor) => { const job = { id: randomUUID(), company_id: cid, requested_by: actor }; jobs.push(job); return job; },
    },
  };
  const store = new session.MemoryStore();
  const app = createApp({ config: { sessionSecret: 'test-secret-with-at-least-32-characters', cookieSecure: false, trustProxy: false, production: false }, pool: { query: async () => ({ rows: [] }) }, repositories, sessionStore: store });
  return { app, store, users, companies, documents, jobs };
}
export function token(response) {
  const found = response.text.match(/name="_csrf" value="([a-f0-9]+)"/);
  if (!found) throw new Error('CSRF token missing');
  return found[1];
}
export async function login(app, role = 'admin', company = 'alpha') {
  const agent = request.agent(app);
  const page = await agent.get('/login').expect(200);
  const response = await agent.post('/login').type('form').send({ _csrf: token(page), company, email: `${role}@test.local`, password }).expect(302);
  return { agent, response };
}
