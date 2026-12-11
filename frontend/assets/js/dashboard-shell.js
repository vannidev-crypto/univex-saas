// ═══════════════════════════════════════════
// UniVex — Dashboard Shell (shared)
// ═══════════════════════════════════════════
window.DashboardShell = (() => {

  const NAV_CONFIG = {
    superuser: [
      { section: 'Principal' },
      { id: 'dashboard', label: 'Panel Principal', icon: 'home', href: 'dashboard.html' },
      { id: 'users-online', label: 'Usuarios en Línea', icon: 'users-online', href: 'users-online.html', badge: 'online' },
      { section: 'Administración' },
      { id: 'users', label: 'Usuarios', icon: 'users', href: 'users.html' },
      { id: 'students', label: 'Alumnos', icon: 'student', href: 'students.html' },
      { id: 'groups', label: 'Grupos', icon: 'group', href: 'groups.html' },
      { id: 'subjects', label: 'Materias', icon: 'book', href: 'subjects.html' },
      { section: 'Académico' },
      { id: 'grades', label: 'Calificaciones', icon: 'grade', href: 'grades.html' },
      { id: 'attendance', label: 'Asistencias', icon: 'calendar', href: 'attendance.html' },
      { id: 'extraordinary', label: 'Extraordinarios', icon: 'warning', href: 'extraordinary.html' },
      { id: 'rankings', label: 'Cuadro de Honor', icon: 'trophy', href: 'rankings.html' },
      { section: 'Disciplina' },
      { id: 'conduct', label: 'Reportes de Conducta', icon: 'flag', href: 'conduct.html' },
      { id: 'citations', label: 'Citatorios', icon: 'document', href: 'citations.html' },
      { section: 'Reportes & Config.' },
      { id: 'reports', label: 'Reportes', icon: 'chart', href: 'reports.html' },
      { id: 'audit', label: 'Auditoría', icon: 'shield', href: 'audit.html' },
      { id: 'settings', label: 'Configuración', icon: 'settings', href: 'settings.html' },
    ],
    director: [
      { section: 'Principal' },
      { id: 'dashboard', label: 'Panel Principal', icon: 'home', href: 'dashboard.html' },
      { section: 'Gestión' },
      { id: 'users', label: 'Usuarios', icon: 'users', href: 'users.html' },
      { id: 'students', label: 'Alumnos', icon: 'student', href: 'students.html' },
      { id: 'groups', label: 'Grupos', icon: 'group', href: 'groups.html' },
      { id: 'subjects', label: 'Materias', icon: 'book', href: 'subjects.html' },
      { section: 'Académico' },
      { id: 'grades', label: 'Calificaciones', icon: 'grade', href: 'grades.html' },
      { id: 'attendance', label: 'Asistencias', icon: 'calendar', href: 'attendance.html' },
      { id: 'extraordinary', label: 'Extraordinarios', icon: 'warning', href: 'extraordinary.html' },
      { id: 'rankings', label: 'Cuadro de Honor', icon: 'trophy', href: 'rankings.html' },
      { section: 'Disciplina' },
      { id: 'conduct', label: 'Reportes de Conducta', icon: 'flag', href: 'conduct.html' },
      { id: 'citations', label: 'Citatorios', icon: 'document', href: 'citations.html' },
      { section: 'Reportes' },
      { id: 'reports', label: 'Reportes', icon: 'chart', href: 'reports.html' },
      { id: 'settings', label: 'Configuración', icon: 'settings', href: 'settings.html' },
    ],
    teacher: [
      { section: 'Principal' },
      { id: 'dashboard', label: 'Mi Panel', icon: 'home', href: 'dashboard.html' },
      { section: 'Mis Grupos' },
      { id: 'students', label: 'Mis Alumnos', icon: 'student', href: 'students.html' },
      { id: 'grades', label: 'Calificaciones', icon: 'grade', href: 'grades.html' },
      { id: 'attendance', label: 'Asistencias', icon: 'calendar', href: 'attendance.html' },
      { id: 'rankings', label: 'Cuadro de Honor', icon: 'trophy', href: 'rankings.html' },
      { section: 'Disciplina' },
      { id: 'conduct', label: 'Reportes de Conducta', icon: 'flag', href: 'conduct.html' },
      { id: 'citations', label: 'Citatorios', icon: 'document', href: 'citations.html' },
    ],
    student: [
      { section: 'Mi Cuenta' },
      { id: 'dashboard', label: 'Mi Panel', icon: 'home', href: 'dashboard.html' },
      { id: 'profile', label: 'Mi Perfil', icon: 'user', href: 'student-profile.html' },
      { section: 'Académico' },
      { id: 'my-grades', label: 'Mis Calificaciones', icon: 'grade', href: 'my-grades.html' },
      { id: 'my-attendance', label: 'Mis Asistencias', icon: 'calendar', href: 'my-attendance.html' },
      { section: 'Información' },
      { id: 'my-conduct', label: 'Reportes de Conducta', icon: 'flag', href: 'my-conduct.html' },
      { id: 'my-citations', label: 'Mis Citatorios', icon: 'document', href: 'my-citations.html' },
    ],
    admin_staff: [
      { section: 'Principal' },
      { id: 'dashboard', label: 'Panel Principal', icon: 'home', href: 'dashboard.html' },
      { section: 'Académico' },
      { id: 'students', label: 'Alumnos', icon: 'student', href: 'students.html' },
      { id: 'grades', label: 'Calificaciones', icon: 'grade', href: 'grades.html' },
      { id: 'extraordinary', label: 'Extraordinarios', icon: 'warning', href: 'extraordinary.html' },
      { id: 'attendance', label: 'Asistencias', icon: 'calendar', href: 'attendance.html' },
      { section: 'Disciplina' },
      { id: 'conduct', label: 'Reportes de Conducta', icon: 'flag', href: 'conduct.html' },
      { id: 'citations', label: 'Citatorios', icon: 'document', href: 'citations.html' },
      { section: 'Reportes' },
      { id: 'reports', label: 'Reportes', icon: 'chart', href: 'reports.html' },
    ],
  };

  const ICONS = {
    home: '<svg class="nav-item-icon" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M3 12l2-2m0 0l7-7 7 7M5 10v10a1 1 0 001 1h3m10-11l2 2m-2-2v10a1 1 0 01-1 1h-3m-6 0a1 1 0 001-1v-4a1 1 0 011-1h2a1 1 0 011 1v4a1 1 0 001 1m-6 0h6"/></svg>',
    users: '<svg class="nav-item-icon" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 4.354a4 4 0 110 5.292M15 21H3v-1a6 6 0 0112 0v1zm0 0h6v-1a6 6 0 00-9-5.197M13 7a4 4 0 11-8 0 4 4 0 018 0z"/></svg>',
    'users-online': '<svg class="nav-item-icon" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M5.636 18.364a9 9 0 010-12.728m12.728 0a9 9 0 010 12.728M12 12a3 3 0 100-6 3 3 0 000 6z"/></svg>',
    student: '<svg class="nav-item-icon" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 14l9-5-9-5-9 5 9 5zm0 0l6.16-3.422a12.083 12.083 0 01.665 6.479A11.952 11.952 0 0012 20.055a11.952 11.952 0 00-6.824-2.998 12.078 12.078 0 01.665-6.479L12 14z"/></svg>',
    group: '<svg class="nav-item-icon" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M17 20h5v-2a3 3 0 00-5.356-1.857M17 20H7m10 0v-2c0-.656-.126-1.283-.356-1.857M7 20H2v-2a3 3 0 015.356-1.857M7 20v-2c0-.656.126-1.283.356-1.857m0 0a5.002 5.002 0 019.288 0M15 7a3 3 0 11-6 0 3 3 0 016 0z"/></svg>',
    book: '<svg class="nav-item-icon" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 6.253v13m0-13C10.832 5.477 9.246 5 7.5 5S4.168 5.477 3 6.253v13C4.168 18.477 5.754 18 7.5 18s3.332.477 4.5 1.253m0-13C13.168 5.477 14.754 5 16.5 5c1.747 0 3.332.477 4.5 1.253v13C19.832 18.477 18.247 18 16.5 18c-1.746 0-3.332.477-4.5 1.253"/></svg>',
    grade: '<svg class="nav-item-icon" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2m-3 7h3m-3 4h3m-6-4h.01M9 16h.01"/></svg>',
    calendar: '<svg class="nav-item-icon" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z"/></svg>',
    warning: '<svg class="nav-item-icon" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-2.5L13.732 4c-.77-.833-1.964-.833-2.732 0L3.082 16.5c-.77.833.192 2.5 1.732 2.5z"/></svg>',
    trophy: '<svg class="nav-item-icon" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 12l2 2 4-4M7.835 4.697a3.42 3.42 0 001.946-.806 3.42 3.42 0 014.438 0 3.42 3.42 0 001.946.806 3.42 3.42 0 013.138 3.138 3.42 3.42 0 00.806 1.946 3.42 3.42 0 010 4.438 3.42 3.42 0 00-.806 1.946 3.42 3.42 0 01-3.138 3.138 3.42 3.42 0 00-1.946.806 3.42 3.42 0 01-4.438 0 3.42 3.42 0 00-1.946-.806 3.42 3.42 0 01-3.138-3.138 3.42 3.42 0 00-.806-1.946 3.42 3.42 0 010-4.438 3.42 3.42 0 00.806-1.946 3.42 3.42 0 013.138-3.138z"/></svg>',
    flag: '<svg class="nav-item-icon" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M3 21v-4m0 0V5a2 2 0 012-2h6.5l1 1H21l-3 6 3 6h-8.5l-1-1H5a2 2 0 00-2 2zm9-13.5V9"/></svg>',
    document: '<svg class="nav-item-icon" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z"/></svg>',
    chart: '<svg class="nav-item-icon" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z"/></svg>',
    shield: '<svg class="nav-item-icon" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 12l2 2 4-4m5.618-4.016A11.955 11.955 0 0112 2.944a11.955 11.955 0 01-8.618 3.04A12.02 12.02 0 003 9c0 5.591 3.824 10.29 9 11.622 5.176-1.332 9-6.03 9-11.622 0-1.042-.133-2.052-.382-3.016z"/></svg>',
    settings: '<svg class="nav-item-icon" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M10.325 4.317c.426-1.756 2.924-1.756 3.35 0a1.724 1.724 0 002.573 1.066c1.543-.94 3.31.826 2.37 2.37a1.724 1.724 0 001.065 2.572c1.756.426 1.756 2.924 0 3.35a1.724 1.724 0 00-1.066 2.573c.94 1.543-.826 3.31-2.37 2.37a1.724 1.724 0 00-2.572 1.065c-.426 1.756-2.924 1.756-3.35 0a1.724 1.724 0 00-2.573-1.066c-1.543.94-3.31-.826-2.37-2.37a1.724 1.724 0 00-1.065-2.572c-1.756-.426-1.756-2.924 0-3.35a1.724 1.724 0 001.066-2.573c-.94-1.543.826-3.31 2.37-2.37.996.608 2.296.07 2.572-1.065z"/><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M15 12a3 3 0 11-6 0 3 3 0 016 0z"/></svg>',
    user: '<svg class="nav-item-icon" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z"/></svg>',
  };

  const ROLE_LABELS = {
    superuser: 'Super Admin',
    director: 'Director',
    teacher: 'Profesor',
    student: 'Alumno',
    admin_staff: 'Administrativo',
  };

  const ROLE_COLORS = {
    superuser: 'badge-danger',
    director: 'badge-purple',
    teacher: 'badge-info',
    student: 'badge-success',
    admin_staff: 'badge-warning',
  };

  function renderSidebar(user, settings, activeId) {
    const nav = NAV_CONFIG[user.role] || [];
    const currentPage = window.location.pathname.split('/').pop();
    let html = '';

    for (const item of nav) {
      if (item.section) {
        html += `<div class="sidebar-section"><span class="sidebar-section-title">${item.section}</span></div>`;
        continue;
      }
      const isActive = item.id === activeId || item.href === currentPage;
      html += `
        <a href="${item.href}" class="nav-item ${isActive ? 'active' : ''}">
          ${ICONS[item.icon] || ''}
          <span>${item.label}</span>
          ${item.badge === 'online' ? '<span class="notif-dot ml-auto"></span>' : ''}
        </a>`;
    }

    const initials = `${user.firstName?.[0] || ''}${user.lastName?.[0] || ''}`.toUpperCase();
    const logoUrl = settings?.school_logo && settings.school_logo.trim() !== '' ? settings.school_logo : '';
    const logoHtml = logoUrl
      ? `<img src="${logoUrl}" class="w-full h-full object-cover" alt="Logo"
            onerror="this.style.display='none';this.nextElementSibling.style.display='flex'" /><svg style="display:none" class="w-5 h-5 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 14l9-5-9-5-9 5 9 5z"/></svg>`
      : `<svg class="w-5 h-5 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 14l9-5-9-5-9 5 9 5z"/></svg>`;

    return `
      <div class="sidebar-brand">
        <div class="sidebar-logo">${logoHtml}</div>
        <div class="min-w-0">
          <h2 class="font-display font-700 text-sm text-[var(--text-primary)] truncate">${settings?.school_name || 'UniVex'}</h2>
          <p class="text-[10px] text-[var(--text-tertiary)] truncate">${ROLE_LABELS[user.role]}</p>
        </div>
      </div>
      <nav class="sidebar-nav">${html}</nav>
      <div class="sidebar-user">
        <div class="user-avatar">
          ${user.avatar ? `<img src="${user.avatar}" class="w-full h-full object-cover" alt="Avatar" />` : initials}
        </div>
        <div class="user-info min-w-0 flex-1">
          <p class="text-sm font-600 text-[var(--text-primary)] truncate">${user.firstName} ${user.lastName}</p>
          <p class="text-xs text-[var(--text-tertiary)] truncate">${user.email || user.username}</p>
        </div>
        <button onclick="API.logout()" title="Cerrar sesión" class="text-[var(--text-tertiary)] hover:text-red-400 transition-colors flex-shrink-0">
          <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M17 16l4-4m0 0l-4-4m4 4H7m6 4v1a3 3 0 01-3 3H6a3 3 0 01-3-3V7a3 3 0 013-3h4a3 3 0 013 3v1"/></svg>
        </button>
      </div>`;
  }

  function renderHeader(title, user, settings) {
    return `
      <button class="hamburger mr-3 text-[var(--text-secondary)] hover:text-[var(--text-primary)]" id="sidebar-toggle" aria-label="Menú">
        <svg class="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M4 6h16M4 12h16M4 18h16"/></svg>
      </button>
      <h1 class="font-display font-700 text-lg text-[var(--text-primary)]">${title}</h1>
      <div class="flex items-center gap-3 ml-auto">
        <span class="badge ${ROLE_COLORS[user.role]} hidden sm:inline-flex">${ROLE_LABELS[user.role]}</span>
        <button id="theme-toggle" class="w-8 h-8 rounded-lg glass-card flex items-center justify-center text-[var(--text-secondary)] hover:text-[var(--color-primary)] transition-colors">
          <svg id="icon-sun" class="w-4 h-4 hidden" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 3v1m0 16v1m9-9h-1M4 12H3m15.364-6.364l-.707.707M6.343 17.657l-.707.707M17.657 17.657l-.707-.707M6.343 6.343l-.707-.707M16 12a4 4 0 11-8 0 4 4 0 018 0z"/></svg>
          <svg id="icon-moon" class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M20.354 15.354A9 9 0 018.646 3.646 9.003 9.003 0 0012 21a9.003 9.003 0 008.354-5.646z"/></svg>
        </button>
      </div>`;
  }

  async function init(pageTitle, activeNavId) {
    const user = API.requireAuth();
    if (!user) return null;

    // Load settings
    let settings = {};
    try {
      const res = await API.get('/settings/tenant');
      if (res?.ok) settings = res.data.data || {};
    } catch (e) {}

    if (window.ThemeManager) window.ThemeManager.applySchoolColors(settings);
    document.title = `${pageTitle} — ${settings.school_name || 'UniVex'}`;

    // Inject sidebar
    const sidebar = document.getElementById('app-sidebar');
    if (sidebar) sidebar.innerHTML = renderSidebar(user, settings, activeNavId);

    // Inject header
    const header = document.getElementById('app-header');
    if (header) header.innerHTML = renderHeader(pageTitle, user, settings);

    // Mobile sidebar toggle
    document.addEventListener('click', (e) => {
      const toggleBtn = document.getElementById('sidebar-toggle');
      const sidebarEl = document.getElementById('app-sidebar');
      const overlay = document.getElementById('sidebar-overlay');
      if (toggleBtn && toggleBtn.contains(e.target)) {
        sidebarEl?.classList.toggle('open');
        overlay?.classList.toggle('open');
      }
      if (overlay && overlay.contains(e.target)) {
        sidebarEl?.classList.remove('open');
        overlay?.classList.remove('open');
      }
    });

    // Theme toggle
    if (window.ThemeManager) {
      setTimeout(() => {
        const btn = document.getElementById('theme-toggle');
        if (btn) btn.addEventListener('click', () => window.ThemeManager.cycleTheme());
        window.ThemeManager.applyTheme(localStorage.getItem('univex_theme') || 'auto');
      }, 0);
    }

    // Page enter animation
    const content = document.getElementById('page-content');
    if (content) content.classList.add('page-enter');

    return { user, settings };
  }

  return { init, ROLE_LABELS, ROLE_COLORS, ICONS };
})();

// ── Multi-tenant: add impersonation banner if needed ──
(function addImpersonationBanner() {
  const urlParams = new URLSearchParams(window.location.search);
  if (urlParams.get('impersonating') === '1') {
    const banner = document.createElement('div');
    banner.style.cssText = 'position:fixed;top:0;left:0;right:0;z-index:9999;background:linear-gradient(90deg,#f59e0b,#f97316);color:white;text-align:center;padding:8px;font-size:12px;font-weight:700;letter-spacing:0.05em;';
    banner.innerHTML = '⚠️ MODO IMPERSONACIÓN — Accedido desde Panel de Plataforma &nbsp;|&nbsp; <a href="/platform/pages/tenants.html" style="color:white;text-decoration:underline">Volver al Panel</a>';
    document.body.prepend(banner);
    document.body.style.paddingTop = '36px';
  }
})();
