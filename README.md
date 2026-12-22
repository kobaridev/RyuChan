<pre align="center">  
一个革新性的静态博客模板！🚀 基于 Astro 5.0+ & Tailwind CSS 开发  
<br>✨ 支持在线发布文章 · 可视化配置管理 · 无需本地开发环境  
</pre>  


<div align="center">  
<img alt="Ryuchan Logo" src="public/logo.png" width="280px">  
</div>  


[![license](https://badgen.net/github/license/kobaridev/RyuChan)](https://github.com/kobaridev/RyuChan/blob/main/LICENSE)&nbsp;&nbsp;&nbsp;[![release](https://badgen.net/github/release/kobaridev/RyuChan)](https://github.com/kobaridev/RyuChan/releases)  

[**🖥️ Ryuchan Demo**](https://demo.131714.xyz)  

## 📷 预览  

![preview](https://picbed.131714.xyz/blog/ryuchan_preview.png)  

## ✨ 核心亮点  

### 🚀 革命性的在线管理体验  

- ✅ **📝 在线发布文章** - 浏览器中直接编写、预览、发布文章，支持Markdown编辑、图片上传、实时预览  
- ✅ **⚙️ 可视化配置管理** - Web界面管理网站配置，无需编辑YAML文件，支持实时预览和一键保存  
- ✅ **🔐 GitHub集成** - 基于GitHub App的安全认证，所有变更直接提交到仓库，保持版本控制


![preview](https://picbed.131714.xyz/blog/ryuchan_online_demo1.png)
![preview](https://picbed.131714.xyz/blog/ryuchan_online_demo2.png)

### 🎨 优雅的设计与功能  

- ✅ **白天** / **黑夜** 模式可用  
- ✅ 极速的访问速度与优秀的 SEO  
- ✅ 视图过渡动画（使用 ClientRouter）  
- ✅ 支持文章全文搜索（Pagefind）  
- ✅ 移动端优先的响应式设计（优化卡片布局、网格导航）  
- ✅ 高度可配置的 Banner（支持随机图、打字机效果、高度自定义）  
- ✅ 使用 [Tailwind CSS](https://tailwindcss.com/) 与 [daisyUI](https://daisyui.com/) 构建自适应页面  
- ✅ RSS 订阅支持  
- ✅ 追番管理（集成 TMDB API，支持动漫追踪和评分）  
- ✅ 网站导航（分类资源导航，支持搜索和筛选）  
- ✅ 静态页面（About、Friends、Projects 页面）  
- ✅ 文章增强功能（阅读统计、赞赏、分享）
- ✅ 音乐播放器（Meting 歌单 + 自定义歌单，全局播放、全屏歌词，歌词签名失效自动兜底）
- ✅ 天气组件（侧边栏自动识别访客城市，Open-Meteo 免 key）
- ✅ MDX 组件（提示框/折叠/Diff 图片对比/链接卡等 17 个，编辑器一键插入、发布自动补 import）
- ✅ 思源黑体中文排版、首页文章卡滚动入场动画、页面切换交叉淡化
- ✅ 相册与照片墙（在线管理，拍立得风格展示）
- ✅ 评论系统三选一（Twikoo / Waline / Giscus），Umami 统计  

---

## 📝 在线发布文章  

RyuChan 提供了强大的在线文章发布功能，让你无需本地开发环境即可直接在浏览器中编写、预览和发布文章。  

### 🚀 核心功能  

- **📝 编辑器**: 固定格式工具栏（标题/粗斜删/代码/链接/列表/引用/表格）+ 内容独立滚动，快捷键 Ctrl+B/I/K，右侧封面/文章设置/图片折叠面板
- **🧩 MDX 组件菜单**: 工具栏一键插入 17 个 MDX 组件，选 .mdx 格式发布时自动注入 import，不用手写  
- **🖼️ 图片管理**: 支持本地上传和URL链接，拖拽操作，自动生成Markdown引用  
- **🎨 封面设置**: 拖拽或上传图片作为文章封面  
- **👀 实时预览**: 边写边预览，所见即所得的渲染效果  
- **📊 元信息管理**: 标签、分类、发布时间、草稿状态等  
- **📥 Markdown导入**: 支持导入本地.md文件继续编辑  

### 🔐 认证与安全  

使用GitHub App私钥（.pem文件）进行身份验证，确保只有授权用户可以发布内容。  

### 📱 使用流程  

1. **访问写作页面**: 浏览器打开 `/write`  
2. **导入私钥**: 点击"导入密钥"按钮，选择GitHub App的.pem私钥文件  
3. **编写文章**:   
   - 输入标题和内容  
   - 设置封面图片  
   - 添加标签和分类  
   - 使用快捷键提升编辑效率  
4. **预览确认**: 点击"预览"查看最终效果  
5. **发布文章**: 点击"发布"按钮，文章将自动提交到GitHub仓库  

### ✏️ 编辑模式  

通过 `/write?slug=文章slug` 可以编辑已发布的文章，编辑模式下提供：  

- 更新按钮替代发布按钮  
- 删除文章功能  
- 取消编辑选项  

---

## ⚙️ 在线配置网站  

RyuChan 提供了革命性的可视化配置编辑器，让你通过Web界面轻松管理网站的所有设置，无需手动编辑YAML文件。  

### 🎯 核心功能  

- **🎨 可视化界面**: 直观的表单控件替代复杂的YAML语法   
- **📸 图片上传**: 直接上传网站图标、头像等图片资源   
- **🔗 社交链接管理**: 可视化添加、删除、排序社交媒体链接   
- **⚡ 实时预览**: 配置更改即时生效，支持可视化/代码模式切换   
- **🔒 安全保存**: 基于GitHub API的安全认证，配置变更直接提交到仓库   

### 📋 支持的配置项  

- **网站基本信息**: 标题、描述、图标、头像等  
- **主题设置**: 浅色/深色主题、代码高亮样式  
- **Banner配置**: 随机图API、高度设置、打字机效果  
- **功能集成**: TMDB追番、Bilibili追番、评论系统、统计工具  
- **菜单导航**: 动态添加、删除、排序菜单项  
- **社交媒体**: 侧边栏和页脚社交链接管理  

### 🚀 快速开始  

1. **访问配置页面**: 浏览器打开 `/config`   
2. **身份验证**: 导入GitHub App的.pem私钥文件  
3. **可视化编辑**:   
   - 在表单中修改各项设置  
   - 上传图片资源  
   - 配置功能集成  
4. **实时预览**: 切换预览模式查看效果  
5. **一键保存**: 点击保存按钮，配置自动提交到GitHub  

### 💡 特色优势  

- **零学习成本**: 无需学习YAML语法，通过直观的界面完成所有配置  
- **即时反馈**: 配置更改可以立即预览效果  
- **版本控制**: 所有配置变更都有Git版本记录  
- **安全可靠**: 基于GitHub App的安全认证机制  

---

## ✒️ 文章信息  

|    名称     |   含义   | 是否必要 |
| :---------: | :------: | :------: |
|    title    | 文章标题 |    是    |
| description | 文章简介 |    是    |
|   pubDate   | 文章日期 |    是    |
|    image    | 文章封面 |    否    |
| categories  | 文章分类 |    否    |
|    tags     | 文章标签 |    否    |
|    badge    | 文章徽标 |    否    |
|    draft    | 草稿状态 |    否    |

> [!TIP]  
>
> - 你可以通过把 `badge` 属性设置为 `Pin` 来置顶你的文章  
> - 设置 `draft: true` 可将文章标记为草稿，草稿文章不会在列表显示  

## ⬇️ 使用方法  

1. 安装 pnpm 包管理器（如果你没有安装过的话）  

```sh  
npm i -g pnpm
```

1. 克隆项目

```
git clone https://github.com/kobaridev/RyuChan.git Ryuchan
```

1. 进入项目文件夹

```
cd Ryuchan
```

1. 安装依赖

```
pnpm i
```

1. 调试、运行项目

**首次运行或更新内容后**，请先执行 `search:index` 来生成搜索索引：

```
# 生成搜索索引以供开发时使用
pnpm run search:index  
  
pnpm run dev
```


## 🚀 部署

单仓部署，内容、配置和代码都在本仓库，推送即自动构建。任选一种：

在平台控制台连接本仓库即可，push 到 `main` 自动构建部署，构建命令 `pnpm build`，输出目录 `dist`：

- **Cloudflare Workers**：Workers & Pages → 创建 Worker → 连接 Git 仓库（仓库自带 `wrangler.toml`，静态资源托管 `dist`）。
- **Cloudflare Pages**：Workers & Pages → 创建 Pages 项目 → 连接 Git 仓库。
- **Vercel**：Add New Project → 导入本仓库，框架预设选 Astro。

## 📁 目录结构

```
ryuchan.config.yaml     # 站点配置（也可通过 /config 在线编辑）
src/content/blog/       # 文章（Markdown / MDX）
src/content/about/      # 关于页内容
src/data/               # 友链 friends.yaml、项目 projects.yaml、导航 navigation.yaml、
                        # 相册 albums.json、音乐 music.json 与自定义歌单 music-custom/
public/                 # 图片等静态资源（文章配图在 public/images/）
src/pages/              # 页面路由
src/components/         # 组件（mdx/ 为文章组件，sidebar/ 含天气组件）
src/features/           # editor/ 在线编辑，music/ 音乐播放器
```

## 🎵 音乐

- 歌单在 `ryuchan.config.yaml` 的 `music.playlists` 配置，支持网易云 / QQ 音乐（Meting API，默认 `https://meting.sdcom.top/api`，可在 `music.api` 改）和自定义歌单。
- 注意：公共 Meting 实例没有会员 Cookie，VIP 歌曲无法播放；需要的话可自部署 Meting-API 并填自己的 Cookie。
- 自定义歌单放在 `src/data/music-custom/*.yaml`，格式见目录内示例；在 `/config` 里也能可视化编辑。
- 歌曲数据是静态快照 `src/data/music.json`，构建时不再抓取；歌词走 Meting `type=yrc` 逐字歌词（网易云 YRC / QQ QRC），无逐字时自动回退整行 LRC，译文小字一行显示。

## 🌤️ 天气组件

侧边栏分类上方显示天气：自动按 IP 识别访客城市并显示在标题位置，温度右侧显示状况与今日高低温；「用我的位置」可精确定位到区。在 `ryuchan.config.yaml` 的 `weather` 段改默认城市或关闭（`enable: false`）。数据来自 Open-Meteo，免费免 key。

## ⚡ 构建说明

完整构建约 40 秒：已移除压缩插件（平台自带 gzip/brotli）、音乐时长走缓存、页面开启 prefetch 预加载。部署只用平台 Git 集成（Vercel / Cloudflare Workers Builds），不要再加 Actions 部署工作流，避免重复构建。

## 🔄 从双仓分离版迁移

旧版本（v3.x 双仓版）把内容放在独立的 RyuChan-Content 仓库，现已回退为单仓。迁移方法：把内容仓的文件拷回本仓库对应位置即可——

| 内容仓路径 | 本仓库路径 |
|-----------|-----------|
| `src/content/blog/src/*` | `src/content/blog/` |
| `src/content/about/src/*` | `src/content/about/` |
| `assets/images/*` | `public/images/` |
| `assets/albums/*` | `public/image/albums/` |
| `assets/media/*` | `public/image/` |
| `assets/brand/*`（含 qrcode/） | `public/`（平铺） |
| `src/content/music/custom/*` | `src/data/music-custom/` |
| 各模块 `config.yaml` | 合并为根目录 `ryuchan.config.yaml`（参考本仓库示例） |
| 友链/项目/导航/相册独立 YAML | 合并为 `src/data/friends.yaml` / `projects.yaml` / `navigation.yaml` / `albums.json` |

迁移后删除内容仓的 dispatch 工作流和前端仓的 `CONTENT_*` 环境变量即可。

## 🔧 配置

Ryuchan 使用 `ryuchan.config.yaml` 作为配置文件，你可以通过在线配置编辑器或直接编辑此文件来管理网站设置。

### 网站基本信息 (site)

```
site:  
  tab: Ryuchan # 浏览器标签栏上显示的文本  
  title: Ryuchan # 网站的主标题  
  description: A clean, elegant, and fast static blog template! # 网站描述，用于SEO  
  language: zh # 网站的语言代码，如"en"表示英文，"zh"表示中文  
  favicon: /favicon.ico # 网站图标路径
```

### 主题设置 (theme)

```
theme:  
  light: winter # 浅色模式的主题，基于daisyUI的主题  
  dark: dracula # 深色模式的主题，基于daisyUI的主题  
  code: github-dark # 代码块的主题样式
```

- 主题基于 [daisyUI](https://daisyui.com/docs/themes/) 提供的主题选项
- 代码块主题使用 [Shiki](https://shiki.style/themes) 提供的样式

### TMDB 配置 (追番功能)

```
tmdb:  
  apiKey: "your-tmdb-api-key" # TMDB API Key (v3 auth)  
  listId: "your-list-id" # TMDB List ID
```

### Bilibili 配置 (追番功能)

```
bilibili:  
  uid: "your-bilibili-uid" # Bilibili 用户 ID
```

### 菜单配置 (menu)

```
menu:  
  - id: home # 菜单项唯一标识符  
    text: 首页 # 菜单显示的文本  
    href: / # 链接地址  
    svg: "material-symbols:home-outline-rounded" # 图标  
    target: _self # 链接打开方式  
  - id: write  
    text: 写作  
    href: /write  
    svg: "material-symbols:edit-outline"  
    target: _self  
  - id: config  
    text: 配置  
    href: /config  
    svg: "material-symbols:settings-outline"  
    target: _self
```

## 📄 其他页面功能

### 追番页面

- 集成 TMDB API 获取动漫元数据
- 支持 Bilibili 追番列表同步
- 实时搜索和筛选功能
- 按类型、评分排序

### 导航页面

- 分类资源导航
- 支持搜索和分类筛选
- 响应式卡片布局

### 静态页面

- **About 页面**: 个人简介、技术栈展示
- **Friends 页面**: 友链展示和站点展示
- **Projects 页面**: 个人项目展示

## 🙏 致谢

本项目基于以下优秀的博客模板开发：

- **Frosti**: 项目的核心基础，由 [EveSunMaple](https://github.com/EveSunMaple/Frosti) 开发
- **Yukina**: 部分设计巧思参考自 [WhitePaper233](https://github.com/WhitePaper233/yukina) 开发的模板
- **Mizuki**: 部分功能实现借鉴了 [matsuzaka-yuki](https://github.com/matsuzaka-yuki/Mizuki) 开发的模板
- **2025-blog-public**: 在线编辑文章，配置站点等功能借鉴了 [yysuni](https://github.com/YYsuni/2025-blog-public) 开发的项目

感谢所有开源社区的贡献者们！

## 📝 许可证

本项目采用 [MIT 许可证](LICENSE)。

## 🤝 贡献

欢迎提交 Issue 和 Pull Request！

------
