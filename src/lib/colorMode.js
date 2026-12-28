/* Light / dark mode. The choice is kept in localStorage and set as data-theme on <html> (index.html sets it before
   first paint). Switching fades the colours over a short moment. */
const KEY = 'fml-theme';
export const getTheme = () => document.documentElement.getAttribute('data-theme') || 'light';
export const initTheme = () => {
  let t = null;
  try { t = localStorage.getItem(KEY); } catch { /* private mode */ }
  if (!t) t = window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
  document.documentElement.setAttribute('data-theme', t);
};

export function toggleTheme() {
  const next = getTheme() === 'dark' ? 'light' : 'dark';
  const el = document.documentElement;
  const reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (!reduce) { el.classList.add('theme-fade'); setTimeout(() => el.classList.remove('theme-fade'), 500); }
  el.setAttribute('data-theme', next);
  try { localStorage.setItem(KEY, next); } catch { /* ignore */ }
  window.dispatchEvent(new Event('fml-theme'));
}
