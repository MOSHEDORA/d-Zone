export function readPersistedWorkspaceTab(key: string): string | null {
  if (typeof window === 'undefined') return null;
  try {
    return window.sessionStorage.getItem(`dzone_tab_${key}`);
  } catch {
    return null;
  }
}

export function writePersistedWorkspaceTab(key: string, tab: string | number): void {
  if (typeof window === 'undefined') return;
  try {
    window.sessionStorage.setItem(`dzone_tab_${key}`, String(tab));
  } catch {
    // ignore storage errors
  }
}
