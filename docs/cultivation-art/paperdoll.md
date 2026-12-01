# 衣橱纸娃娃

## 手绘与像素对照样板

开发服的[试衣双镜](http://127.0.0.1:5173/cultivation/preview/chibi)可以免登录试穿四套衣装。左镜显示手绘，右镜在 48 格和 64 格间切换。两面镜子使用同一套面容、配色、朝向和步态；切到「青竹谷地图小像」可对比缩小后的辨识度。登录本地玩家站后，也能在人物衣橱的「试衣镜画风」用已有角色比对。画风选择仅在试穿期间有效。[实拍对照](screens/chibi-forge-wardrobe.webp)

参考版本是 [Icy 的 chibi-forge `e509e17`](https://github.com/icywang11/chibi-forge/tree/e509e17baacb06c3cfd23525879771f175280459)。其生成流程使用人物特征描述生成整张立绘，以小网格处理和最近邻缩放输出白底 PNG。这里借用大头身比例与像素网格思路，在原有透明角色图层上重画低分辨率眉眼和嘴部，按肤色、发色、瞳色和染料选取色阶。预览由浏览器本地绘制，无需上传照片或配置生成密钥。[上游许可证](chibi-forge-LICENSE.txt)

## 当前手绘角色

坊市试穿、衣橱、大地图和 Q 版道友名片共用[人物组件](../../src/components/cultivation/CultivationAvatar.vue)。四种脸型、五种肤色、七种发型和五种眼形可搭配出 700 种基础面容。每种发型都能自选发色，每种眼形都能单独设置瞳色。头发保留发丝高光，眼睛保留眼白和瞳仁。笑眼合起时收起虹膜，换回睁眼款就能看到所选瞳色。[衣橱选色实景](screens/face-colors.webp) · [正脸、斜脸与侧脸调整前后](screens/face-proportions.webp) · [衣橱造型一览](screens/illustrated-looks.webp)

切换发型或眼形时沿用自选颜色。点「恢复原发色」或「恢复原瞳色」可单独恢复该款原画配色，再点「保存装扮」写入角色存档。旧存档直接使用原画配色。[桌面衣橱](screens/illustrated-wardrobe.webp) · [手机衣橱](screens/illustrated-wardrobe-mobile.webp) · [地图实景](screens/illustrated-map.webp)

捏脸镜显示正面胸像，衣领、披肩和染色取自正在试穿的装扮。试穿烟波钓客时，捏脸镜会暂时隐藏斗笠，方便看清眉眼。回到全身镜，角色仍戴着斗笠。选脸型时，小图从前额画到下巴；选眼神时，横向特写同时显示双眉、两眼和自己选的瞳色。[面部精修前后实拍](screens/face-comparison.webp)

[头部画稿](../../src/components/cultivation/illustratedHead.ts)包含前、侧和后视图的发束、发饰与五官；[衣物画稿](../../src/components/cultivation/illustratedBody.ts)负责衣纹、配饰、前后遮挡和四肢步态。两者用同一套肤色绘制脸、颈与手。绘制以 256 × 256 为坐标，按显示密度输出。每个朝向有站姿和十二帧步态。在地图上服务器确认移动后才开始迈步，开启减少动态时直接到达。试衣镜的水榭背景使用独立 WebP。

十二帧步态分两行绘制，大试衣镜在高分屏上能保留衣缘和发梢的细节。地图与聊天室沿用同一套人物画稿，经典聊天室的独立绘图脚本由 Rhythm 的 `tools/build-classic-cultivation-art.mjs` 生成。

用桌面 Chrome 和 390 像素宽触屏视口联调了两个本地 Rhythm 测试账号。新面容保存、刷新、另一账号的旧面容，以及八个朝向的实际移动均已核对。画稿在 Chrome 正面实绘得到 700 幅不同的面容。

素色道袍有交领长袍和宽袖，练功短衫有窄袖和束脚裤。烟波钓客有成层的蓑草、交领短褂、束脚裤、绑腿和草靴，斗笠与鱼篓随套装穿戴。染方改变钓客衣裤的布色，蓑草和鱼篓保留本色。旧版只保存斗笠或鱼篓的搭配也能直接显示整套。三套都可选配潮生剑。[实机三套衣装对照](screens/outfit-sets.webp)

## 早期八方向像素版

上一版由 SpriteKiln 图集提供人物图层。[图集重建方法](../../tools/cultivation-art/README.md) · [地图实走动图](screens/q-map-walk.gif) · [桌面衣橱](screens/q-wardrobe-desktop.webp) · [手机衣橱](screens/q-wardrobe-mobile.webp)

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

[八方向步态与休闲配饰试做](eight-way/README.md)包含常规身形及 Q 版人物的走路动图、开源出处和制作配方。上一版的八方向像素造型沿用了右侧样片的身形和步态。
