import { test, expect } from '@playwright/test';

test('Chromium starts and executes a real page interaction', async ({ page, browser }, testInfo) => {
  await page.setContent('<!doctype html><html lang="en"><title>Browser startup</title><button>Verify startup</button><p role="status">Ready</p><script>document.querySelector("button").onclick=()=>document.querySelector("p").textContent="Browser interaction passed"</script></html>');
  await page.getByRole('button', { name: 'Verify startup' }).click();
  await expect(page.getByRole('status')).toHaveText('Browser interaction passed');
  await page.screenshot({ path: testInfo.outputPath('browser-startup.png') });
  await testInfo.attach('runtime', { body: JSON.stringify({ engine: 'chromium', version: browser.version(), scope: 'Browser startup only, not Everwell screen acceptance' }), contentType: 'application/json' });
});
