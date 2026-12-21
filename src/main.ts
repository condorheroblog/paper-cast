import type { PDFDocumentProxy, RenderTask } from 'pdfjs-dist'
import type { MaterialName, SceneMaterial } from './materials'
import type { Source } from './renderer'
import type { Settings } from './settings'
import { getDocument, GlobalWorkerOptions } from 'pdfjs-dist'
import workerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url'
import { registerSW } from 'virtual:pwa-register'
import { zipImages } from './archive'
import { loadMaterial, materialColors, materialName } from './materials'
import { drawPhoto, example, paperRatio } from './renderer'
import {
  clearPreferences,
  defaults,
  exportPreferences,
  ranges,
  restorePreferences,
  savePreferences,
  settings,
} from './settings'
import { installThemePicker } from './theme'
import './style.css'

GlobalWorkerOptions.workerSrc = workerUrl
const pdfAssets = new URL(`${import.meta.env.BASE_URL}pdfjs/`, location.origin).href
restorePreferences()
const app = document.querySelector<HTMLDivElement>('#app')!
const colors = [
  '#a5a194',
  '#c4b39c',
  '#d7d5ce',
  '#7c8c83',
  '#a3b0b6',
  '#686965',
]
app.innerHTML = `
<header class="topbar"><a class="brand" href="#"><img class="brand-icon" src="${import.meta.env.BASE_URL}favicon.svg" width="44" height="44" alt=""><span>纸映 <small>Paper Cast</small></span></a><span class="local" id="offline-status">● 本地处理</span><button class="text-button pwa-update" id="pwa-update" hidden>更新应用</button><div class="theme-picker" id="theme-picker" role="group" aria-label="外观主题"><button type="button" data-theme-option="system" aria-pressed="false" title="跟随系统"><svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4" width="18" height="12" rx="2"/><path d="M8 20h8m-4-4v4"/></svg><span>系统</span></button><button type="button" data-theme-option="light" aria-pressed="false" title="浅色"><svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"><circle cx="12" cy="12" r="4"/><path d="M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19M19 5l-1.5 1.5m-11 11L5 19"/></svg><span>浅色</span></button><button type="button" data-theme-option="dark" aria-pressed="false" title="暗黑"><svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M20.8 15.8a9 9 0 0 1-12.6-12.6A9 9 0 1 0 20.8 15.8Z"/></svg><span>暗黑</span></button></div><button class="secondary" id="batch-open">批量导出</button><button class="primary" id="save">保存图片 ↓</button></header>
<main class="workspace">
  <section class="studio">
    <div class="studio-head"><div><span class="eyebrow">纸质影像工作台</span><h1>模拟实拍</h1></div><button class="secondary" id="compare">查看原图</button></div>
    <div class="preview-frame" id="dropzone"><canvas id="preview" aria-label="拍摄效果预览"></canvas></div>
    <div class="preview-info"><span id="filename">示例文档</span><div id="pages" hidden><button id="prev" aria-label="上一页">‹</button><input id="page" type="number" min="1" value="1" aria-label="页码"><span id="total"></span><button id="next" aria-label="下一页">›</button></div><span id="status" role="status">实时预览</span></div>
    <button id="upload" class="upload"><span class="upload-icon">↑</span><span><strong>导入 PDF 或图片</strong><small>点击、拖放或粘贴 · 单份 PDF / 多张图片</small></span><span>选择文件 →</span></button>
    <input id="file" type="file" accept=".pdf,image/jpeg,image/png,image/webp" multiple hidden>
    <div class="thumbnails" id="thumbs" hidden></div>
    <div class="footnote">你的原始文件与生成图片始终保存在当前设备。</div>
  </section>
  <aside class="panel">
    <div class="panel-head"><div><h2>拍摄参数</h2><p>调整纸张的每一处细节</p></div><button id="reset" class="text-button">恢复默认</button></div>
    <div class="presets"><button data-preset="day" class="active">浅色木纹桌面</button><button data-preset="dark">深色木纹桌面</button><button data-preset="wall">白色墙面</button><button data-preset="office">原木办公桌</button><button data-preset="warm">暖色室内光</button><button id="random">随机拍摄 ⟳</button></div>
    ${ranges.map(([group, items]) => `<details open class="section"><summary>${group}<span>⌄</span></summary>${items.map(([key, label, min, max, unit]) => `<label class="range"><span>${label}<output id="value-${key}">${settings[key]}${unit}</output></span><div><input type="range" data-key="${key}" data-unit="${unit}" min="${min}" max="${max}" value="${settings[key]}"><button type="button" class="reset-one" data-reset="${key}" title="重置${label}" aria-label="重置${label}">↺</button></div></label>`).join('')}</details>`).join('')}
    <details open class="section"><summary>背景与纸张<span>⌄</span></summary>
    <label class="field"><span>背景类型</span><select id="background"><option value="desk">桌面</option><option value="wall">墙壁</option></select></label>
    <label class="field"><span>背景材质</span><select id="material"><option value="light">浅色木纹</option><option value="dark">深色木纹</option><option value="neutral">横向原木</option><option value="wall">白色墙面</option></select></label>
    <div class="field"><span>背景颜色</span><div class="swatches">${colors.map(color => `<button class="swatch" data-color="${color}" style="background:${color}" aria-label="背景色 ${color}"></button>`).join('')}<input type="color" id="backgroundColor" aria-label="自定义背景颜色" value="${settings.backgroundColor}"></div></div>
    <div class="field"><span>自定义背景</span><div class="inline-actions"><button id="background-upload" class="text-button">选择图片</button><button id="background-clear" class="text-button" hidden>移除</button></div></div>
    <input type="file" id="background-file" accept="image/jpeg,image/png,image/webp" hidden>
    <span id="background-name" class="path-label" hidden></span>
    <label class="field"><span>纸张规格</span><select id="paperSize"><option value="original">原始比例</option><option value="a4">A4</option><option value="a5">A5</option></select></label>
    <label class="field"><span>纸张方向</span><select id="orientation"><option value="auto">自动</option><option value="portrait">纵向</option><option value="landscape">横向</option></select></label>
    <label class="field"><span>内容排版</span><select id="paperFit"><option value="contain">完整显示</option><option value="cover">铺满裁切</option></select></label>
    <label class="field"><span>纸张颜色</span><input type="color" id="paperColor" value="${settings.paperColor}"></label>
    <label class="field"><span>显示纸张边缘</span><input id="edge" type="checkbox" role="switch" checked></label></details>
    <details open class="section"><summary>多张纸构图<span>⌄</span></summary>
    <label class="field">构图方式<select id="layout"><option value="single">单张</option><option value="pair">两张并排</option><option value="stack">两张叠放</option></select></label>
    <label class="field" id="second-row" hidden>第二张纸<select id="second-page"></select></label>
    <p class="helper" id="layout-hint" hidden>导入多张图片或多页 PDF 后，可选择不同内容。</p>
    </details>
    <details open class="section export"><summary>导出设置<span>⌄</span></summary><label class="field">格式<select id="format"><option value="jpeg">JPG</option><option value="png">PNG</option></select></label><label class="field">长边像素<select id="resolution"><option>1024</option><option selected>2048</option><option>4096</option><option value="custom">自定义</option></select></label><label class="field" id="custom-row" hidden>自定义长边<input type="number" id="custom-size" min="256" max="4096" value="2048"></label><label class="range" id="quality-row"><span>JPG 质量 <output id="quality-value">92%</output></span><input id="quality" type="range" min="40" max="100" value="92"></label></details>
  </aside>
</main>
<dialog id="batch-dialog" class="batch-dialog"><form method="dialog" id="batch-form"><h2>批量导出</h2><p class="helper">使用当前拍摄参数，每页或每张图片独立渲染，打包为 ZIP。多张纸构图仅用于单张照片导出。</p><label class="field">起始页 / 图片<input type="number" id="batch-start" min="1" value="1" required></label><label class="field">结束页 / 图片<input type="number" id="batch-end" min="1" value="1" required></label><p id="batch-count" class="helper"></p><div class="dialog-actions"><button type="button" class="secondary" id="batch-close">取消</button><button type="submit" class="primary">生成 ZIP</button></div></form></dialog>`

