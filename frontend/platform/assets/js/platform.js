// ═══════════════════════════════════════════
// UniVex Platform Admin — API Client
// IMPORTANT: uses platform_token, NOT univex_token
// Never mixes with tenant API client
// ═══════════════════════════════════════════
window.PlatformAPI = (() => {
  const BASE = '/api';

  function getToken()  { return localStorage.getItem('platform_token'); }
  function getAdmin()  { try { return JSON.parse(localStorage.getItem('platform_admin')); } catch { return null; } }
  function clearAuth() {
    localStorage.removeItem('platform_token');
    localStorage.removeItem('platform_admin');
  }

  function requireAuth() {
    const token = getToken();
    const admin = getAdmin();
    if (!token || !admin) {
      window.location.href = '/platform/index.html';
      return false;
    }
    return admin;
  }

  // Core request — ONLY sends platform_token, never tenant token
  async function request(method, path, body, targetTenantId) {
    const token   = getToken();
    const headers = { 'Content-Type': 'application/json' };

    if (token) headers['Authorization'] = `Bearer ${token}`;
    // X-Target-Tenant: lets platform admin access a specific tenant's data
    if (targetTenantId) headers['X-Target-Tenant'] = targetTenantId;
    // NEVER send X-Tenant-Slug here — that header is for tenant users only

    const config = { method, headers };
    if (body && method !== 'GET') config.body = JSON.stringify(body);

    try {
      const res  = await fetch(`${BASE}${path}`, config);
      const data = await res.json();
      if (res.status === 401) {
        clearAuth();
        window.location.href = '/platform/index.html';
        return null;
      }
      return { ok: res.ok, status: res.status, data };
    } catch (err) {
      return { ok: false, status: 0, data: { success: false, message: 'Error de conexión.' } };
    }
  }

  async function uploadFile(path, formData, targetTenantId) {
    const token   = getToken();
    const headers = {};
    if (token) headers['Authorization'] = `Bearer ${token}`;
    if (targetTenantId) headers['X-Target-Tenant'] = targetTenantId;
    try {
      const res  = await fetch(`${BASE}${path}`, { method: 'POST', headers, body: formData });
      const data = await res.json();
      return { ok: res.ok, status: res.status, data };
    } catch (err) {
      return { ok: false, status: 0, data: { success: false, message: 'Error al subir.' } };
    }
  }

  const get   = (p, q, tid) => { const url = q ? `${p}?${new URLSearchParams(q)}` : p; return request('GET', url, null, tid); };
  const post  = (p, b, tid) => request('POST',   p, b, tid);
  const put   = (p, b, tid) => request('PUT',    p, b, tid);
  const patch = (p, b, tid) => request('PATCH',  p, b, tid);
  const del   = (p, tid)    => request('DELETE', p, null, tid);

  async function logout() { clearAuth(); window.location.href = '/platform/index.html'; }

  return { get, post, put, patch, delete: del, uploadFile, getToken, getAdmin, clearAuth, requireAuth, logout };
})();

// ═══════════════════════════════════════════
// Platform Toast
// ═══════════════════════════════════════════
window.PToast = {
  show(msg, type = 'info', dur = 4000) {
    let c = document.getElementById('toast-container');
    if (!c) {
      c = document.createElement('div');
      c.id = 'toast-container';
      c.style.cssText = 'position:fixed;bottom:24px;right:24px;z-index:200;display:flex;flex-direction:column;gap:8px;pointer-events:none;';
      document.body.appendChild(c);
    }
    const icons  = { success: '✅', error: '❌', warning: '⚠️', info: 'ℹ️' };
    const colors = { success: 'rgba(34,197,94,0.9)', error: 'rgba(239,68,68,0.9)', warning: 'rgba(245,158,11,0.9)', info: 'rgba(99,102,241,0.9)' };
    const t = document.createElement('div');
    t.style.cssText = `pointer-events:all;padding:12px 16px;border-radius:12px;color:white;font-size:14px;font-weight:500;display:flex;align-items:center;gap:8px;box-shadow:0 4px 20px rgba(0,0,0,0.4);max-width:320px;animation:pSlideIn 0.3s ease forwards;background:${colors[type] || colors.info}`;
    t.innerHTML = `<span>${icons[type] || '📋'}</span><span>${msg}</span>`;
    c.appendChild(t);
    setTimeout(() => { t.style.animation = 'pSlideIn 0.3s ease reverse forwards'; setTimeout(() => t.remove(), 300); }, dur);
  },
  success: m => window.PToast.show(m, 'success'),
  error:   m => window.PToast.show(m, 'error'),
  warning: m => window.PToast.show(m, 'warning'),
  info:    m => window.PToast.show(m, 'info'),
};

