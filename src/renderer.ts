import type { SceneMaterial } from './materials'
import type { Settings } from './settings'

interface Point {
  x: number
  y: number
}
export type Source = HTMLCanvasElement | ImageBitmap

function canvas(w: number, h: number) {
  const c = document.createElement('canvas')
  c.width = Math.max(1, Math.round(w))
  c.height = Math.max(1, Math.round(h))
  return c
}

function context(c: HTMLCanvasElement) {
  const ctx = c.getContext('2d')
  if (!ctx)
    throw new Error('浏览器不支持 Canvas 2D')
  return ctx
}

function random(seed: number) {
  return () => {
    seed = (Math.imul(1664525, seed) + 1013904223) | 0
    return (seed >>> 0) / 4294967296
  }
}

let grainSeed = -1
let grain: HTMLCanvasElement
function texture(seed: number) {
  if (seed === grainSeed && grain)
    return grain
  grainSeed = seed
  grain = canvas(256, 256)
  const ctx = context(grain)
  const pixels = ctx.createImageData(256, 256)
  const rng = random(seed)
  for (let i = 0; i < pixels.data.length; i += 4) {
    const value = rng() > 0.5
      ? 255
      : 0
    pixels.data[i] = pixels.data[i + 1] = pixels.data[i + 2] = value
    pixels.data[i + 3] = Math.round(rng() * 110)
  }
  ctx.putImageData(pixels, 0, 0)
  return grain
}

function path(ctx: CanvasRenderingContext2D, points: Point[]) {
  ctx.beginPath()
  ctx.moveTo(points[0].x, points[0].y)
  for (const p of points.slice(1)) ctx.lineTo(p.x, p.y)
  ctx.closePath()
}

function triangle(ctx: CanvasRenderingContext2D, src: Source, a: Point[], b: Point[]) {
  const [p, q, r] = a
  const [u, v, w] = b
  const x1 = q.x - p.x
  const y1 = q.y - p.y
  const x2 = r.x - p.x
  const y2 = r.y - p.y
  const det = x1 * y2 - x2 * y1
  if (Math.abs(det) < 1e-6)
    return
  const m11 = ((v.x - u.x) * y2 - (w.x - u.x) * y1) / det
  const m12 = ((v.y - u.y) * y2 - (w.y - u.y) * y1) / det
  const m21 = ((w.x - u.x) * x1 - (v.x - u.x) * x2) / det
  const m22 = ((w.y - u.y) * x1 - (v.y - u.y) * x2) / det
  ctx.save()
  const center = { x: (u.x + v.x + w.x) / 3, y: (u.y + v.y + w.y) / 3 }
  path(
    ctx,
    b.map((t) => {
      const dx = t.x - center.x
      const dy = t.y - center.y
      const len = Math.hypot(dx, dy) || 1
      return { x: t.x + (dx / len) * 0.8, y: t.y + (dy / len) * 0.8 }
    }),
  )
  ctx.clip()
  ctx.transform(m11, m12, m21, m22, u.x - m11 * p.x - m21 * p.y, u.y - m12 * p.x - m22 * p.y)
  ctx.drawImage(src, 0, 0)
  ctx.restore()
}

function cover(
  ctx: CanvasRenderingContext2D,
  image: HTMLImageElement | ImageBitmap,
  w: number,
  h: number,
) {
  const sw = image instanceof HTMLImageElement
    ? image.naturalWidth
    : image.width
  const sh = image instanceof HTMLImageElement
    ? image.naturalHeight
    : image.height
  const scale = Math.max(w / sw, h / sh)
  const iw = sw * scale
  const ih = sh * scale
  ctx.drawImage(image, (w - iw) / 2, (h - ih) / 2, iw, ih)
}

function multiplyMap(
  ctx: CanvasRenderingContext2D,
  map: HTMLImageElement,
  w: number,
  h: number,
  amount: number,
) {
  if (!amount)
    return
  ctx.save()
  ctx.globalCompositeOperation = 'multiply'
  ctx.globalAlpha = amount
  ctx.drawImage(map, 0, 0, w, h)
  ctx.restore()
}