const el = <T extends HTMLElement>(id: string) => document.getElementById(id) as T
installThemePicker(el('theme-picker'))
const preview = el<HTMLCanvasElement>('preview')
const defaultSource = example()
let source: Source = defaultSource
let imageFiles: File[] = []
let secondaryPage = 1
let secondarySource: Source | undefined
let secondaryKey = ''
let secondaryLoading = ''
let secondaryTicket = 0
let datasetVersion = 0
let customBackground: ImageBitmap | undefined
let customColorBase = ''
let customScene: { base: SceneMaterial, image: ImageBitmap, material: SceneMaterial } | undefined
let customTicket = 0
let batchCancelled = false
let documentPdf: PDFDocumentProxy | undefined
let renderTask: RenderTask | undefined
let name = '示例文档'
let currentPage = 1
let request = 0
let thumbnailRequest = 0
let compare = false
let frame = 0
let exporting = false
let pending = false
let scene: SceneMaterial | undefined
let activeMaterial: MaterialName | undefined
let materialTicket = 0
let loadingMaterial: MaterialName | undefined
const fileInput = el<HTMLInputElement>('file')
function status(message: string) {
  el('status').textContent = message
}

function dimensions(
  long: number,
  src: Source = source,
  configuration: Settings = settings,
): [number, number] {
  const ratio
    = configuration.layout === 'pair' || paperRatio(src, configuration) > 1.05
      ? 4 / 3
      : 3 / 4
  return ratio > 1
    ? [
        long,
        Math.round(long / ratio),
      ]
    : [
        Math.round(long * ratio),
        long,
      ]
}

