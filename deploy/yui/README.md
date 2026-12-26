# new.fishpi.cn 部署（原 yui.fishpi.cn）

## 当前新机

RySSH「摸鱼派」使用 Nginx 和 `fishpi-website.service`。玩家站发布到 `/home/yui/releases/<版本>`，切换 `/home/yui/current` 后仅重启玩家站。保留 `/home/yui/admin/current`、`/home/yui/feedback/current`、独立反馈数据库及上一版带哈希的静态资源。

保持 `VITE_API_TARGET=https://fishpi.cn` 和 `VITE_BROWSER_API_ORIGIN=https://fishpi.cn`。新机通过 `/etc/hosts` 将 `fishpi.cn` 解析到 Rhythm 内网地址，SSR 和可选 BFF 沿用域名做 HTTPS 证书校验。生产默认浏览器直连。发布前在新机用 `getent ahostsv4 fishpi.cn` 核对解析，并验证 SSR 首次请求的实际连接地址及重复读取时的缓存命中。

新版域名试用配置为 `FP_BFF_MODE=aggregate`、`FP_BFF_ORIGINS=https://new.fishpi.cn`、`FP_BFF_OPT_IN=true`。主站对网站机的请求统一排队期间，另设 `FP_BFF_SHARED_INTERVAL_MS=100`。在新机的候选目录单独生成只含这些设置的 `.env.production`，不打包开发机的环境文件。保留主站认证、图床和实时连接。先按 [BFF 验收步骤](../../docs/bff-and-loading.md) 配置 Nginx，尤其是可信客户端地址、移除站点 Cookie、禁止缓存和重放。上线前检查 SSR 的 `fp-bff` 元素同时包含 `content="aggregate"` 与 `data-default="direct"`。只更新 Node 而遗漏反代配置会导致请求被拒绝。紧急停用时将 `FP_BFF_MODE` 设为 `direct` 并重启玩家站，保留 BFF 入口供已打开的页面识别回退。

### 2026-12-26 聊天室天气图标修复

- `2026.12.26.1` 对应 `22a0a8aa128f5611`。以线上 `2026.12.24.1` 的源码为基础，只加入 `a21e05f` 的天气图标修复、测试和发布说明。五天预报从 `https://fishpi.cn/images/weather/svg/` 读取图标。保留旧脚本和回滚目录 `/home/yui/releases/20261224-v3-4dea5b16e92f16e7`。
- `fishpi-web` 预检及 SSR 内网证书、缓存检查通过。备用实例接流后仅重启玩家站，已恢复并核对 Nginx 原配置。北京时间 10:17:17 至 10:18:01 的普通访问日志 103 条、BFF 日志 4 条，未见 5xx。后台、反馈服务和机器人未变更。
- Chrome 在新版站使用线上组件和郑州五天样例，1366 与 375 像素宽度均显示全部图标。样例只在测试浏览器中渲染，未登录账号或向聊天室发消息。旧标签页可延后更新，手动更新保留路径、参数和锚点。天气测试 16 项通过，v3 专项通过 149/156，剩余 7 项在上一版也失败。

### 2026-12-24 单独发布切换旧版修复

- `2026.12.24.1` 对应 `4dea5b16e92f16e7`。从线上 `2026.12.23.4` 的源码重建，只加入 `bf3ee60` 的切换逻辑、两份测试和本次发布说明。未带入农场或小镇改动，未发布 Rhythm、后台或反馈服务。BFF 配置保持不变。回滚目录为 `/home/yui/releases/20261223-v3-a98f3b5bf0c35ddb`。
- `fishpi-web` 预检通过。SSR 连读两次最新列表第 2 页，只向内网主站发出一次列表请求，证书校验通过。备用实例接流后切换常驻网站进程，已恢复 Nginx 原配置并复核摘要。北京时间 10:32:16 至 10:33:01，普通访问日志 1012 条、BFF 日志 4 条，未见 5xx。
- 线上 Chrome 在 1366 和 390 像素宽度下验证列表分页、聊天定位、搜索词、评论锚点、签到榜和登录页回退。公开文章实际打开旧版评论区，游客访问旧版最新列表与直访一致，保留页码并返回 401。未用真实登录账号测试。旧标签页可推迟更新，手动更新后保留路径、参数和锚点。导航与 SSR 专项通过，全量 v3 测试通过 148/156，失败项与上一版相同。

