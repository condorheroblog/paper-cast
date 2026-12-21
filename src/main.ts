import type { PDFDocumentProxy, RenderTask } from 'pdfjs-dist'
import type { MaterialName, SceneMaterial } from './materials'
import type { Source } from './renderer'
import type { Settings } from './settings'
import { getDocument, GlobalWorkerOptions } from 'pdfjs-dist'
import workerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url'
import { registerSW } from 'virtual:pwa-register'
import { zipImages } from './archive'
import { createHistory } from './history'
import { icon } from './icons'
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
app.classList.add('app')
const base = import.meta.env.BASE_URL

type RangeItem = (typeof ranges)[number][1][number]
type Choice = readonly (readonly [string, string])[]

const tabs = [
  [
    'scene',
    '场景',
    'image',
    '拍摄预设、背景材质与多张纸构图',
  ],
  ['frame', '构图', 'crop', '机位角度、透视与拍摄距离'],
  ['paper', '纸张', 'paper', '纸张质感、规格与排版'],
  ['light', '光照', 'bulb', '光源方向、强度与白平衡'],
  ['camera', '相机', 'camera', '噪点、暗角与镜头畸变'],
] as const
const panelIds = ['frame', 'paper', 'light', 'camera'] as const
const colors = [
  '#a5a194',
  '#c4b39c',
  '#d7d5ce',
  '#7c8c83',
  '#a3b0b6',
  '#686965',
]
const materials: Choice = [
  ['light', '浅色木纹'],
  ['dark', '深色木纹'],
  ['neutral', '横向原木'],
  ['wall', '白色墙面'],
]
const presetLabels: Choice = [
  ['day', '浅木桌面'],
  ['dark', '深木桌面'],
  ['wall', '白色墙面'],
  ['office', '原木办公'],
  ['warm', '暖色室内'],
]
const shortcuts: readonly (readonly [string, string])[] = [
  ['导入文件', '<kbd>⌘</kbd><kbd>O</kbd>'],
  ['保存图片', '<kbd>⌘</kbd><kbd>S</kbd>'],
  ['批量导出', '<kbd>⌘</kbd><kbd>E</kbd>'],
  ['撤销', '<kbd>⌘</kbd><kbd>Z</kbd>'],
  ['重做', '<kbd>⇧</kbd><kbd>⌘</kbd><kbd>Z</kbd>'],
  ['上一页 / 下一页', '<kbd>←</kbd><kbd>→</kbd>'],
  ['按住看原图', '<kbd>Space</kbd>'],
  ['分屏对比', '<kbd>\\</kbd>'],
  ['随机拍摄', '<kbd>R</kbd>'],
  ['切换预设', '<kbd>1</kbd>–<kbd>5</kbd>'],
]

function optionButtons(choices: Choice) {
  return choices.map(([value, label]) => `<button type="button" data-value="${value}">${label}</button>`).join('')
}
function segmented(attribute: string, name: string, choices: Choice) {
  return `<div class="seg block" ${attribute}="${name}" role="group">${optionButtons(choices)}</div>`
}
function dropdown(name: string, label: string, choices: Choice) {
  return `<span class="select"><select data-setting="${name}" aria-label="${label}">${choices.map(([value, text]) => `<option value="${value}">${text}</option>`).join('')}</select>${icon('chevronDown')}</span>`
}
function parameter([key, label, min, max, unit]: RangeItem) {
  return `<div class="param"><div class="param-head"><label class="param-name" for="range-${key}">${label}</label><output id="value-${key}" for="range-${key}">${settings[key]}${unit}</output></div><div class="param-control"><input id="range-${key}" type="range" data-key="${key}" data-unit="${unit}" min="${min}" max="${max}" value="${settings[key]}"><button type="button" class="param-reset" data-reset="${key}" title="重置${label}" aria-label="重置${label}">${icon('reset')}</button></div></div>`
}

