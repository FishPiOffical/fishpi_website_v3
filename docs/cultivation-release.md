# 灵宠修仙首版 · 界面、原画与验收

从鱼游入口进入 `/cultivation`。洞府首屏依次显示境界、同行灵宠和当前能做的一件事。七个玩法页共用同一套界面。地图、旅程、装备和药品的名称、角色身份和实际结算仍来自 Rhythm。[玩法与数值](cultivation.md)

## 美术清单

下表文件均在 [public/images/cultivation](../public/images/cultivation/) 内。首版有 98 件原画、两张衣料染色遮罩和一张适配窄屏的洞府图。物资先后接入 25 枚基础图标和 3 枚地方药材图标；丹药另增养元、金甲和采芝三枚原画。山水用青绿矿物色和赭石岩面，图标用工笔轮廓。原画由内置图像生成工具绘制，发布时按用途导出为 WebP。[首批原画与绘制提示](cultivation-art/briefs.json)

| 素材 | 文件命名与数量 | 可在哪里看到 |
| --- | --- | --- |
| 洞府、丹炉 | `abode`、`abode-small`、`furnace` | 洞府首屏和鱼游入口共用洞府图，丹房使用丹炉 |
| 地图、魔兽 | `map-{境}` 共九张，每图各有 `monster-{境}-normal` 和 `monster-{境}-elite` | 5×5 历练地块、掉落预览、战斗与收藏 |
| 丹药与品质 | `pill-{丹方}` 十二枚，每种丹药四品共用原图，下品银灰光、中品青玉光、上品紫光、极品金光 | 丹房、行囊、渡劫调息 |
| 灵植与兽材 | `materials/herb-{境}`、`materials/beast-{境}` 各九枚 | 九境掉落预览、历练战报、丹房和炼器用料 |
| 地方药材 | `materials/dew` 叶上清露、`materials/grit` 矿砂、`materials/marrow` 兽髓切面，各一枚；本地材料名与境阶随物品展示 | 地图物产、丹房用料与行囊 |
| 药引与补给 | `materials/catalyst-{品}` 四枚，`materials/stones` 灵石、`materials/food` 兽粮、`materials/legacy` 旧主材 | 备料合成、历练收获、灵宠喂食 |
| 战斗装备 | `gear-bamboo-sword`、`gear-linen-robe`、`gear-wood-seal`、`gear-tide-sword`、`gear-rain-robe`、`gear-tide-seal` | 坊市、器室、衣橱与试剑台 |
| 两套衣装 | `outfit-robe`、`outfit-fisher`，每套另有对齐的 `-mask` | 洞府、试穿、衣橱和同图道友名片；染方改变衣料，保留头发、鱼篓与斗笠 |
| 山海旅行画页 | `page-{境}-foot`、`page-{境}-pet`、`page-{境}-cart`，合计 27 幅 | 驿站选路、首次旅行手记与洞府装裱；真实同行与坐骑记录另行展示 |
| 灵圃 | 每境各有 `seed-{境}` 与 `flower-{境}`，共 18 件 | 地图采种、灵圃与染坊 |
| 宗门收藏 | `guild-0` 百草堂、`guild-1` 听涛阁、`guild-2` 观星台 | 本门丹坊与个人已炼制收藏 |

境阶编号从 0 到 8，对应青竹谷、云栖山、赤霞岭、碧落泽、流光原、太虚境、星罗海、九霄台、天门墟。丹药的目录键为 `qi` 聚气、`spirit` 聚灵、`barrier` 破障、`entry` 引境、`guard` 护劫、`violet` 紫霄护劫、`recovery` 归元、`heal` 回春、`treasure` 寻珍、`mend` 养元、`ward` 金甲和 `forage` 采芝。引境丹名称按目标境界显示。

## 七个页面的浏览器截图

桌面为 Chrome 1440×980、浅色；手机为同一浏览器 390×844、深色触屏模拟。两组均读取隔离 Rhythm 与 MySQL 8.4。浏览器登录由本地测试身份提供，按本次约定跳过实体手机。