export function paperRatio(source: Source, s: Settings) {
  const original = source.width / source.height
  const base
    = s.paperSize === 'a4'
      ? 210 / 297
      : s.paperSize === 'a5'
        ? 148 / 210
        : Math.min(original, 1 / original)
  const landscape = s.orientation === 'landscape' || (s.orientation === 'auto' && original > 1)
  return landscape
    ? 1 / base
    : base
}
interface CachedPaper {
  key: string
  material: SceneMaterial
  image: HTMLCanvasElement
}
const cachedPapers = new WeakMap<Source, CachedPaper>()
function printPaper(
  source: Source,
  s: Settings,
  material: SceneMaterial,
  width: number,
  height: number,
) {
  const ratio = paperRatio(source, s)
  const scale = Math.min(
    1,
    (Math.max(width, height) * 1.35) / Math.max(source.width, source.height),
  )
  const long = Math.max(1, Math.round(Math.max(source.width, source.height) * scale))
  const pw = Math.max(1, Math.round(ratio > 1
    ? long
    : long * ratio))
  const ph = Math.max(1, Math.round(pw / ratio))
  const key = JSON.stringify([
    pw,
    ph,
    s.paperSize,
    s.orientation,
    s.paperFit,
    s.paperColor,
    s.sharpness,
    s.texture,
    s.folds,
    s.wrinkles,
    s.light,
    s.lightDirection,
    s.ambient,
    s.background,
  ])
  const cachedPaper = cachedPapers.get(source)
  if (cachedPaper?.key === key && cachedPaper.material === material)
    return cachedPaper.image

  const paper = canvas(pw, ph)
  const pc = context(paper)
  pc.fillStyle = material.paper
  pc.fillRect(0, 0, pw, ph)
  // The uploaded white page is the reflectance of the print; the photographed paper controls the light.
  pc.globalCompositeOperation = 'multiply'
  pc.fillStyle = s.paperColor
  pc.fillRect(0, 0, pw, ph)
  pc.filter = `blur(${((100 - s.sharpness) / 100) * Math.max(0.6, pw / 1100) * 1.2}px)`
  const fit
    = s.paperFit === 'cover'
      ? Math.max(pw / source.width, ph / source.height)
      : Math.min(pw / source.width, ph / source.height)
  const imageWidth = source.width * fit
  const imageHeight = source.height * fit
  pc.drawImage(source, (pw - imageWidth) / 2, (ph - imageHeight) / 2, imageWidth, imageHeight)
  pc.filter = 'none'
  pc.globalCompositeOperation = 'source-over'
  multiplyMap(pc, material.fiber, pw, ph, (s.texture / 100) * 0.55)
  multiplyMap(
    pc,
    material.folds,
    pw,
    ph,
    Math.min(0.95, 0.1 + (s.folds / 100) * 0.76 + (s.wrinkles / 100) * 0.25),
  )

  const direction = (s.lightDirection * Math.PI) / 180
  const lx = Math.cos(direction)
  const ly = Math.sin(direction)
  const energy = s.light / 100
  const variation = s.ambient / 100
  const shade = pc.createLinearGradient(
    pw / 2 + (lx * pw) / 2,
    ph / 2 + (ly * ph) / 2,
    pw / 2 - (lx * pw) / 2,
    ph / 2 - (ly * ph) / 2,
  )
  shade.addColorStop(0, `rgba(255,255,250,${0.01 + energy * 0.065})`)
  shade.addColorStop(0.48, 'rgba(255,255,255,0)')
  shade.addColorStop(1, `rgba(36,39,39,${(0.045 + variation * 0.25) * (1.2 - energy * 0.7)})`)
  pc.fillStyle = shade
  pc.fillRect(0, 0, pw, ph)
  cachedPapers.set(source, { key, material, image: paper })
  return paper
}