async function ensureMaterial() {
  const key = materialName(settings.background, settings.material)
  if (activeMaterial === key && scene) {
    if (loadingMaterial && loadingMaterial !== key) {
      materialTicket++
      loadingMaterial = undefined
    }
    return
  }
  if (loadingMaterial === key)
    return
  const ticket = ++materialTicket
  loadingMaterial = key
  status('加载真实摄影素材…')
  try {
    const next = await loadMaterial(key)
    if (ticket !== materialTicket)
      return
    scene = next
    activeMaterial = key
    status('实时预览')
    schedule()
  }
  catch (error) {
    if (ticket === materialTicket) {
      status(error instanceof Error
        ? error.message
        : '摄影素材加载失败')
    }
  }
  finally {
    if (ticket === materialTicket)
      loadingMaterial = undefined
  }
}
function effectiveScene() {
  if (!scene)
    return undefined
  if (!customBackground)
    return scene
  if (customScene?.base !== scene || customScene.image !== customBackground) {
    customScene = {
      base: scene,
      image: customBackground,
      material: { ...scene, background: customBackground, color: customColorBase },
    }
  }
  return customScene.material
}

function countSources() {
  return documentPdf?.numPages ?? (imageFiles.length || 1)
}
function sourceName(index: number) {
  return imageFiles[index - 1]?.name ?? name
}

async function loadPageContent(
  pdf: PDFDocumentProxy | undefined,
  files: File[],
  index: number,
  max: number,
): Promise<Source> {
  if (pdf) {
    const result = await pdfCanvas(pdf, index, max)
    await result.task.promise
    return result.canvas
  }
  const file = files[index - 1]
  if (!file)
    return defaultSource
  return createImageBitmap(file, { imageOrientation: 'from-image' })
}

