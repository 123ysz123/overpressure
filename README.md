# OVERPRESSURE · 核爆效应模拟台

[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](LICENSE)
[![Version](https://img.shields.io/badge/version-1.0.0-ffd400.svg)](https://github.com/123ysz123/overpressure/releases/tag/v1.0)
[![GitHub Pages](https://img.shields.io/badge/GitHub%20Pages-online-2ea043.svg)](https://123ysz123.github.io/overpressure/)
[![Tests](https://img.shields.io/badge/tests-16%2F16%20passing-2ea043.svg)](tests/physics.test.js)
[![GitHub Packages](https://img.shields.io/badge/Packages-%401232329123%2Foverpressure-0B5FD0.svg)](https://github.com/123ysz123/overpressure/pkgs/npm/overpressure)
[![No build · No CDN](https://img.shields.io/badge/vanilla%20JS-no%20build-3a3a3a.svg)](#本地运行)

纯前端的核爆效应推演页面。选弹头、调当量和爆高、在地图上点一个爆心，就能看到冲击波、热辐射、早期核辐射和沉降羽流的范围，还能看一段起爆后的光学观测画面。公式来自公开文献，全部写在 `js/physics.js` 里，可以逐条核对。

> **用途说明**　只做教育和量级估算。数值来自公开经验拟合，不能拿来当作战、防护、医疗或应急决策依据。页面里没有真实事件或城市预设，默认爆心是公海无人海域（0.0000°N, 160.0000°W）。

---

## 看一眼

| 地图效应环与右侧读数 | 起爆光学序列（T+01.62 s） |
| --- | --- |
| ![地图效应环](assets/screenshots/map-effects.jpg) | ![起爆光学序列](assets/screenshots/cinema-frame.jpg) |
| **当量对比：20 kt 与 1 Mt，5 psi 半径相差 3.68 倍** | **爆后冲击波时间轴 HUD** |
| ![当量对比](assets/screenshots/comparison.jpg) | ![冲击波时间轴](assets/screenshots/aftermath-hud.jpg) |
| **弹头库弹窗（8 种型号，按类别与当量检索）** | **移动端布局（390 px 宽）** |
| ![弹头库弹窗](assets/screenshots/armory-modal.jpg) | ![移动端布局](assets/screenshots/mobile-layout.jpg) |
| **弹头库搜索：按当量表达式 `> 100 kt` 过滤** | |
| ![弹头库搜索](assets/screenshots/armory-search.jpg) | |

---

## 在线用、本地用、下载离线包

- **在线**：GitHub Pages 已部署，打开 <https://123ysz123.github.io/overpressure/> 即用。
- **本地**：不用装依赖、不用打包，在项目根目录起个静态服务器：

```bash
python -m http.server 8765
# 浏览器打开 http://127.0.0.1:8765/index.html
```

- **离线压缩包**：[`dist/overpressure-v1.0.0.zip`](dist/overpressure-v1.0.0.zip)，也挂在 [v1.0 Release](https://github.com/123ysz123/overpressure/releases/tag/v1.0) 的附件里。解压后按上面的方式起本地服务器即可。范围覆盖 HTML、CSS、JS、字体、Leaflet、世界陆地轮廓、图片、测试和论文，不连外部 CDN 也能打开（底图瓦片例外，断网会自动切到内置轮廓）。
- **GitHub Packages**：`@123ysz123/overpressure`（npm 包，内含完整站点和离线 zip）。配置一次 `.npmrc` 后用带 `read:packages` 权限的 Token 安装：

```bash
echo "@123ysz123:registry=https://npm.pkg.github.com" >> .npmrc
npm install @123ysz123/overpressure
```

---

## 能做什么

### 1. 挑弹头

内置 8 种公开型号，分战术、战略两类：Davy Crockett（0.02 kt）、B61-12（50 kt）、W76-2（6 kt）、W80（150 kt）、W87（300 kt）、W88（455 kt）、B83（1.2 Mt）、DF-5（5 Mt）。按 `W` 打开弹头库，可以按类别筛选，也可以直接输关键词或当量表达式，比如 `kt`、`Mt`、`0.1–20 kt`、`> 100 kt`、`< 1 Mt`，搜索框右边会显示匹配数量。点卡片就把标称当量带进主界面。

### 2. 调参数

- **当量**：0.01 kt – 100 Mt，对数滑块加数字输入，默认 B83 的 1.2 Mt。
- **爆高**：空爆 / 触地切换。空爆高度滑块会标出「最优 5 psi 爆高」，旁边画一张剖面小图，能看出当前高度离最优值有多远。
- **风**：方向罗盘可以直接拖，也可以聚焦后用方向键微调（按住 `Shift` 一次转 15°）；风速单独调，影响沉降羽流形状。
- **人口密度**：五档，从无人区到大城市，用来估算伤亡数量级。
- **图层**：火球、20 / 5 / 1 psi 超压、三度烧伤热辐射、500 rem 早期核辐射、沉降羽流（500 rem 与 100 rem 轮廓）可单独开关。

### 3. 标爆心

点地图任意位置、拖准星、搜城市地名、或直接输入经纬度都可以，页面会自动反查最近地名。默认位置是太平洋公海（0.0000°N, 160.0000°W），打开就是 B83 1.2 Mt 最优空爆（3 047 m）。

### 4. 看实时效应

右侧面板给出各组半径和即时伤亡、爆轰遥测：冲击波到达时间、正压持续时间、热脉冲时长、地震震级、爆坑尺寸。地图上的圆环与标注会跟着参数实时重算。

### 5. 当量对比

打开「对比 B」后，在同一爆心上叠一组冷蓝虚线圆环。B 按自己的最优空爆高度算，并给出两者 5 psi 半径的比值。比如 20 kt 对 1 Mt 是 ×3.68；0.02 kt 对 50 Mt 能到 ×136。

### 6. 起爆序列

点底部「起爆」进全屏光学观测：双脉冲白闪、镜头震动、火球到成熟蘑菇云，配 HUD 和胶片颗粒，音效是 WebAudio 现场合成的。按 `Space` 或点右上角「跳过并直接看结果」可以跳过。回到地图后播放冲击波前沿、余晖与效应环展开，同时出现冲击波时间轴 HUD（到达倒计时、正压持续剩余时间与进度条）。

### 7. 快捷键

| 按键 | 作用 |
| --- | --- |
| `W` | 打开弹头库 |
| `/` | 聚焦地点搜索 |
| `F` | 缩放到当前效应范围 |
| `Space` | 跳过光学观测序列 |
| `Esc` | 关弹窗／搜索；在弹头库里先清空输入 |
| `←` `→` | 聚焦风向罗盘时旋转风向，按住 `Shift` 步进 15° |

### 8. 断网与手机

底图用 Esri 在线瓦片（卫星／暗灰两种），加载失败或 7 秒没响应就自动切到内置世界陆地轮廓并提示。滑块拖动对计算和重绘做了 100 ms 防抖；当量 ≥ 10 Mt 时超大效应环只描边或整屏着色，减少卡顿。触控目标不小于 44 px，弹窗在 390 px 宽的屏幕上不溢出。

---

## 计算用的模型

| 效应 | 做法 |
| --- | --- |
| 冲击波 | CEX-62.2 多项式拟合（Glasstone & Dolan, 1977）：触地半径、最优空爆半径、最优爆高；任意爆高在两者之间按 0.85 次幂插值，超过最优高度后按椭球衰减 |
| 热辐射 | 一／二／三度烧伤阈值随当量变化，按 2-108 关系求斜距，空爆再按勾股关系折算为地面投影半径 |
| 早期核辐射 | 2-115／2-116 剂量—距离拟合，给出 500 rem 与 100 rem 等值线 |
| 沉降羽流 | 简化参数模型：触地爆和低于「可忽略沉降高度」的空爆产生羽流，风向风速决定下风向长度与宽度 |
| 伤亡 | 均质人口密度环带模型，按分区致死／致伤率估算，只作数量级参考 |

参考：Fletcher et al., *CEX-62.2* (1962)；Glasstone & Dolan, *The Effects of Nuclear Weapons* (1977)；A. Wellerstein, NUKEMAP。

完整公式（式 1–38）、拟合系数（附录 A）、推导、验证算例和局限性写在 [`docs/paper.md`](docs/paper.md)，线上也能直接看：<https://123ysz123.github.io/overpressure/docs/paper.md>。引用格式：

```bibtex
@techreport{overpressure2027,
  author      = {123ysz123},
  title       = {OVERPRESSURE: 基于公开经验拟合的核爆效应交互式估算模型与可视化系统},
  year        = {2027},
  institution = {OVERPRESSURE 开源项目},
  type        = {Preprint},
  url         = {https://github.com/123ysz123/overpressure/blob/main/docs/paper.md}
}
```

---

## 制作过程与初衷

做这个页面最初的念头很直接：把公开手册里的效应曲线变成能自己拖、自己点的东西。NUKEMAP 这类工具已经能把结果画在地图上，但想查某个数字到底怎么算出来、系数是多少、爆高改了为什么要这样插值，往往找不到完整过程。所以从一开始就没打算只做一个「输入当量、输出半径」的黑箱，而是把计算全部单独放进 `js/physics.js`，让每套公式都能对应到文献，再用测试把关键结果钉住。

大致按这个顺序做下来：

1. **先写物理内核。** 对照 CEX-62.2 和 Glasstone & Dolan 的拟合表，把冲击波、热辐射、早期核辐射、沉降、伤亡依次写成纯函数，不碰 DOM。随后用 Node 自带的 `node:test` 写了 16 项测试，主要卡当量立方根标度律、爆高从触地到最优再到超最优的变化、斜距到地面投影的换算，以及 15 kt / 580 m（5 psi = 1.62 km）和 B83 1.2 Mt 最优空爆（5 psi = 7.40 km）两个参考算例。这一步没跑通之前，没动界面。
2. **再接地图和画布。** 用本地化的 Leaflet 1.9.4 作底图，Canvas 叠效应环。这里要处理 Web Mercator 的像素比例和取景半径，不然不同纬度下圆环会变形。Esri 瓦片受网络影响大，所以补了一份 `assets/world-land.js` 陆地轮廓，7 秒无响应就自动回退。
3. **然后做交互。** 左侧参数区、右侧读数区、弹头库搜索、当量对比、爆后 2.7 秒的效应环揭示动画和冲击波时间轴 HUD。手机上重新排了布局，把按钮做到 44 px 以上，滑块加 100 ms 防抖。
4. **最后补光学序列和文档。** `js/cinema.js` 做全屏起爆画面和程序化音效；把全部公式、系数、推导、算例和局限整理成 `docs/paper.md`，方便别人复核，也方便自己过两个月再回来看得懂。

过程中有几个地方没有硬凑：

- 热辐射和早期核辐射是按「斜距减爆高」折算成地面半径的。爆高超过斜距时半径就归零，所以大当量最优空爆下 500 rem 等值线会消失，高爆高时 20 psi 环也可能先于 5 psi 环归零。这看起来不嵌套，但它是简化几何投影的真实结果，界面里如实标「—」，并在论文第 6、7 节写清原因。
- 任意爆高的冲击波半径是工程插值，不是实测曲线，近最优高度可能与真实值差几个百分点；地形、建筑遮挡、逆温、降雨都没建模。
- 超大当量的圆环半径能到几百公里，全画出来会拖慢浏览器，所以只画视口内可见的弧段或做整屏着色。

页面里的蘑菇云图片是生成的示意图，不是真实核试验影像；字体、Leaflet、图标都放在仓库里，打开页面不依赖外部 CDN。

---

## 目录

```
index.html                 页面结构
css/style.css              样式与响应式布局
js/data.js                 弹头、人口密度、地名数据
js/physics.js              效应计算
js/map.js                  Leaflet 底图与 Canvas 效应层
js/cinema.js               起爆光学序列与 WebAudio 音效
js/app.js                  状态、控件与渲染
assets/                    Leaflet 1.9.4、字体、陆地轮廓、示意图
assets/screenshots/        本页使用的界面截图
dist/overpressure-v1.0.0.zip  离线打包文件
docs/paper.md              技术论文（公式、系数、验证、参考文献）
tests/physics.test.js      物理引擎单元测试
.github/workflows/         GitHub Packages 发布工作流
```

## 测试

Node.js ≥ 18，不用装任何依赖：

```bash
node --test
# 或 node --test tests/physics.test.js
```

目前 16 项全部通过，直接加载页面实际使用的 `js/physics.js`，覆盖标度律、爆高插值、斜距投影、归零边界、沉降阈值、火球单位换算和两个参考算例。

## 已知限制

- 底图瓦片来自 Esri 在线服务，受网络与服务条款约束；离线轮廓只有陆地形状，没有国界、道路和地形。
- 冲击波任意爆高为工程插值，未考虑地形起伏、建筑遮挡、逆温与降雨。
- 沉降羽流是单风向直线模型，不含风切变和沉降分选；伤亡按均质人口密度估算，不考虑掩蔽与医疗条件。
- 大当量下部分等值线不嵌套（见「制作过程与初衷」），这是投影公式的边界行为，不代表对应区域完全没有效应。

## 许可与第三方资源

代码以 [MIT License](LICENSE) 发布，© 2026–2027 123ysz123。

- Leaflet 1.9.4（`assets/leaflet.js`、`assets/leaflet.css`）— BSD-2-Clause
- Barlow Condensed、IBM Plex Mono（`assets/fonts/`）— SIL OFL 1.1
- 底图影像 © Esri, Maxar, Earthstar Geographics
- README 顶部的状态徽章由 shields.io 生成，只在文档里显示，页面运行不请求它

作者主页：<https://github.com/123ysz123>
