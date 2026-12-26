# GitSteward-AI · 材质与动效设计

[体验本轮蓝紫玻璃样稿](preview.html?palette=iris&finish=glass)　[观看 16.4 秒演示](assets/walkthrough.mp4)　[六套新配色](colors.html)　[回到整体重构方案](README.md)

**建议日常工作默认用柔雾，保留玻璃作为可选主题。** 样稿为便于评审，打开时先显示效果最明显的玻璃版。玻璃的环境色集中在导航，操作时只让当前目标发生短暂变化。用户在审查代码时，Diff、日志和待发布内容始终有稳定的实色衬底。

![浅色玻璃版，左侧分支示意和工具栏带有环境色，正文保持实底](assets/glass.png)

## 1. 用同一个任务比较三种材质

在桌面顶部切换三档。点「演示动效」看执行步骤、CI 检查、正文编号和来源依次关联。再单击编号 2 核对被删掉的过期判断，进入「查看评论草稿」体验最终复核。演示可随时停止，不会自动发布。手机通过调节图标切换材质，播放键演示本列的重点变化，点编号再打开证据。

| 方案 | 怎么体现质感 | 适合场景 | 1280px 主列 |
| --- | --- | --- | --- |
| [素面](assets/after-1280.png) | 主区、导航、辅助区平铺，细分隔线 | 长日志、低配环境、追求最大内容面积 | 746px |
| [柔雾](assets/mist.png) | 低饱和背景、不透明浅染色导航、细亮边，浮出菜单才使用磨砂 | 长时间审查、知识检索、审批与评测 | 720px |
| [玻璃浅色](assets/glass.png) · [暗色](assets/glass-dark.png) | 紫蓝或青绿环境色、浮动侧栏、单层磨砂、细亮边和分支曲线 | 需要更强品牌辨识度的工作台或演示 | 720px |

两种新外观都留出外边距和栏间隙，主列比素面缩窄 26px。桌面仍能并排读到问题、审查建议与来源。主题色、明暗、动态、透明度可以分别调整，便于判断是哪一项提升了体验。

![暗色玻璃版](assets/glass-dark.png)

## 2. 为什么把玻璃放在这里

