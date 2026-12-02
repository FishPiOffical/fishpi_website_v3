# 灵宠修仙人物立绘

## 衣橱平面立绘

衣橱的全身镜和捏脸镜都读取玩家保存的脸型、肤色、眼形、瞳色、发型与发色。「个人设置 → 个性化 → 灵宠修仙」和衣橱可以切换男款、女款，两处共用账号款式。初次读取的旧账号使用男款。可以在[本地试衣镜](http://127.0.0.1:5173/cultivation/preview/chibi)免费比较全部衣装，试衣镜的试色只用于预览。

| 衣装 | 男款 | 女款 |
| --- | --- | --- |
| 青篁行者 | 深竹绿斜披、护腕和云履 | 淡竹纹长披、束腰和交叠的长摆 |
| 烟波钓客 | 厚蓑衣、短褂和绑腿 | 短蓑披肩、靛蓝长衣和分片裙摆 |
| 素色道袍 | 月白宽袖、青灰束带与玉坠 | 雾青叠领、长袖和浅绛垂带 |
| 练功短衫 | 靛蓝窄袖、短打和缠腿 | 青墨短褂、斜腰带和束腿靴 |

原画以 768 × 1152 透明画布对齐。身体、可染布料和头部独立绘制。钓客背着斗笠，竹编、蓑草与鱼篓保留原画色。练功服用手套收住袖口，素色袍双手收袖。换装与染衣时，头部继续使用相同的捏脸参数。[八套衣装实拍](screens/layered-wardrobe.webp)

烟波钓客在背包、坊市试穿与人物名片都使用对应款式。旧版单张钓客图已移除。[烟波钓客男女款实拍](screens/layered-fisher.webp)

### 洞府、地图与聊天室

洞府、人物装备、炼器坊、坊市试穿和衣橱都按本人账号款式绘制。站姿使用 768 × 1152 底图，坐姿使用 768 × 724 底图。八套衣装各有盘坐原画和染色、肤色遮罩。打坐时合眼，起身后恢复玩家选的眼形和瞳色。[阵盘实景](screens/layered-meditation.webp)

大地图使用同一人物的小幅立绘。服务器确认移动后，人物移向目标地块，向西翻面，身旁的小箭头标出八个方向。地图小像、道友名片和新旧聊天室都按目标角色的公开款式显示。持有旧存档的角色也能显示对应时装。使用固定时装的玩家只公开基础面容，留在本人衣橱的捏脸供下次换装使用。[青竹谷同图道友](screens/layered-map.webp)

### 早期整张原画样板

最初用两张完整插画试验构图和取景。保留了[青篁行者](../../src/assets/cultivation-portraits/bamboo.webp)与[烟波钓客](../../src/assets/cultivation-portraits/fisher.webp)两张原稿，供后续补画时参考。

<details>
<summary>两套立绘的生成提示词</summary>

**青篁行者**

Use case: stylized-concept. Create one finished full-length 2D character key illustration for the Chinese xianxia social game 灵宠修仙, outfit 青篁行者. It is a beautiful, lively illustrated PERSON, a fictional young adult East Asian wandering cultivator (early twenties), charming androgynous, airy and approachable, understated quiet confidence. Subtly stylized storybook proportions around five heads tall; youthful oval face with cheek structure, slim natural almond-shaped dark tea eyes with small pupils, delicately asymmetric eyebrows, defined nose bridge in two soft strokes, subtle half-smile in one corner, warm matte skin with a hint of sun at cheeks. Deliberately very far away from bobbleheads, porcelain dolls, 3D figurines, shiny ball eyes, plastic skin and tiny stiff feet. Green-and-blue mineral pigment Chinese ink-and-color illustration, exquisite fine gongbi brushwork for face and hands, variegated warm ink lines, fine dry-brush texture and gently opaque gouache flats in cloth. Design the pose as if the traveler has just paused on a walk and is turning to listen: relaxed shoulders, one leg bearing weight, the other slightly bent, torso three-quarter, face turned almost towards us; one hand gently gathering a cloak lapel at chest, other rests naturally at side. Confident, appealing silhouette. Soft black long hair half tied with a single jade bamboo pin and faded vermilion ribbon, a few loose sidelocks show movement but never hide the face. Recognizable outfit: off-white cross-collar inner robe, celadon and deep forest outer traveling layers, asymmetric short bamboo-leaf-patterned shoulder cloak in deep jade, restrained ochre piping, a tiny cinnabar belt knot, woven trouser guards and ink-blue fabric boots. Fabrics drape with a long sweeping diagonal and believable gravity. Heirloom-quality fantasy game art, readable face at chest-crop as well as beautiful full ensemble. Limited, sophisticated earthly colors, restrained ornament; no golden magic aura, weapons, animals, typography, signature, frame, white paper, background scenery, cast shadow, decorative marks or floor. Actual transparent alpha BACKGROUND. One figure only, crisp self-contained silhouette, sufficient headroom and space around both boots and trailing fabric, portrait vertical canvas, compose the whole body large in frame.

**烟波钓客**

Use case: identity-preserve. Image 1 is both the identity and style reference and the edit target for an actual 2D video game wardrobe. Repaint ONLY the costume for the same illustration, the same young adult traveler now wearing 烟波钓客, a traditional lower-Yangtze angler's complete traveling outfit. Deliver a single full-length transparent cutout. Preserve the exact character identity, the face as faithfully as if the face layer was untouched: same delicate almond eyes, lids, nose, jaw, warm matte complexion, expression and direction of gaze. Preserve the same dark swept hairstyle, signature small faded red ribbon, same head position and height on this 2:3 canvas, near-frontal three-quarter face and pose (one hand at the chest holding the cape), body proportions, right and left feet and fine Chinese gouache-and-ink character-design finish. Outfit change must be striking even as a thumbnail: a wide sloping handwoven straw conical hat worn tilted back, forehead and eyes in light clearly visible beneath it; naturally layered short tawny straw rain cape with strong sawtooth silhouette, short indigo and blue-green crossed lapel tunic, travel trousers with wrapped shins, woven straw sandals, simple braided belt and small naturally worn bamboo fish creel hanging at the character's free hip. Color blocks of reed straw, lake indigo and a little terracotta, subtle weathering, assured readable varied brush lines and fine drawing in the face. Keep the face attractive, relaxed, human, and the eyes SMALL; no porcelain, plastic, mask, toy, pixel art, oversized eyes or bobblehead look. No green long bamboo cloak, no weapons, fishing rod, extra figures, words, labels or accessories in the background. Silhouette wholly on canvas from hat to sandals, single figure. All pixels outside the actual person and garments must be transparent, no surrounding glow/color washes/ink clouds, no backdrop/floor/shadow/gradient.

</details>


## 早期手绘与像素对照样板

早期样板曾用两面镜子比较手绘、48 格和 64 格像素画。实拍保留了相同装扮在全身镜和青竹谷地图上的对照。[实拍对照](screens/chibi-forge-wardrobe.webp)

参考版本是 [Icy 的 chibi-forge `e509e17`](https://github.com/icywang11/chibi-forge/tree/e509e17baacb06c3cfd23525879771f175280459)。其生成流程使用人物特征描述生成整张立绘，以小网格处理和最近邻缩放输出白底 PNG。这里借用大头身比例与像素网格思路，在原有透明角色图层上重画低分辨率眉眼和嘴部，按肤色、发色、瞳色和染料选取色阶。预览由浏览器本地绘制，无需上传照片或配置生成密钥。[上游许可证](chibi-forge-LICENSE.txt)

## 早期八方向手绘版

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
