import AxeBuilder from '@axe-core/playwright';
import { expect } from '@playwright/test';

export async function auditScreen(page, testInfo, name) {
  // Genuine keyboard events, with focus starting before the first page control.
  await page.locator('body').evaluate(body => { body.setAttribute('tabindex', '-1'); body.focus(); body.removeAttribute('tabindex'); });
  await page.keyboard.press('Tab');
  const skip = page.getByRole('link', { name: 'Skip to content', exact: true });
  await expect(skip).toBeFocused();
  const focus = await skip.evaluate(element => ({ focusVisible: element.matches(':focus-visible'), outlineStyle: getComputedStyle(element).outlineStyle, outlineWidth: getComputedStyle(element).outlineWidth }));
  expect(focus.focusVisible).toBe(true); expect(focus.outlineStyle).not.toBe('none'); expect(Number.parseFloat(focus.outlineWidth)).toBeGreaterThanOrEqual(2);
  await page.keyboard.press('Tab'); await page.keyboard.press('Shift+Tab'); await expect(skip).toBeFocused();
  const layout = await page.evaluate(() => ({ viewport: innerWidth, documentWidth: document.documentElement.scrollWidth }));
  await page.screenshot({ path: testInfo.outputPath(`${name}.png`), fullPage: name !== '06-verbatims', mask: [page.locator('input[type=password]')] });
  await page.keyboard.press('Enter'); await expect(page).toHaveURL(/#main-content$/);
  const result = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze();
  const violations = result.violations.map(v => ({ id: v.id, impact: v.impact, help: v.help, helpUrl: v.helpUrl, targets: v.nodes.map(n => n.target) }));
  await testInfo.attach(`${name}-visual-accessibility`, { body: JSON.stringify({ focus, keyboardSkipLinkActivated: true, layout, violations, limitations: 'Automated rules and limited keyboard/layout observations are not full accessibility compliance.' }, null, 2), contentType: 'application/json' });
  expect(layout.documentWidth, 'Page body should not overflow the viewport; scrollable tables may scroll internally').toBeLessThanOrEqual(layout.viewport + 1);
  expect(violations, 'Automated accessibility findings').toEqual([]);
}

export async function uploadCsv(page, filename, text) {
  await page.goto('/surveys');
  await page.getByLabel('CSV file').setInputFiles({ name: filename, mimeType: 'text/csv', buffer: Buffer.from(text) });
  await page.getByRole('button', { name: 'Upload and map columns' }).click();
  await expect(page.getByRole('heading', { name: /^Map columns:/ })).toBeVisible();
}

export async function mapText(page) {
  await fieldSelect(page, 'respondent_id').selectOption('id');
  await fieldSelect(page, 'text').selectOption('text');
  await page.getByRole('button', { name: 'Validate and save responses' }).click();
  await expect(page.getByRole('heading', { name: /^Validation:/ })).toBeVisible();
}

// Wrapping labels include their option text; use the accessible role and stable
// leading field name rather than exact matching the entire label subtree.
export const fieldSelect = (page, field) => page.getByRole('combobox', { name: new RegExp(`^${field}\\b`) });
