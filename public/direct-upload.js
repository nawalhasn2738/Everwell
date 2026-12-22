/* Signed capabilities remain in this request's memory only. */
(() => {
  const form = document.querySelector('form[data-direct-upload]');
  if (!form) return;
  const status = document.querySelector('[data-upload-status]');
  form.addEventListener('submit', async event => {
    event.preventDefault();
    const button = form.querySelector('button'), file = form.elements.file.files[0];
    if (!file || file.size < 1 || file.size > Number(form.dataset.maxBytes)) {
      status.textContent = 'Choose a non-empty CSV within the displayed upload limit.'; return;
    }
    button.disabled = true; status.textContent = 'Uploading and verifying the source file…';
    const csrf = form.elements._csrf.value;
    const post = async (url, body) => {
      const response = await fetch(url, { method: 'POST', credentials: 'same-origin', redirect: 'error', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ...body, _csrf: csrf }) });
      if (!response.ok) throw Error('Upload could not be completed. Reload this page and try again.');
      return response.json();
    };
    try {
      const digest = await crypto.subtle.digest('SHA-256', await file.arrayBuffer());
      const sha256 = [...new Uint8Array(digest)].map(byte => byte.toString(16).padStart(2, '0')).join('');
      const ticket = await post('/surveys/direct', { filename: file.name, contentType: 'text/csv', bytes: file.size, sha256, referenceYear: form.elements.reference_year.value });
      const data = new FormData();
      for (const [name, value] of Object.entries(ticket.fields)) data.append(name, value);
      data.append('file', file, file.name);
      const uploaded = await fetch(ticket.url, { method: 'POST', body: data, credentials: 'omit', redirect: 'error' });
      if (!uploaded.ok) throw Error('Private storage rejected the file. Check the upload configuration and try again.');
      let completed;
      try { completed = await post(`/surveys/direct/${ticket.id}/complete`, {}); }
      catch { completed = await post(`/surveys/direct/${ticket.id}/complete`, {}); }
      if (!/^\/surveys\/[a-f0-9-]{36}\/mapping$/.test(completed.location)) throw Error('Upload completion returned an invalid destination.');
      location.assign(completed.location);
    } catch (error) {
      status.textContent = error instanceof TypeError ? 'The upload connection failed. Reload this page and try again.' : error.message;
      button.disabled = false;
    }
  });
})();