// Inject animation
(function() {
  const s = document.createElement('style');
  s.textContent = '@keyframes pSlideIn{from{transform:translateX(100%);opacity:0}to{transform:translateX(0);opacity:1}}';
  document.head.appendChild(s);
})();

// ═══════════════════════════════════════════
// Platform Shell
// ═══════════════════════════════════════════
window.PlatformShell = {

  async init(pageTitle, activeId) {
    const admin = PlatformAPI.requireAuth();
    if (!admin) return null;
    document.title = `${pageTitle} — UniVex Platform`;

    const sidebar = document.getElementById('platform-sidebar');
    if (sidebar) sidebar.innerHTML = this.renderSidebar(admin, activeId);

    const header = document.getElementById('platform-header');
    if (header) header.innerHTML = this.renderHeader(pageTitle, admin);

    // Mobile toggle
    document.addEventListener('click', e => {
      const btn = document.getElementById('sidebar-toggle');
      const sdb = document.getElementById('platform-sidebar');
      const ovl = document.getElementById('sidebar-overlay');
      if (btn?.contains(e.target)) { sdb?.classList.toggle('open'); ovl?.classList.toggle('open'); }
      if (ovl?.contains(e.target)) { sdb?.classList.remove('open'); ovl?.classList.remove('open'); }
    });

    // Theme
    const saved = localStorage.getItem('platform_theme');
    if (saved === 'dark' || (!saved && window.matchMedia('(prefers-color-scheme: dark)').matches)) {
      document.documentElement.classList.add('dark');
    }

    const content = document.getElementById('page-content');
    if (content) content.classList.add('page-enter');

    return admin;
  },

  renderSidebar(admin, activeId) {
    const nav = [
      { section: 'Dashboard' },
      { id: 'overview',        label: 'Vista Global',      icon: '🌐', href: 'dashboard.html' },
      { id: 'sessions',        label: 'Sesiones Activas',  icon: '🟢', href: 'sessions.html' },
      { section: 'Instituciones' },
      { id: 'tenants',         label: 'Instituciones',     icon: '🏫', href: 'tenants.html' },
      { id: 'new-tenant',      label: 'Nueva Institución', icon: '➕', href: 'new-tenant.html' },
      { section: 'Comercial' },
      { id: 'subscriptions',   label: 'Suscripciones',     icon: '💳', href: 'subscriptions.html' },
      { section: 'Seguridad' },
      { id: 'platform-audit',  label: 'Auditoría Global',  icon: '🛡️', href: 'platform-audit.html' },
      { id: 'admins',          label: 'Admins Plataforma', icon: '👤', href: 'admins.html' },
    ];

    const cur = window.location.pathname.split('/').pop();
    let html  = '';

    for (const item of nav) {
      if (item.section) {
        html += `<div style="padding:20px 12px 4px"><p style="font-size:10px;font-weight:700;letter-spacing:.1em;text-transform:uppercase;color:rgba(99,102,241,0.5)">${item.section}</p></div>`;
        continue;
      }
      const active = item.id === activeId || item.href === cur;
      html += `<a href="${item.href}" style="display:flex;align-items:center;gap:10px;margin:2px 8px;padding:10px 12px;border-radius:12px;cursor:pointer;text-decoration:none;font-size:14px;font-weight:${active ? '600' : '400'};color:${active ? '#a78bfa' : '#94a3b8'};background:${active ? 'rgba(99,102,241,0.15)' : 'transparent'};transition:all .15s">
        <span style="font-size:15px;width:20px;flex-shrink:0">${item.icon}</span>
        <span>${item.label}</span>
        ${active ? '<div style="width:6px;height:6px;border-radius:50%;background:#a78bfa;margin-left:auto"></div>' : ''}
      </a>`;
    }

    const initials = `${(admin.firstName || admin.first_name || 'P')[0]}${(admin.lastName || admin.last_name || 'A')[0]}`.toUpperCase();
    return `
      <div style="padding:20px;border-bottom:1px solid rgba(99,102,241,0.15)">
        <div style="display:flex;align-items:center;gap:12px">
          <div style="width:36px;height:36px;border-radius:10px;background:linear-gradient(135deg,#6366f1,#8b5cf6);display:flex;align-items:center;justify-content:center;flex-shrink:0">
            <svg style="width:18px;height:18px;color:white" fill="none" stroke="white" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19 21V5a2 2 0 00-2-2H7a2 2 0 00-2 2v16m14 0h2m-2 0h-5m-9 0H3m2 0h5M9 7h1m-1 4h1m4-4h1m-1 4h1m-5 10v-5a1 1 0 011-1h2a1 1 0 011 1v5m-4 0h4"/></svg>
          </div>
          <div>
            <p style="font-weight:700;font-size:13px;color:white">UniVex Platform</p>
            <p style="font-size:10px;color:rgba(99,102,241,0.7)">God Mode ✦</p>
          </div>
        </div>
      </div>
      <nav style="flex:1;padding:8px 0">${html}</nav>
      <div style="padding:12px;border-top:1px solid rgba(99,102,241,0.1)">
        <div style="display:flex;align-items:center;gap:10px;padding:8px;border-radius:10px">
          <div style="width:32px;height:32px;border-radius:50%;background:linear-gradient(135deg,#6366f1,#8b5cf6);display:flex;align-items:center;justify-content:center;color:white;font-weight:700;font-size:12px;flex-shrink:0">${initials}</div>
          <div style="flex:1;min-width:0">
            <p style="font-size:13px;font-weight:600;color:white;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${admin.firstName || admin.first_name || ''} ${admin.lastName || admin.last_name || ''}</p>
            <p style="font-size:11px;color:rgba(99,102,241,0.7)">Platform Admin</p>
          </div>
          <button onclick="PlatformAPI.logout()" title="Cerrar sesión" style="background:none;border:none;cursor:pointer;color:#475569;padding:4px" onmouseover="this.style.color='#f87171'" onmouseout="this.style.color='#475569'">
            <svg style="width:16px;height:16px" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M17 16l4-4m0 0l-4-4m4 4H7m6 4v1a3 3 0 01-3 3H6a3 3 0 01-3-3V7a3 3 0 013-3h4a3 3 0 013 3v1"/></svg>
          </button>
        </div>
      </div>`;
  },

  renderHeader(title, admin) {
    return `
      <button id="sidebar-toggle" class="hamburger" style="margin-right:12px;background:none;border:none;cursor:pointer;color:#94a3b8;display:none">
        <svg style="width:24px;height:24px" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M4 6h16M4 12h16M4 18h16"/></svg>
      </button>
      <h1 style="font-family:'Syne',sans-serif;font-weight:700;font-size:17px;color:white">${title}</h1>
      <div style="margin-left:auto;display:flex;align-items:center;gap:12px">
        <span style="display:none" class="sm-show" style="padding:4px 12px;border-radius:20px;font-size:11px;font-weight:600;color:#a78bfa;background:rgba(99,102,241,0.15);border:1px solid rgba(99,102,241,0.2)">
          ● God Mode
        </span>
        <button onclick="togglePlatformTheme()" style="width:32px;height:32px;border-radius:8px;background:rgba(255,255,255,0.05);border:none;cursor:pointer;color:#94a3b8;display:flex;align-items:center;justify-content:center" title="Cambiar tema">
          <svg id="p-icon-sun" style="width:16px;height:16px;display:none" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 3v1m0 16v1m9-9h-1M4 12H3m15.364-6.364l-.707.707M6.343 17.657l-.707.707M17.657 17.657l-.707-.707M6.343 6.343l-.707-.707M16 12a4 4 0 11-8 0 4 4 0 018 0z"/></svg>
          <svg id="p-icon-moon" style="width:16px;height:16px" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M20.354 15.354A9 9 0 018.646 3.646 9.003 9.003 0 0012 21a9.003 9.003 0 008.354-5.646z"/></svg>
        </button>
        <a href="/" style="font-size:12px;color:#6366f1;text-decoration:none" title="Ver portal de instituciones">← Portal</a>
      </div>`;
  },
};

function togglePlatformTheme() {
  const dark = document.documentElement.classList.toggle('dark');
  localStorage.setItem('platform_theme', dark ? 'dark' : 'light');
  const sun  = document.getElementById('p-icon-sun');
  const moon = document.getElementById('p-icon-moon');
  if (sun)  sun.style.display  = dark ? 'block' : 'none';
  if (moon) moon.style.display = dark ? 'none' : 'block';
}
