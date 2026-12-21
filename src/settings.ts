export const defaults = {
  angle: 7,
  perspective: 25,
  rotation: 0,
  distance: 22,
  texture: 55,
  wrinkles: 24,
  curl: 18,
  folds: 25,
  ambient: 35,
  sharpness: 91,
  lightDirection: 315,
  light: 52,
  shadow: 30,
  noise: 8,
  temperature: 0,
  vignette: 4,
  distortion: 0,
  paperSize: 'original',
  orientation: 'auto',
  paperFit: 'contain',
  layout: 'single',
  background: 'desk',
  backgroundColor: '#b1a286',
  paperColor: '#fffdf7',
  material: 'light',
  edge: true,
  seed: 42,
} as const

export type Settings = {
  -readonly [K in keyof typeof defaults]: (typeof defaults)[K] extends number
    ? number
    : (typeof defaults)[K] extends boolean
        ? boolean
        : string;
}

export const settings: Settings = { ...defaults }
export const ranges = [
  [
    '构图',
    [
      ['angle', '拍摄角度', -35, 35, '°'],
      ['perspective', '透视程度', 0, 100, '%'],
      ['rotation', '纸张旋转', -15, 15, '°'],
      ['distance', '拍摄距离', 0, 100, '%'],
    ],
  ],
  [
    '纸张',
    [
      ['texture', '纸张纹理', 0, 100, '%'],
      ['wrinkles', '纸面起伏', 0, 100, '%'],
      ['curl', '纸张翘边', 0, 100, '%'],
      ['folds', '折痕程度', 0, 100, '%'],
      ['sharpness', '打印清晰度', 0, 100, '%'],
    ],
  ],
  [
    '光照',
    [
      ['lightDirection', '光照方向', 0, 360, '°'],
      ['light', '光照强度', 0, 100, '%'],
      ['ambient', '环境光变化', 0, 100, '%'],
      ['shadow', '阴影强度', 0, 100, '%'],
      ['temperature', '白平衡', -50, 50, ''],
    ],
  ],
  [
    '相机',
    [
      ['noise', '相机噪点', 0, 100, '%'],
      ['vignette', '镜头暗角', 0, 100, '%'],
      ['distortion', '镜头畸变', -50, 50, '%'],
    ],
  ],
] as const

const storageKey = 'paper-cast.settings.v1'
const choices = {
  background: ['desk', 'wall'],
  material: ['light', 'dark', 'neutral', 'wall'],
  paperSize: ['original', 'a4', 'a5'],
  orientation: ['auto', 'portrait', 'landscape'],
  paperFit: ['contain', 'cover'],
  layout: ['single', 'pair', 'stack'],
} as const

export interface ExportPreferences {
  format: string
  resolution: string
  customSize: number
  quality: number
}

export const exportPreferences: ExportPreferences = {
  format: 'jpeg',
  resolution: '2048',
  customSize: 2048,
  quality: 92,
}

export function restorePreferences() {
  try {
    const raw = localStorage.getItem(storageKey)
    if (!raw)
      return
    const stored = JSON.parse(raw)
    const saved = stored.settings ?? {}
    for (const [, group] of ranges) {
      for (const [key, , min, max] of group) {
        const value = saved[key]
        if (typeof value === 'number' && Number.isFinite(value))
          settings[key] = Math.min(max, Math.max(min, value))
      }
    }
    for (const [key, values] of Object.entries(choices)) {
      if ((values as readonly string[]).includes(saved[key]))
        Object.assign(settings, { [key]: saved[key] })
    }
    for (const key of ['backgroundColor', 'paperColor'] as const) {
      if (typeof saved[key] === 'string' && /^#[0-9a-f]{6}$/i.test(saved[key]))
        settings[key] = saved[key]
    }
    if (typeof saved.edge === 'boolean')
      settings.edge = saved.edge
    if (Number.isSafeInteger(saved.seed))
      settings.seed = saved.seed
    const e = stored.exportPreferences ?? {}
    if (['jpeg', 'png'].includes(e.format))
      exportPreferences.format = e.format
    if (['1024', '2048', '4096', 'custom'].includes(e.resolution))
      exportPreferences.resolution = e.resolution
    if (Number.isFinite(e.customSize))
      exportPreferences.customSize = Math.min(4096, Math.max(256, Math.round(e.customSize)))
    if (Number.isFinite(e.quality))
      exportPreferences.quality = Math.min(100, Math.max(40, Math.round(e.quality)))
  }
  catch {
    /* An unavailable or malformed local preference must never block the editor. */
  }
}

export function savePreferences() {
  try {
    localStorage.setItem(storageKey, JSON.stringify({ settings, exportPreferences }))
  }
  catch {
    /* Private browsing can disable local storage. */
  }
}

export function clearPreferences() {
  try {
    localStorage.removeItem(storageKey)
  }
  catch {
    /* Storage is optional. */
  }
  Object.assign(settings, defaults)
  Object.assign(exportPreferences, {
    format: 'jpeg',
    resolution: '2048',
    customSize: 2048,
    quality: 92,
  })
}
