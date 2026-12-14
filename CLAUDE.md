# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## 项目概述

RyuChan — 基于 Astro 5.0+ 的静态博客模板，单仓部署（内容、配置、代码都在本仓库），可部署到 Cloudflare Pages / Worker 或 Vercel。支持在线发布文章和可视化配置管理，通过 GitHub App 认证直接提交变更到本仓库。

## 常用命令

```sh
pnpm dev                  # 开发服务器 (astro dev)
pnpm build                # 完整构建 (类型检查 → astro build → pagefind 索引 → 复制到 public)
pnpm run search:index     # 首次运行或更新内容后生成搜索索引 (完整 build + 复制 pagefind)
pnpm run preview          # 本地预览构建产物 (build + wrangler dev)
pnpm run check            # Astro 类型检查
pnpm run deploy           # 构建并部署到 Cloudflare (wrangler deploy)
pnpm run cf-typegen       # 生成 Cloudflare Workers 类型
pnpm run prefetch:music   # 预取音乐时长数据
pnpm run search:clean     # 清理搜索索引
```

## 技术栈

- **框架**: Astro 5.9+ (SSG / `output: "static"`)
- **部署**: Cloudflare Workers / Pages 或 Vercel（纯静态输出，平台连接 Git 仓库自动部署，无 Actions 工作流）
- **样式**: Tailwind CSS 3 + daisyUI 4 + SCSS
- **交互**: React 19 (客户端组件，标记 `'use client'`)，zustand 状态管理
- **内容**: Markdown/MDX (remark + rehype 插件链)，Pagefind 全文搜索
- **认证**: GitHub App (JWT + Installation Token)，AES-256 加密 PEM 密钥存储在 sessionStorage
- **包管理**: pnpm
- **Lint**: ESLint (`@antfu/eslint-config`)

## 架构

### 路由结构

```
/                      首页，文章列表分页 ([...page].astro)
/blog/[slug]           文章详情
/blog/archives         归档页
/blog/tags / /categories / /search   标签/分类/搜索页
/write                 在线写作 (React SPA: WritePage.tsx)
/write?slug=xxx        编辑已有文章
/config                可视化配置管理 (React SPA: ConfigPage.tsx)
/about / /about-edit   关于页 / 在线编辑
/project / /projects-edit   项目页 / 在线编辑
/navigation            网站导航
/anime                 追番 (TMDB + Bilibili API)
/album                 相册
/photo-wall            照片墙
/friend                友链
/music                 音乐页 (Meting 播放器)
```

### 配置系统

整个网站的配置来源于根目录 `ryuchan.config.yaml`，通过 `src/config.ts` 在构建时读取并导出为常量。自定义 Astro 集成 (`src/integration/updateConfig.ts`) 监听配置文件和翻译文件的变更以触发热更新。

`src/consts.ts` 处理 GitHub 仓库配置（从 `import.meta.env` 或 YAML 配置合并），在线编辑的写入目标就是本仓库。

### 在线编辑机制

`/write` 和 `/config` 页面通过 GitHub Content API 直接读写仓库文件：

1. 用户导入 GitHub App 的 `.pem` 私钥文件
2. `src/lib/github-client.ts` 使用 `jsrsasign` 签发 JWT，换取 Installation Token
3. Token 缓存在 sessionStorage，PEM 经 AES-256 加密后缓存
4. `src/lib/auth.ts` 封装认证流程，`src/features/editor/hooks/use-auth.ts` (zustand) 管理客户端认证状态
5. 文件读写通过 GitHub Contents API (`putFile` / `readTextFileFromRepo`)，相册等批量操作用 Git Trees API；写入路径都是仓内路径（文章 `src/content/blog/`、配图 `public/images/`、数据 `src/data/*`、配置 `ryuchan.config.yaml`）

### 目录约定

| 目录 | 用途 |
|------|------|
| `src/content/blog/` | 博客文章 (.md/.mdx)，由 Astro Content Collections 管理 |
| `src/pages/` | Astro 页面路由 |
| `src/components/` | 展示组件。`mdx/` = MDX 专用组件，`widgets/` = 通用 UI 组件，`templates/` = 卡片模板 |
| `src/features/editor/` | 在线编辑器（React）：写作/配置/友链/导航/项目/关于编辑 + `album/` 相册管理，自带 hooks/services/stores |
| `src/features/music/` | 全局播放器逻辑（global-audio.js，单例） |
| `src/layouts/` | 页面布局 (BaseLayout.astro) |
| `src/lib/` | 工具库：GitHub API 客户端、认证、frontmatter 解析、相册服务等 |
| `src/data/` | 静态数据 (YAML/JSON/TS)，如导航、友链、项目、相册、音乐（含 `music-custom/` 自定义歌单） |
| `src/types/` | TypeScript 类型定义 |
| `src/styles/` | 全局 SCSS 样式 |
| `src/stores/` | zustand stores |
| `src/plugins/` | Astro/Remark 插件 |
| `src/i18n/` | 多语言翻译 (translations.yaml) |
| `public/` | 静态资源 |
| `scripts/` | 构建辅助脚本 (fetch-music-duration.mjs) |

### 路径别名 (tsconfig.json)

- `@/*` → `src/*`
- `@components/*` → `src/components/*`
- `@layouts/*` → `src/layouts/*`
- `@config` → `src/config.ts`
- `@types/*` → `src/types/*`
- `@lib/*` → `src/lib/*`
- `@data/*` → `src/data/*`

### 环境变量

前缀 `PUBLIC_` 或 `NEXT_PUBLIC_`（Astro 静态构建约定，客户端可用）：
- `PUBLIC_GITHUB_OWNER` / `PUBLIC_GITHUB_REPO` / `PUBLIC_GITHUB_BRANCH`
- `PUBLIC_GITHUB_APP_ID`
- `PUBLIC_GITHUB_ENCRYPT_KEY`（可选，用于加密缓存中的 PEM）

### 搜索

使用 Pagefind。`pnpm build` 会生成 Pagefind 索引到 `dist/pagefind`；`pnpm run search:index` 额外把索引复制到 `public/pagefind` 供开发时搜索。

### Cloudflare 部署

Worker 部署使用 `wrangler.toml` + `worker/index.js`（静态资源托管，SPA fallback 到 index.html）。Pages / Vercel 直接托管 `dist/`。
