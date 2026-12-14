# RyuChan 部署工作流

单仓部署：内容、配置和代码都在本仓库，推送即构建部署，不需要额外的内容仓库。

## 工作流

| 文件 | 目标 | 触发 |
|------|------|------|
| `deploy-pages.yml` | Cloudflare Pages | push 到 main / dev、手动触发 |
| `deploy-worker.yml` | Cloudflare Worker（静态资源托管） | push 到 main / dev、手动触发 |
| `deploy-vercel.yml` | Vercel | push 到 main / dev、手动触发 |

三个工作流任选其一即可，删掉不用的那个，避免重复部署。

## Secrets 要求

Cloudflare（Pages / Worker）：

- `CLOUDFLARE_API_TOKEN`: Cloudflare 部署凭据
- `CLOUDFLARE_ACCOUNT_ID`: Cloudflare 账户 ID

Vercel：

- `VERCEL_TOKEN`
- `VERCEL_ORG_ID`
- `VERCEL_PROJECT_ID`

## 本地开发

```bash
pnpm install
pnpm dev
```

构建：

```bash
pnpm build        # astro build + Pagefind 搜索索引
pnpm preview      # 本地预览构建产物
```
