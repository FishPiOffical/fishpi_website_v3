# 衣橱纸娃娃

现行衣橱与大地图使用同一个 [Q 版人物组件](../../src/components/cultivation/CultivationAvatar.vue)。角色以玩家在 Rhythm 中保存的面容、穿搭和配色渲染。各方向共用 64 × 64 的脚底坐标，站姿和走路都能摘掉斗笠、佩剑或鱼篓。[正式素材与生成说明](../../tools/cultivation-art/README.md)

两名隔离测试角色已在本地 Rhythm 和 Chrome 中走查。衣橱保存后刷新，地图与衣橱在同一朝向显示相同的面容、配色和装备。点击地图后，服务器确认坐标才开始迈步。八个朝向均已实走，移动被拒绝时角色留在原格，断线重试复用原指令。手机截图使用 390 像素触屏模拟视口。

[地图实走动图](screens/q-map-walk.gif) · [桌面衣橱](screens/q-wardrobe-desktop.webp) · [手机衣橱](screens/q-wardrobe-mobile.webp) · [桌面地图](screens/q-map-desktop.webp) · [手机地图](screens/q-map-mobile.webp)

### 初版试衣镜

早期静态版本仍可[离线试穿](paperdoll-preview.html)。[三种造型对照](screens/paperdoll-faces.webp) · [初版桌面衣橱](screens/paperdoll-desktop.webp) · [初版手机模拟视口](screens/paperdoll-mobile.webp)

## 初版静态图层规格

[像素原图目录](../../public/images/cultivation/paperdoll/)的 21 张 PNG 全部使用 64 × 96 透明画布，坐标原点在左上角。导出时保留整张画布，避免换部件时人物移动。站姿朝画面左侧，双脚落在 y=89 附近。绘制顺序如下。

| 从后到前 | 原图 | 对齐位置或规则 |
| --- | --- | --- |
| 鱼篓 | basket.png | 背在人物右后侧，鱼尾从衣袖旁露出 |
| 身体与衣装 | traveler 或 robe，分别有三种肤色 | 身体包含脖子、手和靴子。肤色同时作用于头部和露出的手。衣袍色遮罩 robe-dye.png 只覆盖布料 |
| 脸型和肤色 | face-{shape}-{skin}.png，共 6 张 | 下巴位于 x=31、y=29 附近 |
| 眉眼 | eyes-calm.png、eyes-keen.png | 双眼共用 y=21 附近的基准线 |
| 头发 | hair-knot.png、hair-short.png、hair-silver.png | 发际线在眉眼上方，鬓发可覆盖耳侧 |
| 佩剑 | sword.png | 剑柄在 x=25、y=50 附近，握持处留透明像素让手指露出 |
| 斗笠 | hat.png | 笠檐在眉线上方，捏脸特写单独隐藏斗笠 |

人物原尺寸适合同图名片，衣橱以整数倍率放大像素。面部特写从同一组图层裁出。可选的两种脸型、三种肤色、三种发型、两种眼神共 36 种面容，与四个可分别穿脱的部件独立组合。

## 美术来源

身体、素色道袍、斗笠、鱼篓和潮生剑的底稿由内置 ImageGen 生成。参考现有素色道袍、烟波钓客及潮生剑手绘图，按以下绘制要求制作，再拆分到统一像素网格。脸型、肤色、眉眼和发型按共用锚点逐像素制作。

> 画一张透明背景的修仙游戏像素素材表，三列两行。上排是穿素色练功短衫的修士、同姿态的青绿道袍修士、单独的竹斗笠。下排是露出鱼尾的竹编鱼篓、剑柄在右上且剑尖朝左下的潮生剑，最后一格留空。人物全身、同向站立，统一轮廓和明暗，不带文字、地面和投影。

## 地图走路样片

[八方向步态与休闲配饰试做](eight-way/README.md)包含常规身形及 Q 版人物的走路动图、开源出处和制作配方。正式版沿用了右侧 Q 版样片的身形和步态。