| 一手参考 | 设计取舍 | 在 GitSteward 中的用法 |
| --- | --- | --- |
| [Apple WWDC25 · Meet Liquid Glass](https://developer.apple.com/videos/play/wwdc2025/219/) | 将玻璃留给浮在内容上方的导航，避免玻璃叠玻璃。Clear 更适合背景为富媒体的场景 | 取 Regular 注重可读性的思路。工具条和导航带环境色，正文与代码不透明。网页样稿没有复刻系统原生折射和自适应光学机制 |
| [Microsoft Mica](https://learn.microsoft.com/en-us/windows/apps/design/style/mica) · [Acrylic](https://learn.microsoft.com/en-us/windows/apps/design/style/acrylic) | Mica 是不透明的窗口底层，Acrylic 适合临时浮层。常驻分区优先实色 | 柔雾版遵循此取舍。玻璃版额外把脱离正文的浮动导航作为品牌展示区，保留一键降低透明度 |
| [Fluent 2 Motion](https://fluent2.microsoft.design/motion/) · [IBM Carbon Motion](https://carbondesignsystem.com/elements/motion/overview/) | 动效提示对象关系，常用操作简短，少量关键时刻才用更明显的动作 | 一个问题只强调一次来源。分支光泽、CI 横条依次展开仅用于主动播放的演示 |
| [GitHub Primer Motion](https://primer.style/accessibility/design-guidance/motion-and-animation/) · [W3C 交互动效](https://www.w3.org/WAI/WCAG22/Understanding/animation-from-interactions.html) | 提供控制，用户减少动态时保留信息和终态。WCAG 2.3.3 属 AAA 增强 | 系统偏好优先，设置里还可以独立减少动态。取消位移后编号、边框、文字仍明确显示关联 |

**材质参数是本项目的试验值。** 浮动层使用 1px 亮边、约 19px 外圆角、22px 背景模糊和 130% 饱和度。左栏用渐变透明度为文字区和留白区提供不同衬底，搜索浮层约 90% 不透明。左下角为手绘 SVG 分支曲线，不代表实际提交历史。常驻背景静止，无持续追光和粒子。

## 3. 动效规格

时间档位参考 Carbon。距离、延迟和触发条件是本项目建议。页面在每次交互后都应停在一个可直接阅读、可继续操作的状态。

| 触发 | 样稿表现 | 正式版注意事项 |
| --- | --- | --- |
| 点击按钮 / 悬停 | 70ms 轻压至 97.5%，110ms 背景响应 | 保持点击区域和周围排版稳定，不让表格整行起跳 |
| 材质与页签切换 | 190ms 选中底块或下划线滑到目标，内容 150ms 移入 4px | 仅切换已选目标。快速连续点击时以最终选择为准 |
| 显示来源 | 立即打开对应编号，底色在 520ms 内回落，保留编号和边框 | 每条引用只作用于自己的证据。不能只靠颜色指示选中 |
| 打开证据抽屉 | 240ms 从对应侧移入 16px，遮罩 110ms 淡显 | 样稿关闭时即时恢复焦点。生产版可用 Radix 做 110–150ms 退出，保证焦点与卸载同步 |
| 审批复核 | 190ms 轻移 6px，从 99% 恢复。焦点放在「返回审阅」 | 最终内容用实色。执行状态保持可见，不用一闪即逝的通知替代结果 |
| 切换明暗 | 前景和背景同步切换，仅图标短暂旋转 | 逐帧检查曾发现两层分别过渡会让文字短暂消失，样稿已改为同步换色 |
| AI 回答与进度 | 桌面 4.6 秒手动演示，窄屏与审批 2.4 秒，可停止并恢复原状态 | 正式回答只在首段出现时淡入一次。不得为每个流式片段重复入场，不能用预设时长模拟真实进度 |

高频移动使用 `cubic-bezier(.2,0,.38,.9)`，进入用 `cubic-bezier(0,0,.38,.9)`。在本地样稿中检查 [CSS](materials.css) 与 [交互脚本](materials.js) 即可复用这些参数。没有增加前端依赖。

## 4. 对现有实现的修改建议

1. **先减少重复模糊。** [全局样式](../../frontend/app/globals.css#L139) 已有 86% 底色与 12px 模糊。保留 [顶部工具条](../../frontend/components/layout/app-shell.tsx#L286) 的材质能力，日常主题将常驻侧栏改实色。去掉 [工作台容器](../../frontend/app/page.tsx#L1598)、内部标题、输入区和证据标题各自叠加的模糊。搜索和移动抽屉只对最外层做一次背景采样。
2. **缩短大幅进场。** 当前 [消息](../../frontend/app/page.tsx#L1833) 与 [弹层](../../frontend/components/ui/modal-shell.tsx#L34) 使用 animate.css。该库默认的 faster 仍约 500ms，fadeInUp 从元素自身高度的 100% 起步，长回答尤其明显。优先换成固定的小位移。[animate.css 4.1.1 源码](https://github.com/animate-css/animate.css/blob/v4.1.1/animate.css)
3. **保留现有 Radix。** [Radix Primitives](https://github.com/radix-ui/primitives) 支持用 CSS 处理进入和卸载前的退出。先用它管理抽屉与确认弹窗。跨元素共享布局确有必要时再评估 [Motion](https://github.com/motiondivision/motion)。[Radix 动画指南](https://www.radix-ui.com/primitives/docs/guides/animation) · [Motion 减少动态](https://motion.dev/docs/react-accessibility)
4. **尊重阅读位置。** 检查 [工作台](../../frontend/app/page.tsx#L851)、[RAG](../../frontend/app/rag/page.tsx#L173) 和 [分析轨迹](../../frontend/components/workbench/analysis-overlays.tsx#L43) 的平滑滚动。只在用户靠近底部时自动跟随，上翻后给「回到最新」按钮。减少动态时 JS 同样避免平滑滚动。
5. **把降级做成常规状态。** 默认底色不透明，支持背景滤镜再增强。用户选择降低透明度或系统启用强制颜色时停用模糊。避免动画逐帧改变 blur、尺寸或全屏阴影。优先以 transform 和 opacity 完成移动。[MDN 背景滤镜](https://developer.mozilla.org/en-US/docs/Web/CSS/Reference/Properties/backdrop-filter) · [降低透明度](https://developer.mozilla.org/en-US/docs/Web/CSS/Reference/At-rules/@media/prefers-reduced-transparency) · [减少动态](https://developer.mozilla.org/en-US/docs/Web/CSS/Reference/At-rules/@media/prefers-reduced-motion) · [强制颜色](https://developer.mozilla.org/en-US/docs/Web/CSS/Reference/At-rules/@media/forced-colors) · [Web 动画性能](https://web.dev/articles/animations-guide)

## 5. 验证与取舍

- Chrome 中对 3 种材质分别检查 15 个宽度，从 320 到 1440 CSS px。页面、工具条和对话列没有横向溢出，发送按钮留在屏幕内。另查 [390px 手机样稿](assets/glass-mobile.png)。
- 验证了手动停止和状态恢复、正文引用与抽屉、切换材料和主题、模拟审批、手动降低透明度、系统减少动态与强制颜色。视频为本地样稿按时间轴导出的无声演示，含点击提示，不能用来衡量实机帧率。
- 发布前要在低配集显和真机上检查长文本滚动、连续切换、暗色代码经过浮层时的对比度及系统偏好。若模糊导致掉帧，先取消常驻磨砂并保留染色与边界。尚未测 GPU 开销、真实流式性能和用户偏好。
- 本轮工作仅在 `docs/frontend-redesign/` 交付设计和示例。关联业务流程使用虚构数据，没有改动产品代码或新增外部写入。
