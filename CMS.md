# FLORA CMS 配置与使用说明

在现有 flora-portfolio 静态站基础上新增的内容管理后台。**没有重建站点**，首页 3D 街机、在线简历动画、项目详情与视觉体系保持不变；新增的是服务端 API、后台 SPA 与数据/素材存储适配层。

- 后台入口：`/#/admin`（不在公开导航中显示）
- 前台地址：`/#/home`、`/#/projects`、`/#/resume`、`/#/development?category=art-workflow`
- 连接 CMS API 的前台直接读取内容库。GitHub Pages 由本地后台自动导出并触发发布。

---

## 1. 技术栈与结构

| 层 | 实现 |
| --- | --- |
| 前台 | 原静态站（HTML/CSS/JS，HashRouter），仅把开发内容接口切到 `/api/public/development` |
| 服务端 | Node.js 20+ 原生 `http`，零运行时依赖（无 Express/无 SDK），可直接跑本地或 Vercel Function |
| 内容库 | 本地 JSON（开发）或 Supabase Postgres（生产） |
| 素材 | Cloudflare R2（S3 兼容，SigV4 预签名）或本地 `uploads/cms`（开发） |
| 鉴权 | 服务端 scrypt 密码哈希 + HMAC-SHA256 签名的 HttpOnly Cookie（`SameSite=Strict`） |
| 后台 | 原生 ES Module SPA（无构建步骤），黑白灰 + 荧光绿 `#C8FF00` |

```
server/            API 服务（app/config/auth/store/storage/admin/public/media/preview）
shared/blocks.js   三端共用的块渲染器（服务端预览、后台实时预览、前台详情）
admin/             后台 SPA（main/styles/api/ui/fields/blocks/upload/views/*）
supabase/init.sql  建表 + RLS 策略
scripts/           备份、迁移、密码哈希
tests/api.test.mjs 集成测试（node:test，15 项）
api/index.mjs      Vercel Serverless 入口
```

数据库内容模型把 `project`（游戏作品）、`design`（游戏策划）、`development`（游戏开发）统一存在 `content_items`，业务字段在 `data jsonb` 中，**原有字段与 ID 原样保留**，因此旧页面地址不变：

- 游戏作品：`/#/project/1`
- 游戏策划：`/#/design/7`
- 游戏开发：`/#/development/<uuid>`

---

## 2. 本地启动

```bash
# 1. 配置管理员密码（会写入 .env，明文密码不保存）
npm run hash-password -- "你的密码" --email admin@flora.local

# 2. 启动（默认 http://localhost:4173）
npm start
```

首次启动会在 `.data/db.json` 自动建立本地内容库（来自 `data/*.json`），并索引 `uploads/` 下已有素材。`.data/`、`.env`、`uploads/cms/`、`backups/` 均已在 `.gitignore` 中。

> 本工作区已经生成过一个**仅供本机开发**的 `.env`：账号 `admin@flora.local`，密码 `flora-local-dev-2026`。正式部署前请删除 `.env` 并重新生成强密码。

### GitHub Pages 自动同步

在本地 .env 中保留 DATA_MODE=local，设置 PAGES_PUBLISH_BRANCH 为 GitHub Pages 的源分支（本站为 main）。确保本机 Git 已登录并有权推送 origin，重启 CMS。本地服务仅监听回环地址，无需开通付费存储。

发布、下架、编辑已发布内容、调整顺序和保存简历都会自动同步。后台顶部显示提交状态，失败时可点「重试同步」。GitHub 收到提交后还需要部署，完成后刷新正式站即可看到更新。

提交包含四个前台 JSON 文件和它们引用的本地素材。草稿、后台数据库、密钥和工作区改动留在本地。GitHub 单文件上限为 100 MiB。自动提交直接写入远程分支，继续在本地修改站点代码前请先同步远程提交。

### 环境变量

复制 `.env.example` 为 `.env`。关键项：

