# 重建早期 Q 版像素图集

这里保留八方向像素版的图集与制作过程。当前衣橱使用[可缩放的分层插画](../../docs/cultivation-art/paperdoll.md)。

美术从 [Q 版钓客源文件](../../docs/cultivation-art/eight-way/kiln/fisher.yaml)派生。保留了此前选定的头身比例和步态。导出器另行生成短衫、不同面容和发型，以及带青色剑刃、金色护手的潮生剑。人物默认空手。

在单独的 Python 3.10+ 环境中安装固定版本的 SpriteKiln 即可重新导出。从网站仓库根目录运行：

```sh
python -m pip install 'spritekiln @ git+https://github.com/LucasJRamos/spritekiln.git@17ae0ea8d822b9bb543e539118516ae37d25b114'
python tools/cultivation-art/bake-q-doll.py
```

默认使用四个制图进程，`--jobs 2` 可以降低资源占用。生成的 [图集与色板](../../public/images/cultivation/q-doll/) 是静态资产，玩家浏览器只读取当前穿搭使用的部件。工具采用 MIT 许可，所用人体模板、部件套件和基础色板为 CC0。详见[上游逐目录许可](https://github.com/LucasJRamos/spritekiln/blob/17ae0ea8d822b9bb543e539118516ae37d25b114/REUSE.toml)。

每个部件的透明 PNG 是像素数据。图集每格 64 × 64，列 0 为站姿，其余八列组成走路循环。行依次为南、东南、东、东北、北、西北、西、西南。红色通道选择色板项，绿、蓝通道保存所有图层共用的 16 位深度。较小的深度值在前，透明像素忽略。发髻、斗笠、鱼篓和佩剑因此能随转身遮挡身体，也能在取下后露出原有衣发。

色板含三套肤色和可染布料索引，肤色同时覆盖脸、脖子和手，染色只覆盖道袍的布料。普通彩色文件 `default.png` 是东南站姿的素色道袍，供展示通用默认造型。
