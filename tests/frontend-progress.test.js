import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { runInNewContext } from 'node:vm';

const script = await readFile(new URL('../public/progress.js', import.meta.url), 'utf8');
function harness(data, { fail = false, state = 'queued' } = {}) {
  const timers = [], elements = new Map(), calls = [];
  let reloads = 0, submit;
  const button = { disabled: false, textContent: 'Start' };
  const panel = { dataset: { statusUrl: '/analyses/test/status', runState: state }, querySelector(selector) { if (!elements.has(selector)) elements.set(selector, {}); return elements.get(selector); } };
  const form = { addEventListener(event, fn) { submit = fn; }, setAttribute() {}, querySelectorAll() { return [button]; } };
  runInNewContext(script, {
    document: { querySelectorAll: () => [form], querySelector: () => panel }, URL,
    window: { location: { origin: 'http://localhost', reload: () => reloads++ } },
    setTimeout: fn => timers.push(fn),
    fetch: async (url, options) => { calls.push({ url, options }); if (fail) throw Error('offline'); return { ok: true, json: async () => data }; },
  });
  return { timers, elements, calls, button, submit: () => submit(), reloads: () => reloads };
}
test('browser enhancement polls persisted progress using inert text and same-origin credentials', async () => {
  const h = harness({ status: 'running', progress: 42, stage: '<script>inert</script>' });
  await h.timers.shift()();
  assert.equal(h.elements.get('[data-progress]').textContent, '42%');
  assert.equal(h.elements.get('[data-stage]').textContent, '<script>inert</script>');
  assert.equal(h.elements.get('progress').value, 42);
  assert.equal(h.calls[0].options.credentials, 'same-origin');
  assert.equal(h.timers.length, 1);
  h.submit(); assert.equal(h.button.disabled, true);
});
test('completed and failed browser polls reload once to verified server-rendered state', async () => {
  for (const status of ['completed','failed']) {
    const h = harness({ status, progress: 100 }); await h.timers.shift()();
    assert.equal(h.reloads(), 1); assert.equal(h.timers.length, 0);
  }
});
test('offline or invalid progress stops polling and offers manual refresh', async () => {
  for (const options of [{ fail: true }, {}]) {
    const h = harness({ status: 'running', progress: 999 }, options); await h.timers.shift()();
    assert.match(h.elements.get('[data-poll-note]').textContent, /Refresh/);
    assert.equal(h.timers.length, 0); assert.equal(h.reloads(), 0);
  }
});
test('already terminal pages do not poll or call providers', () => {
  const h = harness({}, { state: 'completed' }); assert.equal(h.timers.length, 0); assert.equal(h.calls.length, 0);
});
