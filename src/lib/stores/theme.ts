import { get, writable } from 'svelte/store';
import { browser } from '$app/environment';

export type Theme = 'light' | 'dark';
/** What someone picked: a theme, or 'system' to follow their device. Nobody picking means dark. */
export type ThemeChoice = Theme | 'system';

// app.html applies the initial theme before paint.
export const theme = writable<Theme>(
  browser && !document.documentElement.classList.contains('dark') ? 'light' : 'dark'
);
export const themeChoice = writable<ThemeChoice>('dark');

let choice: ThemeChoice | null = null;
let preferenceInitialized = false;

const valid = (value: unknown): value is ThemeChoice => value === 'light' || value === 'dark' || value === 'system';

function savedChoice(): ThemeChoice | null {
  try {
    const saved = localStorage.getItem('theme');
    return valid(saved) ? saved : null;
  } catch {
    return null;
  }
}

function applyTheme(newTheme: Theme): void {
  theme.set(newTheme);
  document.documentElement.classList.toggle('dark', newTheme === 'dark');
  document.documentElement.style.colorScheme = newTheme;
}

function resolve(systemDark: boolean): Theme {
  const picked = choice ?? 'dark';
  themeChoice.set(picked);
  return picked === 'system' ? (systemDark ? 'dark' : 'light') : picked;
}

export function initializeTheme(): () => void {
  if (!browser) return () => {};

  if (!preferenceInitialized) {
    choice = savedChoice();
    preferenceInitialized = true;
  }

  const systemPreference = window.matchMedia('(prefers-color-scheme: dark)');
  const update = () => applyTheme(resolve(systemPreference.matches));
  const updateFromStorage = (event: StorageEvent) => {
    if (event.key !== 'theme' && event.key !== null) return;
    choice = valid(event.newValue) ? event.newValue : null;
    update();
  };

  update();
  systemPreference.addEventListener('change', update);
  window.addEventListener('storage', updateFromStorage);

  return () => {
    systemPreference.removeEventListener('change', update);
    window.removeEventListener('storage', updateFromStorage);
  };
}

/** Pick dark, light, or follow the device. Remembered in this browser. */
export function setThemeChoice(next: ThemeChoice): void {
  if (!browser) return;
  choice = next;
  preferenceInitialized = true;
  applyTheme(resolve(window.matchMedia('(prefers-color-scheme: dark)').matches));
  try {
    localStorage.setItem('theme', next);
  } catch {
    // Keep the choice for this visit when storage is unavailable.
  }
}

export function setTheme(newTheme: Theme): void {
  setThemeChoice(newTheme);
}

export function toggleTheme(): void {
  setTheme(get(theme) === 'dark' ? 'light' : 'dark');
}