function releaseSecondary() {
  secondaryTicket++
  secondaryLoading = ''
  secondaryKey = ''
  if (secondarySource instanceof ImageBitmap)
    secondarySource.close()
  secondarySource = undefined
}
async function ensureSecondary() {
  if (settings.layout === 'single' || secondaryPage === currentPage || countSources() === 1) {
    if (secondarySource || secondaryLoading)
      releaseSecondary()
    return
  }
  const key = `${datasetVersion}:${secondaryPage}`
  if (secondaryKey === key || secondaryLoading === key)
    return
  releaseSecondary()
  const ticket = ++secondaryTicket
  secondaryLoading = key
  try {
    const next = await loadPageContent(documentPdf, imageFiles, secondaryPage, 1600)
    if (ticket !== secondaryTicket) {
      if (next instanceof ImageBitmap)
        next.close()
      return
    }
    secondarySource = next
    secondaryKey = key
    schedule()
  }
  catch (e) {
    if (ticket === secondaryTicket) {
      status(`第二张纸加载失败：${e instanceof Error
        ? e.message
        : String(e)}`)
    }
  }
  finally {
    if (ticket === secondaryTicket)
      secondaryLoading = ''
  }
}
function getSecondary() {
  if (settings.layout === 'single')
    return undefined
  if (secondaryPage === currentPage || countSources() === 1)
    return source
  return secondaryKey === `${datasetVersion}:${secondaryPage}`
    ? secondarySource
    : undefined
}
function updateComposition() {
  const select = el<HTMLSelectElement>('second-page')
  const count = countSources()
  secondaryPage = Math.max(1, Math.min(count, secondaryPage))
  select.replaceChildren()
  for (let index = 1; index <= count; index++) {
    const option = document.createElement('option')
    option.value = String(index)
    option.textContent = documentPdf
      ? `第 ${index} 页`
      : (imageFiles[index - 1]?.name ?? '当前示例')
    select.append(option)
  }
  select.value = String(secondaryPage)
  el('second-row').hidden = settings.layout === 'single'
  el('layout-hint').hidden = settings.layout === 'single' || count > 1
}
function render() {
  const [w, h] = dimensions(Math.min(1200, Math.round(Math.max(620, preview.clientWidth * 1.4))))
  if (compare) {
    preview.width = w
    preview.height = h
    const ctx = preview.getContext('2d')!
    ctx.fillStyle = '#f6f5f1'
    ctx.fillRect(0, 0, w, h)
    const scale = Math.min(w / source.width, h / source.height)
    ctx.drawImage(
      source,
      (w - source.width * scale) / 2,
      (h - source.height * scale) / 2,
      source.width * scale,
      source.height * scale,
    )
  }
  else if (scene && activeMaterial === materialName(settings.background, settings.material)) {
    const secondary = getSecondary()
    if (settings.layout !== 'single' && !secondary)
      return
    drawPhoto(preview, source, settings, effectiveScene()!, w, h, secondary)
  }
}
function schedule() {
  void ensureMaterial()
  void ensureSecondary()
  if (!frame) {
    frame = requestAnimationFrame(() => {
      frame = 0
      render()
    })
  }
}
function sync() {
  for (const range of document.querySelectorAll<HTMLInputElement>('input[data-key]')) {
    const key = range.dataset.key as keyof Settings
    range.value = String(settings[key])
    el(`value-${key}`).textContent = range.value + (range.dataset.unit ?? '')
  }
  for (const key of [
    'background',
    'material',
    'backgroundColor',
    'paperColor',
    'paperSize',
    'orientation',
    'paperFit',
    'layout',
  ] as const)
    el<HTMLInputElement>(key).value = settings[key]
  el<HTMLInputElement>('edge').checked = settings.edge
  updateComposition()
  document
    .querySelectorAll<HTMLButtonElement>('.swatch')
    .forEach(b => b.classList.toggle('selected', b.dataset.color === settings.backgroundColor))
  schedule()
}
let saveTimer = 0
function persist() {
  clearTimeout(saveTimer)
  saveTimer = window.setTimeout(savePreferences, 180)
}
function changed() {
  persist()
  document.querySelectorAll('.presets .active').forEach(item => item.classList.remove('active'))
  schedule()
}
document.querySelectorAll<HTMLInputElement>('input[data-key]').forEach(input =>
  input.addEventListener('input', () => {
    const key = input.dataset.key as keyof Settings
    Object.assign(settings, {
      [key]: Number(input.value),
    })
    el(`value-${key}`).textContent = input.value + (input.dataset.unit ?? '')
    changed()
  }),
)
document.querySelectorAll<HTMLButtonElement>('[data-reset]').forEach(
  b =>
    (b.onclick = () => {
      const key = b.dataset.reset as keyof Settings
      Object.assign(settings, { [key]: defaults[key] })
      changed()
      sync()
    }),
)
for (const key of [
  'background',
  'material',
  'backgroundColor',
  'paperColor',
] as const) {
  el<HTMLInputElement>(key).oninput = () => {
    settings[key] = el<HTMLInputElement>(key).value
    if (key === 'background') {
      settings.material = settings.background === 'wall'
        ? 'wall'
        : 'light'
      settings.backgroundColor
        = materialColors[materialName(settings.background, settings.material)]
    }
    if (key === 'material') {
      settings.background = settings.material === 'wall'
        ? 'wall'
        : 'desk'
      settings.backgroundColor
        = materialColors[materialName(settings.background, settings.material)]
    }
    changed()
    sync()
  }
}
el<HTMLInputElement>('edge').oninput = () => {
  settings.edge = el<HTMLInputElement>('edge').checked
  changed()
}
document.querySelectorAll<HTMLButtonElement>('.swatch').forEach(
  b =>
    (b.onclick = () => {
      settings.backgroundColor = b.dataset.color!
      changed()
      sync()
    }),
)
const presets: Record<string, Partial<Settings>> = {
  day: {},
  dark: {
    material: 'dark',
    backgroundColor: materialColors.dark,
    angle: 5,
    rotation: 1,
    shadow: 38,
    light: 53,
    distance: 16,
    folds: 22,
  },
  wall: {
    background: 'wall',
    material: 'wall',
    backgroundColor: materialColors.wall,
    angle: 8,
    rotation: -2,
    shadow: 27,
    temperature: -15,
    distance: 15,
    folds: 18,
    curl: 23,
  },
  office: {
    material: 'neutral',
    backgroundColor: materialColors.neutral,
    angle: 3,
    rotation: 0,
    shadow: 25,
    sharpness: 95,
  },
  warm: {
    temperature: 27,
    light: 45,
    shadow: 42,
    lightDirection: 225,
    noise: 13,
  },
}
document.querySelectorAll<HTMLButtonElement>('[data-preset]').forEach(
  b =>
    (b.onclick = () => {
      const { paperSize, orientation, paperFit, layout } = settings
      Object.assign(settings, defaults, presets[b.dataset.preset!], {
        paperSize,
        orientation,
        paperFit,
        layout,
      })
      changed()
      b.classList.add('active')
      sync()
    }),
)
el('reset').onclick = () => {
  if (exporting)
    return
  clearCustomBackground()
  clearPreferences()
  syncExportPreferences()
  changed()
  document.querySelector('[data-preset=day]')?.classList.add('active')
  sync()
}
el('random').onclick = () => {
  const r = (a: number, b: number) => Math.round(a + Math.random() * (b - a))
  Object.assign(settings, {
    angle: r(-24, 24),
    rotation: r(-9, 9),
    perspective: r(15, 65),
    texture: r(15, 52),
    wrinkles: r(7, 38),
    curl: r(12, 38),
    folds: r(12, 42),
    light: r(35, 65),
    shadow: r(20, 65),
    lightDirection: r(0, 360),
    noise: r(5, 25),
    seed: r(1, 100000),
  })
  changed()
  sync()
}
el('compare').onclick = () => {
  compare = !compare
  el('compare').textContent = compare ? '查看实拍' : '查看原图'
  schedule()
}