| 页面 | 桌面 | 手机模拟 |
| --- | --- | --- |
| 洞府 | [洞府与引导](cultivation-art/screens/desktop-abode.webp) | [洞府与引导](cultivation-art/screens/mobile-abode.webp) |
| 丹房 | [药效与材料](cultivation-art/screens/desktop-alchemy.webp) | [药效与材料](cultivation-art/screens/mobile-alchemy.webp) |
| 行囊 | [实际药效](cultivation-art/screens/desktop-inventory.webp) | [实际药效](cultivation-art/screens/mobile-inventory.webp) |
| 炼器坊 | [积分坊市](cultivation-art/screens/desktop-equipment.webp) | [积分坊市](cultivation-art/screens/mobile-equipment.webp) |
| 大地图 | [九境历练](cultivation-art/screens/desktop-map.webp) | [九境历练](cultivation-art/screens/mobile-map.webp) |
| 山海驿站 | [选路与手记](cultivation-art/screens/desktop-station.webp) | [路线选择](cultivation-art/screens/mobile-station.webp) |
| 宗门 | [丹坊与收藏](cultivation-art/screens/desktop-guild.webp) | [宗门主题预览](cultivation-art/screens/mobile-guild.webp) |

## 2026-11-28 验收结果

| 场景 | 结果 |
| --- | --- |
| 从炼气到筑基 | 新角色在桌面实际开启巡猎、进入指向筑基丹的丹方、开炉、服用并成功突破。验收在隔离库推进两段巡猎时间，四笔写入均由 Rhythm 结算。[突破记录](cultivation-art/screens/foundation.webp) |
| 九境回顾与旧档 | 覆盖九种突破目标和调息状态，旧档只显示可核实的到达时间。飞升测试号能回顾十个节点及收藏，包含八个日期未知的节点。八次并发同键突破只记一条新日期。[飞升回顾](cultivation-art/screens/ascension.webp) |
| 灵宠、驿车与搭子 | 两个浏览器账号完成云栖山驿车首游。中断应邀回执后用原键核对，双方各收录一页；重游接受、婉拒、离页再回来、换号清理均通过。从宠物家园、停车场、搭子页返回驿站，可查看对应路线和有效目的地。[首游手记](cultivation-art/screens/first-trip.webp) |
| 积分坊市、装扮与试剑 | 桌面及触屏模拟均完成免费试打、换色预览、兑换、装备并重读结果。两套衣装的染色遮罩仅覆衣料。试剑前后的积分、药品和领奖次数一致。[试打战报](cultivation-art/screens/trial.webp) · [衣装试穿](cultivation-art/screens/try-on.webp) |
| 图片、弱网与布局 | 101 个发布文件逐一实际解码；98 件独立原画、两张遮罩及一张窄屏主图全部可读。透明图标均保留透明通道。七页两种尺寸的可见图片全部加载，页面没有横向溢出及脚本错误。另行拦截图片、使用隔离内存回执，验证 25 格地图、炼丹、衣橱和驿站操作仍可用。 |
| 数值 | 按实际服务端规则复现普通/紫霄护劫备丹 41/62 有效小时。飞升模拟为最优约 744.74 天；每天有效巡猎 19.2 小时、每日处理一次突破的全首过及全保底情景分别为 1,053 和 1,077 天。 |
| 构建和专项 | 玩家端类型检查与客户端、SSR 构建通过，产物包含全部素材。六个修仙专项全部通过。整站 v3 共 127 项，通过 114 项，13 项失败的名称和错误特征均与改动前记录一致。Rhythm 全量 Java 编译、8 组后端专项和 16 项 API 文档生成测试通过。 |

首次安装修仙模块须先按 [上线对照](cultivation.md#上线对照) 执行原有统一 SQL。境界历程随角色存档及突破事务保存。本次在本地分支交付。

## 地方丹方验收

| 操作 | 本地实测结果 |
| --- | --- |
| 在青竹谷巡猎 2 小时，转云栖山 2 小时，再回青竹谷 2 小时 | 青竹谷共得 2 露、1 砂，云栖山得 1 露。旧档的草药、兽材和旧主材保留原数。 |
| 在青竹谷领满当天的普通怪奖励再打一场 | 前六场各得一份竹狼灵髓，第七场没有新增兽髓。极品采芝丹在有奖奇遇多采 8 份，次数领满后再次探索会保留药效。 |
| 独行服丹后先打普通怪，再迎战狼王 | 金甲丹保留到狼王实际反击。战外服用极品养元丹时，1,000 气血上限的角色从 500 回复到 950。 |
| 桌面 Chrome 打开丹房，切换凝露方，开炉后到行囊服药 | 在 1000×800 和 960×740 两个窗口，开炉按钮均位于首屏。选方只更新用料和炉费。用同一请求重试时，材料和药引只扣一份炉次。 |

服务端覆盖九图各自的 12 种丹药和 3 张可选地方方。隔离 MySQL 8.4 的旧表连续执行两遍药材迁移后，三列均只建立一次。主线备丹仍为 41／62 小时，三种飞升情景仍约为 745／1,053／1,077 天。
