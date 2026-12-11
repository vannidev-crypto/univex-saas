// ═══════════════════════════════════════════
// UniVex — Theme Manager
// ═══════════════════════════════════════════
(function () {
  const THEME_KEY = 'univex_theme';

  function getSystemTheme() {
    return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
  }

  function applyTheme(theme) {
    const resolved = theme === 'auto' ? getSystemTheme() : theme;
    document.documentElement.classList.toggle('dark', resolved === 'dark');
    document.documentElement.setAttribute('data-theme', theme);

    const iconSun = document.getElementById('icon-sun');
    const iconMoon = document.getElementById('icon-moon');
    if (iconSun && iconMoon) {
      iconSun.classList.toggle('hidden', resolved !== 'dark');
      iconMoon.classList.toggle('hidden', resolved === 'dark');
    }
  }

  function cycleTheme() {
    const current = localStorage.getItem(THEME_KEY) || 'auto';
    const next = current === 'auto' ? 'light' : current === 'light' ? 'dark' : 'auto';
    localStorage.setItem(THEME_KEY, next);
    applyTheme(next);
  }

  // Apply immediately to prevent flash
  const saved = localStorage.getItem(THEME_KEY) || 'auto';
  applyTheme(saved);

  // Listen for system preference changes
  window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => {
    const current = localStorage.getItem(THEME_KEY) || 'auto';
    if (current === 'auto') applyTheme('auto');
  });

  // Apply school brand colors from settings
  function applySchoolColors(settings) {
    if (!settings) return;
    const root = document.documentElement;
    if (settings.primary_color) {
      root.style.setProperty('--color-primary', settings.primary_color);
      // Derive light variant
      root.style.setProperty('--color-primary-light', settings.primary_color);
    }
    if (settings.secondary_color) root.style.setProperty('--color-secondary', settings.secondary_color);
    if (settings.accent_color) root.style.setProperty('--color-accent', settings.accent_color);
  }

  // Expose globally
  window.ThemeManager = { applyTheme, cycleTheme, applySchoolColors };

  // Bind toggle button after DOM loads
  document.addEventListener('DOMContentLoaded', () => {
    const btn = document.getElementById('theme-toggle');
    if (btn) btn.addEventListener('click', cycleTheme);
    applyTheme(localStorage.getItem(THEME_KEY) || 'auto');
  });
})();
