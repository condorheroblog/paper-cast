# 纸映（paper-cast）

将 PDF 和图片转换为自然的纸质文件手机实拍照片。采用 Vite+、原生 TypeScript 6、Canvas 2D 与 PDF.js，在浏览器本地处理。

## 功能

- 实拍材质渲染、PDF 分页与多图片导入、纸张规格和实时拍摄参数。
- 自定义背景、双纸并排/叠放、镜头畸变、JPG/PNG 及批量 ZIP 导出。
- 本地记忆非敏感设置，界面支持跟随系统、浅色及暗黑主题。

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