| 变量 | 说明 |
| --- | --- |
| `PORT` | 本地端口，默认 4173 |
| `SITE_URL` | 站点公开地址，用于 Cookie Secure 与跨站校验 |
| `DATA_MODE` | `local` 或 `supabase` |
| `DATA_DIR` | 本地数据目录，默认 `.data` |
| `SESSION_SECRET` | ≥32 字符随机串；生产必填（`openssl rand -hex 32`） |
| `ADMIN_EMAIL` / `ADMIN_PASSWORD_HASH` | 首个管理员；哈希由脚本生成 |
| `SUPABASE_URL` / `SUPABASE_SERVICE_ROLE_KEY` / `SUPABASE_ANON_KEY` | Supabase 连接 |
| `R2_ACCOUNT_ID` / `R2_ACCESS_KEY_ID` / `R2_SECRET_ACCESS_KEY` / `R2_BUCKET` / `R2_PUBLIC_BASE` | R2 素材存储；缺任意一项自动回退本地 |
| `MULTIPART_THRESHOLD_MB` | 分片阈值，默认 200（MB） |
| `MULTIPART_PART_MB` | 分片大小，默认 8（MB，R2 要求 ≥5MB） |
| `MAX_UPLOAD_MB` | 单文件上限，默认 2048 |
| `COOKIE_SECURE` | HTTPS 部署为 true；`SITE_URL` 为 https 时自动启用 |

**服务端密钥只存在于 `.env`/Vercel 环境变量，任何前端文件都不包含密码、Supabase service_role key 或 R2 密钥。**

---

## 3. Supabase（生产内容库 + 认证）

1. 新建 Supabase 项目。
2. 打开 **SQL Editor**，整段执行 [`supabase/init.sql`](supabase/init.sql)（可重复执行）。
3. 在 `.env` 设置：

```env
DATA_MODE=supabase
SUPABASE_URL=https://xxxx.supabase.co
SUPABASE_SERVICE_ROLE_KEY=服务端密钥
SUPABASE_ANON_KEY=公开密钥
```

4. 首次登录时，若 `admin_users` 中没有该邮箱，服务端会用 `ADMIN_EMAIL` + `ADMIN_PASSWORD_HASH` 校验并自动写入管理员记录（哈希存储）。

### RLS 策略

`init.sql` 已为所有表启用 Row Level Security：

- `content_items`：匿名仅 `SELECT ... WHERE status = 'published'`
- `media_assets`：匿名仅可读未隐藏素材
- `site_settings`：匿名仅可读 `settings` / `profile`
- `content_revisions`、`admin_users`：**无任何匿名策略**，完全拒绝
- 没有匿名写策略；写入只由服务端使用 `service_role`（绕过 RLS）执行

因此即使有人拿到 anon key，也无法读取草稿、修改内容或删除数据。service_role key 绝不能下发到浏览器。

---

## 4. Cloudflare R2（素材）

1. 创建 bucket（例如 `flora-media`），绑定自定义域名或用 r2.dev 公共域名。
2. 创建 R2 API Token（Object Read & Write），填入环境变量。
3. `R2_PUBLIC_BASE` 填公共访问域名，例如 `https://media.flora-fxy.com`。
4. 配置 bucket CORS（**必须暴露 ETag**，否则分片完成会失败）：

```json
[
  {
    "AllowedOrigins": ["https://www.flora-fxy.com", "https://flora-fxy.com", "http://localhost:4173"],
    "AllowedMethods": ["GET", "PUT", "HEAD"],
    "AllowedHeaders": ["*"],
    "ExposeHeaders": ["ETag"],
    "MaxAgeSeconds": 3600
  }
]
```

上传流程：

- 图片/普通文件：预签名 `PUT` 直传 R2，后台记录素材索引。
- **超过 `MULTIPART_THRESHOLD_MB`（默认 200MB）的视频**：CreateMultipartUpload → 预签名分片 URL → 浏览器逐片直传 → Complete。服务端只签发令牌，不中转视频字节。
- 上传会话是**签名令牌**（含 key 与 R2 UploadId），因此 Vercel 多实例/冷启动下 `init` 与 `complete` 落在不同实例也能完成。
- 图片缩略图由浏览器 Canvas 生成（最长边 480px，WebP），作为隐藏素材上传后回填 `thumbUrl`；前台图片使用懒加载，视频 `preload="none"`，首页不受大文件影响。