for (const key of [
  'paperSize',
  'orientation',
  'paperFit',
  'layout',
] as const) {
  el<HTMLSelectElement>(key).onchange = () => {
    settings[key] = el<HTMLSelectElement>(key).value
    changed()
    sync()
  }
}
el<HTMLSelectElement>('second-page').onchange = () => {
  secondaryPage = Number(el<HTMLSelectElement>('second-page').value) || 1
  releaseSecondary()
  changed()
  schedule()
}
el('background-upload').onclick = () => {
  if (!exporting)
    el<HTMLInputElement>('background-file').click()
}
function clearCustomBackground() {
  customTicket++
  customBackground?.close()
  customBackground = undefined
  customScene = undefined
  el('background-name').hidden = true
  el('background-clear').hidden = true
  schedule()
}
el('background-clear').onclick = () => {
  if (!exporting)
    clearCustomBackground()
}
el<HTMLInputElement>('background-file').onchange = async () => {
  const input = el<HTMLInputElement>('background-file')
  const file = input.files?.[0]
  input.value = ''
  if (!file || exporting)
    return
  const ticket = ++customTicket
  try {
    const decoded = await createImageBitmap(file, { imageOrientation: 'from-image' })
    if (ticket !== customTicket || exporting) {
      decoded.close()
      return
    }
    const scale = Math.min(1, 2400 / Math.max(decoded.width, decoded.height))
    let image = decoded
    if (scale < 1) {
      try {
        image = await createImageBitmap(decoded, {
          resizeWidth: Math.max(1, Math.round(decoded.width * scale)),
          resizeHeight: Math.max(1, Math.round(decoded.height * scale)),
          resizeQuality: 'high',
        })
      }
      finally {
        decoded.close()
      }
    }
    if (ticket !== customTicket || exporting) {
      image.close()
      return
    }
    customBackground?.close()
    customBackground = image
    customScene = undefined
    customColorBase = settings.backgroundColor
    const label = el('background-name')
    label.textContent = file.name
    label.hidden = false
    el('background-clear').hidden = false
    status('已加载自定义背景')
    changed()
    schedule()
  }
  catch (e) {
    if (ticket === customTicket) {
      status(`背景导入失败：${e instanceof Error
        ? e.message
        : String(e)}`)
    }
  }
}

async function pdfCanvas(pdf: PDFDocumentProxy, pageNumber: number, max: number) {
  const page = await pdf.getPage(pageNumber)
  const original = page.getViewport({ scale: 1 })
  const viewport = page.getViewport({ scale: max / Math.max(original.width, original.height) })
  const c = document.createElement('canvas')
  c.width = Math.ceil(viewport.width)
  c.height = Math.ceil(viewport.height)
  const task = page.render({ canvas: c, viewport })
  return { canvas: c, task }
}

