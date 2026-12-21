type ThemePreference = 'system' | 'light' | 'dark'

const storageKey = 'paper-cast.color-theme'
const media = window.matchMedia('(prefers-color-scheme: dark)')

function readPreference(): ThemePreference {
  try {
    const value = localStorage.getItem(storageKey)
    if (value === 'light' || value === 'dark')
      return value
  }
  catch { /* Storage is optional, including private browsing. */ }
  return 'system'
}

export function installThemePicker(container: HTMLElement) {
  let preference = readPreference()
  const options = Array.from(
    container.querySelectorAll<HTMLButtonElement>('[data-theme-option]'),
  )

  function applyTheme() {
    const resolved = preference === 'system'
      ? (media.matches ? 'dark' : 'light')
      : preference
    document.documentElement.dataset.theme = resolved
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', resolved === 'dark'
      ? '#202823'
      : '#2b614a')
    for (const option of options) {
      const active = option.dataset.themeOption === preference
      option.classList.toggle('active', active)
      option.setAttribute('aria-pressed', String(active))
    }
  }

  container.addEventListener('click', (event) => {
    const target = (event.target as HTMLElement).closest<HTMLElement>(
      '[data-theme-option]',
    )
    if (!target)
      return
    const value = target.dataset.themeOption
    preference = value === 'light' || value === 'dark'
      ? value
      : 'system'
    try {
      localStorage.setItem(storageKey, preference)
    }
    catch { /* Apply the selected appearance even if storage is unavailable. */ }
    applyTheme()
  })
  media.addEventListener('change', () => {
    if (preference === 'system')
      applyTheme()
  })
  applyTheme()
}
