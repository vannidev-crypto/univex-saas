// ═══════════════════════════════════════════
// UniVex — Multi-Tenant Login Page
// ═══════════════════════════════════════════
document.addEventListener('DOMContentLoaded', async () => {

  // Already logged in? Redirect
  if (API.getUser() && API.getToken()) {
    redirectToDashboard(API.getUser().role);
    return;
  }

  // Read ?tenant= from URL
  const urlParams      = new URLSearchParams(window.location.search);
  const tenantSlugUrl  = urlParams.get('tenant') || '';
  const isImpersonating = urlParams.get('impersonating') === '1';

  // Load institution list + pre-select branding
  await initTenantSelector(tenantSlugUrl);

  if (isImpersonating) {
    showBanner('Modo impersonación — acceso desde Panel de Plataforma', 'warning');
  }

  // Animations
  if (typeof anime !== 'undefined') {
    anime.timeline({ easing: 'easeOutExpo' })
      .add({ targets: '#brand-block', opacity: [0, 1], translateY: [-30, 0], duration: 800 })
      .add({ targets: '#login-card',  opacity: [0, 1], translateY: [20, 0],  duration: 700 }, '-=400')
      .add({ targets: '#footer-text', opacity: [0, 1], duration: 500 }, '-=200');

    anime({
      targets: '#school-logo-container',
      translateY: [-5, 5],
      direction: 'alternate', loop: true,
      duration: 3000, easing: 'easeInOutSine',
    });
  }

  // Toggle password
  document.getElementById('toggle-password')?.addEventListener('click', () => {
    const inp = document.getElementById('password');
    const off = document.getElementById('eye-off');
    const on  = document.getElementById('eye-on');
    if (inp.type === 'password') { inp.type = 'text'; off.classList.add('hidden'); on.classList.remove('hidden'); }
    else { inp.type = 'password'; off.classList.remove('hidden'); on.classList.add('hidden'); }
  });

  // Tenant selector change → reload branding for NEW tenant
  document.getElementById('tenant-select')?.addEventListener('change', async (e) => {
    const slug = e.target.value;
    // Always reset first, then load new tenant's branding
    resetBranding();
    if (slug) await loadTenantBranding(slug);
  });

  // Login form
  document.getElementById('login-form')?.addEventListener('submit', handleLogin);
});

// ─────────────────────────────────────────────
// Init tenant dropdown
// ─────────────────────────────────────────────
async function initTenantSelector(preSlug) {
  try {
    const res  = await fetch('/api/auth/tenants');
    const data = await res.json();
    const tenants = data.data || [];

    const sel = document.getElementById('tenant-select');
    if (!sel) return;

    sel.innerHTML = '<option value="">— Selecciona tu institución —</option>';
    tenants.forEach(t => {
      const opt = document.createElement('option');
      opt.value = t.slug;
      opt.textContent = t.name;
      if (t.slug === preSlug) opt.selected = true;
      sel.appendChild(opt);
    });

    // Load branding for pre-selected or only tenant
    const chosen = preSlug || (tenants.length === 1 ? tenants[0].slug : '');
    if (chosen) {
      sel.value = chosen;
      resetBranding();
      await loadTenantBranding(chosen);
    } else {
      resetBranding(); // ensure clean state when no tenant selected
    }
  } catch (e) {
    console.log('Could not load tenants:', e.message);
  }
}

// ─────────────────────────────────────────────
// Reset ALL branding to defaults (MUST call before applying any tenant's branding)
// ─────────────────────────────────────────────
function resetBranding() {
  // 1. Logo: clear src immediately + show default icon
  const img = document.getElementById('school-logo-img');
  const def = document.getElementById('default-logo');
  if (img) {
    img.onload  = null;
    img.onerror = null;
    img.src     = '';        // clears browser cache reference
    img.classList.add('hidden');
  }
  if (def) def.classList.remove('hidden');

  // 2. Text
  const nameEl  = document.getElementById('school-name-display');
  const mottoEl = document.getElementById('school-motto-display');
  if (nameEl)  nameEl.textContent  = 'UniVex';
  if (mottoEl) mottoEl.textContent = 'Sistema de Gestión Universitaria';
  document.title = 'UniVex — Iniciar Sesión';

  // 3. CSS color variables back to defaults
  const r = document.documentElement;
  r.style.setProperty('--color-primary',       '#1e40af');
  r.style.setProperty('--color-primary-light',  '#3b82f6');
  r.style.setProperty('--color-secondary',      '#7c3aed');
  r.style.setProperty('--color-accent',         '#f59e0b');
}

