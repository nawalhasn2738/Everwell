'use strict';
document.querySelectorAll('form[data-once]').forEach(form => form.addEventListener('submit', () => {
  form.setAttribute('aria-busy', 'true');
  form.querySelectorAll('button[type="submit"], button:not([type])').forEach(button => { button.disabled = true; button.textContent = 'Submitting…'; });
}));
const panel = document.querySelector('[data-status-url]');
if (panel && ['queued', 'running'].includes(panel.dataset.runState)) {
  const poll = async () => {
    try {
      const url = new URL(panel.dataset.statusUrl, window.location.origin);
      if (url.origin !== window.location.origin) return;
      const response = await fetch(url, { credentials: 'same-origin', headers: { Accept: 'application/json' }, cache: 'no-store' });
      if (!response.ok) throw new Error('Status unavailable');
      const data = await response.json();
      if (!['queued', 'running', 'completed', 'failed'].includes(data.status) || !Number.isInteger(data.progress) || data.progress < 0 || data.progress > 100) throw new Error('Invalid status');
      if (['completed', 'failed'].includes(data.status)) { window.location.reload(); return; }
      panel.querySelector('[data-status]').textContent = data.status;
      panel.querySelector('[data-stage]').textContent = data.stage;
      panel.querySelector('[data-progress]').textContent = `${data.progress}%`;
      panel.querySelector('progress').value = data.progress;
      setTimeout(poll, 4000);
    } catch {
      const note = panel.querySelector('[data-poll-note]');
      if (note) note.textContent = 'Automatic refresh is unavailable. Use the Refresh link to check persisted status.';
    }
  };
  setTimeout(poll, 3000);
}
