const storageKey = 'task-tracker-rail';

export type RailMode = 'full' | 'compact';

const listeners = new Set<() => void>();

function storedMode(): RailMode | null {
  try {
    const stored = localStorage.getItem(storageKey);
    if (stored === 'full' || stored === 'compact') return stored;
  } catch {
    // Fall through to the width default when storage is unavailable.
  }
  return null;
}

export function subscribeRail(callback: () => void) {
  listeners.add(callback);
  function sync(event: StorageEvent) {
    if (event.key === storageKey || event.key === null) callback();
  }
  window.addEventListener('storage', sync);
  return () => {
    listeners.delete(callback);
    window.removeEventListener('storage', sync);
  };
}

export function getRailMode(): RailMode {
  const stored = storedMode();
  if (stored) return stored;
  if (typeof matchMedia === 'function' && matchMedia('(min-width: 1280px)').matches) return 'full';
  return 'compact';
}

export function getServerRailMode(): RailMode {
  return 'compact';
}

export function setRailMode(mode: RailMode) {
  try {
    localStorage.setItem(storageKey, mode);
  } catch {
    // The current page keeps the chosen width when storage is unavailable.
  }
  listeners.forEach((listener) => listener());
}
