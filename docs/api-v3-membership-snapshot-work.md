# 公开昵称样式和首屏缓存

## 当前协议（2026-12-13）

- 用户站使用 `GET /api/v3/membership/nickname-styles`，SSR 和浏览器都以 `credentials: omit` 请求。接口返回当前实际生效的公开样式，只包含用户 ID 和颜色、粗体、下划线。样式缺失不能作为会员状态或权益的依据。匿名作者不渲染身份组件。
- 首次响应包含 `version`、`maxAgeMs`、`unchanged: false` 和 `list`。后续传 `?version=<64 位小写十六进制版本>`。内容不变时返回 `unchanged: true` 和新的有效时长，省略名单。只要展示内容变化，即使会员人数一致也会改变版本。
- Rhythm 长期复用查询结果，开通、配置、停用、档位和账号状态变更触发进程内失效，最近一位会员到期会缩短有效期。跨进程写入和直接改库由一小时后的首次读取重建兜底。旧接口 `GET /api/v3/membership/styles` 仍需登录，保留 30 秒上限，不作为游客回退。
- 网站 SSR 进程按上游共享公开数据，在有访问时按 `maxAgeMs` 校验，最长五分钟。并发请求合并，空闲不轮询。首屏加载并行执行，样式最多等待 350 毫秒，慢请求可继续填充缓存。失败只显示普通文字，已过期的颜色不继续使用。
- 每次渲染只把当前页实际出现的 ID、样式和剩余有效时长放进初始数据。已读取但没有样式的 ID 记为 `null`。浏览器先还原相同首帧，再扣除启动耗时，不用手机时钟和服务器时钟直接相减。
- 首屏子集之外的新昵称按可见性触发一次完整公开读取，之后站内跳转复用。到期移除样式，只有可见昵称才触发合并校验。读取失败退避 30 秒到 5 分钟。公开样式仅存内存，换号清理用户名映射和未完成的身份解析。本人开通或保存展示设置后立即清理当前页面的样式缓存。

## 发布顺序与验收

先发布 Rhythm，再发布 website_v3。无表结构变更。旧客户端仍可继续使用登录接口。前端回滚可以独立进行。

1. 在本地执行 `npm run build`，再运行 `node tools/vip-nickname-browser-test.mjs` 和 `node tools/vip-nickname-browser-test.mjs --slow`。需要 Chrome 与 Playwright，可用 `PLAYWRIGHT_MODULE` 指定模块位置。脚本独占本机 5173 端口，业务请求由本地测试服务响应。
2. 在已更新前后端的测试环境，用电脑和手机分别以游客、登录用户身份刷新首页，检查排行榜首次显示即带样式，恢复登录时颜色保持。查看 HTML 确认无其他页面用户的样式和身份数据。
3. 进入完整榜单，确认新昵称能补读且不带凭据。已有快照在有效期内复用，过期校验未变化时无名单。可在本地运行 `node --import ./tools/ui-test-imports.mjs tools/v3-ssr-nickname-styles-test.mjs` 验证并发、改色、临近到期和读取失败。
4. 通过测试账号改色，检查当前页立即重读，其他页面在下次版本校验后更新。测试停用和自然到期后颜色消失。勿使用真实账号开通或扣费。

## 历史记录（2026-11-06）

下列记录对应原登录接口，当前用户站以上述公开协议为准。

### 原实现文件

website_v3：`src/api/v3-membership-styles.ts`（完整/条件响应解码）、`src/composables/useVipNickname.ts`（共享快照/可见校验/身份清理）、三个`tools/v3-membership-style*-test.mjs`及`tools/helpers/membership-style-fixture.mjs`；README/AGENTS/迁移记录同步。

Rhythm：`ApiV3MembershipStyleProcessor.java`、`ApiV3MembershipStyleQueryService.java`、`util/MembershipStyleCache.java`、`cache/MembershipCache.java`、`MembershipMgmtService.java`；`ApiV3MembershipStyleTest.java`/专项runner及API/AGENTS/本记录同步。PC/mobile皮肤不改；旧全量接口不改。

### 原验证与限制

- website类型、客户端及SSR完整构建通过；完整v3专项105脚本通过。专项覆盖500昵称共享一份名单、缺省ID无额外读取、null未知、同版本确认/同人数改色、租期清CSS、屏外无轮询、身份/失效迟到、退避、HMR/退出清计时器。
- Rhythm使用Java25隔离javac + 实际Dispatcher/Auth/SQL/DTO、SQLite夹具：新快照7组通过，原会员读取7组回归通过。实际MembershipCache本地缓存put/remove的失效及相同内容不失效已运行；候选/输入预算与DB错误已覆盖。没有执行Maven或改真实数据。
- 浏览器使用实际Vue昵称组件/API/helper + 本机HTTP夹具（2秒lease用于缩短等待）：150用户/2会员只下载一份，未变化仅版本确认，同人数改色后第二次下载并显示新色。截图 `/tmp/fp-membership-snapshot-browser.png`。这是浏览器协议/组件验证，不冒称运行了新Java或真实MySQL链路。
- 鉴权/非法参数已过实际中间件隔离测试；不新增匿名路由、viewSkips、Cookie/apiKey回退、静态CDN资产、上传/下载路径、模板或JS生成产物。真实BeforeRequest黑名单/首访验证码/解封、真实MySQL/多节点及PC/移动设备仍需按下述步骤人工验收，不默认通过。