function drawSheet(
  ctx: CanvasRenderingContext2D,
  source: Source,
  s: Settings,
  material: SceneMaterial,
  width: number,
  height: number,
  centerX: number,
  centerY: number,
  boxWidth: number,
  boxHeight: number,
  rotationOffset = 0,
) {
  const size = Math.min(width, height)
  const direction = (s.lightDirection * Math.PI) / 180
  const lx = Math.cos(direction)
  const ly = Math.sin(direction)
  const ratio = paperRatio(source, s)
  // A phone captures a close view of the whole sheet, not a small centered card.
  const scale = (0.95 - (s.distance / 100) * 0.32) * (s.paperSize === 'a5'
    ? 0.78
    : 1)
  const a = (s.angle * Math.PI) / 180
  const rotation = ((s.rotation + rotationOffset) * Math.PI) / 180
  const cos = Math.abs(Math.cos(rotation))
  const sin = Math.abs(Math.sin(rotation))
  const depthSafety = 1 - Math.abs(((Math.sin(a) * s.perspective) / 100) * 0.4)
  const fitWidth = (boxWidth * 0.98 * depthSafety) / (cos + sin / ratio)
  const fitHeight = (boxHeight * 0.98 * depthSafety) / (sin + cos / ratio)
  const pw = Math.min(boxWidth * scale, boxHeight * scale * ratio, fitWidth, fitHeight)
  const ph = pw / ratio
  const tilt = Math.sin(a)
  const perspective = (s.perspective / 100) * 0.8
  const ripple = s.wrinkles / 100
  const curl = s.curl / 100
  const phase = s.seed * 0.013
  const warp = (u: number, v: number): Point => {
    const x = (u - 0.5) * pw
    const y = (v - 0.5) * ph
    const wave = Math.sin(u * 5.1 + v * 2.3 + phase) + 0.42 * Math.sin(u * 9.3 - v * 7.1 + phase)
    const edgeX = (Math.abs(u - 0.5) * 2) ** 5
    const edgeY = (Math.abs(v - 0.5) * 2) ** 5
    const xCurl = edgeX * Math.sin(v * 8.2 + phase) * curl * pw * 0.025
    const yCurl = edgeY * Math.sin(u * 6.1 + phase + 0.8) * curl * ph * 0.022
    const depth = 1 + (v - 0.5) * tilt * perspective
    const sx = (x + xCurl + wave * ripple * pw * 0.009) / depth
    const sy = (y * Math.cos(a) + yCurl + wave * ripple * ph * 0.012) / depth
    return {
      x: centerX + sx * Math.cos(rotation) - sy * Math.sin(rotation),
      y: centerY + sx * Math.sin(rotation) + sy * Math.cos(rotation),
    }
  }

  const steps = Math.max(width, height) > 2000
    ? 22
    : 14
  const grid = Array.from({ length: steps + 1 }, (_, y) =>
    Array.from({ length: steps + 1 }, (_, x) => warp(x / steps, y / steps)))
  const border = [
    ...grid[0],
    ...grid.slice(1).map(row => row[steps]),
    ...grid[steps].slice(0, steps).reverse(),
    ...grid
      .slice(1, steps)
      .reverse()
      .map(row => row[0]),
  ]
  const shadow = s.shadow / 100

  // A broad cast shadow beneath the irregular perimeter, plus a narrower contact shadow.
  // Both use the same contour as the printed sheet.
  ctx.save()
  ctx.shadowColor = `rgba(20,18,14,${shadow * 0.62})`
  ctx.shadowBlur = size * (0.008 + curl * 0.022)
  ctx.shadowOffsetX = -lx * size * (0.004 + curl * 0.016 + shadow * 0.009)
  ctx.shadowOffsetY = -ly * size * (0.004 + curl * 0.016 + shadow * 0.009)
  path(ctx, border)
  ctx.fillStyle = material.paper
  ctx.fill()
  ctx.restore()
  ctx.save()
  ctx.shadowColor = `rgba(18,16,14,${shadow * 0.57})`
  ctx.shadowBlur = size * 0.0035
  ctx.shadowOffsetX = -lx * size * 0.0018
  ctx.shadowOffsetY = -ly * size * 0.0018
  path(ctx, border)
  ctx.fillStyle = material.paper
  ctx.fill()
  ctx.restore()

  const paper = printPaper(source, s, material, pw, ph)
  ctx.save()
  path(ctx, border)
  ctx.clip()
  for (let y = 0; y < steps; y++) {
    for (let x = 0; x < steps; x++) {
      const p = { x: (x / steps) * paper.width, y: (y / steps) * paper.height }
      const q = { x: ((x + 1) / steps) * paper.width, y: p.y }
      const r = { x: p.x, y: ((y + 1) / steps) * paper.height }
      const t = { x: q.x, y: r.y }
      const A = grid[y][x]
      const B = grid[y][x + 1]
      const C = grid[y + 1][x]
      const D = grid[y + 1][x + 1]
      triangle(ctx, paper, [p, q, r], [A, B, C])
      triangle(ctx, paper, [q, t, r], [B, D, C])
    }
  }
  ctx.restore()
  if (s.edge) {
    ctx.save()
    ctx.strokeStyle = 'rgba(255,254,246,.32)'
    ctx.lineWidth = Math.max(0.5, size * 0.0007)
    path(ctx, border)
    ctx.stroke()
    ctx.restore()
  }
}

