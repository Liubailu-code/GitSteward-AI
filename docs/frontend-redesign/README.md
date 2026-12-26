# GitSteward-AI 前端调研与重构方案

## 正式前端 · A 暖灰墨黑

[浅色工作台](assets/app-light.png) · [深色工作台](assets/app-dark.png) · [手机工作台](assets/app-mobile.png) · [审批队列](assets/app-queue.png) · [手机引用](assets/app-citation.png)

截图来自 Next.js 生产构建，使用模拟仓库和模拟接口。在 1280 × 800 窗口下，主对话区从改造前的 388px 增至 700px。拖动右栏分隔线可以调整宽度，也可以用方向键微调，双击恢复默认宽度。窄屏可从顶栏打开导航，从会话标题左右两侧打开项目列表和仓库上下文。

在右上角账户菜单中切换素面、柔雾或玻璃，默认使用玻璃。点击月亮或太阳切换明暗。开启「减少动效」可以停用过渡。浏览器会保存这些外观偏好。系统的减少动态效果或透明度设置优先。

工作台根据当轮返回的引用 ID 打开对应的 Issue、PR 或 CI。历史接口不含引用时，当前登录会话只恢复相同消息 ID 的引用。未返回补丁的文件只显示统计。独立分析页面将原始响应保留在「技术详情」中。

在仓库根目录运行 `npm --prefix frontend test` 检查流式对话与两套主题的纯色对比度。进一步运行 `npm --prefix frontend run lint` 和 `npm --prefix frontend run build`。浏览器回归覆盖全部 15 个页面，检查了 320、390、768、1024 和 1280 像素宽度。实际服务器权限、模型输出及远端写入需在对应环境另行验证。

## 设计调研与原型存档

下文以重构前的本地版本 `0c787ee` 为基准，保留当时的行号、截图与备选方案。正式界面采用第三轮的 A 配色。

**第三轮配色参考**　[并排查看六套方案](colors.html) · [打开工作台](preview.html) · [配色调研、色值与实测](color-reference.md) · [全浅色](assets/gallery-light.png) · [全深色](assets/gallery-dark.png)

样稿现默认使用 A 暖灰墨黑与柔雾材质，点击顶部色点可在六套新方案与两套旧方案间切换。若希望导航与阅读区反差更明显，优先对比 B 藏青冰蓝。下文第 3 节和前两轮截图保留为历史参考，最新配色以第三轮为准。

**建议先改协作工作台和审批队列。** 让用户打开 PR 对话后，能在首屏读到合并建议，点开对应的代码或失败日志，再决定是否准备评论。将绿色、红色留给测试结果和代码增删。首批改造保留 Next.js、Tailwind、Radix 以及现有流式会话和审批接口。

**第二轮补充**　[打开蓝紫玻璃样稿](preview.html?palette=iris&finish=glass) · [看 16 秒动效视频](assets/walkthrough.mp4) · [材质与动效调研](motion-materials.md) · [玻璃浅色](assets/glass.png) · [玻璃暗色](assets/glass-dark.png) · [柔雾](assets/mist.png) · [手机玻璃版](assets/glass-mobile.png)

点击顶部「素面 / 柔雾 / 玻璃」切换，点击「演示动效」观察引用和右侧证据的联动。窄屏点播放三角形旁的调节图标更换材质。建议正式使用时以柔雾为默认，玻璃作为可选外观。下文的截图和宽度为第一轮素面基线。1280px 窗口下，柔雾和玻璃版主列为 720px。

[现有桌面](assets/before-1280.png) · [手机现状](assets/before-390.png) · [素面手机样稿](assets/after-390.png) · [暗色](assets/dark.png) · [松石青备选](assets/teal.png) · [审批样稿](assets/review.png)

在本地浏览器打开 `preview.html`。点右上角「原版」对照现有截图，点色点或月亮切换配色和明暗。点正文的 1、2 核对证据，再点「查看评论草稿」，通过左下角身份选择器体验权限差异。窄屏下先打开左上角导航。样稿只演示这条流程，工具目录中的其他页面和历史会话为示意。数据虚构，输入与审批不会发出请求。