未配置 R2 时自动回退到本地 `uploads/cms`（仅适合本地开发；Vercel 文件系统不持久）。

---

## 5. Vercel 部署

1. 仓库导入 Vercel，Node 版本 20+。
2. 环境变量至少配置：`SITE_URL`、`SESSION_SECRET`、`DATA_MODE=supabase`、Supabase 三项、R2 五项。
3. 不需要构建命令；`vercel.json` 已把 `/api/*` 重写到 `api/index.mjs`，静态文件（含 `admin/`、`shared/`）由 Vercel 直接托管。
4. 部署后访问 `https://你的域名/#/admin` 登录。
5. 发布内容后前台立即生效，无需重新部署。API 响应均为 `Cache-Control: no-store`。

> 若在 Vercel 上误用 `DATA_MODE=local`，服务端会打印明确警告：函数文件系统是临时的，内容会丢失。

---

## 6. 数据迁移

```bash
npm run backup     # 备份 data/*.json 与本地 db 到 backups/<时间戳>/
npm run migrate    # 备份 + 迁移（幂等，不覆盖已有内容）
npm run migrate -- --force   # 用 data/*.json 覆盖同 ID 内容（仍会先备份）
```

迁移规则：

- 先备份，再写入；**原始 `data/*.json` 永不被修改或删除**。
- 保留原有 ID、分类、链接、图片、视频、排序与发布时间。
- 自动排除《烽火邮局》（`烽火邮局` / `fire post`）相关记录与素材；把“烽火地带”（《三角洲行动》地图名）误伤降到最低。
- 迁移报告会列出新增、保留、覆盖数量与被排除的记录。
- 新环境也可以直接 `npm start` 自动建立本地库；`migrate` 更适合显式备份与 Supabase 迁移。

迁移 Supabase 前请先执行 `supabase/init.sql`。

---

## 7. 后台功能

左侧九项：管理概览、游戏作品、游戏策划、游戏开发、可玩实验室、技术研究、素材管理、在线简历、网站设置。

- **内容管理**：新增、编辑、删除、拖拽排序、置顶、草稿、预览、发布、下架。
  - 可玩实验室 = `development` 的 `prototype` 分类
  - 技术研究 = `design` 的 `research` 分类
  - AI 美术与技术工作流 = `development` 的 `art-workflow` 分类，支持标题、封面、项目简介、技术工具、正文、开发流程、图片组、视频、附件、项目链接等字段
- **块编辑器**：标题、段落、Markdown、表格、代码块、图片、图片组、视频、附件、分割线；拖拽排序；实时预览；自动保存草稿；历史版本恢复（最多 30 个快照/内容）。
- **预览**：服务端签发 30 分钟一次性令牌，生成带 `noindex` 的独立预览页；草稿不会进入任何公开接口。
- **素材**：批量上传、进度、失败重试、重命名、复制链接、封面/图片从素材库选择、删除；原始站点素材标记为“原始素材”，不允许在后台删除。
- **简历**：基础字段 + 完整 JSON 编辑（教育、技能树、项目经历等），保存后 `/#/resume` 即时更新。
- **设置**：站点名称、SEO、页脚、分析地址、开发接口地址、社交链接与运行环境展示。

### 关键行为

- 保存草稿 → 自动写入历史版本；发布 → 记录 `publishedAt`；下架 → 公开接口立即 404。
- 排序按 `pinned desc, sortOrder asc, publishedAt desc`；列表页拖拽直接持久化。
- 公开接口仅返回 `published`，后台列表与详情才包含草稿。

---

## 8. 安全说明

- 登录密码使用 scrypt（N=16384, r=8, p=1）哈希，恒定时间比较。
- 会话 Cookie：`HttpOnly`、`SameSite=Strict`、HTTPS 下 `Secure`，8 小时过期；签名密钥为 `SESSION_SECRET`。
- 登录限流：同一 IP 15 分钟内最多 5 次失败尝试。
- 所有写操作校验 `Origin`（同站），降低 CSRF 风险。
- 静态服务拒绝 `.git`、`.data`、`.env`、`server/`、`backups/`、`tests/` 等路径；测试已覆盖。
- 内容写入会拒绝包含《烽火邮局》相关字样的记录。
- 后台未登录时所有 `/api/admin/*` 返回 401。

