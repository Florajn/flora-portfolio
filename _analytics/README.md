# FLORA 私有访问统计与投递追踪

## 后台访问方式

后台由独立的 Cloudflare Worker 托管。部署后访问 Worker 的 HTTPS 地址加 `/admin`，用设置的管理员密码登录。正式作品集保持原有导航，不展示后台入口。后台页面、报表和投递接口都由 Worker 校验登录。新建数据库时，后台显示真实的零值和空状态。

仓库里的 `wrangler.toml` 供本地开发和首次配置使用。正式环境的数据库 ID 保存在本机的 `wrangler.production.toml`。清空正式站的 `flora-analytics-endpoint` 可以停止加载统计脚本。

## 正式环境配置

1. 在本目录运行 `npx wrangler@4 login`，登录用于该项目的 Cloudflare 账户。
2. 仅首次部署时运行 `npx wrangler@4 d1 create flora-analytics`。把 `wrangler.toml` 复制为 `wrangler.production.toml`，在副本的 `database_id` 写入正式数据库 ID，并配置 `preview_urls = false`。保持 `SITE_ORIGIN` 为访客最终访问的站点 origin，目前为 `https://www.flora-fxy.com`。
3. 运行 `npx wrangler@4 d1 migrations apply flora-analytics --remote --config wrangler.production.toml`，再运行 `npx wrangler@4 deploy --config wrangler.production.toml`。记下部署输出中的 Worker HTTPS 地址。
4. 管理员使用密码管理器生成至少 32 字符的随机密码。把密码临时放入本机 `FLORA_ADMIN_PASSWORD` 环境变量，用 `node password.mjs` 生成哈希，将哈希保存到 `npx wrangler@4 secret put ADMIN_PASSWORD_HASH --config wrangler.production.toml`，然后清除临时密码变量。用 `npx wrangler@4 secret put SESSION_SECRET --config wrangler.production.toml` 保存独立生成的至少 32 字符随机签名密钥。
5. 打开 `Worker 地址/admin` 登录。将作品集根目录 `index.html` 中 `flora-analytics-endpoint` 的值填成 Worker HTTPS origin，提交并重新发布主站。Worker 的 `/collect` 只接受配置的站点来源。
6. 在后台点击「排除本浏览器」，在平时测试网站的每个浏览器或设备上各做一次。该设置存于浏览器本地。访问作品集的 `/?flora_no_stats=0` 可重新启用。

本地开发可以用 `npx wrangler@4 d1 migrations apply flora-analytics --local` 初始化独立数据库。在忽略提交的 `.dev.vars` 内设置 `SESSION_SECRET`、`ADMIN_PASSWORD_HASH`，然后运行 `npx wrangler@4 dev --var SITE_ORIGIN:http://localhost:3001`（端口按本地作品集调整），访问默认地址 `http://localhost:8787/admin`。本地前端与 Worker 使用不同端口时，浏览器可能要求局域网权限。也可以用本地开发代理转发 `/collect`，不需要改变线上站点的权限。

## 使用与统计口径

- 在「求职投递追踪」新增公司、招聘平台、岗位和投递日期后复制专属链接。公开链接的 UTM 只包含归一化平台、用途和随机投递编号。公司和岗位留在后台；会话沿用首次来源，站内 Hash 跳转不丢归因。
- 访客数按浏览器匿名标识去重，标识 30 天更新。它是浏览器访问量口径。实时访客指最近 5 分钟有事件的匿名浏览器。
- 有效停留统计页面可见、最近 60 秒内有交互的时间。平均值以统计范围内的会话为分母。退出率以失活会话最后浏览的页面计退出，分母为该页面的浏览量。
- 文章阅读指文章详情成功加载，文档阅读指预览打开。视频完成指触发浏览器播完事件。简历下载统计的是链接点击。可玩实验启动和完成目前对应街机的频道选择与确认，后续实验可复用 `flora:analytics` 事件的 `lab_start`、`lab_complete`。
- 投递进度可以手动改为已读、索要简历、面试邀请、Offer。漏斗以曾达到的最高进度累加，达到后面的阶段也计入之前的阶段。“产生访问”由专属链接的实际访问独立计算。
- 访客统计不记录真实姓名、联系方式、精确地址、访客 IP、完整网址和查询参数、表单内容或按键内容。记录页面路径、来源域名、设备类别、匿名编号、时间及白名单事件。管理员登录限速只保留短时哈希限速键，不写入访客统计。前端尊重 DNT、GPC 和浏览器排除配置，服务端过滤常见爬虫、自动化与预览机器人。公众事件接口接收匿名数据，异常流量过滤是启发式判断。

