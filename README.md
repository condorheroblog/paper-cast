# 纸映（paper-cast）

将 PDF 和图片转换为自然的纸质文件手机实拍照片。采用 Vite+、原生 TypeScript 6、Canvas 2D 与 PDF.js，全部在浏览器本地处理。

## 功能

- 实拍材质渲染：真实摄影素材作背景，纸张带透视、光影、褶皱与纸边，预览实时更新。
- 导入：单份 PDF 自动分页并提供缩略图，或一次导入多张图片；支持点击、拖放与粘贴。
- 调整：场景、构图、纸张、光照、相机、导出六组参数，带拍摄预设、随机拍摄、撤销与重做。
- 对比：分屏拖动对比原图与实拍，或按住查看原图。
- 导出：JPG / PNG、1024–4096 长边与质量可调，按页码范围批量渲染并打包 ZIP。
- 体验：桌面与移动端自适应，键盘快捷键，本地记忆非敏感设置，跟随系统、浅色与暗黑主题。

## 使用

1. 打开应用，导入一份 PDF 或多张 JPG / PNG / WebP 图片。
2. 选择预设或随机拍摄，再按分组微调参数。
3. 点击「保存图片」，或在「批量导出」中指定范围生成 ZIP。

| 操作 | 快捷键 |
| --- | --- |
| 导入文件 | ⌘/Ctrl + O |
| 保存图片 | ⌘/Ctrl + S |
| 批量导出 | ⌘/Ctrl + E |
| 撤销 / 重做 | ⌘/Ctrl + Z、⇧ + ⌘/Ctrl + Z |
| 上一页 / 下一页 | ← / → |
| 按住看原图 | Space |
| 分屏对比 | `\` |
| 随机拍摄 | R |
| 切换预设 | 1 – 5 |
| 快捷键面板 | ? |

顶栏的「了解纸映」按钮可打开落地说明页。

## 开发

```bash
pnpm install
pnpm dev
```

开发地址为浏览器终端提示的 `/paper-cast/` 子路径。

构建：`pnpm build`；本地预览：`pnpm preview`。

代码检查：`pnpm lint`；格式化：`pnpm lint:fix`。安装依赖时自动安装项目 Git 提交前钩子。

## PWA 与部署

部署路径为 [GitHub Pages /paper-cast/](https://condorheroblog.github.io/paper-cast/)。生产构建生成 Web App Manifest 与 Service Worker，首次完整加载后支持离线使用，可通过浏览器菜单安装。应用更新需要用户确认。

摄影素材、PDF Worker、字体、CMap、WASM 与 ICC 配置文件均从本站提供并预缓存。输入文件与生成结果仍在本地处理。

## 相关文档

- [落地说明页](https://condorheroblog.github.io/paper-cast/landing.html)：面向访客的功能、使用与隐私说明（源文件 `public/landing.html`）。
- [项目进度与验证](ROADMAP.md)
- [现行文档索引](docs/README.md)
- [产品需求](docs/product/prd.md)
- [技术方案](docs/architecture/rendering-architecture.md)
