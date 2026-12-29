/** What the visitor can choose. "system" follows the device's own setting and is the default. */
export const themes = ['system', 'light', 'dark'] as const;
export type Theme = (typeof themes)[number];

/** Where the choice is kept. Also read by the inline script in Base.astro, which runs before the first paint. */
export const themeStorageKey = 'theme';

/** The theme something stands for, or null if it is not one. */
export function parseTheme(
  /** A saved choice or the value of a radio button. */
  themeText: string | null,
): Theme | null {
  return themes.find((theme) => theme === themeText) ?? null;
}

/** The theme chosen on this device, or "system" if none was. */
export function loadTheme(): Theme {
  try {
    return parseTheme(localStorage.getItem(themeStorageKey)) ?? 'system';
  } catch {
    return 'system'; // storage blocked: nothing could have been saved
  }
}

/** Remembers the choice on this device. "system" leaves nothing behind. */
export function saveTheme(
  /** The visitor's choice. */
  theme: Theme,
) {
  try {
    if (theme === 'system') localStorage.removeItem(themeStorageKey);
    else localStorage.setItem(themeStorageKey, theme);
  } catch { /* the theme still changes, it just won't be there on the next page */ }
}

/** Shows the page, the browser's own bars and every theme switch in the given theme. */
export function applyTheme(
  /** The theme to show. */
  theme: Theme,
) {
  if (theme === 'system') delete document.documentElement.dataset.theme;
  else document.documentElement.dataset.theme = theme;

  // Each of these colours belongs to one theme. A chosen theme's colour always applies and the other one never does.
  for (const themeColorMeta of document.querySelectorAll<HTMLMetaElement>('meta[data-theme-color]')) {
    const { themeColor } = themeColorMeta.dataset;
    if (theme === 'system') themeColorMeta.media = `(prefers-color-scheme: ${themeColor})`;
    else themeColorMeta.media = themeColor === theme ? 'all' : 'not all';
  }
  for (const themeRadio of document.querySelectorAll<HTMLInputElement>('input[data-theme-radio]')) {
    themeRadio.checked = themeRadio.value === theme;
  }
}
