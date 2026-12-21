export type MaterialName = 'light' | 'dark' | 'neutral' | 'wall'

export interface SceneMaterial {
  background: HTMLImageElement | ImageBitmap
  folds: HTMLImageElement
  fiber: HTMLImageElement
  color: string
  paper: string
}

const assets = {
  light: [
    'desk-light',
    'paper-light',
    '#b1a286',
    '#e9e6de',
  ],
  dark: [
    'desk-dark',
    'paper-dark',
    '#79634d',
    '#e8e5dd',
  ],
  neutral: [
    'desk-neutral',
    'paper-neutral',
    '#a29c8f',
    '#eae9e4',
  ],
  wall: [
    'wall-white',
    'paper-neutral',
    '#d2d3ca',
    '#e3e6e7',
  ],
} as const

const cache = new Map<string, Promise<HTMLImageElement>>()
function loadImage(name: string) {
  const existing = cache.get(name)
  if (existing)
    return existing
  const promise = new Promise<HTMLImageElement>((resolve, reject) => {
    const image = new Image()
    image.onload = () => resolve(image)
    image.onerror = () => reject(new Error(`摄影素材加载失败：${name}`))
    image.src = `${import.meta.env.BASE_URL}materials/${name}.webp`
  })
  cache.set(name, promise)
  promise.catch(() => cache.delete(name))
  return promise
}

export function materialName(background: string, material: string): MaterialName {
  return background === 'wall'
    ? 'wall'
    : material === 'dark'
      ? 'dark'
      : material === 'neutral'
        ? 'neutral'
        : 'light'
}

export async function loadMaterial(name: MaterialName): Promise<SceneMaterial> {
  const [background, paper, color, paperColor] = assets[name]
  const [bg, folds, fiber] = await Promise.all([
    loadImage(background),
    loadImage(`${paper}-folds`),
    loadImage(`${paper}-fiber`),
  ])
  return {
    background: bg,
    folds,
    fiber,
    color,
    paper: paperColor,
  }
}

export const materialColors = Object.fromEntries(
  Object.entries(assets).map(([name, entry]) => [name, entry[2]]),
) as Record<MaterialName, string>