app.innerHTML = `
<header class="topbar">
  <a class="brand" href="#"><img class="brand-icon" src="${base}favicon.svg" width="32" height="32" alt=""><span class="brand-name">纸映<small>Paper Cast</small></span></a>
  <span class="privacy" id="offline-status">本地处理</span>
  <button class="btn link pwa-update" id="pwa-update" hidden>${icon('refresh')}<span>更新应用</span></button>
  <span class="topbar-spacer"></span>
  <div class="history" role="group" aria-label="历史操作">
    <button class="icon-button" id="undo" data-tip="撤销 ⌘Z" aria-label="撤销" disabled>${icon('undo')}</button>
    <button class="icon-button" id="redo" data-tip="重做 ⇧⌘Z" aria-label="重做" disabled>${icon('redo')}</button>
  </div>
  <a class="icon-button" id="about-open" href="${base}landing.html" target="_blank" rel="noopener" data-tip="了解纸映" aria-label="了解纸映">${icon('info')}</a>
  <button class="icon-button" id="shortcuts-open" data-tip="快捷键 ?" aria-label="快捷键">${icon('keyboard')}</button>
  <div class="seg theme-picker" id="theme-picker" role="group" aria-label="外观主题"><button type="button" data-theme-option="system" aria-pressed="false" title="跟随系统" aria-label="跟随系统">${icon('monitor')}<span>系统</span></button><button type="button" data-theme-option="light" aria-pressed="false" title="浅色" aria-label="浅色">${icon('sun')}<span>浅色</span></button><button type="button" data-theme-option="dark" aria-pressed="false" title="暗黑" aria-label="暗黑">${icon('moon')}<span>暗黑</span></button></div>
  <span class="topbar-divider"></span>
  <button class="btn secondary" id="batch-open">${icon('archive')}<span>批量导出</span></button>
  <button class="btn primary" id="save" data-tip="保存图片 ⌘S">${icon('download')}<span>保存图片</span></button>
  <i class="progress" id="progress" aria-hidden="true"></i>
</header>
<main class="workspace">
  <section class="stage" aria-label="拍摄预览">
    <div class="stage-bar">
      <button class="btn secondary" id="upload">${icon('upload')}<span>导入</span></button>
      <div class="seg" id="view-mode" role="group" aria-label="预览模式"><button type="button" data-view="photo" class="active" aria-pressed="true">${icon('image')}实拍</button><button type="button" data-view="split" aria-pressed="false">${icon('columns')}对比</button></div>
      <span class="stage-bar-spacer"></span>
      <button class="btn ghost" id="compare" aria-pressed="false">${icon('eye')}<span>按住看原图</span></button>
      <button class="btn secondary" id="random">${icon('dice')}<span>随机拍摄</span></button>
    </div>
    <div class="viewport" id="dropzone">
      <canvas id="preview" aria-label="拍摄效果预览"></canvas>
      <div class="compare-layer" id="compare-layer" hidden>
        <canvas id="original" aria-hidden="true"></canvas>
        <span class="tag tag-before">原图</span>
        <span class="tag tag-after">实拍</span>
        <div class="split-handle" id="split-handle" role="slider" tabindex="0" aria-label="对比分隔线" aria-valuemin="0" aria-valuemax="100" aria-valuenow="50"><span>${icon('chevronLeft')}${icon('chevronRight')}</span></div>
      </div>
    </div>
    <div class="filmstrip" id="thumbs" hidden></div>
    <div class="stage-foot">
      <div class="pager" id="pages" hidden><button class="icon-button sm" id="prev" aria-label="上一页">${icon('chevronLeft')}</button><input id="page" type="number" min="1" value="1" inputmode="numeric" aria-label="页码"><span id="total"></span><button class="icon-button sm" id="next" aria-label="下一页">${icon('chevronRight')}</button></div>
      <span class="filename" id="filename">示例文档</span>
      <span class="status" id="status" role="status">实时预览</span>
      <span class="spec" id="spec"></span>
    </div>
  </section>
  <aside class="dock">
    <nav class="rail" id="rail" role="tablist" aria-label="参数分组">${tabs.map(([id, label, glyph], index) => `<button type="button" role="tab" id="tab-${id}" data-tab="${id}" aria-controls="panel-${id}" aria-selected="${index === 0}" tabindex="${index === 0
      ? 0
      : -1}">${icon(glyph)}<span>${label}</span></button>`).join('')}<button type="button" role="tab" id="tab-export" data-tab="export" aria-controls="panel-export" aria-selected="false" tabindex="-1">${icon('export')}<span>导出</span></button></nav>
    <div class="inspector">
      <header class="inspector-head"><div><h2 id="panel-title">${tabs[0][1]}</h2><p id="panel-desc">${tabs[0][3]}</p></div><button id="reset" class="btn link">${icon('reset')}<span>恢复默认</span></button></header>
      <div class="panel-scroll" id="panel-scroll">
        <section class="tabpanel" id="panel-scene" role="tabpanel" aria-labelledby="tab-scene" data-panel="scene">
          <div class="group"><h3 class="group-title">拍摄预设</h3><div class="presets">${presetLabels.map(([name, label], index) => `<button type="button" class="preset${index === 0
            ? ' active'
            : ''}" data-preset="${name}" aria-label="预设：${label}"><canvas width="300" height="400" aria-hidden="true"></canvas><span>${label}<kbd>${index + 1}</kbd></span></button>`).join('')}<button type="button" class="preset preset-random" id="random-preset">${icon('dice')}<span>随机拍摄</span></button></div></div>
          <div class="group"><h3 class="group-title">背景</h3>
            <div class="tiles" data-setting="material" role="group" aria-label="背景材质">${materials.map(([name, label]) => `<button type="button" class="tile" data-value="${name}"><i style="background:${materialColors[name as MaterialName]}"></i>${label}</button>`).join('')}</div>
            <div class="field"><span>背景色调</span><div class="swatches">${colors.map(color => `<button type="button" class="swatch" data-color="${color}" style="background:${color}" aria-label="背景色 ${color}"></button>`).join('')}<input type="color" id="backgroundColor" aria-label="自定义背景颜色" value="${settings.backgroundColor}"></div></div>
            <div class="field"><span>自定义背景图</span><div class="inline-actions"><button type="button" id="background-upload" class="btn link">${icon('image')}<span>选择图片</span></button><button type="button" id="background-clear" class="btn link" hidden>${icon('trash')}<span>移除</span></button></div></div>
            <input type="file" id="background-file" accept="image/jpeg,image/png,image/webp" hidden>
            <span id="background-name" class="path-label" hidden></span>
          </div>
          <div class="group"><h3 class="group-title">多张纸构图</h3>
            <div class="field"><span>构图方式</span>${segmented('data-setting', 'layout', [
              ['single', '单张'],
              ['pair', '并排'],
              ['stack', '叠放'],
            ])}</div>
            <label class="field" id="second-row" hidden><span>第二张纸</span><span class="select"><select id="second-page" aria-label="第二张纸"></select>${icon('chevronDown')}</span></label>
            <p class="helper" id="layout-hint" hidden>导入多张图片或多页 PDF 后，可选择不同内容。</p>
          </div>
        </section>
        ${ranges.map(([group, items], index) => `<section class="tabpanel" id="panel-${panelIds[index]}" role="tabpanel" aria-labelledby="tab-${panelIds[index]}" data-panel="${panelIds[index]}" hidden><div class="group"><h3 class="group-title">${group === '纸张'
          ? '纸张质感'
          : group === '构图'
            ? '机位与透视'
            : group === '光照'
              ? '光源与色温'
              : '镜头成像'}</h3>${items.map(parameter).join('')}</div>${group === '纸张'
          ? `<div class="group"><h3 class="group-title">纸张规格</h3>
            <label class="field"><span>规格</span>${dropdown('paperSize', '纸张规格', [
              ['original', '原始比例'],
              ['a4', 'A4'],
              ['a5', 'A5'],
            ])}</label>
            <div class="field"><span>方向</span>${segmented('data-setting', 'orientation', [
              ['auto', '自动'],
              ['portrait', '纵向'],
              ['landscape', '横向'],
            ])}</div>
            <div class="field"><span>内容排版</span>${segmented('data-setting', 'paperFit', [
              ['contain', '完整'],
              ['cover', '铺满'],
            ])}</div>
            <label class="field"><span>纸张颜色</span><input type="color" id="paperColor" value="${settings.paperColor}"></label>
            <div class="field"><span>显示纸张边缘</span><input id="edge" class="switch" type="checkbox" role="switch" data-setting="edge" checked></div>
          </div>`
          : ''}</section>`).join('')}
        <section class="tabpanel" id="panel-export" role="tabpanel" aria-labelledby="tab-export" data-panel="export" hidden>
          <div class="group"><h3 class="group-title">输出</h3>
            <div class="field"><span>格式</span>${segmented('data-export', 'format', [
              ['jpeg', 'JPG'],
              ['png', 'PNG'],
            ])}</div>
            <div class="field"><span>长边像素</span>${segmented('data-export', 'resolution', [
              ['1024', '1024'],
              ['2048', '2048'],
              ['4096', '4096'],
              ['custom', '自定义'],
            ])}</div>
            <label class="field" id="custom-row" hidden><span>自定义长边</span><input type="number" id="custom-size" min="256" max="4096" value="2048"></label>
            <div class="param" id="quality-row"><div class="param-head"><label class="param-name" for="quality">JPG 质量</label><output id="quality-value" for="quality">92%</output></div><div class="param-control"><input id="quality" type="range" min="40" max="100" value="92"></div></div>
          </div>
          <div class="group"><h3 class="group-title">本次导出</h3>
            <div class="summary"><strong id="summary-size"></strong><span id="summary-format"></span></div>
            <div class="stack"><button type="button" class="btn primary" id="export-save">${icon('download')}<span>保存图片</span></button><button type="button" class="btn secondary" id="export-batch">${icon('archive')}<span>批量导出 ZIP</span></button></div>
            <p class="helper">批量导出按页码范围逐张渲染并打包为 ZIP；多张纸构图仅用于单张照片。</p>
          </div>
        </section>
      </div>
    </div>
  </aside>
