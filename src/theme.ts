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

export function installThemePicker(select: HTMLSelectElement) {
  let preference = readPreference()

  function applyTheme() {
    const resolved = preference === 'system'
      ? (media.matches ? 'dark' : 'light')
      : preference
    document.documentElement.dataset.theme = resolved
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', resolved === 'dark'
      ? '#202823'
      : '#2b614a')
    select.value = preference
    select.title = `外观主题：${preference === 'system'
      ? '跟随系统'
      : preference === 'dark'
        ? '暗黑'
        : '浅色'}`
  }

  select.addEventListener('change', () => {
    const value = select.value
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