---

## 9. 验收测试结果（真实执行）

执行命令：

```bash
npm test
```

本地实际结果：**15 / 15 通过**（Node v22.17.0，Windows）。

覆盖项：

1. 未登录访问后台接口返回 401
2. 错误密码 401；正确登录成功；Cookie 含 HttpOnly / SameSite=Strict；篡改 Cookie 被拒
3. 公开作品/策划/简历接口正常；《烽火邮局》项目被排除
4. 新建草稿不在公开接口出现，详情 404
5. 保存产生历史版本、可恢复；预览令牌有效；篡改令牌 403；跨站发布 403
6. 发布后公开可读；置顶排序生效；下架后立即失效
7. 设计文章块内容自动生成 Markdown 正文并随发布上线
8. 游戏作品新增、修改、删除与公开列表同步
9. 简历与站点设置保存后公开生效
10. 本地素材上传、重命名、缩略图字段、删除（含磁盘文件）
11. 分片上传：2.5MB 文件在 1MB 阈值下切 3 片，合并后字节数一致
12. 默认 200MB 阈值下，201MB 声明自动进入分片模式（26 片）
13. 独立存储实例重新加载后数据仍在（持久化）
14. 含“烽火邮局”的内容被 400 拒绝
15. 首页可访问、后台资源可访问、`server/config.mjs` 与 `.env` 不可下载

浏览器验收（本地 Chromium，真实点击）：

- `/#/admin` 登录成功，标题「管理概览」与 9 项侧栏正确显示
- 在后台新建 `art-workflow` 项目、填写标题/简介、添加段落块、保存并发布成功（状态显示「已发布 / 已自动保存」）
- 前台 `/#/development?category=art-workflow` 分类筛选显示该项目
- 前台详情页渲染标题、正文块「验收正文」与分类「AI美术与技术工作流」
- `/#/home` 3D 街机 canvas 与导航正常；`/#/resume` 姓名与各板块正常
- 素材管理显示 139 个已有素材、存储标识「本地存储」
- 退出登录后回到登录表单，侧栏消失

> 验收用的临时项目已从内容库删除，未在站点留下测试作品。

### 未验证 / 需要你提供凭据后验证的部分

- **Supabase 云端**：本环境没有 Supabase 项目凭据，未对真实云端执行读写；代码路径按 PostgREST + RLS 实现，需你配置后复测。
- **Cloudflare R2 云端**：没有 R2 密钥与 bucket，未对真实 R2 执行预签名直传/分片合并；本地存储路径已完整测试。R2 的 CORS 必须暴露 `ETag`。
- **真实 200MB+ 视频传输**：为避免制造 200MB 测试文件，分片**真实传输**用 2.5MB/1MB 阈值完成；201MB 只验证了“进入分片模式、生成 26 个分片 URL”，未实际传输 201MB 字节。
- 缩略图由浏览器生成，而非服务端转码（Node 零依赖，不引入 sharp）；SVG/大 GIF 可能没有缩略图，前台回退使用原图。

---

## 10. 常见问题

**登录提示“管理员尚未配置”**：运行 `npm run hash-password -- "密码"`，重启服务。

**修改后前台没变化**：确认内容状态为「已发布」；接口是 `no-store`，普通刷新即可。若使用 CDN，请对 `/api/*` 关闭缓存。

**上传大视频失败**：检查 R2 CORS 是否暴露 `ETag`、`MULTIPART_PART_MB` 是否 ≥5、bucket 是否允许 PUT。

**后台 401 / 登录后立刻掉线**：确认 `SESSION_SECRET` 在多实例间一致，`SITE_URL` 与访问域名一致（https 时会要求 Secure Cookie）。

**想把本地测试数据清空**：停止服务，删除 `.data/`（会重新从 `data/*.json` 建立），不要删除 `data/` 原始文件。