![建议方案，1280 × 800，PR 结论与可核对的来源并排呈现](assets/after-1280.png)

## 1. 先解决哪些问题

### 1.1 空间分配直接影响阅读

![现有工作台，1280 × 800，相同仓库和提问下的本地开发版](assets/before-1280.png)

用本地 Chrome 渲染现有前端，拦截接口并返回模拟登录、仓库、会话和草稿数据。页面使用默认展开状态。对比同一仓库和提问场景，样稿补充了示例 Diff、测试详情及来源。下表测量的是**中间主列的布局宽度**，包含内边距，未测用户阅读速度。

| 窗口，CSS px | 当前工作台 | 样稿 | 观察 |
| --- | --- | --- | --- |
| 1440 × 900 | 548px | 906px | 原标题和统计区高 199px。新方案限制长文行宽，额外空间留给边距 |
| 1280 × 800 | 388px | 746px | 原标题和统计区约 302px 高，回答、问题与输入区争抢空间。新方案首屏可见建议、代码差异和草稿入口 |
| 1024 × 768 | 380px | 820px | 原右栏仅剩 132px。新方案点击来源才打开侧栏 |
| 390 × 844 | 380px，部分被裁 | 390px，全宽 | 原对话从 x=259px 开始，输入框从 x=282px 延伸到 x=616px。样稿的发送按钮在屏内 |