### 2026-12-23 新版站试用记录

- 以线上 `410b044` 的构建 `706645b823e7a065` 为基础，仅叠加 `5319135` 的页面与网络改动、发布说明和试用开关。未带入尚待后端配合的农场和小镇改动。两次均以 `fishpi-web` 通过候选目录预检，保留旧脚本，只重启玩家站。未发布 Rhythm、后台或反馈服务。
- `2026.12.23.1` 对应 `d9126823e2bb7cd1`，默认聚合。`2026.12.23.2` 对应 `2f738f3b89d3ec4f`，默认直连并保留试用入口。回到第一版会恢复默认聚合。回到 12 月 21 日版则没有 BFF 能力，已打开的加速页需要刷新。
- 验证了 HTTPS 内网连接、缓存命中、分段返回、游客权限、更新提示、推迟更新、刷新保留参数和锚点、标签页独立选择。用本机发起的请求确认入口接收到真实来源，另在候选进程验证 BFF 发给主站的两个地址头与传入地址一致。尚未取得主站入口的限流配置，无法确认主站最终按哪个地址排队。见 [对照数据](../../docs/bff-and-loading.md#公网对照)。
- 两次切换分别有 2 个和 9 个 GET 在单进程重启时收到 502，其中第二次有 4 个 BFF 读取和 5 个静态文件。请求日志里没有受影响的写入。原子切换链接无法让进程一直监听。

- `2026.12.23.3` 对应 `1a7dcdeef290aef0`。在前版上单独加入[共享出口分流](../../docs/bff-and-loading.md#新版站共用一个出口时)。线上 HTTPS 核对首页、公开列表、版本、Worker、新旧脚本、单读、正文和评论、缺头 403 和游客私有页 401。独立浏览器验证默认直连、开启加速后连续点帖及返回。切换前后 20 秒普通访问日志 210 条、BFF 日志 4 条，未见 5xx。未使用真实账号写入。主站配置未动。
- `2026.12.23.4` 对应 `a98f3b5bf0c35ddb`。在第三版上将文章聚合中的正文优先发出，浏览器入口脚本相同。两次均以 `fishpi-web` 预检并使用备用实例平滑切换，常驻实例恢复后入口配置摘要与发布前一致。第四次切换前后 20 秒普通访问日志 25 条、BFF 日志 6 条，未见 5xx。再次验证公网首页、列表、文章聚合、访客拒绝、版本和脚本，反馈健康及公开列表返回 200。回到第三版保留拥堵分流，回到第二版仅保留原聚合和默认直连。见[双访客对照](../../docs/bff-and-loading.md#双访客对照)。

**减少重启中断**。第三次发布首次使用备用实例接流。先在备用回环端口以 `fishpi-web` 启动通过预检的候选目录，核对首页、脚本、清单、BFF 和旧哈希资源。备份并核对新版站 Nginx 配置，只临时替换原来指向网站进程的三个上游端口，保留反馈代理及原有来源检查。用 `nginx -t` 验证后平滑重载，确认 HTTPS 入口已返回候选版本并等旧请求完成，再切换链接和重启网站常驻实例。核对常驻实例后还原原配置并复核摘要，再次校验及平滑重载，待公网检查通过且备用实例的请求完成后停止它。失败时保持可用实例接流，恢复旧链接和原配置。禁止失败重放。两个进程的短时计数独立，交接窗口应尽量短。回滚分支在本机模拟过，线上没有主动制造失败或中断长连接。

## 发布更新说明

1. 发布前根据上次上线以来的实际变化更新根目录 `release-notes.json`。每个新版本递增 `version`，同日第二次发布的序号用 2。将用户能看到的变更逐条写入 `changes`。检查是否仍沿用了上次发布的说明。原样回滚直接使用旧发布目录。
2. 用同一次 `npm run build` 产出的客户端和 SSR 整体切换。保留上一版带哈希的静态资源，避免选择「稍后再说」的用户打开其他页面时缺少脚本。不要从旧目录补拷 `sw.js` 或 `__fp/version.json`。
3. **切换前执行[权限预检](#切换前权限预检)**。通过后核对 `current` 仍指向预期旧版，再原子切换并只重启 `fishpi-website.service`。如果启动或健康检查失败，立即把链接切回旧版并重启网站，核对服务状态和线上版本。
4. 用 HTTPS 检查 `/sw.js` 返回 JavaScript，`/__fp/version.json` 返回 JSON，版本清单中的 `id` 与网页源代码中 `meta[name="fp-release"]` 的 `content` 和脚本中的版本标识一致。三者都应返回 `Cache-Control: no-store`，Nginx 或 CDN 不得覆盖。切换前后各保留一个标签页，确认旧页提示正确，延后不刷新，点击后保留路径、参数和锚点。
5. 首次接入前已经打开的旧页面还没有检查代码，首次访问新版后才能收到后续提示。回滚到接入前的构建时，清单可能返回 404，页面保留原状态。此 Worker 没有请求拦截逻辑，不会用缓存阻挡回滚。

## 切换前权限预检

**2026-12-16 故障记录**　发布 `2026.12.16.2` 时，解包后的 `package.json` 和 `package-lock.json` 属于 `yui`，权限都是 `600`。部署账号 `yui` 试启动成功，实际服务账号 `fishpi-web` 却读不到 `package.json`。Node 报 `ERR_INVALID_PACKAGE_CONFIG` 和 `permission denied`，网站短暂不可用。健康检查触发回滚。仅将候选目录中这两个文件恢复为 `644`，再用 `fishpi-web` 试启动，二次发布成功。

**每次发布都要检查最终解包目录**。先备好依赖、旧哈希资源和其他运行文件，再在新机上运行仓库中的 [preflight.sh](preflight.sh)。将脚本单独上传到站点目录外，或在服务器上用标准输入传入脚本。以下命令中的 `next` 是候选目录绝对路径，`release_id` 取自本次本地构建的 `dist/client/__fp/version.json` 中的 `id`，不要从待验目录反推。

```bash
set -euo pipefail
test "$(systemctl show fishpi-website.service -p User --value)" = fishpi-web
sudo -u fishpi-web -- /bin/bash -s -- "${next:?}" "${release_id:?}" < deploy/yui/preflight.sh
```

脚本检查目录访问权限、两个包清单、服务入口、构建文件和依赖链接，并用正式 Node 在随机回环端口试启动。它核对首页、Worker 和版本清单，退出时停止试跑进程。脚本不会切换链接、改权限或重启线上服务。**非零退出就停止发布**，必须将此检查与切换命令放在同一个遇错即停的流程中。

若复现上述问题，先用 `namei -l "$next/package.json"` 核对父目录和文件归属。确认是候选目录中这两个普通文件的权限问题后，以文件所有者执行 `chmod 644 "$next/package.json" "$next/package-lock.json"`，再完整运行预检。其他文件按报错单独排查。不要递归放宽权限，也不要修改共享依赖、凭据或线上目录。

## 旧机部署记录

使用服务器既有 Caddy 自动申请 HTTPS，独立 Node 24.12+ 运行时 `/opt/fishpi/runtime`，不替换服务器其他项目的 Node。将 Caddyfile 中的新域名块追加到服务器既有配置，验证通过后 reload，不能覆盖其他站点。

网站和反馈服务使用各自 systemd 系统用户，仅监听 127.0.0.1:5173/5174。发布产物位于 `/opt/fishpi/releases/<版本>`，`/opt/fishpi/current` 指向当前发布；反馈数据库独立保存在 `/var/lib/fishpi-feedback`，不随发布替换。源码和构建包不得包含 `.host`、环境文件、node_modules、本地 SQLite 或测试账号数据。

构建环境：`VITE_BROWSER_API_ORIGIN=https://fishpi.cn VITE_API_TARGET=https://fishpi.cn VITE_SITE_ORIGIN=https://new.fishpi.cn VITE_FEEDBACK_ENABLED=true npm run build`。上传客户端/SSR构建、public、server.js、server/、package*.json、feedback-service/src及其package*.json；服务器两个目录分别 `npm ci`（网站运行时依赖vite的loadEnv，所以不能省devDependencies），使用独立运行时的PATH。

安装两个 `.service` 至 `/etc/systemd/system/`，创建对应系统用户并授予反馈用户数据库目录独占写权限。`/etc/fishpi-feedback.env` 由 root 管理、权限600。反馈审核权限来自 Rhythm 的 `/api/v3/me`，先上线 Rhythm 的 `isAdmin` 字段。启动 `systemctl enable --now fishpi-feedback fishpi-website`。

当前浏览器直连fishpi.cn的v3 HTTP/WebSocket，本站v3转发已关闭；SSR仍直接访问该站，必要经典资源保留代理。现网必须已部署v3且认可该域名的认证来源策略；404或来源拒绝不能靠回退旧API绕过。`/feedback-api/v1` 走网站开关代理至独立反馈服务，提交、投票仅核验本机访客 Cookie。只有审核路径转发 Bearer，反馈服务向固定 Rhythm 地址逐次核验权限，站点 Cookie 不转发。

检查：HTTPS首页、静态资源、`/feedback-api/v1/health`、公开需求列表和v3端点。没有访客Cookie的写请求应401。禁止为部署验证写入真实需求或账号数据。

回滚：将current重新链接到保留的旧release，重启两个服务；数据库不回滚。如需恢复Caddy，使用更改前的备份并先validate再reload。日志：`journalctl -u fishpi-website -u fishpi-feedback`。数据库在线备份/导出/恢复见feedback-service/README.md，运行命令时使用反馈服务用户和独立运行时，备份不应放在public中。

## 2026-11-06 首次部署验收

发布目录：`/opt/fishpi/releases/20261106-015cd9a`。两个systemd服务均active并启用开机启动，端口仅回环监听；Let's Encrypt证书已签发。既有站点Caddy配置备份：`/etc/caddy/Caddyfile.before-fishpi-20261106-131408`。

生产构建与类型检查通过。公网HTTPS首页及抽查静态CSS 200，HTTP跳HTTPS 308；反馈health 200、公开列表200且为空、未登录提交401（未写入测试数据）；旧API 410。浏览器确认设置→需求反馈→查看需求列表正常打开弹窗。fishpi.cn及本站代理的captcha-options均404，登录和真实用户写操作未验收，不代表网站部署失败；需现网v3上线后复验身份恢复、来源策略和实时连接。

## 2026-11-06 更新至 fd9bb2c

当前发布目录切换为 `/opt/fishpi/releases/20261106-fd9bb2c`，保留上一版 `20261106-015cd9a` 供回滚，两个systemd服务均已重启并确认active。切换前在线备份为 `/var/lib/fishpi-feedback/backups/pre-fd9bb2c-20261106-140810.sqlite`，数据库路径及服务器管理员环境配置保持不变。上一版assets补入新发布以兼容已打开的旧页面。

生产完整构建通过；公网反馈health/公开列表及反馈页面200，抽查线上入口JS、共享chunk及HTTP模块与本地产物字节一致。浏览器确认新版分类页签、筛选区及设置内反馈弹窗；当前真实站点v3仍存在不可用情况并触发离线页，未执行登录、真实提交或投票。Caddy、上游fishpi.cn和证书配置未变；部署包排除.host和本地环境/数据库。

## 浏览器直连 Rhythm

生产构建设置 `VITE_BROWSER_API_ORIGIN=https://fishpi.cn`，浏览器HTTP和实时WebSocket直连fishpi.cn，不经过yui服务器v3代理；未设置时保留本地同源开发。SSR的读取仍使用VITE_API_TARGET，反馈浏览器API仍同源/feedback-api/v1，访客身份由反馈服务器本地执行。上传图床维持专用票据链路。需要fishpi.cn精确允许https://new.fishpi.cn的CORS/OPTIONS、credentials及实际Authorization/Content-Type/Idempotency-Key等请求头，并允许WebSocket Origin；不使用no-cors、不伪造Origin、不将令牌放入URL。生产站点不再提供v3转发，旧缓存客户端访问本站/api/v3返回410提示刷新。

2026-11-06 直连版本 `03c8ddb` 已发布到 `/opt/fishpi/releases/20261106-03c8ddb`；前版fd9bb2c保留，反馈数据库在线备份pre-03c8ddb-20261106-152021.sqlite。Caddy原配置备份为/etc/caddy/Caddyfile.before-direct-03c8ddb，本站v3入口已验证410，反馈health 200。HTTP/刷新/重连/实时直连专项及既有离线身份、正文断流、通知、文章实时专项通过，完整构建通过。上线直连HTTP模块与本地字节一致。浏览器登录页/重连仍失败；现网captcha-options虽200 JSON但无Access-Control-Allow-Origin，登录OPTIONS 404，跨域尚未放行，登录及真实写未验收。反馈/me服务器核验仍受服务器到fishpi.cn网络可达性限制，未改变信任模型。

## 独立访客模式更新

需求服务改用本地访客Cookie，已移除Rhythm身份网络依赖。更新包含数据库迁移2（仅新增visitor_sessions表），旧需求与投票保留，不按昵称认领。生产FEEDBACK_COOKIE_SECURE=true；FEEDBACK_ADMIN_IDS需guest:开头的本地访客ID，旧站点UID不会获得权限。发布前使用旧版storage.ts在线备份，再切换current、安装新版feedback unit并重启两个服务。SSR代理现在只转发fp_feedback_visitor Cookie及其Set-Cookie，不转发Rhythm Bearer/Cookie。

后端类型检查及2组真实HTTP集成通过；前端API/Pinia和真实SSR访客Cookie代理通过；全量101专项通过，后续补测迟到401不影响新访客。完整构建通过。本机临时库浏览器验收未登录提交→详情→支持→刷新保留→改反对→撤销通过，未向线上写入测试需求。

2026-11-06 已发布访客版 `1d12de6` 至 `/opt/fishpi/releases/20261106-1d12de6`，前版03c8ddb保留。迁移前在线备份：`/var/lib/fishpi-feedback/backups/pre-1d12de6-20261106-161831.sqlite`；feedback unit已安装新版，两个服务active。公网/session建立与Cookie复用通过，Secure/HttpOnly/路径属性检查通过；空表单返回422而不是身份503，表明本地身份链路通过，未向生产创建测试需求。公开列表200，新版浏览器表单展示访客提示且无需登录。数据库迁移版本2、integrity_check正常。

2026-11-06 UI更新 `e6c66bf` 已发布至 `/opt/fishpi/releases/20261106-e6c66bf`，包含排行榜、主页、会员及信息流样式。生产完整构建通过，线上TopView CSS和入口JS等4项资源与本地字节一致，浏览器总榜分类及卡片展示正常。两个Node服务及Caddy active，反馈health 200，数据库integrity_check正常；上线前备份`/var/lib/fishpi-feedback/backups/pre-e6c66bf-20261106-163537.sqlite`，前版1d12de6保留用于回滚，访客数据和管理员配置不变。未改动上游、认证或SSR网络配置，未提交生产测试需求。

2026-11-06 最新 UI `0d5f39b` 已发布至 `/opt/fishpi/releases/20261106-0d5f39b`，包含紧凑积分流水、收支标识、轻量刷新按钮及此前聊天界面调整。完整生产构建通过，积分页 JS/CSS 公网字节与本地产物一致，`/points` 和反馈 health 均 200，两个服务 active。切换前已在线备份反馈数据库（`backups/pre-20261106-0d5f39b-*.sqlite`），保留前版 e6c66bf 与旧 assets。未修改 Caddy、认证或防火墙；此前部署机访问 fishpi.cn 超时的 SSR 上游网络问题仍需独立处理，不能视为本次部署已修复。未执行生产账号或需求写入。

2026-11-07 已发布 `d7aa1ca` 至 `/opt/fishpi/releases/20261107-d7aa1ca`，包含精简签到、个人中心共用资料卡，以及 cardBg/userPoint/onlineMinute 的客户端与 SSR 适配。完整生产构建通过，公网签到和个人页 JS/CSS、包含共用资料卡的入口 JS 均与本地产物一致；`/points`、`/member/xysheep/medals` 和反馈 health 返回 200，两个服务 active。切换前已在线备份反馈数据库（`backups/pre-20261107-d7aa1ca-*.sqlite`），前版 20261106-0d5f39b 和旧 assets 保留。发布时 fishpi.cn 公开资料仍为原六字段，真实背景及公开统计需 Rhythm 对应更新上线；本次发布目标为 yui 网站与反馈服务。

## 2026-11-07 更新至 29559aa

已发布至 `/opt/fishpi/releases/20261107-29559aa`，包含首页五分钟公开数据缓存、统一清风侧栏、个人中心子页精简、鱼游改版及设置页统一排版。按本文生产变量完整构建，反馈服务类型检查通过；发布前的全量 106 项本机专项通过。网站与需求反馈服务分别安装锁定依赖并重启，Caddy 配置及上游保持不变，浏览器继续直连 fishpi.cn v3。

切换前反馈数据库在线备份为 `/var/lib/fishpi-feedback/backups/pre-20261107-29559aa-1793988294.sqlite`；当前数据库 `integrity_check` 为 ok，前版 `20261107-d7aa1ca` 和旧静态资源保留供回滚及旧页面使用。数据库、管理员环境配置与访客数据未替换，部署包未包含 `.host`。

公网首页、`/games`、`/settings`、`/member/Yui/medals`、反馈 health 及公开列表均返回 200。入口 JS、SettingsView 与 GamesView 的 JS/CSS 共五项资源与本地字节一致；浏览器确认新版设置分组、鱼游引导区、十个经典入口和二十条首屏社区卡片，无运行警告或错误。网站、反馈及 Caddy 均 active。服务器直读 SSR 已能返回内容，连续缓存命中样本约 0.03 秒；不代表所有用户访问时延保证。未执行真实账号登录、投票、提交需求或其他生产写入。

## 2026-11-07 前端更新至 a85489f

仅发布 website 至 `/opt/fishpi/releases/20261107-a85489f`，current 已切换，保留前版 `20261107-a4abefd` 与旧 assets 供回滚及已打开页面使用。按生产直连变量完成类型检查及客户端/SSR构建，仅重启 fishpi-website；feedback-service 从线上前版原样复制，反馈进程 PID 保持不变，数据库与环境配置未修改。未部署 Rhythm、未执行其数据库迁移。部署包未包含 .host 或环境文件。

公网首页、/cr、/games 与反馈 health 均为200；入口JS及三个共享模块与本地产物字节一致。浏览器确认新版紧凑首页、真实文章和排行正常显示。聊天外观新接口仍需 Rhythm 对应版本上线后才能保存，升级前历史无快照显示默认；未执行生产账号写入测试。

## 2026-11-07 前端更新至 1da4c4c

发布至 `/opt/fishpi/releases/20261107-1da4c4c`，包含经典首页默认布局、公共页面网络故障保留与重试、并发公共列表GET合并、聊天室输入区收起、专栏排版/本地阅读进度，以及此前私信窗口、自动已读、标题移除与游戏原图标修复。生产变量保持浏览器直连 https://fishpi.cn v3；完整类型/客户端/SSR构建通过。

只重启 fishpi-website；反馈服务从前版原样保留，进程PID未变，health正常，数据库与环境未修改；未部署Rhythm或执行其迁移。前版 `/opt/fishpi/releases/20261107-a85489f` 和旧assets保留可回滚。包内不包含.host或本地环境文件。

公网首页、/games、/column、/chat、反馈health均200；入口/共享模块及GamesView、ArticleListView、HomeView和两项原游戏图标共7项资源与本地字节一致。原始首页HTML确认经典默认，浏览器加载后显示60条文章链接、无读取告警或控制台错误；游戏10个原图标全部加载且保持新标签页。未执行生产登录、私信已读/发送、领取、投票或需求写入。


## 2026-11-12 发布 main 并迁移域名

main 应用提交 `0a16bc3` 已按新域名生产变量构建并发布至 `/opt/fishpi/releases/20261112-0a16bc3-new`。前版 `/opt/fishpi/releases/20261112-693ff3e` 及旧 assets 保留。只重启网站，反馈目录从前版原样复制，反馈进程 PID 1209600 未变，数据库与环境文件未修改；未部署 pet 分支或 Rhythm。

Caddy 主站改为 `new.fishpi.cn`，旧 `yui.fishpi.cn` 以 301 保留路径/查询跳转新域名。其他站点配置保持；Caddy validate 通过，Let's Encrypt 证书已签发。网站 systemd 的 VITE_SITE_ORIGIN 同步更新。备份分别为 `/etc/caddy/Caddyfile.before-new-20261112-0a16bc3` 和 `/etc/systemd/system/fishpi-website.service.before-new-20261112-0a16bc3`。

公网首页、登录、聊天室和反馈 health 为 200；首页 canonical 为 https://new.fishpi.cn/，入口 JS、两项共享模块及 v3-realtime 模块与本地产物字节一致。桌面 Chrome 与 iPhone 13 尺寸模拟均显示 72 个文章链接，无 pageerror；浏览器带 credentials 的跨域 captcha-options 返回 200/code 0，刷新预检允许新 Origin。网站、反馈与 Caddy 均 active。未登录真实账号，未验证新域名上的认证 WebSocket/付费/写入操作，也未进行手机真机验收。

完整生产构建通过。服务器 npm ci 的 jsdom/w3c-xmlserializer 测试依赖提示 Node 24.12 低于其 24.15 要求；网站运行检查正常，本次没有扩大范围升级共享服务器运行时。


### 旧域名退役

2026-11-12 用户确认旧域名 DNS 已删除，随后从服务器和部署模板移除 `yui.fishpi.cn` 站点/301跳转块，仅保留 `new.fishpi.cn`。Caddy 配置验证及 reload 成功，新域名首页 200；未修改 DNS 平台记录。更改前配置备份为 `/etc/caddy/Caddyfile.before-remove-yui-20261112`。

## 2026-11-14 前端更新至 af7af74

已发布至 `/opt/fishpi/releases/20261114-af7af74`，前版 `20261113-9befe8b` 和旧 assets 保留。包含首页工具独立成行、下载推荐恢复右侧排行上方，以及头像按显示宽度请求二倍像素。按本文生产变量完整构建，仅重启 fishpi-website；反馈目录原样保留，反馈进程 PID 1209600 未变，未修改数据库、环境配置或 Rhythm。发布包只包含构建与运行文件，不含 .host。

公网首页和反馈 health 均 200，抽查首页、下载推荐及排行榜 CSS 与本地产物一致。无登录 Chrome 验证首排最新两栏/下载与排行、第二行上下班时间和签到、第三行长篇；20px 头像实际 URL 为 /w/40，无横向溢出或 pageerror。未执行真实账号写入。

## 2026-11-14 前端更新至 7ec133c

发布目录 `/opt/fishpi/releases/20261114-7ec133c`，前版 `20261114-af7af74` 及旧 assets 保留。包含聊天室历史内存复用与连接共享、双井号话题引用、桌面紧凑工具栏/手机分行，以及清屏保留最近十条消息。生产直连变量完整构建通过，仅重启 fishpi-website；反馈服务 PID 1209600 未变，数据库、环境配置及 Rhythm 未修改。上传包不含 .host。

首次发布在 chown 权限检查处停止，未切换线上；随后使用已有 sudo 权限完成目录权限与原子链接切换。网站和反馈服务均 active，公网首页、/cr、反馈 health 返回 200；入口 JS 和聊天室 JS/CSS 与本地生产构建字节一致。未执行生产账号发送、领取或清屏交互测试。

## 2026-11-14 前端更新至 513c86f

发布目录为 `/opt/fishpi/releases/20261114-513c86f`，保留前版 `20261114-7ec133c` 与旧静态资源。包含图片复读折叠、最新消息前置及叠层气泡对齐、导航通知菜单和浮窗、话题标签与斜体行内代码引用，以及首页每列 20 条最新帖和工具行间距优化。

生产变量下类型检查、客户端与 SSR 构建通过，仅重启 fishpi-website；反馈服务 PID 1209600 未变，未修改 Rhythm、数据库及环境配置，发布包不含 .host。公网首页、聊天室、通知页和反馈 health 均返回 200；入口、HomeView、ChatroomView、NotificationsView 的 JS 与本地构建字节一致。未执行生产账号通知已读、聊天发送等写入验收。

## 2026-11-14 前端更新至 7edd995

发布至 `/opt/fishpi/releases/20261114-7edd995`，保留前版 `20261114-513c86f` 和旧 assets。包含首页资料、时间、签到三张工具卡重排及此前引用卡片、复读叠层、话题和头像缩图调整。生产直连变量完整构建通过，仅重启网站；反馈服务 PID 1209600 未变，数据库、环境配置和 Rhythm 未修改，发布包不含 .host。

公网首页、聊天室与反馈 health 返回 200，HomeView 的 JS/CSS 与本地产物字节一致。三卡桌面与窄屏交互已在发布前使用真实组件的隔离夹具验证；本次上线仅作只读 HTTP 与资源核验，未进行生产账号写入测试。

## 2026-11-14 前端更新至 e1f016d

发布至 `/opt/fishpi/releases/20261114-e1f016d`，保留前版 `20261114-7edd995` 及旧 assets。包含引用卡片统一与按消息 ID 在聊天室内定位，初次只加载目标前后各 5 条，不再弹窗；返回最新复用内存历史。

生产直连变量下类型检查、客户端与 SSR 构建通过，仅重启网站；网站和反馈均 active，反馈 PID 1209600 未变，未修改 Rhythm、数据库或环境配置，部署包不含 .host。公网首页、聊天室和反馈 health 均为 200，入口 JS、ChatroomView JS/CSS 与本地产物字节一致。桌面/窄屏交互已在本地隔离浏览器专项验证，上线只做只读 HTTP 和资源检查，未执行生产账号写操作。

## 2026-11-14 前端更新至 3fad76a

发布至 `/opt/fishpi/releases/20261114-3fad76a`，保留前版 `20261114-e1f016d` 及旧 assets。包含内页与经典/简约聊天室的侧栏 Tab、按需挂载和草稿保留，以及此前复读首条方向固定和紧凑引用摘要。

生产直连变量下类型检查、客户端及 SSR 构建通过，仅重启网站。网站与反馈服务均 active，反馈 PID 1209600 保持不变；未修改 Rhythm、数据库或环境配置，发布包不含 .host。公网首页、聊天室和反馈 health 返回 200，SidebarTabs JS/CSS 与本地产物字节一致。交互已在发布前通过隔离浏览器验证，上线仅作只读 HTTP 和资源核验，未执行生产账号写操作。


## 2026-11-14 前端更新至 63caf5b

发布至 `/opt/fishpi/releases/20261114-63caf5b`，保留前版 `20261114-3fad76a` 和旧 assets。恢复内页及聊天室顶部“我的资料”独立卡片和原折叠方式；其余模块改为单行文字 Tab，支持横向滚动与溢出箭头，取消重复标题行，保留设置排序、惰性挂载和草稿。

生产直连变量下类型检查、客户端与 SSR 构建通过，仅重启网站。网站、反馈均 active，反馈 PID 1209600 未变；未修改 Rhythm、数据库、环境或 Caddy 配置，发布包不含 `.host`、环境文件和本地数据库。公网首页、聊天室、反馈 health 均为 200；入口、SidebarTabs、SideBar 和 ChatroomView 的 7 项 JS/CSS 与本地产物字节一致。

线上游客 `/recent` 浏览器冒烟通过：资料卡在 Tab 上方、标签不含资料、配置齿轮唯一，折叠及下载/签到切换正常；1440px 和 390px 均无横向溢出或 pageerror。验证浏览器将自动认证恢复 POST 在本地拦截为 401，实际只发出 GET/HEAD/OPTIONS；未登录、未执行生产业务写入，未重验登录态聊天室交互。


## 2026-11-14 前端更新至 df3b93b

发布至 `/opt/fishpi/releases/20261114-df3b93b`，保留前版 `20261114-e64b675` 和旧 assets。首页与内页列表、普通及长篇详情统一置顶标记：永久置顶暖橙、限时置顶绿色，列表使用轻量底色与侧线，窄屏长标题正常换行。

生产直连变量下类型检查、客户端及 SSR 构建通过，仅重启网站；网站与反馈服务 active，反馈 PID 1209600 未变，未修改 Rhythm、数据库及环境配置，发布包不含 `.host`。公网首页、最新列表、聊天室和反馈 health 均返回 200；入口 JS、HomeView JS、ArticleFeed CSS 及 ArticlePinBadge CSS 与本地产物字节一致。深浅主题及 320–1440px 真实组件浏览器检查已在本地完成，上线仅做只读 HTTP 与资源核验。