function showPages() {
  const count = countSources()
  const pages = el('pages')
  pages.hidden = count === 1 && !documentPdf
  if (!pages.hidden) {
    const input = el<HTMLInputElement>('page')
    input.max = String(count)
    input.value = String(currentPage)
    el('total').textContent = `/ ${count}`
    el<HTMLButtonElement>('prev').disabled = currentPage <= 1
    el<HTMLButtonElement>('next').disabled = currentPage >= count
    document
      .querySelectorAll<HTMLButtonElement>('.thumb')
      .forEach(b => b.classList.toggle('selected', Number(b.dataset.page) === currentPage))
  }
  el('filename').textContent = sourceName(currentPage)
  updateComposition()
}
function replaceSource(next: Source) {
  const previous = source
  source = next
  if (previous instanceof ImageBitmap)
    previous.close()
  schedule()
}
async function goPage(number: number) {
  if (exporting || countSources() < 2)
    return
  const pdf = documentPdf
  const files = imageFiles
  const page = Math.max(1, Math.min(countSources(), Math.round(number)))
  const ticket = ++request
  renderTask?.cancel()
  pending = true
  status('加载页面…')
  try {
    let next: Source
    if (pdf) {
      const result = await pdfCanvas(pdf, page, 1600)
      if (ticket !== request) {
        result.task.cancel()
        await result.task.promise.catch(() => {})
        return
      }
      renderTask = result.task
      await result.task.promise
      next = result.canvas
    }
    else {
      next = await loadPageContent(undefined, files, page, 1600)
    }
    if (ticket !== request) {
      if (next instanceof ImageBitmap)
        next.close()
      return
    }
    currentPage = page
    replaceSource(next)
    showPages()
    status('实时预览')
  }
  catch (e) {
    if (ticket === request) {
      status(`页面加载失败：${e instanceof Error
        ? e.message
        : String(e)}`)
    }
  }
  finally {
    if (ticket === request) {
      pending = false
      renderTask = undefined
    }
  }
}
async function thumbnails(pdf: PDFDocumentProxy) {
  const holder = el('thumbs')
  holder.replaceChildren()
  holder.hidden = false
  const ticket = ++thumbnailRequest
  for (let i = 1; i <= pdf.numPages; i++) {
    if (ticket !== thumbnailRequest)
      return
    const button = document.createElement('button')
    button.className = 'thumb'
    button.dataset.page = String(i)
    button.textContent = String(i)
    button.onclick = () => void goPage(i)
    holder.append(button)
    if (i > 16)
      continue
    try {
      const result = await pdfCanvas(pdf, i, 100)
      await result.task.promise
      if (ticket !== thumbnailRequest)
        return
      button.prepend(result.canvas)
    }
    catch {
      if (ticket !== thumbnailRequest)
        return
    }
  }
  showPages()
}
function isPdf(file: File) {
  return file.type === 'application/pdf' || /\.pdf$/i.test(file.name)
}
function isImage(file: File) {
  return (
    /\.(?:jpe?g|png|webp)$/i.test(file.name)
    || ['image/jpeg', 'image/png', 'image/webp'].includes(file.type)
  )
}
function showImageList() {
  const holder = el('thumbs')
  holder.replaceChildren()
  holder.hidden = imageFiles.length < 2
  imageFiles.forEach((file, i) => {
    const button = document.createElement('button')
    button.className = 'thumb'
    button.dataset.page = String(i + 1)
    button.textContent = file.name
    button.title = file.name
    button.onclick = () => void goPage(i + 1)
    holder.append(button)
  })
}
async function load(files: File[]) {
  if (!files.length || exporting) {
    if (exporting)
      status('请等待图片导出完成')
    return
  }
  if (files.some(isPdf) && !(files.length === 1 && isPdf(files[0]))) {
    status('请选择单份 PDF，或一次导入多张图片')
    return
  }
  const ticket = ++request
  renderTask?.cancel()
  thumbnailRequest++
  pending = true
  status('正在导入…')
  let nextPdf: PDFDocumentProxy | undefined
  try {
    const file = files[0]
    if (isPdf(file)) {
      const loading = getDocument({
        data: await file.arrayBuffer(),
        cMapUrl: `${pdfAssets}cmaps/`,
        cMapPacked: true,
        standardFontDataUrl: `${pdfAssets}standard_fonts/`,
        wasmUrl: `${pdfAssets}wasm/`,
        iccUrl: `${pdfAssets}iccs/`,
      })
      loading.onPassword = (update: (password: string) => void, reason: number) => {
        // eslint-disable-next-line no-alert -- PDF.js requires a synchronous password prompt for encrypted files.
        const password = prompt(reason === 2
          ? '密码不正确，请重试'
          : '请输入 PDF 密码')
        if (password === null) {
          void loading.destroy()
          return
        }
        update(password)
      }
      nextPdf = await loading.promise
      if (ticket !== request) {
        await nextPdf.loadingTask.destroy()
        return
      }
      const result = await pdfCanvas(nextPdf, 1, 1600)
      renderTask = result.task
      await result.task.promise
      if (ticket !== request) {
        await nextPdf.loadingTask.destroy()
        return
      }
      const old = documentPdf
      releaseSecondary()
      datasetVersion++
      documentPdf = nextPdf
      nextPdf = undefined
      imageFiles = []
      name = file.name
      currentPage = 1
      secondaryPage = Math.min(2, documentPdf.numPages)
      replaceSource(result.canvas)
      if (old)
        void old.loadingTask.destroy()
      void thumbnails(documentPdf)
    }
    else {
      if (files.some(f => !isImage(f)))
        throw new Error('请选择 PDF、JPG、PNG 或 WebP 文件')
      const image = await createImageBitmap(file, { imageOrientation: 'from-image' })
      if (ticket !== request) {
        image.close()
        return
      }
      const old = documentPdf
      releaseSecondary()
      datasetVersion++
      documentPdf = undefined
      imageFiles = files
      name = file.name
      currentPage = 1
      secondaryPage = Math.min(2, files.length)
      if (old)
        void old.loadingTask.destroy()
      showImageList()
      replaceSource(image)
    }
    showPages()
    status('实时预览')
  }
  catch (e) {
    if (nextPdf)
      void nextPdf.loadingTask.destroy()
    if (ticket === request) {
      status(`导入失败：${e instanceof Error
        ? e.message
        : String(e)}`)
    }
  }
  finally {
    if (ticket === request) {
      pending = false
      renderTask = undefined
      fileInput.value = ''
    }
  }
}
el('upload').onclick = () => fileInput.click()
fileInput.onchange = () => void load(Array.from(fileInput.files ?? []))
const drop = el('dropzone')
drop.addEventListener('dragover', (e) => {
  e.preventDefault()
  drop.classList.add('drag')
})
drop.addEventListener('dragleave', () => drop.classList.remove('drag'))
drop.addEventListener('drop', (e) => {
  e.preventDefault()
  drop.classList.remove('drag')
  void load(Array.from(e.dataTransfer?.files ?? []))
})
document.addEventListener('paste', (e) => {
  const files = Array.from(e.clipboardData?.files ?? []).filter(f => isImage(f) || isPdf(f))
  if (files.length) {
    e.preventDefault()
    void load(files)
  }
})
el('prev').onclick = () => void goPage(currentPage - 1)
el('next').onclick = () => void goPage(currentPage + 1)
el<HTMLInputElement>('page').onchange = e =>
  void goPage(Number((e.target as HTMLInputElement).value) || 1)