</main>
<nav class="mobile-bar" aria-label="操作">
  <button class="bar-button" id="upload-mobile">${icon('upload')}<span>导入</span></button>
  <button class="bar-button" id="random-mobile">${icon('dice')}<span>随机</span></button>
  <button class="bar-button" id="batch-open-mobile">${icon('archive')}<span>批量</span></button>
  <button class="btn primary" id="save-mobile">${icon('download')}<span>保存图片</span></button>
</nav>
<input id="file" type="file" accept=".pdf,image/jpeg,image/png,image/webp" multiple hidden>
<div class="drop-overlay" id="drop-overlay" hidden>${icon('upload')}<strong>松开即可导入</strong><span>单份 PDF 或多张 JPG / PNG / WebP 图片</span></div>
<div class="toasts" id="toasts" aria-live="polite"></div>
<dialog id="batch-dialog" class="dialog" aria-labelledby="batch-title"><form method="dialog" id="batch-form">
  <header class="dialog-head"><h2 id="batch-title">批量导出</h2><p class="helper">使用当前拍摄参数，每页或每张图片独立渲染，打包为 ZIP。多张纸构图仅用于单张照片导出。</p></header>
  <div class="dialog-body">
    <div class="range-row"><label class="field"><span>起始页 / 图片</span><input type="number" id="batch-start" min="1" value="1" required></label><span class="range-dash">–</span><label class="field"><span>结束页 / 图片</span><input type="number" id="batch-end" min="1" value="1" required></label></div>
    <div class="chips"><button type="button" class="chip" data-range="all">全部</button><button type="button" class="chip" data-range="current">当前页</button></div>
    <p id="batch-count" class="helper"></p>
  </div>
  <div class="dialog-actions"><button type="button" class="btn secondary" id="batch-close">取消</button><button type="submit" class="btn primary">${icon('archive')}<span>生成 ZIP</span></button></div>
