// ═══════════════════════════════════════════
// UniVex SaaS — API Client (Multi-Tenant)
// ═══════════════════════════════════════════
window.API = (() => {
  const BASE = '/api';

  // ── Storage keys ──
  const KEYS = {
    token:  'univex_token',
    user:   'univex_user',
  };

  function getToken() { return localStorage.getItem(KEYS.token); }
  function setToken(t) { localStorage.setItem(KEYS.token, t); }

  function getUser() {
    try { return JSON.parse(localStorage.getItem(KEYS.user)); } catch { return null; }
  }
  function setUser(u) { localStorage.setItem(KEYS.user, JSON.stringify(u)); }

  function clearAuth() {
    localStorage.removeItem(KEYS.token);
    localStorage.removeItem(KEYS.user);
  }

  // ── Core request: sends JWT + tenant slug header every time ──
  async function request(method, path, body) {
    const token = getToken();
    const user  = getUser();

    const headers = { 'Content-Type': 'application/json' };

    // Always send Authorization if we have a token
    if (token) headers['Authorization'] = `Bearer ${token}`;

    // Send tenant slug so server always knows which tenant
    if (user?.tenant_slug) headers['X-Tenant-Slug'] = user.tenant_slug;

    const config = { method, headers };
    if (body && method !== 'GET') config.body = JSON.stringify(body);

    try {
      const res = await fetch(`${BASE}${path}`, config);
      const data = await res.json();

      if (res.status === 401 && data.expired) {
        clearAuth();
        window.location.href = '/index.html';
        return null;
      }
      return { ok: res.ok, status: res.status, data };
    } catch (err) {
      console.error('API Error:', err);
      return { ok: false, status: 0, data: { success: false, message: 'Error de conexión.' } };
    }
  }

  // ── Upload (multipart) ──
  async function uploadFile(path, formData) {
    const token = getToken();
    const user  = getUser();
    const headers = {};
    if (token) headers['Authorization'] = `Bearer ${token}`;
    if (user?.tenant_slug) headers['X-Tenant-Slug'] = user.tenant_slug;
    try {
      const res = await fetch(`${BASE}${path}`, { method: 'POST', headers, body: formData });
      const data = await res.json();
      return { ok: res.ok, status: res.status, data };
    } catch (err) {
      return { ok: false, status: 0, data: { success: false, message: 'Error al subir archivo.' } };
    }
  }

  // ── HTTP verbs ──
  const get    = (path, query) => {
    const url = query ? `${path}?${new URLSearchParams(query)}` : path;
    return request('GET', url);
  };
  const post   = (path, body)  => request('POST',   path, body);
  const put    = (path, body)  => request('PUT',    path, body);
  const patch  = (path, body)  => request('PATCH',  path, body);
  const del    = (path)        => request('DELETE', path);

  // ── Auth helpers ──
  async function login(username, password, tenantSlug) {
    const res = await post('/auth/login', { username, password, tenant_slug: tenantSlug });
    if (res?.ok && res.data?.data) {
      setToken(res.data.data.accessToken);
      setUser(res.data.data.user);
    }
    return res;
  }

  async function logout() {
    try { await post('/auth/logout'); } catch (_) {}
    clearAuth();
    window.location.href = '/index.html';
  }

  function requireAuth() {
    const token = getToken();
    const user  = getUser();
    if (!token || !user) { window.location.href = '/index.html'; return false; }
    return user;
  }

  function requireRole(...roles) {
    const user = requireAuth();
    if (!user) return false;
    if (!roles.includes(user.role)) { window.location.href = '/pages/dashboard.html'; return false; }
    return user;
  }

  return {
    get, post, put, patch, delete: del,
    uploadFile, login, logout,
    getToken, setToken, getUser, setUser, clearAuth,
    requireAuth, requireRole,
    BASE,
  };
})();

// ═══════════════════════════════════════════
// Toast notification system
// ═══════════════════════════════════════════
window.Toast = {
  show(message, type = 'info', duration = 4000) {
    let container = document.getElementById('toast-container');
    if (!container) {
      container = document.createElement('div');
      container.id = 'toast-container';
      container.style.cssText = 'position:fixed;bottom:24px;right:24px;z-index:200;display:flex;flex-direction:column;gap:8px;pointer-events:none;';
      document.body.appendChild(container);
    }
    const icons = {
      success: '✅', error: '❌', warning: '⚠️', info: 'ℹ️',
    };
    const colors = {
      success: 'background:rgba(34,197,94,0.92)',
      error:   'background:rgba(239,68,68,0.92)',
      warning: 'background:rgba(245,158,11,0.92)',
      info:    'background:rgba(59,130,246,0.92)',
    };
    const toast = document.createElement('div');
    toast.style.cssText = `pointer-events:all;padding:12px 16px;border-radius:12px;color:white;font-size:14px;font-weight:500;display:flex;align-items:center;gap:8px;box-shadow:0 4px 20px rgba(0,0,0,0.3);max-width:320px;animation:slideIn 0.3s ease forwards;${colors[type]}`;
    toast.innerHTML = `<span>${icons[type]||'ℹ️'}</span><span>${message}</span>`;
    container.appendChild(toast);
    setTimeout(() => {
      toast.style.animation = 'slideIn 0.3s ease reverse forwards';
      setTimeout(() => toast.remove(), 300);
    }, duration);
  },
  success: (m) => window.Toast.show(m, 'success'),
  error:   (m) => window.Toast.show(m, 'error'),
  warning: (m) => window.Toast.show(m, 'warning'),
  info:    (m) => window.Toast.show(m, 'info'),
};

// Inject toast animation
if (!document.getElementById('toast-anim-style')) {
  const s = document.createElement('style');
  s.id = 'toast-anim-style';
  s.textContent = '@keyframes slideIn{from{transform:translateX(100%);opacity:0}to{transform:translateX(0);opacity:1}}';
  document.head.appendChild(s);
}