**原因**可以从 [全局外壳](../../frontend/components/layout/app-shell.tsx#L157) 和 [首页网格](../../frontend/app/page.tsx#L1597) 复核。1280px 减去导航 232px、外边距与边框共 26px、项目栏 248px、拖杆 6px 和右栏 380px，只剩 388px。[六个统计入口](../../frontend/app/page.tsx#L1811) 随列宽收窄叠成三行。手机隐藏了全局导航，内层仍保留项目栏和 [380px 最小聊天列](../../frontend/app/page.tsx#L1776)。[RAG 工作室](../../frontend/app/rag/page.tsx#L347) 在 lg 起三列至少需要 1070px，另有外层导航，也应纳入同一轮检查。

### 1.2 颜色、控件和信息层级

| 本地证据 | 影响 | 首批修改 |
| --- | --- | --- |
| [全局装饰](../../frontend/app/globals.css#L121) 有点阵、径向渐变、玻璃背景与扫线。[导航](../../frontend/components/layout/app-shell.tsx#L221)、[标签](../../frontend/components/ui/tab-bar.tsx)、[按钮](../../frontend/components/ui/button.tsx) 都会使用高饱和填充或发光 | 当前页面、当前筛选、可执行操作的视觉权重接近 | 导航选中用浅底和粗字，页签用下划线，实色留给当前任务的主操作 |
| 34 个 TSX 文件中，`variant="glow"` 出现 30 次，`text-[10px]` 与 `text-[11px]` 共 51 次，`animate__animated` 出现 31 次。12 处使用 [PageTitle](../../frontend/components/ui/card.tsx) | 细小标签需要费力辨认。整块页标题与导航反复说明当前位置 | 优先改共用组件。标题去卡片边框和英文眉题，正文与元信息建立固定字阶 |
| [共用输入框](../../frontend/components/ui/input.tsx#L5) 的占位文字设为 75% 不透明度。[主题](../../frontend/app/globals.css#L6) 中危险按钮暗色背景偏亮 | 按纯色卡片底估算，占位文字浅色约 3.07∶1、暗色约 4.27∶1，暗色危险按钮文字约 4.37∶1 | 取消占位文字二次透明，单独定义危险按钮前景与底色，复测最终叠色。普通文字的目标为 4.5∶1。[W3C 文本对比](https://www.w3.org/WAI/WCAG22/Understanding/contrast-minimum.html) |
| [Issue](../../frontend/app/issues/page.tsx#L53)、[PR](../../frontend/app/pull-requests/page.tsx#L59)、[CI](../../frontend/app/ci/page.tsx#L60) 将分析结果转成 JSON 直接展示。[工作台弹窗](../../frontend/components/workbench/analysis-overlays.tsx) 已有结构化内容 | 同一任务换入口后，用户要重新找出阻塞原因 | 抽出共用结果正文，完整 JSON 移到「技术详情」 |
| [草稿页](../../frontend/app/action-drafts/page.tsx#L189) 只按待确认状态显示按钮，[审计请求](../../frontend/app/action-drafts/page.tsx#L60) 失败会返回空数组 | 容易把无权访问当成没有记录，或在未看完正文时直接确认 | 角色决定可见操作，确认前展示真实目标、正文与后果，区分没有记录、没有权限、加载失败 |

统计只计 `frontend/app` 与 `frontend/components` 的源码字面量，运行时的实例数会随页面变化。占位符按 `0.9 × background + 0.1 × card` 合成底色，再以 75% 文字不透明度合成。对比度取相对亮度之比。半透明、悬停与不同表面需在实际组件上复检。

## 2. 调研结果怎样影响方案

调研问题是怎样在高密度的中文研发工具中，让用户快速辨认当前对象、AI 的判断、原始证据以及操作后果。按 Git 审阅、任务列表、AI 对话、来源回查、工作流与组件规范检索。选取可核对的 GitHub 仓库、维护方文档、产品团队复盘和 W3C 原文。下表前两列为参考事实，最后一列是针对本项目的取舍。

| 参考项目 | 值得研究的做法 | 对应决策与边界 |
| --- | --- | --- |
| [GitHub Desktop](https://github.com/desktop/desktop) | 选中提交后按文件查看变更。[历史审阅](https://docs.github.com/en/desktop/making-changes-in-a-branch/viewing-the-branch-history-in-github-desktop) | PR 审查先给合并建议和阻塞项，选中发现再定位文件。缺少 patch 时给文件路径和可用的原始链接 |
| [VS Code](https://github.com/microsoft/vscode) | 区分主侧栏和辅助侧栏，避免入口重复，适合命令的功能可移出视图。[侧栏指南](https://code.visualstudio.com/api/ux-guidelines/sidebars) | 会话与导航合用左栏，右侧承载当前证据。保留工具目录，低频操作可搜索 |
| [Plane](https://github.com/makeplane/plane) | 从列表打开侧边详情，仍可在同一列表内浏览其他对象。[详情预览](https://docs.plane.so/work-items/work-item-details) | Issue、PR、CI、审批共用列表与详情。关闭详情后恢复筛选、滚动及焦点，手机以单页详情承接 |
| [Onyx](https://github.com/onyx-dot-app/onyx) | 每轮答案打开独立来源面板，分开已引用和仅检索的文档。[来源面板](https://docs.onyx.app/overview/core_features/chat#sources-panel) | 每轮保存证据快照。有明确关联才标「已引用」，没有关联只标「检索命中」 |
| [Langfuse](https://github.com/langfuse/langfuse) | 从会话轮次跳到对应调用轨迹。[会话回放](https://langfuse.com/docs/observability/features/sessions) | 主回答只放结果与异常。按需展开步骤、耗时、冲突和工具返回，保留原始技术详情 |
| [assistant-ui](https://github.com/assistant-ui/assistant-ui) | 将消息、会话、输入区建成可组合的 UI 部件。[Thread 实现说明](https://github.com/assistant-ui/assistant-ui/blob/main/apps/docs/content/docs/primitives/thread.mdx) | 拆分现有首页的视图部分。继续使用已有会话状态和流式协议，避免一次迁移两套运行时 |
| [Primer React](https://github.com/primer/react) | 以语义色和布局组件组织开发者界面。[颜色](https://primer.style/product/getting-started/foundations/color-usage/) · [分栏布局](https://primer.style/product/components/split-page-layout/) · [按钮](https://primer.style/product/components/button/) | 借用状态、层级与按钮规则，映射到现有 Tailwind 变量。保留本产品的中文字号和品牌色 |

**还要看不同资料之间的取舍。** Linear 将高密度列表与弱化导航同时使用，复盘强调一致的页头和操作位置。适用于本项目的筛选、列表和边栏，长回答仍需更舒展的行距。[Linear 设计复盘](https://linear.app/now/how-we-redesigned-the-linear-ui) · [后续调整](https://linear.app/now/behind-the-latest-design-refresh)

密度会与可点击性冲突。列表按信息量分普通和紧凑两档，触控下放大控件。颜色会与业务含义冲突。底色借鉴 Geist 的两级背景，语义用 Primer，主色从 Git 增删色中分离。AI 场景要让人看懂建议来自哪里，解释入口直接连接到证据。[Carbon 数据表](https://carbondesignsystem.com/components/data-table/usage/) · [Geist 色阶](https://vercel.com/geist/colors) · [Google PAIR](https://pair.withgoogle.com/chapter/explainability-trust/) · [IBM AI 标识](https://carbondesignsystem.com/components/ai-label/usage/)

## 3. 第一轮视觉规范（历史参考）

### 3.1 两个色彩方向

**推荐 A，石墨灰配鸢尾紫。** 用白色主区、灰色导航和略浅的证据区划分空间。紫色只标识品牌、选中、链接、焦点和主操作。代码增删和 CI 状态仍用红绿。若界面已有紫色「已合并」图标，保留合并图形及文字，避免让它与可点击链接长得一样。

**备选 B，石墨灰配松石青。** [查看同一画面](assets/teal.png)。浅色主操作 `#086762` 配白字，暗色 `#71D8CF` 配 `#0C2527`。青色与绿色成功状态相近，需依靠勾选图标、文字及位置区分。两案保持布局和业务色一致，便于直接比较。正式版建议选一个品牌色，保留明暗主题。

| 语义用途 | A 浅色 | A 暗色 | 使用约束 |
| --- | --- | --- | --- |
| 主内容 / 导航 / 证据区 | `#FFFFFF` / `#F5F6F9` / `#F9FAFC` | `#181A21` / `#12141A` / `#1D2029` | 以表面差异、间距、分隔线建立层级 |
| 正文 / 辅助文字 | `#1B2030` / `#596477` | `#EDF0F6` / `#A7B0C2` | 重要元信息不用叠加透明度 |
| 装饰线 / 输入边界 | `#E1E4EB` / `#838B9C` | `#323642` / `#768199` | 装饰线不可单独承担交互识别 |
| 主操作底 / 字 | `#5145B8` / `#FFFFFF` | `#B9B2FF` / `#19162F` | 同组只给一项实色主操作。导航不发光 |
| 选中底 / 字 / 焦点环 | `#EBE9FC` / `#473BA5` / `#6154CD` | `#302C50` / `#C6C0FF` / `#B9B2FF` | 焦点环 2px，外偏移 2px，焦点与当前页可区分 |
| 成功字 / 底 | `#156746` / `#E4F6EE` | `#79DFB5` / `#15382E` | 通过、执行成功，附勾选图标 |
| 注意字 / 底 | `#8A5006` / `#FFF3D9` | `#FFCC7C` / `#422F19` | 待确认、阻塞、数据过期，明确原因 |
| 失败字 / 底 | `#AE3045` / `#FFEBEE` | `#FF99A8` / `#41232E` | 失败和危险提示。删除操作明确写对象 |

按 W3C 相对亮度公式计算，A 的正文对主背景为 **16.21 / 15.22**，辅助文字对导航背景为 **5.53 / 8.44**，主按钮字对底为 **7.26 / 9.08**，输入边界对主背景为 **3.42 / 4.44**，均按浅色 / 暗色排列。三组状态文字对各自浅底最低 **5.55**。以上只验证指定静态色对。[对比计算与例外](https://www.w3.org/TR/WCAG22/#contrast-minimum)

### 3.2 排版与交互尺度

这些数值是样稿起点，便于在真实中文内容上评审。字体层级参考 [Ant Design 中文排版](https://ant.design/docs/spec/font-cn/) 与 [Primer 字阶](https://primer.style/product/getting-started/foundations/typography/)。

| 元素 | 字号 / 行高（px） | 约定 |
| --- | --- | --- |
| 页面任务 / 结论 | 24/34、20/30 | 每页一个主标题。省去重复项目名、英文眉题和大段介绍 |
| 回答 / 通用界面 | 15/27、14/22 | 回答正文约 660–760px 宽。小屏可用 14/24，长内容保持自然段 |
| 辅助信息 / 代码 | 12/19、13/24 | 中文优先系统字体和苹方、微软雅黑。路径、行号、SHA 用等宽字体，数字使用等宽位数 |
| 间距 / 圆角 | 4、8、12、16、24、32 / 6、8、12 | 同组更紧，跨组留白。卡片用于可独立移动或需要独立边界的内容。行列表默认 40px，紧凑 32px |
| 控件 / 动效 | 桌面 32–36px，触控主操作建议 44px | 主按钮有动词和对象。悬停改变背景，选中增加图标或字重。过渡 120–180ms，减少动态效果时停用位移、扫线和循环脉冲 |

## 4. 页面怎样重排

### 4.1 一个外壳，三种宽度

| 样稿断点 | 导航与会话 | 主内容与证据 |
| --- | --- | --- |
| ≥1200px | 224px 单栏，≥1500px 可至 240px | 右栏默认 310px，大屏 344px。用户可收起，主列宽度不足约 640px 时自动把证据移入抽屉 |
| 900–1199px | 204px，可收起 | 主内容占余宽，点来源打开右侧抽屉 |
| <900px | 菜单打开左抽屉 | 单列内容，右侧证据按需打开，同一时刻只有一个抽屉。输入区避开软键盘和安全区 |

实际实现优先观察**容器可用宽度**，以上视口断点用于复现样稿。取消工作台 `min-height:600px` 对短视口的强制约束。主要内容按文档流或单一主滚动区呈现，Diff、长日志和图谱在自己的区域滚动。

- **左侧**保留工作台、审批队列、全部工具和近期会话。工具目录按「协作、知识、治理、管理」分组，原 14 个入口都可搜索和直接访问。试用时观察用户寻找 PR、CI 的时间，若常用工具被藏得太深，允许固定常用入口。
- **顶部**展示仓库、当前页面和必要操作。跨页传递明确的仓库 ID，优先使用经校验的链接参数，再使用当前用户的选择。项目不存在或无权访问时显式提示。团队多仓选择独立保存。现状差异见 [首页仓库状态](../../frontend/app/page.tsx#L124) 和 [PR 页初始化](../../frontend/app/pull-requests/page.tsx#L32)。
- **中间**无会话时显示一个输入区、三个待办入口与少量示例问题。进入对话后，原六项统计收为「仓库概况」中的待处理 Issue、待审 PR、失败 CI 及历史筛选。用户上翻查证时暂停自动跟随，显示「回到最新」。保留计划、停止、重试、反馈和上下文诊断。
- **右侧**默认跟随当前任务显示审查依据、执行步骤。保留「浏览仓库」入口，通往 Issue、PR、CI、团队、记忆与知识库、技能与 MCP、图谱这 [七个现有视图](../../frontend/components/workbench/types.ts#L539)。从结论点击引用时直接定位证据，关闭后回到原文。

### 4.2 全部 15 个页面的改造清单

| 范围 | 第一眼要回答的问题 | 页面处理 |
| --- | --- | --- |
| `/` | 现在看哪个仓库，结论是什么 | 贯通问题、证据、草稿。未登录时展示独立登录区，登录后无仓库时引导接入 |
| `/issues`、`/pull-requests`、`/ci` | 该怎么处理，有什么根据 | 列表保留筛选和选中项。Issue 显示优先级、负责人建议和依据，PR 显示合并建议、阻塞项与逐文件差异，CI 显示首个错误、可能原因和修复步骤 |
| `/action-drafts` | 我将对哪个对象执行什么操作 | 待审列表、完整预览、复核和结果。创建表单改为按需打开，明确当前手动创建的是周报记录 |
| `/knowledge`、`/knowledge/[id]`、`/rag` | 文档可用吗，回答依据是哪段 | 列表展示状态与失败原因，详情保留文档、检索、配置三个深链接。问答与单独检索分开保存结果 |
| `/code-graph` | 哪些调用者受影响 | 默认线索为符号、关系、代码片段，明确分支或 PR 快照。提供关系列表，可选图形视图 |
| `/workflow-runs`、`/evals` | 哪一步失败，哪些指标退化 | 运行记录先显示失败、冲突和结论，再展开任务和工具。评测按回归幅度或失败类型筛选，保留逐题诊断 |
| `/repos`、`/workspaces`、`/reports` | 数据什么时候更新，覆盖哪些仓库 | 连接和同步分步，突出最近同步结果和可恢复错误。多仓范围独立标明，周报生成前展示范围、日期，生成后先预览 |
| `/chat` | 如何排查一次直接调用 | 保留为直连调试入口，标出调试用途。统一中文示例、错误和流式状态，原始响应可展开 |

### 4.3 两条不能靠外观解决的流程

**证据必须跟随回答。** [RAG 页](../../frontend/app/rag/page.tsx#L239) 把来源放在页级状态，单独检索还会 [覆盖来源](../../frontend/app/rag/page.tsx#L268)。[服务端](../../backend/app/services/rag/qa.py#L210) 在证据不足时也可能返回候选文档，`retrieval_count` 是返回来源数量。将 `sources`、`generation_mode`、`answer_gate` 和耗时存入对应轮次。正文中能对应的编号才算引用，关联不明时显示「检索命中 3 条，证据不足」。切回第一轮时恢复当时的证据，切仓时隔离旧结果。

**审批必须反映实际权限和后果。** [现状](assets/drafts.png) → [样稿](assets/review.png)。列表选中草稿后，固定展示仓库、目标编号、动作、风险和完整内容。复核框写明「发布评论到 PR #248」或「关闭 Issue #106」，默认焦点在「返回审阅」。退出复核不改变草稿状态。「撤销草稿」独立操作。后端仍负责最终授权和执行。依据见 [权限定义](../../backend/app/services/permissions.py#L13)、[审批与取消](../../backend/app/api/routes/action_drafts.py#L158)、[审计权限](../../backend/app/api/routes/action_drafts.py#L131)。

| 角色 | 起草 | 批准执行 | 取消待确认草稿 | 查看完整审计 |
| --- | --- | --- | --- | --- |
| Owner | 可以 | 可以 | 可以 | 可以 |
| Maintainer | 可以 | 可以 | 可以 | 无权 |
| Developer | 可以 | 无权 | 通常限本人，按后端判定 | 无权 |
| Viewer | 无权 | 无权 | 无权 | 无权 |

- 执行中禁用重复提交。遇到 409 或已被处理，重新拉取最新状态。请求超时先查询结果，避免盲目重发。审计数据区分无权、失败、空记录。列表接口最多返回 100 条，计数应说明范围。[草稿接口](../../backend/app/api/routes/action_drafts.py#L116)
- 现有 [send_report](../../backend/app/api/routes/action_drafts.py#L72) 仅登记。用「已记录，未外发」。有真实外部结果时再显示外部链接。当前 [草稿响应](../../backend/app/schemas/action_drafts.py#L19) 缺少创建人，精确控制 Developer 撤销入口建议增加 `can_cancel`。缺少目标时不得从标题猜编号。

## 5. 如何分批落地

**技术决策。** 保留 [Next.js 15、React 19、Tailwind 3、Radix 和 Lucide](../../frontend/package.json)。沿用现有 CSS 变量到 [Tailwind](../../frontend/tailwind.config.ts) 的映射，表中的 Hex 色值落地时转成当前 HSL 格式。先增加 `surface-subtle`、`control-border`、`focus`、`selected`、状态字底色与 `diff-add / diff-del`，将 `glow` 暂时映射到普通主按钮以兼容旧页。保留 [主题偏好](../../frontend/components/theme-provider.tsx)，在首帧正确应用明暗，避免先亮后暗。无需引入另一套完整 UI 框架。

### 5.1 样稿与真实接口间的差距

| 内容 | 前端现在就能做 | 需要数据支持时如何降级 |
| --- | --- | --- |
| 审查发现与 Diff | 将 [分析返回结构](../../backend/app/schemas/analysis.py#L43) 映射到 [前端类型](../../frontend/components/workbench/types.ts#L199)，补齐可选 `review_findings`，共用正文组件 | [patch 可为空](../../backend/app/schemas/pull_requests.py#L9)。无补丁时列文件、增删量和已知证据，不合成代码行 |
| PR 与 CI | [CI 接口](../../backend/app/schemas/ci.py#L10) 可显示某次运行及其 jobs、日志 | 当前列表无明确 PR/提交关联，缺少关联时标「仓库近期运行」。需按 PR 对应的提交或明确的运行 ID 关联后，才显示该 PR 的检查数 |
| 回答与来源 | [流式结果类型](../../frontend/components/workbench/types.ts#L94) 有 `citations`，[当前 final 处理](../../frontend/app/page.tsx#L1322) 可补存来源和运行 ID | 按消息绑定，历史缺少来源时说明不可用。不可把最近检索结果补到旧回答上 |
| 从回答进入草稿 | 有明确草稿 ID 时进入同仓草稿详情，待发布内容必须由用户核对 | [聊天服务](../../backend/app/api/routes/chat.py#L1386) 某些路径将 ID 写在回答或工具记录里。优先增加稳定的结构化 `draft_id`，未拿到时跳转同仓队列，不自动选择或批准首条 |

### 5.2 实施顺序和工作量

粗估按一名前端开发、沿用现有组件、含常规联调和回归计算。估算不含新增后端接口、品牌资产制作和等待反馈的时间。**首批 A–C 约 6–9 人日**，优先验证入口是否好找和证据是否可信，再决定其余页面的节奏。

| 批次 | 任务与主要文件 | 可以进入下一批的条件 | 人日 |
| --- | --- | --- | --- |
| A 基础样式 | `app/globals.css`、`tailwind.config.ts`、`components/ui`、`theme-provider.tsx`。统一按钮、输入、标签、标题、错误和空状态 | 两套主题中的默认、悬停、焦点、选中、禁用、加载、错误可区分。共享组件抽查无意外变化 | 1–2 |
| B 外壳与工作台 | `components/layout/app-shell.tsx`、`app/page.tsx`、`components/workbench`。先拆出导航、会话、正文、输入区和证据面板，再调整宽度 | 1280px 主列至少 700px，320px 可输入和发送，14 个入口可达，跨页返回流式内容仍在 | 3–4 |
| C 审批队列 | `app/action-drafts/page.tsx`、`components/layout/auth-controls.tsx`、`components/ui/modal-shell.tsx`。复用登录态，权限、预览、确认与结果分开 | 四角色和并发冲突通过模拟验证，退出弹窗不提交，审计无权不会显示空结果 | 2–3 |
| D 分析与问答 | `analysis-overlays.tsx`、独立 Issue/PR/CI 页、`rag/page.tsx`、知识详情。抽通用结果组件和按轮来源 | 弹窗和独立页结论一致，原始数据可查，连续两轮和单独检索互不覆盖 | 3–5 |
| E 其他页面与收尾 | 仓库、团队、图谱、执行记录、评测、周报与调试。迁移列表、工具栏、页头，清理废弃样式 | 全部 15 页明暗巡检、键盘和小屏验收通过，清理旧开关 | 3–5 |

**控制回归范围。** 新外壳先用独立入口开关或限定作用域的样式试用，每批单独提交。保留 [ChatWorkspaceProvider](../../frontend/components/chat-workspace-provider.tsx) 的用户隔离、流式订阅、取消句柄与原有路由，避免在改布局时改写请求生命周期。一次只渲染一个版本的工作台。若出现跨仓数据串用、权限显示错误、流式回答丢失或窄屏阻断，先关闭新外壳或回退对应批次，后端写入链路不变。

## 6. 验收清单

### 6.1 以 WCAG 2.2 AA 为目标

这是优先核查项，完整符合性需在产品实现后另行评估。WAI-ARIA APG 提供交互模式参考，样稿中的字号、间距、颜色选择与断点是本项目的设计建议。

- [ ] 普通文字含占位符至少 4.5∶1，符合大号文字条件的至少 3∶1。识别控件或状态所必需的非文本线索与相邻色至少 3∶1。状态同时配文字、形状或图标。[文字](https://www.w3.org/WAI/WCAG22/Understanding/contrast-minimum.html) · [非文本](https://www.w3.org/WAI/WCAG22/Understanding/non-text-contrast.html) · [颜色使用](https://www.w3.org/WAI/WCAG22/Understanding/use-of-color.html)
- [ ] 320 CSS px 等效宽度时普通内容可重排，放大文字至 200% 仍能完成操作。必要的二维内容只在局部滚动。[重排](https://www.w3.org/WAI/WCAG22/Understanding/reflow.html) · [文字缩放](https://www.w3.org/WAI/WCAG22/Understanding/resize-text.html)
- [ ] 键盘可操作，焦点可见且不被固定输入区等内容完全遮挡。指针目标至少 24×24 CSS px，满足间距等例外时除外。分栏拖动另提供可点击的宽度档位和键盘方向键。[键盘](https://www.w3.org/WAI/WCAG22/Understanding/keyboard.html) · [焦点可见](https://www.w3.org/WAI/WCAG22/Understanding/focus-visible.html) · [焦点遮挡](https://www.w3.org/WAI/WCAG22/Understanding/focus-not-obscured-minimum.html) · [目标尺寸](https://www.w3.org/WAI/WCAG22/Understanding/target-size-minimum.html) · [拖动替代](https://www.w3.org/WAI/WCAG22/Understanding/dragging-movements.html)
- [ ] 模态框内焦点循环，Esc 退出后回到触发点。页签关联内容区。Ctrl/⌘ K 根据平台提示，方向键选择，回车进入当前项。[输入框](../../frontend/app/page.tsx#L2023) 与命令搜索在中文输入法组合态不触发发送或跳转。完成、停止、失败等消息可被读屏工具感知，流式文字不逐字播报。[对话框](https://www.w3.org/WAI/ARIA/apg/patterns/dialog-modal/) · [标签页](https://www.w3.org/WAI/ARIA/apg/patterns/tabs/) · [组合框](https://www.w3.org/WAI/ARIA/apg/patterns/combobox/) · [状态通知](https://www.w3.org/WAI/WCAG22/Understanding/status-messages.html)

### 6.2 以真实任务决定是否推广

| 用例 | 通过条件 |
| --- | --- |
| 从仓库 B 查看 PR，打开失败日志，再返回会话 | 仓库、选中项和滚动位置正确。已绑定的来源一次点击可达，缺少证据时不显示伪造计数 |
| 长回答生成中切到知识页，再返回、停止、重试 | 无重复请求，文本和取消能力保留。换账号后不出现前一用户内容 |
| 依次问 A、B，单独检索 C，再点击 A 的证据 | 回到 A 的来源。检索命中而拒答时有明确说明，失败状态可重试 |
| 分别用四种角色进入审批，再模拟重复点击、409、403、超时 | 未授权用户无执行入口。退出复核零写入，一次确认最多发起一次提交。状态不明时先查结果，周报明确「未外发」 |
| 无仓库、长仓库名、空列表、筛选无结果、同步中、离线和权限不足 | 显示不同原因及可行下一步。普通内容不横向裁切，遮挡、不可退出弹层为阻断问题 |

落地时覆盖 320、390、768、1024、1280、1440px 和两种主题。跑 `node frontend/scripts/test-chat-navigation.cjs`、`npm --prefix frontend run lint`、`npm --prefix frontend run build`，再用浏览器回归上述路径。建议邀请 3–5 位实际使用者交替试用新旧方案，记录找到失败原因的耗时、找错仓库次数及能否正确说出「是否已发布」。如果收起工具后找入口更慢，优先把常用工具固定回左栏。

### 6.3 本轮验证与限制

- 已用 Chrome 检查本地开发版工作台 4 种宽度和审批页桌面截图，所有业务请求都使用模拟数据。原版图中左下角开发指示器属于开发环境。
- 已用 Chrome 检查离线样稿 6 种宽度的工作台布局、原版切换、抽屉和来源定位，在桌面检查两种强调色及明暗切换、模拟身份、确认与返回，并在手机尺寸检查审批路径。现有 [流式状态测试](../../frontend/scripts/test-chat-navigation.cjs) 通过。
- 这是 AI 辅助的定向调研，覆盖 7 个 GitHub 项目及其相关规范和案例。未穷举所有开源项目，未进行真人可用性测试、真实 GitHub 写入、真机软键盘或完整读屏验证。其他路由以源码检查为主。未实施产品重构，未把样稿结果当作生产性能、操作提速或无障碍认证。
