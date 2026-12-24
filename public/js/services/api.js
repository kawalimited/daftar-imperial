async function requestJson(url, options = {}) {
  const res = await fetch(url, {
    credentials: 'same-origin',
    ...options,
    headers: {
      ...(options.body ? { 'Content-Type': 'application/json' } : {}),
      ...(options.headers || {})
    }
  });
  const data = await res.json().catch(() => ({}));
  return { res, data };
}

export function submitRegistration(payload) {
  return requestJson('/api/register', {
    method: 'POST',
    body: JSON.stringify(payload)
  });
}

export function checkRegistrationStatus(kode) {
  return requestJson(`/api/status?kode=${encodeURIComponent(kode)}`);
}

export function fetchServerStatus(force = false) {
  return requestJson(force ? '/api/server-status?refresh=1' : '/api/server-status');
}

export function fetchPublicConfig() {
  return requestJson('/api/config');
}

export function adminCheckSession() {
  return requestJson('/api/admin/session');
}

export function adminLogin(password) {
  return requestJson('/api/admin/login', {
    method: 'POST',
    body: JSON.stringify({ password })
  });
}

export function adminLogout() {
  return requestJson('/api/admin/logout', { method: 'POST' });
}

export function adminFetchSubmissions() {
  return requestJson('/api/admin/submissions');
}

export function adminUpdateSubmissionStatus(id, status, extra = {}) {
  return requestJson('/api/admin/submissions', {
    method: 'PATCH',
    body: JSON.stringify({ id, status, ...extra })
  });
}

export function adminDeleteSubmission(id) {
  return requestJson('/api/admin/submissions', {
    method: 'DELETE',
    body: JSON.stringify({ id })
  });
}

export function adminSaveConfig(config) {
  return requestJson('/api/admin/config', {
    method: 'PUT',
    body: JSON.stringify(config)
  });
}

export function adminFetchAutoAcc() {
  return requestJson('/api/admin/auto-acc');
}

export function adminSetAutoAcc(enabled) {
  return requestJson('/api/admin/auto-acc', {
    method: 'PUT',
    body: JSON.stringify({ enabled: Boolean(enabled) })
  });
}

export function adminFetchConsoleStatus() {
  return requestJson('/api/admin/console');
}

export function adminSendConsoleCommand(command) {
  return requestJson('/api/admin/console', {
    method: 'POST',
    body: JSON.stringify({ command })
  });
}