function applyDistortion(target: HTMLCanvasElement, strength: number) {
  if (!strength)
    return
  const w = target.width
  const h = target.height
  const copy = canvas(w, h)
  context(copy).drawImage(target, 0, 0)
  const ctx = context(target)
  const k = (strength / 50) * 0.13
  const zoom = 1 + Math.max(0, k) * 2
  const steps = 24
  const sourcePoint = (x: number, y: number): Point => {
    const u = (x / w) * 2 - 1
    const v = (y / h) * 2 - 1
    const factor = (1 + k * (u * u + v * v)) / zoom
    return { x: ((u * factor + 1) * w) / 2, y: ((v * factor + 1) * h) / 2 }
  }
  for (let y = 0; y < steps; y++) {
    for (let x = 0; x < steps; x++) {
      const a = { x: (x * w) / steps, y: (y * h) / steps }
      const b = { x: ((x + 1) * w) / steps, y: a.y }
      const c = { x: a.x, y: ((y + 1) * h) / steps }
      const d = { x: b.x, y: c.y }
      triangle(
        ctx,
        copy,
        [
          sourcePoint(a.x, a.y),
          sourcePoint(b.x, b.y),
          sourcePoint(c.x, c.y),
        ],
        [a, b, c],
      )
      triangle(
        ctx,
        copy,
        [
          sourcePoint(b.x, b.y),
          sourcePoint(d.x, d.y),
          sourcePoint(c.x, c.y),
        ],
        [b, d, c],
      )
    }
  }
}

export function drawPhoto(
  target: HTMLCanvasElement,
  source: Source,
  s: Settings,
  material: SceneMaterial,
  width: number,
  height: number,
  secondary?: Source,
) {
  if (target.width !== width)
    target.width = width
  if (target.height !== height)
    target.height = height
  const ctx = context(target)
  const size = Math.min(width, height)
  const direction = (s.lightDirection * Math.PI) / 180
  const lx = Math.cos(direction)
  const ly = Math.sin(direction)
  const light = s.light / 100
  const ambient = s.ambient / 100
  const noise = texture(s.seed)
  const pattern = ctx.createPattern(noise, 'repeat')

  // Unobstructed real photograph: retain the spatial variations and wood grain of the captured surface.
  cover(ctx, material.background, width, height)
  if (s.backgroundColor.toLowerCase() !== material.color.toLowerCase()) {
    ctx.save()
    ctx.globalCompositeOperation = 'color'
    ctx.globalAlpha = 0.58
    ctx.fillStyle = s.backgroundColor
    ctx.fillRect(0, 0, width, height)
    ctx.globalCompositeOperation = 'soft-light'
    ctx.globalAlpha = 0.32
    ctx.fillRect(0, 0, width, height)
    ctx.restore()
  }
  const bg = ctx.createLinearGradient(
    width / 2 + (lx * width) / 2,
    height / 2 + (ly * height) / 2,
    width / 2 - (lx * width) / 2,
    height / 2 - (ly * height) / 2,
  )
  bg.addColorStop(0, `rgba(255,251,235,${ambient * 0.12})`)
  bg.addColorStop(1, `rgba(21,21,19,${ambient * 0.2})`)
  ctx.fillStyle = bg
  ctx.fillRect(0, 0, width, height)

  if (s.layout === 'pair' && secondary) {
    drawSheet(
      ctx,
      source,
      s,
      material,
      width,
      height,
      width * 0.255,
      height * 0.5,
      width * 0.48,
      height * 0.91,
      -2,
    )
    drawSheet(
      ctx,
      secondary,
      s,
      material,
      width,
      height,
      width * 0.745,
      height * 0.5,
      width * 0.48,
      height * 0.91,
      2,
    )
  }
  else if (s.layout === 'stack' && secondary) {
    drawSheet(
      ctx,
      secondary,
      s,
      material,
      width,
      height,
      width * 0.56,
      height * 0.46,
      width * 0.8,
      height * 0.86,
      7,
    )
    drawSheet(
      ctx,
      source,
      s,
      material,
      width,
      height,
      width * 0.44,
      height * 0.54,
      width * 0.8,
      height * 0.86,
      -5,
    )
  }
  else {
    drawSheet(ctx, source, s, material, width, height, width / 2, height / 2, width, height)
  }
  // Apply exposure and white balance to the photographed scene as a whole.
  const exposure = (light - 0.52) * 0.48
  if (exposure !== 0) {
    ctx.fillStyle = exposure > 0
      ? `rgba(255,255,255,${exposure})`
      : `rgba(10,12,13,${-exposure})`
    ctx.fillRect(0, 0, width, height)
  }
  if (s.temperature !== 0) {
    ctx.fillStyle
      = s.temperature > 0
        ? `rgba(245,163,81,${(s.temperature / 50) * 0.14})`
        : `rgba(88,149,221,${(-s.temperature / 50) * 0.14})`
    ctx.fillRect(0, 0, width, height)
  }
  applyDistortion(target, s.distortion)
  if (pattern && s.noise) {
    ctx.save()
    ctx.globalAlpha = (s.noise / 100) * 0.18
    ctx.fillStyle = pattern
    ctx.fillRect(0, 0, width, height)
    ctx.restore()
  }
  if (s.vignette) {
    const vg = ctx.createRadialGradient(
      width / 2,
      height / 2,
      size * 0.3,
      width / 2,
      height / 2,
      Math.hypot(width, height) * 0.55,
    )
    vg.addColorStop(0, 'transparent')
    vg.addColorStop(1, `rgba(10,9,7,${(s.vignette / 100) * 0.45})`)
    ctx.fillStyle = vg
    ctx.fillRect(0, 0, width, height)
  }
}

