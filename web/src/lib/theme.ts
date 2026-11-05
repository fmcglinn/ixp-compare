export type Theme = 'light' | 'dark'

export const THEME_KEY = 'ixp-compare-theme'

/** The viewer's saved choice, or null to follow the OS. Storage can be unavailable (private mode). */
export function storedTheme(): Theme | null {
  try {
    const v = localStorage.getItem(THEME_KEY)
    return v === 'light' || v === 'dark' ? v : null
  } catch {
    return null
  }
}

export function systemTheme(): Theme {
  return typeof matchMedia === 'function' && matchMedia('(prefers-color-scheme: dark)').matches
    ? 'dark'
    : 'light'
}

export function currentTheme(): Theme {
  return storedTheme() ?? systemTheme()
}

/** Apply and remember an explicit choice. */
export function setTheme(theme: Theme): void {
  document.documentElement.dataset.theme = theme
  try {
    localStorage.setItem(THEME_KEY, theme)
  } catch {
    /* not persisted; still applied for this page view */
  }
}