function syncExportPreferences() {
  el<HTMLSelectElement>('format').value = exportPreferences.format
  el<HTMLSelectElement>('resolution').value = exportPreferences.resolution
  el<HTMLInputElement>('custom-size').value = String(exportPreferences.customSize)
  el<HTMLInputElement>('quality').value = String(exportPreferences.quality)
  el('quality-row').hidden = exportPreferences.format === 'png'
  el('custom-row').hidden = exportPreferences.resolution !== 'custom'
  el('quality-value').textContent = `${exportPreferences.quality}%`
}
el<HTMLSelectElement>('format').onchange = () => {
  exportPreferences.format = el<HTMLSelectElement>('format').value
  syncExportPreferences()
  persist()
}
el<HTMLSelectElement>('resolution').onchange = () => {
  exportPreferences.resolution = el<HTMLSelectElement>('resolution').value
  syncExportPreferences()
  persist()
}
el<HTMLInputElement>('custom-size').onchange = () => {
  exportPreferences.customSize = Math.max(
    256,
    Math.min(4096, Math.round(Number(el<HTMLInputElement>('custom-size').value) || 2048)),
  )
  syncExportPreferences()
  persist()
}
el<HTMLInputElement>('quality').oninput = () => {
  exportPreferences.quality = Number(el<HTMLInputElement>('quality').value)
  syncExportPreferences()
  persist()
}
function exportLong() {
  return exportPreferences.resolution === 'custom'
    ? exportPreferences.customSize
    : Number(exportPreferences.resolution)
}
function download(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 15000)
}
function baseName(filename: string) {
  return filename.replace(/\.[^.]+$/, '').replace(/[\\/:*?"<>|]/g, '-')
}
async function encode(
  src: Source,
  options: Settings,
  material: SceneMaterial,
  long: number,
  format: string,
  quality: number,
  second?: Source,
) {
  const target = document.createElement('canvas')
  const [w, h] = dimensions(long, src, options)
  drawPhoto(target, src, options, material, w, h, second)
  try {
    return await new Promise<Blob>((resolve, reject) =>
      target.toBlob(
        b => (b
          ? resolve(b)
          : reject(new Error('编码失败，请降低分辨率'))),
        `image/${format}`,
        quality / 100,
      ),
    )
  }
  finally {
    target.width = 1
    target.height = 1
  }
}
function readyForExport() {
  if (
    exporting
    || pending
    || !scene
    || activeMaterial !== materialName(settings.background, settings.material)
  ) {
    status('请等待当前任务完成')
    return false
  }
  return true
}
function setExporting(value: boolean) {
  exporting = value
  const save = el<HTMLButtonElement>('save')
  const batch = el<HTMLButtonElement>('batch-open')
  save.disabled = value
  save.textContent = value ? '正在生成…' : '保存图片 ↓'
  batch.textContent = value ? '取消导出' : '批量导出'
}
function breathe() {
  return new Promise<void>(resolve => setTimeout(resolve, 0))
}
el('save').onclick = async () => {
  if (!readyForExport())
    return
  setExporting(true)
  batchCancelled = false
  status('正在生成高清图片…')
  const snapshot = { ...settings }
  const snapshotMaterial = effectiveScene()!
  const pdf = documentPdf
  const files = imageFiles
  const page = currentPage
  const otherPage = secondaryPage
  const original = source
  const filename = baseName(sourceName(page))
  const format = exportPreferences.format
  const quality = exportPreferences.quality
  const long = exportLong()
  let first: Source = original
  let second: Source | undefined
  try {
    await breathe()
    if (pdf)
      first = await loadPageContent(pdf, files, page, long)
    if (snapshot.layout !== 'single') {
      second
        = otherPage === page || countSources() === 1
          ? first
          : await loadPageContent(pdf, files, otherPage, long)
    }
    const blob = await encode(first, snapshot, snapshotMaterial, long, format, quality, second)
    if (!batchCancelled) {
      download(
        blob,
        `paper-cast-${filename}${pdf
          ? `-p${page}`
          : ''}${
          snapshot.layout !== 'single'
            ? '-composition'
            : ''
        }.${format === 'jpeg'
          ? 'jpg'
          : 'png'}`,
      )
      status('图片已生成')
    }
    else {
      status('已取消导出')
    }
  }
  catch (e) {
    status(`导出失败：${e instanceof Error
      ? e.message
      : String(e)}`)
  }
  finally {
    if (first !== original && first instanceof ImageBitmap)
      first.close()
    if (second && second !== first && second !== original && second instanceof ImageBitmap)
      second.close()
    setExporting(false)
  }
}
const batchDialog = el<HTMLDialogElement>('batch-dialog')
function updateBatchCount() {
  const start = Number(el<HTMLInputElement>('batch-start').value)
  const end = Number(el<HTMLInputElement>('batch-end').value)
  el('batch-count').textContent
    = start >= 1 && end >= start && end <= countSources()
      ? `将生成 ${end - start + 1} 张照片`
      : '请选择有效范围'
}
el('batch-open').onclick = () => {
  if (exporting) {
    batchCancelled = true
    status('正在取消…')
    return
  }
  if (!readyForExport())
    return
  const count = countSources()
  for (const id of ['batch-start', 'batch-end']) el<HTMLInputElement>(id).max = String(count)
  el<HTMLInputElement>('batch-start').value = '1'
  el<HTMLInputElement>('batch-end').value = String(count)
  updateBatchCount()
  batchDialog.showModal()
}
el('batch-close').onclick = () => batchDialog.close()
el<HTMLInputElement>('batch-start').oninput = updateBatchCount
el<HTMLInputElement>('batch-end').oninput = updateBatchCount
el<HTMLFormElement>('batch-form').onsubmit = async (event) => {
  event.preventDefault()
  if (!readyForExport())
    return
  const start = Number(el<HTMLInputElement>('batch-start').value)
  const end = Number(el<HTMLInputElement>('batch-end').value)
  if (
    !Number.isInteger(start)
    || !Number.isInteger(end)
    || start < 1
    || end < start
    || end > countSources()
  ) {
    updateBatchCount()
    return
  }
  if (end - start + 1 > 65535) {
    status('一次 ZIP 最多支持 65535 个文件，请缩小范围')
    batchDialog.close()
    return
  }
  batchDialog.close()
  setExporting(true)
  batchCancelled = false
  const snapshot: Settings = { ...settings, layout: 'single' }
  const material = effectiveScene()!
  const pdf = documentPdf
  const files = imageFiles
  const long = exportLong()
  const format = exportPreferences.format
  const quality = exportPreferences.quality
  const entries: { name: string, blob: Blob }[] = []
  let bytes = 0
  try {
    for (let index = start; index <= end; index++) {
      if (batchCancelled)
        break
      status(`批量生成 ${index - start + 1} / ${end - start + 1}`)
      await breathe()
      const src = await loadPageContent(pdf, files, index, long)
      try {
        const blob = await encode(src, snapshot, material, long, format, quality)
        bytes += blob.size
        if (bytes > 512 * 1024 * 1024)
          throw new Error('本次批量生成超过 512 MB，请缩小范围或降低分辨率')
        entries.push({
          name: `paper-cast-${String(index).padStart(3, '0')}-${baseName(sourceName(index))}.${
            format === 'jpeg'
              ? 'jpg'
              : 'png'
          }`,
          blob,
        })
      }
      finally {
        if (src instanceof ImageBitmap)
          src.close()
      }
    }
    if (batchCancelled) {
      status('已取消批量导出')
      return
    }
    status('正在打包 ZIP…')
    await breathe()
    const archive = await zipImages(entries)
    if (!batchCancelled) {
      download(archive, `paper-cast-${baseName(name)}-${start}-${end}.zip`)
      status(`已生成 ${entries.length} 张照片`)
    }
    else {
      status('已取消批量导出')
    }
  }
  catch (e) {
    status(`批量导出失败：${e instanceof Error
      ? e.message
      : String(e)}`)
  }
  finally {
    setExporting(false)
  }
}
window.addEventListener('pagehide', savePreferences)
new ResizeObserver(() => schedule()).observe(el('dropzone'))
syncExportPreferences()
sync()

function indicateOfflineReady() {
  const label = el('offline-status')
  label.textContent = '● 离线可用'
  label.title = '应用与摄影素材已保存在本设备，可以离线使用'
}

if (navigator.serviceWorker?.controller)
  indicateOfflineReady()

const updateSW = registerSW({
  immediate: true,
  onNeedRefresh() {
    el('pwa-update').hidden = false
  },
  onOfflineReady: indicateOfflineReady,
})
el('pwa-update').onclick = () => {
  if (exporting || pending) {
    status('请等待当前任务完成后再更新')
    return
  }
  // eslint-disable-next-line no-alert -- Updating reloads the in-memory document, so confirm first.
  if (confirm('更新将重新加载页面。请先保存需要的图片，确认更新？'))
    void updateSW(true)
}