export function example() {
  const c = canvas(900, 1273)
  const ctx = context(c)
  ctx.fillStyle = '#fff'
  ctx.fillRect(0, 0, c.width, c.height)
  ctx.fillStyle = '#222b31'
  ctx.font = 'bold 54px serif'
  ctx.fillText('纸映', 82, 140)
  ctx.font = '22px sans-serif'
  ctx.fillStyle = '#61716c'
  ctx.fillText('PAPER CAST  /  DOCUMENT SAMPLE', 82, 187)
  ctx.fillStyle = '#283930'
  ctx.fillRect(82, 221, 736, 2)
  ctx.font = 'bold 34px serif'
  ctx.fillText('日常记录', 82, 300)
  ctx.font = '22px sans-serif'
  ctx.fillStyle = '#535953';
  ['让电子文档拥有纸张的温度。', '自然光线、微小的纹理，', '以及手持相机留下的细微痕迹。'].forEach(
    (line, i) => ctx.fillText(line, 82, 365 + i * 45),
  )
  ctx.fillStyle = '#e7e8e0'
  ctx.fillRect(82, 540, 736, 245)
  ctx.fillStyle = '#7c8e7e'
  ctx.fillRect(105, 563, 690, 199)
  ctx.fillStyle = '#d9dcce'
  ctx.beginPath()
  ctx.arc(622, 626, 38, 0, Math.PI * 2)
  ctx.fill()
  ctx.fillStyle = '#596f62'
  ctx.beginPath()
  ctx.moveTo(105, 762)
  ctx.lineTo(340, 598)
  ctx.lineTo(540, 762)
  ctx.fill()
  ctx.fillStyle = '#3c584d'
  ctx.beginPath()
  ctx.moveTo(350, 762)
  ctx.lineTo(650, 660)
  ctx.lineTo(795, 762)
  ctx.fill()
  ctx.fillStyle = '#535953'
  ctx.font = '20px sans-serif'
  ctx.fillText('导入你的 PDF 或照片，开始建立自己的纸质影像。', 82, 860)
  for (let i = 0; i < 4; i++) {
    ctx.fillStyle = '#d0d3cc'
    ctx.fillRect(82, 922 + i * 30, 650 - i * 42, 3)
  }
  ctx.font = '18px sans-serif'
  ctx.fillStyle = '#839087'
  ctx.fillText('PAPER CAST — 纸映', 82, 1170)
  ctx.fillText('01', 785, 1170)
  return c
}
