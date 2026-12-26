# GitSteward 配色参考

[对照六套方案](colors.html) · [全浅色](assets/gallery-light.png) · [全深色](assets/gallery-dark.png) · [旧版蓝紫玻璃](preview.html?palette=iris&finish=glass) · [回到重构方案](README.md)

**首选 A 暖灰墨黑，第二选择 B 藏青冰蓝。** 原版把蓝紫贯穿到大面积背景、导航、主按钮和引用标记。[上一轮材质样式](materials.css) 中还有固定的偏蓝白色、偏紫阴影与暗色衬底，只替换主按钮会留下混色。新样稿将主画布、导航、文字、选中底色、按钮与玻璃环境色成套更换。红绿代码行、琥珀色阻塞提示继续表达相同含义。

![同一条 PR 的六种配色示意](assets/gallery-mixed.png)

## 先比较哪里

先用「全部浅色」看导航与主区是否分得开，再用「全部深色」比较代码行和正文。打开任一方案后，点顶部色点直接换色，保留当前位置、明暗和材质。点月亮或太阳切换明暗。建议先固定柔雾，再试玻璃，以便单独判断背景色的影响。

| 方向 | 适合场景与代价 | 色彩参考 |
| --- | --- | --- |
| **A 暖灰墨黑** | 日常审查首选。减弱桌面底色，让最抢眼的红绿落在代码差异上。品牌主要靠字体、标志和排版表达 | Linear 的界面复盘提到把偏蓝的灰调暖并降低饱和度，Geist 默认用灰阶组织普通文字、图形与边界。[Linear](https://linear.app/now/behind-the-latest-design-refresh) · [Geist](https://vercel.com/geist/colors) |
| **B 藏青冰蓝** | 仓库多、经常跳转时更容易辨认导航。浅色下侧栏一直较深，左侧视觉分量比 A 大 | 借鉴 Nord 的冷灰深浅分层，将原本常用于深色底的配色安排到导航。浅色正文用更深的蓝。[Nord](https://www.nordtheme.com/docs/colors-and-palettes/) |
| **C 纸白陶橙** | 适合知识库、长回答、周报。陶橙仅用于可交互的地方，警告另配三角图标与文字 | Flexoki 使用暖纸底和墨色，原色板的纸白为 `#FFFCF0`，橙色为 `#BC5215`。本案减轻底色的黄调、加深按钮。[Flexoki](https://stephango.com/flexoki) |
| **D 雾灰松绿** | 希望降低深色模式的蓝调时优先尝试。CI 成功绿与品牌绿相邻，需要保留勾号及「通过」 | 参考 Everforest 的灰绿色环境和深浅两组主题。[项目介绍](https://github.com/sainnhe/everforest/blob/master/README.md) · [主题色板](https://github.com/sainnhe/everforest/blob/master/palette.md) |
| **E 黑樱桃** | 需要暖调品牌感时可选。大面积用暗酒红或米白，失败提示仍保留红色叉号和具体错误 | 参考 Rosé Pine 的暖底与玫瑰色角色。这里另配更深的樱桃色侧栏。[Rosé Pine](https://rosepinetheme.com/palette/) |
| **F 炭黑青柠** | 深色演示中主操作最醒目。高亮面积需限制，避免多个同色强按钮同时出现 | Radix 将 lime 列为适合深色前景的色系。本案青柠配白字仅约 1.25∶1，改配深色字达到 12.44∶1。[Radix 配色](https://www.radix-ui.com/colors/docs/palette-composition/composing-a-palette) |

以上为针对本项目重新调配的 sRGB 色值。资料提供方向和色阶用法，方案排序属于设计判断，尚未进行用户偏好投票。

## 12 套明暗色值

点击每行首列进入对应的完整样稿。对比度按 WCAG 相对亮度公式计算，最后两列分别是正文对主背景、按钮文字对按钮底的比值。

| 打开样稿 | 导航 | 主背景 | 正文 | 浅强调底 | 主按钮 | 按钮字 | 正文对比 | 按钮对比 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| [A 暖灰墨黑 · 浅](preview.html?palette=ink&mode=light&finish=mist) | `#F0F0EC` | `#FEFEFD` | `#22231F` | `#EAEAE6` | `#242521` | `#FFFFFF` | 15.67 | 15.42 |
| [A 暖灰墨黑 · 深](preview.html?palette=ink&mode=dark&finish=mist) | `#141513` | `#1A1B1A` | `#F3F3EE` | `#33362F` | `#ECEDE6` | `#20211F` | 15.52 | 13.72 |
| [B 藏青冰蓝 · 浅](preview.html?palette=navy&mode=light&finish=mist) | `#142A40` | `#FFFFFF` | `#18293A` | `#E3EFF9` | `#23557F` | `#FFFFFF` | 14.82 | 7.84 |
| [B 藏青冰蓝 · 深](preview.html?palette=navy&mode=dark&finish=mist) | `#101C29` | `#172431` | `#E4EFFA` | `#25445E` | `#97CDF0` | `#102A40` | 13.52 | 8.62 |
| [C 纸白陶橙 · 浅](preview.html?palette=clay&mode=light&finish=mist) | `#F1EADB` | `#FFFDF7` | `#32281F` | `#FAE9DA` | `#A3461D` | `#FFFFFF` | 14.15 | 6.08 |
| [C 纸白陶橙 · 深](preview.html?palette=clay&mode=dark&finish=mist) | `#1B1713` | `#231E19` | `#F8EDDA` | `#492F20` | `#F4A16B` | `#341E0F` | 14.25 | 7.59 |
| [D 雾灰松绿 · 浅](preview.html?palette=pine&mode=light&finish=mist) | `#E7EEE5` | `#FCFDF9` | `#22342C` | `#E1EFE4` | `#285A45` | `#FFFFFF` | 12.88 | 7.96 |
| [D 雾灰松绿 · 深](preview.html?palette=pine&mode=dark&finish=mist) | `#101D18` | `#17241F` | `#E6EEE5` | `#304938` | `#B7D6AA` | `#182D21` | 13.55 | 9.20 |
| [E 黑樱桃 · 浅](preview.html?palette=berry&mode=light&finish=mist) | `#492331` | `#FFFCFC` | `#34232C` | `#F7E6ED` | `#853955` | `#FFFFFF` | 14.47 | 7.74 |
| [E 黑樱桃 · 深](preview.html?palette=berry&mode=dark&finish=mist) | `#1C1318` | `#241A20` | `#F7EBEF` | `#502F40` | `#EFA8BF` | `#431527` | 14.54 | 8.02 |
| [F 炭黑青柠 · 浅](preview.html?palette=lime&mode=light&finish=mist) | `#20231D` | `#FDFEFA` | `#242920` | `#EAF5CD` | `#D2F36B` | `#1D270E` | 14.67 | 12.44 |
| [F 炭黑青柠 · 深](preview.html?palette=lime&mode=dark&finish=mist) | `#111414` | `#191B1D` | `#F0F2EF` | `#323F23` | `#D2F36B` | `#1D270E` | 15.34 | 12.44 |

## 实现与验证

- [色板定义](palettes.js) 为画布、信息层、边界、焦点、导航与状态分别指定色值。[样稿样式](palettes.css) 负责把它们应用到现有页面。普通、悬停、选中与键盘焦点各自有明确用途，明暗主题分别设计。[Radix 色阶](https://www.radix-ui.com/colors/docs/palette-composition/understanding-the-scale) · [Atlassian](https://atlassian.design/foundations/color)
- 导航和主操作可以换色，测试状态和代码增删沿用固定语义色，辅以图标、文字及正负号。[GitHub Primer](https://primer.style/product/getting-started/foundations/color-usage/) · [WCAG 颜色使用](https://www.w3.org/WAI/WCAG22/Understanding/use-of-color.html)
- 逐套计算 18 组实色文字与 4 组焦点或边界色对，共 264 组。被测文字最低约 5.21∶1，焦点或边界最低约 3.31∶1。普通文字目标为 4.5∶1，必要的非文本识别线索为 3∶1。半透明涂层、不同显示器与全部交互状态仍需单独验证。[文本对比](https://www.w3.org/WAI/WCAG22/Understanding/contrast-minimum.html) · [非文本对比](https://www.w3.org/WAI/WCAG22/Understanding/non-text-contrast.html)
- Chrome 中检查了 6 个色系 × 2 种明暗 × 3 种材质下的导航、背景、主操作与选中态。对照页在 320–1500px 范围抽查布局。示意与样稿使用模拟数据，原产品运行界面和业务代码保持原样。
