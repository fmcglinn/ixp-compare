import { useState } from 'react'
import { currentTheme, setTheme, type Theme } from '../lib/theme'

export function ThemeToggle() {
  const [theme, setState] = useState<Theme>(currentTheme)
  const next: Theme = theme === 'dark' ? 'light' : 'dark'
  return (
    <button
      type="button"
      className="theme-toggle"
      aria-label={`Switch to ${next} mode`}
      title={`Switch to ${next} mode`}
      onClick={() => {
        setTheme(next)
        setState(next)
      }}
    >
      {next === 'dark' ? '☾ Dark' : '☀ Light'}
    </button>
  )
}
