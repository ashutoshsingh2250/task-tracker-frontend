const storageKey = 'task-tracker-theme';

export const themeInitScript = `try {
  var dark = localStorage.getItem(${JSON.stringify(storageKey)}) === 'dark';
  if (dark) document.documentElement.dataset.theme = 'dark';
  document.documentElement.style.colorScheme = dark ? 'dark' : 'light';
} catch {}`;

export function subscribeTheme(callback: () => void) {
  const observer = new MutationObserver(callback);
  observer.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });

  function sync(event: StorageEvent) {
    if (event.key === storageKey || event.key === null) applyTheme(event.newValue === 'dark');
  }
  window.addEventListener('storage', sync);
  return () => {
    observer.disconnect();
    window.removeEventListener('storage', sync);
  };
}

export function isDarkTheme() {
  return document.documentElement.dataset.theme === 'dark';
}

export function setDarkTheme(dark: boolean) {
  applyTheme(dark);
  try {
    window.localStorage.setItem(storageKey, dark ? 'dark' : 'light');
  } catch {
    // The current page retains its theme when storage is unavailable.
  }
}

function applyTheme(dark: boolean) {
  if (dark) document.documentElement.dataset.theme = 'dark';
  else delete document.documentElement.dataset.theme;
  document.documentElement.style.colorScheme = dark ? 'dark' : 'light';
}
