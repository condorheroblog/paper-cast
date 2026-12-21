# 纸映（paper-cast）项目规范

## 项目定位与核心功能

将本地 PDF 和图片模拟成真实自然的纸质文件手机实拍照片，实时调整拍摄参数并导出。全部素材在浏览器本地处理。

技术栈：Vite+、pnpm、原生 TypeScript 6、HTML、CSS、Canvas 2D、PDF.js、vite-plugin-pwa；使用 ESLint（@antfu/eslint-config）统一代码风格。

## 核心目录结构

- `src/`：页面交互、素材导入和图像渲染。
- `docs/`：现行产品与架构文档。
- `source/`：用户拍摄的摄影原图，保留原件。
- `public/materials/`：程序运行所需的 WebP 摄影素材。

## 文档入口

- 项目说明与使用手册：`README.md`
- 当前进度：`ROADMAP.md`
- [产品需求](docs/product/prd.md)
- [技术方案](docs/architecture/rendering-architecture.md)

## 开发约定

- 使用原生 DOM 和 Canvas 2D，按需评估 WebGL，避免提前引入框架。
- 优先以真实摄影素材与 Canvas 2D 合成模拟实际纸质摄影场景，具体素材来源见技术方案。
- 不新增自动化测试、验收代码或测试相关依赖包；产品效果和功能由用户自行验证。
- 开发使用 `pnpm dev`，构建使用 `pnpm build`；使用 `pnpm lint` 检查、`pnpm lint:fix` 格式化。
- simple-git-hooks 配合 nano-staged，提交前只格式化暂存的代码和配置文件。
- GitHub Pages 部署及 PWA scope 为 `/paper-cast/`。品牌图标和分享图位于 `public/`，PDF.js 离线资源在启动及构建时由安装包复制至忽略目录 `public/pdfjs/`。