// ─────────────────────────────────────────────
// Load and apply ONE tenant's branding
// ALWAYS call resetBranding() before this
// ─────────────────────────────────────────────
async function loadTenantBranding(slug) {
  if (!slug) return;

  try {
    // Use ?tenant=slug so the server returns ONLY that tenant's settings
    const res  = await fetch(`/api/settings?tenant=${encodeURIComponent(slug)}`);
    if (!res.ok) return;
    const data = await res.json();
    const s    = data.data;
    if (!s) return;

    // School name + motto
    const nameEl  = document.getElementById('school-name-display');
    const mottoEl = document.getElementById('school-motto-display');
    if (nameEl)  nameEl.textContent  = s.school_name  || 'UniVex';
    if (mottoEl) mottoEl.textContent = s.school_motto || 'Sistema de Gestión Universitaria';
    document.title = `${s.school_name || 'UniVex'} — Iniciar Sesión`;

    // Logo — only set if non-empty string
    if (s.school_logo && s.school_logo.trim() !== '') {
      const img = document.getElementById('school-logo-img');
      const def = document.getElementById('default-logo');
      if (img) {
        img.onload = () => {
          img.classList.remove('hidden');
          if (def) def.classList.add('hidden');
        };
        img.onerror = () => {
          // Broken URL → keep default icon visible
          img.onload  = null;
          img.onerror = null;
          img.src     = '';
          img.classList.add('hidden');
          if (def) def.classList.remove('hidden');
        };
        img.src = s.school_logo; // assign AFTER handlers are set
      }
    }
    // If school_logo is '' or missing → default icon stays (already shown by resetBranding)

    // Colors
    const r = document.documentElement;
    if (s.primary_color)   r.style.setProperty('--color-primary',   s.primary_color);
    if (s.secondary_color) r.style.setProperty('--color-secondary',  s.secondary_color);
    if (s.accent_color)    r.style.setProperty('--color-accent',     s.accent_color);

  } catch (e) {
    console.log('Branding load error:', e.message);
    // resetBranding was already called before this — safe
  }
}

// ─────────────────────────────────────────────
// Login handler
// ─────────────────────────────────────────────
async function handleLogin(e) {
  e.preventDefault();

  const username   = document.getElementById('username').value.trim();
  const password   = document.getElementById('password').value;
  const tenantSlug = document.getElementById('tenant-select')?.value || '';
  const errorBox   = document.getElementById('login-error');
  const errorMsg   = document.getElementById('login-error-msg');
  const btn        = document.getElementById('login-btn');
  const btnText    = document.getElementById('btn-text');
  const btnSpinner = document.getElementById('btn-spinner');

  errorBox?.classList.add('hidden');

  if (!username || !password) { showError('Por favor completa todos los campos.'); return; }
  if (!tenantSlug)             { showError('Selecciona tu institución primero.'); return; }

  btn.disabled = true;
  btnText?.classList.add('hidden');
  btnSpinner?.classList.remove('hidden');

  try {
    const res = await API.login(username, password, tenantSlug);

    btn.disabled = false;
    btnText?.classList.remove('hidden');
    btnSpinner?.classList.add('hidden');

    if (res?.ok && res.data?.data?.user) {
      const user = res.data.data.user;
      if (typeof anime !== 'undefined') {
        anime({
          targets: '#login-card', scale: [1, 1.02, 1], duration: 400,
          complete: () => anime({
            targets: ['#login-card','#brand-block'], opacity: 0, translateY: -20, duration: 400,
            complete: () => redirectToDashboard(user.role),
          }),
        });
      } else {
        redirectToDashboard(user.role);
      }
    } else {
      showError(res?.data?.message || 'Credenciales incorrectas.');
      if (typeof anime !== 'undefined') {
        anime({ targets: '#login-card', translateX: [-8,8,-6,6,-4,4,0], duration: 500 });
      }
    }
  } catch (err) {
    btn.disabled = false;
    btnText?.classList.remove('hidden');
    btnSpinner?.classList.add('hidden');
    showError('Error de conexión. Verifica tu internet.');
  }
}

function showError(msg) {
  const box = document.getElementById('login-error');
  const txt = document.getElementById('login-error-msg');
  if (txt) txt.textContent = msg;
  box?.classList.remove('hidden');
}

function showBanner(msg, type) {
  const colors = { warning: '#f59e0b', info: '#6366f1' };
  const b = document.createElement('div');
  b.style.cssText = `position:fixed;top:0;left:0;right:0;z-index:9999;background:${colors[type]||'#6366f1'};color:white;text-align:center;padding:8px 16px;font-size:12px;font-weight:700;`;
  b.textContent = msg;
  document.body.prepend(b);
}

// Demo credential fill — sets tenant selector too
function fillDemo(user, pass, tenantSlug) {
  document.getElementById('username').value = user;
  document.getElementById('password').value = pass;
  const sel = document.getElementById('tenant-select');
  if (sel && tenantSlug) {
    if (sel.value !== tenantSlug) {
      sel.value = tenantSlug;
      resetBranding();
      loadTenantBranding(tenantSlug);
    }
  }
  if (typeof anime !== 'undefined') {
    anime({ targets: '#login-btn', scale: [1, 1.04, 1], duration: 300 });
  }
}

function redirectToDashboard(role) {
  window.location.href = '/pages/dashboard.html';
}