## 游戏开发项目

- 公开入口为 `/#/development`。进入后台 `/admin/development` 后，可新增项目，选填媒体与技术内容并保存草稿。「保存并发布」会更新公开作品集。「下架」保留草稿，「删除项目」永久移除该项目。
- 分类、开发状态和发布状态分别维护。已发布项目的后续修改可以先存为草稿，公开页面继续显示上一次发布的版本。应在确有已完成成果时选「已完成」。
- 媒体字段使用已托管的 HTTPS 链接或作品集站内路径。工程截图每行填写一个地址，可在地址后用竖线分隔说明。视频需要能直接播放的 MP4 或 WebM 地址。
- 更新后台需先应用 D1 迁移，再部署 Worker。公开站使用单独的 `flora-development-endpoint` 配置，不依赖访问统计是否启用。分类切换在前端完成，详情媒体和代码只在访问对应项目时加载。

## Umami 与 Microsoft Clarity

评估结果：Umami 支持自定义事件和手动 Hash 页面统计。投递记录、后台写入、公司归因和求职漏斗使用 Worker 与 D1 作为事实来源。若需要 Umami 对照报表，再配置根目录 `index.html` 的 `flora-umami-script`（HTTPS 脚本地址）和 `flora-umami-site`（网站 ID）。集成关闭 Umami 自动页面浏览，手动传入去掉查询串的页面。FLORA 的投递编号和访客标识不传给 Umami。启用第三方平台时，确认其自身的隐私配置。

Clarity 预留 `flora:analytics-reported` 浏览器事件，载荷仅含 `name`、`page`、`subject`。如后续要接入，可以从该事件映射调用 Clarity 的自定义事件接口，并先配置同意机制、屏蔽范围和隐私设置。当前未加载 Clarity，也未启用会话录屏。

参考：[Umami tracker functions](https://docs.umami.is/docs/tracker-functions) · [Umami tracker configuration](https://docs.umami.is/docs/tracker-configuration) · [Cloudflare D1 local development](https://developers.cloudflare.com/d1/best-practices/local-development/)

## 验收

- 使用 Wrangler 本地 Worker 和 D1 做隔离测试。验证了登录、伪造 Cookie 被拒、未登录 API 返回 401、非本站来源写入返回 403、正常登录后能读报表、空数据库显示空状态，以及已知预览机器人与 GPC 请求不入库。
- 用独立测试浏览器生成投递链接，从首页进入游戏作品、项目详情、四种策划文章和简历，再返回街机。同一匿名会话记录了 8 个不同页面、10 次浏览，UTM 与公司归因贯穿跳转，测得 11 秒有效停留。状态更新、公司报表、首次和最近访问时间均通过。
- 测试实际播放视频，并用浏览器完成事件验证播完统计。作品卡片点击、四类文章阅读、文档预览、街机交互、可玩实验启动和完成、简历打开以及真实 PDF 下载共 13 个关键事件，均已核查入库。
- 在 390 px 模拟手机视口，无横向溢出。80 ms 延迟、约 6 Mbps 和 2 倍 CPU 降速的本地单次对照下，禁用统计、模拟统计请求失败与访客退出统计时，均在约 1.0–1.2 秒出现简历教育部分。退出统计及未配置时未加载追踪模块。这个结果只用于检查是否阻塞页面，不能推断真实访客网速。
- 测试数据库与正式数据库分离。已跑通的浏览器链路使用本地代理转发到 Worker，并单独验证了 Worker 的来源校验。正式 HTTPS 双域连接、外部访客真实统计和第三方平台接入需在绑定 Cloudflare 服务后核对。
