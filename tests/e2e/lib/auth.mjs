import { expect } from '@playwright/test';
import { qaEnvironment } from './environment.mjs';

export async function verifyEndpoint(request) {
  const qa = await qaEnvironment();
  const response = await request.get('/__e2e/identity');
  expect(response.ok()).toBeTruthy();
  const identity = await response.json();
  expect(identity.target).toEqual(qa.settings.target);
  expect(identity.endpointHash).toBe(qa.endpointHash);
  expect(identity.baseURL).toBe(qa.settings.baseURL);
  expect(identity.pendingOrRunningJobs).toBe(0);
  expect(identity.roles.map(r => r.current_user)).toEqual(['everwell_app', 'everwell_worker']);
  return identity;
}

export async function login(page, role = 'admin', foreign = false) {
  const qa = await qaEnvironment();
  try {
    await verifyEndpoint(page.request);
    await page.goto('/login');
    await page.getByLabel('Company slug').fill(foreign ? qa.settings.accounts.foreignCompany : qa.settings.accounts.company);
    await page.getByLabel('Email', { exact: true }).fill(qa.settings.accounts[role]);
    await page.getByLabel('Password', { exact: true }).fill(qa.env.SEED_PASSWORD);
    await page.getByRole('button', { name: 'Log in', exact: true }).click();
    await expect(page).toHaveURL(`${qa.settings.baseURL}/`);
    await expect(page.getByRole('button', { name: 'Log out' })).toBeVisible();
  } catch { throw Error('QA browser authentication failed; credential values and original fill-call errors are intentionally omitted.'); }
}
