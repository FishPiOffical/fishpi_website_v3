# 八方向纸娃娃试走

这次在游戏外试做了两位钓客，验证能否沿用开源人物和走路动作，把绘制时间留给本地衣装和渔具。[打开同方向走路对比](compare.gif)，左边是常规身形，右边是圆脸短腿的 Q 版。两份动图都可以离线观看。

| 样片 | 复用的部分 | 针对修仙制作的部分 |
| --- | --- | --- |
| [Sprite Studio · 持竿漫步](walk.gif) | 程序化人体、关节、迈步与摆臂、分方向渲染 | 交领衣襟与下摆、斗笠、斜背鱼篓、竹钓竿和浮漂 |
| [SpriteKiln · Q 版钓客](kiln/walk.gif) | CC0 人体骨架、脸和头发套件、行走循环 | 圆脸短身、步幅、后仰斗笠、鱼篓、挂浮漂的竹竿与青绿衣料 |

地图小人优先考虑 SpriteKiln 的 Q 版身形。美术可以在一份 YAML 中描述道具的形状，并指定它跟着头、腰或手移动。导出后，网页只需要按朝向播放图片。Sprite Studio 的 JS 生成器也可离线使用，适合精细调整浮漂、领口、肩带这类细节。

## 试了什么

Sprite Studio 每个方向八帧，每帧 64 × 96。镜头每次转 45°。单独渲染素装、戴斗笠、背鱼篓、持钓竿和全套五种穿搭。五组各有 64 张不同的帧，单件相对素装在所有 64 帧都有可见变化。鱼篓一直挂在人物左后腰，右手始终持竿。回头时从背后能看到篓口，正面由身体挡住一部分。完整组合已导出为 [透明 PNG](walk.png)，从上至下八行依次为南、东南、东、东北、北、西北、西、西南。横向八格形成一个循环，每格 120 毫秒。

SpriteKiln 的 Q 版调大头部、缩短四肢和步幅，抬起斗笠前檐露出眉眼。样片采用 64 × 64 帧，八个方向、每向八帧，模板步态每帧 100 毫秒。打开[人物配方](kiln/fisher.yaml)可看到斗笠、鱼篓和钓竿各自挂在哪根骨骼上，[透明图集](kiln/fisher.png)里有完整的 64 张姿势。两套原始步频不同，对比动图统一每帧 120 毫秒。配色和挂件会随身体接受同一套光照。

现有衣橱展示 64 × 96 的静态人物，保存四个衣件开关和捏脸选项。接地图时可以继续读取这些选项。旧版眉眼和衣服只有一个朝向，动态模型仍需逐项对应脸型、肤色、发型、眉眼和染色，潮生剑也需要自己的外形。当前两个样片都只演示行走与道具。

第一批固定搭配可以提前渲染，地图按角色选用。增加自由混搭时，还需保证摘掉帽子有完整头发、移开背篓有完整衣服。Sprite Studio 导出的可见分层只含这次穿搭中露出来的像素，隐藏前景层会露出空洞。适合从原模型按组合重新渲染，或制作完整底图与专门的遮挡数据。

## 两个候选的源码与许可

- **Sprite Studio** 使用了固定版本的 core、model、pose、build、render 五个模块的程序化生成能力。[人物模型](https://github.com/zenith4eva/sprite-studio/blob/8184a8d8eb8d8112223f9aac9c3dea2a76096a55/js/model.js) · [步态与关节](https://github.com/zenith4eva/sprite-studio/blob/8184a8d8eb8d8112223f9aac9c3dea2a76096a55/js/pose.js) · [分层渲染](https://github.com/zenith4eva/sprite-studio/blob/8184a8d8eb8d8112223f9aac9c3dea2a76096a55/js/render.js)。程序由 zenith4eva 以 MIT 许可发布，分发其源码须保留声明。其 samples 目录只允许试用，两份样片使用的身体和装扮均未取自该目录。[许可全文](https://github.com/zenith4eva/sprite-studio/blob/8184a8d8eb8d8112223f9aac9c3dea2a76096a55/LICENSE)
- **SpriteKiln** 的代码为 MIT。Lucas Ramos 发布的人体模板、使用的套件及 gothic 色板为 CC0 1.0，showcase 演示素材另有保留条款。此处使用 CC0 模板与自制配方。[人体和走路模板](https://github.com/LucasJRamos/spritekiln/blob/17ae0ea8d822b9bb543e539118516ae37d25b114/specs/templates/humanoid.yaml) · [逐目录许可](https://github.com/LucasJRamos/spritekiln/blob/17ae0ea8d822b9bb543e539118516ae37d25b114/REUSE.toml)

也核查了 Universal LPC 和 Flare。LPC 的标准走路图包含上下左右四个方向。Flare 有八方向以及分方向遮挡表，抽查其主角服装的移动动作是小跑。前两套更符合目前想要的休闲步态。[LPC 动作表](https://github.com/LiberatedPixelCup/Universal-LPC-Spritesheet-Character-Generator/blob/86a3719ee4a7e2e9fb27c7c152e29a741d3e930a/sources/custom-animations.ts#L8-L11) · [Flare 移动帧](https://github.com/flareteam/flare-game/blob/c641d2ac2801617f6be3e327454de39250d489b9/mods/fantasycore/animations/avatar/male/cloth_shirt.txt#L44-L111)

## 复现

在本目录执行下面两组命令，分别生成对应样片。克隆和安装工具需联网，角色生成可离线进行。依赖只用于本地制图。

**持竿漫步**使用 Node.js 与 Python 3，打包脚本使用 Pillow 10.1 或更高版本。末尾的三个部件名可以独立省略。

```sh
git clone https://github.com/zenith4eva/sprite-studio.git /tmp/fishpi-sprite-studio
git -C /tmp/fishpi-sprite-studio checkout 8184a8d8eb8d8112223f9aac9c3dea2a76096a55
node render.mjs /tmp/fishpi-sprite-studio /tmp/fishpi-walk.rgba hat creel rod
python3 pack.py /tmp/fishpi-walk.rgba /tmp/fishpi-angler-walk
```

**Q 版钓客**使用 Python 3.10 或更新版本。在工具的虚拟环境中按其工程声明安装依赖，再渲染配方。导出的 PNG、逐帧 JSON 和八向 GIF 都在输出目录内。

```sh
git clone https://github.com/LucasJRamos/spritekiln.git /tmp/fishpi-spritekiln
git -C /tmp/fishpi-spritekiln checkout 17ae0ea8d822b9bb543e539118516ae37d25b114
mkdir -p /tmp/fishpi-spritekiln/specs/characters/fisher
cp kiln/fisher.yaml /tmp/fishpi-spritekiln/specs/characters/fisher/
cd /tmp/fishpi-spritekiln
python3 -m venv .venv
.venv/bin/python -m pip install .
.venv/bin/python -m spritekiln render specs/characters/fisher/fisher.yaml --anims walk --jobs 4 --size 64 -o /tmp/fishpi-kiln-angler
```