</form></dialog>
<dialog id="shortcuts-dialog" class="dialog" aria-labelledby="shortcuts-title">
  <header class="dialog-head"><h2 id="shortcuts-title">键盘快捷键</h2><p class="helper">macOS 使用 ⌘，Windows 与 Linux 使用 Ctrl。</p></header>
  <div class="dialog-body"><dl class="shortcuts">${shortcuts.map(([label, keys]) => `<div><dt>${label}</dt><dd>${keys}</dd></div>`).join('')}</dl></div>
  <div class="dialog-actions"><button type="button" class="btn primary" id="shortcuts-close">知道了</button></div>
</dialog>`

const el = <T extends HTMLElement>(id: string) => document.getElementById(id) as T
installThemePicker(el('theme-picker'))
const preview = el<HTMLCanvasElement>('preview')
const defaultSource = example()
const presetSource = example()
const fileInput = el<HTMLInputElement>('file')
const history = createHistory<Settings>()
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
let peek = false
let spacePeek = false
let split = 50
let frame = 0
let exporting = false
let pending = false
let scene: SceneMaterial | undefined
let activeMaterial: MaterialName | undefined
let materialTicket = 0
let loadingMaterial: MaterialName | undefined

function status(message: string) {
  el('status').textContent = message
}
function toast(message: string, tone: 'success' | 'error') {
  const node = document.createElement('div')
  node.className = `toast ${tone}`
  node.setAttribute('role', tone === 'error'
    ? 'alert'
    : 'status')
  const glyph = document.createElement('span')
  glyph.innerHTML = icon(tone === 'error'
    ? 'alert'
    : 'check')
  node.append(glyph, message)
  el('toasts').append(node)
  window.setTimeout(() => {
    node.classList.add('out')
    node.addEventListener('animationend', () => node.remove(), { once: true })
  }, 3200)
}
function report(message: string, tone: 'success' | 'error') {
  status(message)
  toast(message, tone)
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
      report(error instanceof Error
        ? error.message
        : '摄影素材加载失败', 'error')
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
      report(`第二张纸加载失败：${e instanceof Error
        ? e.message
        : String(e)}`, 'error')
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

function drawOriginal(w: number, h: number) {
  const target = el<HTMLCanvasElement>('original')
  target.width = w
  target.height = h
  const ctx = target.getContext('2d')!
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
function render() {
  const host = el('dropzone')
  const [w, h] = dimensions(
    Math.min(1200, Math.round(Math.max(620, Math.min(host.clientWidth, host.clientHeight) * 1.6))),
  )
  if (scene && activeMaterial === materialName(settings.background, settings.material)) {
    const secondary = getSecondary()
    if (settings.layout === 'single' || secondary)
      drawPhoto(preview, source, settings, effectiveScene()!, w, h, secondary)
  }
  const layer = el('compare-layer')
  const show = compare || peek
  layer.hidden = !show
  if (!show)
    return
  drawOriginal(w, h)
  layer.classList.toggle('peek', peek)
  host.style.setProperty('--bx', `${preview.offsetLeft}px`)
  host.style.setProperty('--by', `${preview.offsetTop}px`)
  host.style.setProperty('--bw', `${preview.offsetWidth}px`)
  host.style.setProperty('--bh', `${preview.offsetHeight}px`)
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

function paintRange(input: HTMLInputElement, value: number) {
  const key = input.dataset.key as keyof Settings
  const min = Number(input.min)
  const max = Number(input.max)
  input.value = String(value)
  input.style.setProperty('--p', `${((value - min) / (max - min)) * 100}%`)
  el(`value-${key}`).textContent = value + (input.dataset.unit ?? '')
  input.closest('.param')!.classList.toggle('modified', value !== defaults[key])
}
function sync() {
  for (const input of document.querySelectorAll<HTMLInputElement>('input[data-key]'))
    paintRange(input, settings[input.dataset.key as keyof Settings] as number)
  for (const control of document.querySelectorAll<HTMLElement>('[data-setting]')) {
    const value = settings[control.dataset.setting as keyof Settings]
    if (control instanceof HTMLSelectElement) {
      control.value = String(value)
    }
    else if (control instanceof HTMLInputElement) {
      control.checked = Boolean(value)
    }
    else {
      for (const option of control.querySelectorAll<HTMLElement>('[data-value]')) {
        const active = option.dataset.value === value
        option.classList.toggle('active', active)
        option.setAttribute('aria-pressed', String(active))
      }
    }
  }
  el<HTMLInputElement>('backgroundColor').value = settings.backgroundColor
  el<HTMLInputElement>('paperColor').value = settings.paperColor
  for (const swatch of document.querySelectorAll<HTMLButtonElement>('.swatch'))
    swatch.classList.toggle('selected', swatch.dataset.color === settings.backgroundColor)
  updateComposition()
  syncExportPreferences()
  syncPreset()
  schedule()
}

let saveTimer = 0
function persist() {
  clearTimeout(saveTimer)
  saveTimer = window.setTimeout(savePreferences, 180)
}
function syncHistory() {
  el<HTMLButtonElement>('undo').disabled = !history.canUndo
  el<HTMLButtonElement>('redo').disabled = !history.canRedo
}
function commit() {
  history.push({ ...settings })
  syncHistory()
  persist()
}
function travel(direction: 'undo' | 'redo') {
  const snapshot = history[direction]()
  if (!snapshot)
    return
  Object.assign(settings, snapshot)
  sync()
  syncHistory()
  persist()
  status(direction === 'undo'
    ? '已撤销上一步'
    : '已重做')
}
function changed() {
  persist()
  syncPreset()
  schedule()
}

document.addEventListener('input', (event) => {
  const input = event.target
  if (!(input instanceof HTMLInputElement))
    return
  if (input.dataset.key) {
    const key = input.dataset.key as keyof Settings
    const value = Number(input.value)
    Object.assign(settings, { [key]: value })
    paintRange(input, value)
    changed()
  }
  else if (input.id === 'quality') {
    exportPreferences.quality = Number(input.value)
    syncExportPreferences()
    persist()
  }
  else if (input.id === 'backgroundColor' || input.id === 'paperColor') {
    Object.assign(settings, { [input.id]: input.value })
    changed()
  }
  else if (input.id === 'batch-start' || input.id === 'batch-end') {
    updateBatchCount()
  }
})
document.addEventListener('change', (event) => {
  const target = event.target
  if (!(target instanceof HTMLElement))
    return
  if (target instanceof HTMLInputElement && target.dataset.key) {
    commit()
  }
  else if (target instanceof HTMLSelectElement && target.dataset.setting) {
    Object.assign(settings, { [target.dataset.setting]: target.value })
    changed()
    sync()
    commit()
  }
  else if (target instanceof HTMLInputElement && target.dataset.setting) {
    Object.assign(settings, { [target.dataset.setting]: target.checked })
    changed()
    sync()
    commit()
  }
  else if (target.id === 'backgroundColor' || target.id === 'paperColor') {
    sync()
    commit()
  }
  else if (target.id === 'custom-size') {
    exportPreferences.customSize = Math.max(
      256,
      Math.min(4096, Math.round(Number((target as HTMLInputElement).value) || 2048)),
    )
    syncExportPreferences()
    persist()
  }
  else if (target.id === 'second-page') {
    secondaryPage = Number((target as HTMLSelectElement).value) || 1
    releaseSecondary()
    changed()
    schedule()
  }
  else if (target.id === 'page') {
    void goPage(Number((target as HTMLInputElement).value) || 1)
  }
})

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
function applyPreset(name: string) {
  const { paperSize, orientation, paperFit, layout } = settings
  Object.assign(settings, defaults, presets[name], {
    paperSize,
    orientation,
    paperFit,
    layout,
  })
  changed()
  sync()
  commit()
}
/** A preset card is highlighted only while the current parameters match it exactly. */
function syncPreset() {
  const { paperSize, orientation, paperFit, layout } = settings
  const current = JSON.stringify(settings)
  for (const card of document.querySelectorAll<HTMLButtonElement>('[data-preset]')) {
    const preset = {
      ...defaults,
      ...presets[card.dataset.preset!],
      paperSize,
      orientation,
      paperFit,
      layout,
    }
    card.classList.toggle('active', JSON.stringify(preset) === current)
  }
}
function resetParam(key: keyof Settings) {
  Object.assign(settings, { [key]: defaults[key] })
  changed()
  sync()
  commit()
}
function randomize() {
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
  commit()
}
function setPeek(value: boolean) {
  if (peek === value)
    return
  peek = value
  el('compare').setAttribute('aria-pressed', String(value))
  schedule()
}
function setCompare(value: boolean) {
  compare = value
  for (const button of document.querySelectorAll<HTMLButtonElement>('[data-view]')) {
    const active = (button.dataset.view === 'split') === value
    button.classList.toggle('active', active)
    button.setAttribute('aria-pressed', String(active))
  }
  schedule()
}
function setSplit(value: number) {
  split = Math.min(100, Math.max(0, Math.round(value)))
  el('compare-layer').style.setProperty('--split', `${split}%`)
  el('split-handle').setAttribute('aria-valuenow', String(split))
}
function activateTab(id: string, focus = false) {
  for (const button of document.querySelectorAll<HTMLButtonElement>('[data-tab]')) {
    const active = button.dataset.tab === id
    button.setAttribute('aria-selected', String(active))
    button.tabIndex = active
      ? 0
      : -1
    if (active && focus)
      button.focus()
  }
  for (const panel of document.querySelectorAll<HTMLElement>('[data-panel]'))
    panel.hidden = panel.dataset.panel !== id
  const tab = tabs.find(([tabId]) => tabId === id)
  el('panel-title').textContent = tab ? tab[1] : '导出'
  el('panel-desc').textContent = tab ? tab[3] : '格式、分辨率与批量打包'
  el('panel-scroll').scrollTop = 0
}

document.addEventListener('click', (event) => {
  const button = (event.target as HTMLElement).closest<HTMLButtonElement>('button')
  if (!button)
    return
  const group = button.closest<HTMLElement>('[data-setting], [data-export]')
  if (button.dataset.preset) {
    applyPreset(button.dataset.preset)
  }
  else if (button.dataset.reset) {
    resetParam(button.dataset.reset as keyof Settings)
  }
  else if (button.dataset.color) {
    Object.assign(settings, { backgroundColor: button.dataset.color })
    changed()
    sync()
    commit()
  }
  else if (button.dataset.tab) {
    activateTab(button.dataset.tab)
  }
  else if (button.dataset.view) {
    setCompare(button.dataset.view === 'split')
  }
  else if (button.dataset.range) {
    const count = countSources()
    el<HTMLInputElement>('batch-start').value = button.dataset.range === 'all'
      ? '1'
      : String(currentPage)
    el<HTMLInputElement>('batch-end').value = button.dataset.range === 'all'
      ? String(count)
      : String(currentPage)
    updateBatchCount()
  }
  else if (group?.dataset.setting && button.dataset.value) {
    if (group.dataset.setting === 'material') {
      const material = button.dataset.value as MaterialName
      Object.assign(settings, {
        material,
        background: material === 'wall'
          ? 'wall'
          : 'desk',
        backgroundColor: materialColors[material],
      })
    }
    else {
      Object.assign(settings, { [group.dataset.setting]: button.dataset.value })
    }
    changed()
    sync()
    commit()
  }
  else if (group?.dataset.export && button.dataset.value) {
    Object.assign(exportPreferences, { [group.dataset.export]: button.dataset.value })
    syncExportPreferences()
    persist()
  }
})
document.addEventListener('dblclick', (event) => {
  const input = event.target
  if (input instanceof HTMLInputElement && input.dataset.key)
    resetParam(input.dataset.key as keyof Settings)
})

el('reset').onclick = () => {
  if (exporting)
    return
  clearCustomBackground()
  clearPreferences()
  changed()
  sync()
  commit()
}
for (const id of ['random', 'random-preset', 'random-mobile'])
  el(id).onclick = randomize
el('undo').onclick = () => travel('undo')
el('redo').onclick = () => travel('redo')
el('shortcuts-open').onclick = () => el<HTMLDialogElement>('shortcuts-dialog').showModal()
el('shortcuts-close').onclick = () => el<HTMLDialogElement>('shortcuts-dialog').close()

const hold = el('compare')
hold.addEventListener('pointerdown', (event) => {
  if (event.button === 0)
    setPeek(true)
})
for (const type of ['pointerup', 'pointerleave', 'pointercancel'] as const) {
  hold.addEventListener(type, () => setPeek(false))
}
hold.addEventListener('click', (event) => {
  // Keyboard activation has no pointer events, so it toggles until focus leaves.
  if (event.detail === 0)
    setPeek(!peek)
})
hold.addEventListener('blur', () => setPeek(false))

const handle = el('split-handle')
let dragging = false
handle.addEventListener('pointerdown', (event) => {
  dragging = true
  handle.setPointerCapture(event.pointerId)
})
handle.addEventListener('pointermove', (event) => {
  if (!dragging)
    return
  const box = el('compare-layer').getBoundingClientRect()
  if (box.width)
    setSplit(((event.clientX - box.left) / box.width) * 100)
})
for (const type of ['pointerup', 'pointercancel'] as const) {
  handle.addEventListener(type, () => {
    dragging = false
  })
}
handle.addEventListener('keydown', (event) => {
  const step = event.key === 'ArrowLeft'
    ? -5
    : event.key === 'ArrowRight'
      ? 5
      : event.key === 'Home'
        ? -100
        : event.key === 'End'
          ? 100
          : 0
  if (!step)
    return
  event.preventDefault()
  setSplit(split + step)
})

el('rail')
  .addEventListener('keydown', (event) => {
    const order = [
      ...document.querySelectorAll<HTMLButtonElement>('[data-tab]'),
    ]
    const index = order.findIndex(button => button.dataset.tab === document.activeElement?.getAttribute('data-tab'))
    const step = event.key === 'ArrowDown' || event.key === 'ArrowRight'
      ? 1
      : event.key === 'ArrowUp' || event.key === 'ArrowLeft'
        ? -1
        : 0
    if (index < 0 || !step)
      return
    event.preventDefault()
    const next = order[(index + step + order.length) % order.length]
    activateTab(next.dataset.tab!, true)
  })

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
      report(`背景导入失败：${e instanceof Error
        ? e.message
        : String(e)}`, 'error')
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
    for (const button of document.querySelectorAll<HTMLButtonElement>('.thumb')) {
      const selected = Number(button.dataset.page) === currentPage
      button.classList.toggle('selected', selected)
      if (selected)
        button.scrollIntoView({ block: 'nearest', inline: 'nearest' })
    }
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
      report(`页面加载失败：${e instanceof Error
        ? e.message
        : String(e)}`, 'error')
    }
  }
  finally {
    if (ticket === request) {
      pending = false
      renderTask = undefined
    }
  }
}
function createThumb(index: number, label: string) {
  const button = document.createElement('button')
  button.className = 'thumb'
  button.dataset.page = String(index)
  button.title = label
  button.setAttribute('aria-label', label)
  button.onclick = () => void goPage(index)
  const badge = document.createElement('span')
  badge.textContent = String(index)
  button.append(badge)
  return button
}
async function thumbnails(pdf: PDFDocumentProxy) {
  const holder = el('thumbs')
  holder.replaceChildren()
  holder.hidden = false
  const ticket = ++thumbnailRequest
  for (let i = 1; i <= pdf.numPages; i++) {
    if (ticket !== thumbnailRequest)
      return
    holder.append(createThumb(i, `第 ${i} 页`))
    if (i > 16)
      continue
    try {
      const result = await pdfCanvas(pdf, i, 100)
      await result.task.promise
      if (ticket !== thumbnailRequest)
        return
      holder.children[i - 1].prepend(result.canvas)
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
  imageFiles.forEach((file, i) => holder.append(createThumb(i + 1, file.name)))
}
async function load(files: File[]) {
  if (!files.length || exporting) {
    if (exporting)
      status('请等待图片导出完成')
    return
  }
  if (files.some(isPdf) && !(files.length === 1 && isPdf(files[0]))) {
    report('请选择单份 PDF，或一次导入多张图片', 'error')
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
    report('导入完成', 'success')
  }
  catch (e) {
    if (nextPdf)
      void nextPdf.loadingTask.destroy()
    if (ticket === request) {
      report(`导入失败：${e instanceof Error
        ? e.message
        : String(e)}`, 'error')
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
for (const id of ['upload', 'upload-mobile'])
  el(id).onclick = () => fileInput.click()
fileInput.onchange = () => void load(Array.from(fileInput.files ?? []))
const overlay = el('drop-overlay')
let dragDepth = 0
function carriesFiles(event: DragEvent) {
  return Array.from(event.dataTransfer?.types ?? []).includes('Files')
}
window.addEventListener('dragenter', (event) => {
  if (!carriesFiles(event))
    return
  event.preventDefault()
  dragDepth++
  overlay.hidden = false
})
window.addEventListener('dragover', (event) => {
  if (carriesFiles(event))
    event.preventDefault()
})
window.addEventListener('dragleave', (event) => {
  if (!carriesFiles(event))
    return
  dragDepth = Math.max(0, dragDepth - 1)
  if (!dragDepth)
    overlay.hidden = true
})
window.addEventListener('drop', (event) => {
  if (!carriesFiles(event))
    return
  event.preventDefault()
  dragDepth = 0
  overlay.hidden = true
  void load(Array.from(event.dataTransfer?.files ?? []))
})
document.addEventListener('paste', (event) => {
  const files = Array.from(event.clipboardData?.files ?? []).filter(f => isImage(f) || isPdf(f))
  if (files.length) {
    event.preventDefault()
    void load(files)
  }
})
el('prev').onclick = () => void goPage(currentPage - 1)
el('next').onclick = () => void goPage(currentPage + 1)

function exportLong() {
  return exportPreferences.resolution === 'custom'
    ? exportPreferences.customSize
    : Number(exportPreferences.resolution)
}
function syncExportPreferences() {
  for (const control of document.querySelectorAll<HTMLElement>('[data-export]')) {
    const value = String(exportPreferences[control.dataset.export as keyof typeof exportPreferences])
    for (const option of control.querySelectorAll<HTMLElement>('[data-value]')) {
      const active = option.dataset.value === value
      option.classList.toggle('active', active)
      option.setAttribute('aria-pressed', String(active))
    }
  }
  el<HTMLInputElement>('custom-size').value = String(exportPreferences.customSize)
  el('quality-row').hidden = exportPreferences.format === 'png'
  const quality = el<HTMLInputElement>('quality')
  quality.value = String(exportPreferences.quality)
  quality.style.setProperty('--p', `${((exportPreferences.quality - 40) / 60) * 100}%`)
  el('quality-value').textContent = `${exportPreferences.quality}%`
  const long = exportLong()
  const [w, h] = dimensions(long)
  const format = exportPreferences.format === 'jpeg'
    ? 'JPG'
    : 'PNG'
  const detail = exportPreferences.format === 'jpeg'
    ? ` · 质量 ${exportPreferences.quality}%`
    : ' · 无损'
  el('spec').textContent = `${w} × ${h} · ${format}`
  el('summary-size').textContent = `${w} × ${h} 像素`
  el('summary-format').textContent = `${format} 格式${detail} · 长边 ${long} px`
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
function setLabel(id: string, text: string) {
  el(id).querySelector('span')!.textContent = text
}
function setProgress(value: number) {
  const bar = el('progress')
  bar.style.setProperty('--progress', String(value))
  bar.style.setProperty('--progress-opacity', value > 0 && value < 1
    ? '1'
    : '0')
}
function setExporting(value: boolean) {
  exporting = value
  for (const id of ['save', 'save-mobile', 'export-save']) {
    el<HTMLButtonElement>(id).disabled = value
    setLabel(id, value ? '正在生成…' : '保存图片')
  }
  for (const [id, idle, busy] of [
    ['batch-open', '批量导出', '取消导出'],
    ['batch-open-mobile', '批量', '取消'],
    ['export-batch', '批量导出 ZIP', '取消导出'],
  ] as const) {
    setLabel(id, value ? busy : idle)
  }
  if (!value)
    setProgress(0)
}
function breathe() {
  return new Promise<void>(resolve => setTimeout(resolve, 0))
}
async function savePhoto() {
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
      report('图片已生成', 'success')
    }
    else {
      status('已取消导出')
    }
  }
  catch (e) {
    report(`导出失败：${e instanceof Error
      ? e.message
      : String(e)}`, 'error')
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
      ? `将生成 ${end - start + 1} 张照片，格式与分辨率沿用导出设置。`
      : `请选择 1 – ${countSources()} 之间的有效范围`
}
function openBatch() {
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
for (const id of ['batch-open', 'batch-open-mobile', 'export-batch'])
  el(id).onclick = openBatch
for (const id of ['save', 'save-mobile', 'export-save'])
  el(id).onclick = () => void savePhoto()
el('batch-close').onclick = () => batchDialog.close()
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
    report('一次 ZIP 最多支持 65535 个文件，请缩小范围', 'error')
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
  const total = end - start + 1
  const entries: { name: string, blob: Blob }[] = []
  let bytes = 0
  try {
    for (let index = start; index <= end; index++) {
      if (batchCancelled)
        break
      status(`批量生成 ${index - start + 1} / ${total}`)
      setProgress((index - start) / total)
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
    setProgress(0.98)
    await breathe()
    const archive = await zipImages(entries)
    if (!batchCancelled) {
      download(archive, `paper-cast-${baseName(name)}-${start}-${end}.zip`)
      report(`已生成 ${entries.length} 张照片`, 'success')
    }
    else {
      status('已取消批量导出')
    }
  }
  catch (e) {
    report(`批量导出失败：${e instanceof Error
      ? e.message
      : String(e)}`, 'error')
  }
  finally {
    setExporting(false)
  }
}
for (const dialog of document.querySelectorAll<HTMLDialogElement>('dialog')) {
  dialog.addEventListener('click', (event) => {
    if (event.target === dialog)
      dialog.close()
  })
}

document.addEventListener('keydown', (event) => {
  if (event.altKey)
    return
  const target = event.target as HTMLElement
  const typing = target instanceof HTMLInputElement && !['range', 'checkbox'].includes(target.type)
  const key = event.key.toLowerCase()
  if (event.metaKey || event.ctrlKey) {
    if (key === 'o') {
      event.preventDefault()
      fileInput.click()
    }
    else if (key === 's') {
      event.preventDefault()
      void savePhoto()
    }
    else if (key === 'e') {
      event.preventDefault()
      openBatch()
    }
    else if (key === 'z' && !typing) {
      event.preventDefault()
      travel(event.shiftKey ? 'redo' : 'undo')
    }
    else if (key === 'y' && !typing) {
      event.preventDefault()
      travel('redo')
    }
    return
  }
  if (typing || event.repeat || document.querySelector('dialog[open]'))
    return
  const onControl = target.closest('button, select, input, [role="slider"], [role="tab"]')
  if (event.code === 'Space') {
    if (onControl)
      return
    event.preventDefault()
    spacePeek = true
    setPeek(true)
  }
  else if (key === 'arrowleft' || key === 'arrowright') {
    if (onControl)
      return
    event.preventDefault()
    void goPage(currentPage + (key === 'arrowleft'
      ? -1
      : 1))
  }
  else if (key === 'r') {
    randomize()
  }
  else if (key === '\\') {
    setCompare(!compare)
  }
  else if (key === '?') {
    el<HTMLDialogElement>('shortcuts-dialog').showModal()
  }
  else if (key >= '1' && key <= '5') {
    applyPreset(presetLabels[Number(key) - 1][0])
  }
})
document.addEventListener('keyup', (event) => {
  if (event.code === 'Space' && spacePeek) {
    spacePeek = false
    setPeek(false)
  }
})

async function paintPresets() {
  for (const card of document.querySelectorAll<HTMLButtonElement>('[data-preset]')) {
    const options: Settings = {
      ...defaults,
      ...presets[card.dataset.preset!],
      paperSize: 'original',
      orientation: 'auto',
      paperFit: 'contain',
      layout: 'single',
    }
    try {
      const material = await loadMaterial(materialName(options.background, options.material))
      const [w, h] = dimensions(300, presetSource, options)
      drawPhoto(card.querySelector('canvas')!, presetSource, options, material, w, h)
    }
    catch {
      /* The card keeps its placeholder color when a material fails to load. */
    }
    await breathe()
  }
}

window.addEventListener('pagehide', savePreferences)
new ResizeObserver(() => schedule()).observe(el('dropzone'))
setSplit(split)
history.reset({ ...settings })
sync()
window.setTimeout(() => void paintPresets(), 600)

function indicateOfflineReady() {
  const label = el('offline-status')
  label.textContent = '离线可用'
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
