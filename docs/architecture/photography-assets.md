# 纸映真实摄影素材清单

用户提供的摄影原图全部保留在本地 `source/` 下。程序仅使用 `public/materials/` 中的 WebP 派生素材，素材不包含原始文件 EXIF 元数据。

## 背景照片

| 原图 | WebP 派生文件 | 用途 |
| --- | --- | --- |
| IMG_9162.jpeg | desk-light.webp | 浅色木纹桌面 |
| IMG_9164.jpeg | desk-dark.webp | 深色木纹桌面 |
| IMG_9171.jpeg | desk-neutral.webp | 横向原木桌面 |
| IMG_9163.jpeg | wall-white.webp | 白色墙面 |

所有背景保持原始纵横比例，长边 2400 px。渲染时按目标画幅居中裁切。

## 纸面材质

| 原图 | WebP 派生前缀 | 用途 |
| --- | --- | --- |
| IMG_9165.jpeg | paper-dark | 深木纹桌面纸面 |
| IMG_9166.jpeg | paper-light | 浅木纹桌面纸面 |
| IMG_9172.jpeg | paper-neutral | 横向木纹和白墙场景纸面 |

对上述三张空白纸照片，按纸面内侧区域裁切，避免背景和阴影边界。转换为灰度后，用大尺度模糊去除原有大范围光照差异，保留真实褶皱，生成 `*-folds.webp`（1400 × 1980 px）；用小尺度模糊差分提取纸纤维细节，生成 `*-fiber.webp`（最长边 1400 px）。两层均通过乘色合成，可按独立参数调整强度。

IMG_9168.jpeg、IMG_9174.jpeg 存在透印，IMG_9173.jpeg 存在大块拍摄阴影。本轮不将这三张用于成片；原图完整保留。

10 张原图约 48 MiB，10 张派生 WebP 约 3.6 MiB。单个场景只加载对应的背景与两张纸面图层。
