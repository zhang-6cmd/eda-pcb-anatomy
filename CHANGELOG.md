## 1.14.0（2026-12-19）

立体视角改为**以画布中心为轴的全方位 3D 轨道旋转**（拖动即可转，不再只固定倾斜一个角度）：

- **动态 3D 轨道旋转**：`#board.iso` 去掉写死的 `rotateX(32deg) rotateZ(-11deg)` 静态倾斜，只保留投影阴影；新增 `state.isoRx / isoRy / isoScl`（默认 32° / -11° / 0.9）、`ISO_PERSP = 1600`、`isoTransformCss()`（`perspective(1600px) rotateX(rx) rotateY(ry) scale(k)`）与 `applyIsoTransform()`。
- **拖动 = 绕中心旋转**：立体视角下按住画布拖动，水平拖 = 绕竖轴 360° 自由旋转（`isoRy = 起始角 + dx × 0.42`），垂直拖 = 俯仰翻转（`isoRx` 限制在 -88°~88°，可俯视/仰视/近乎翻转），不再做 2D 平移；平面视图拖动平移保持不变。双击画布复位回 32° / -11°。
- **坐标反投影保证旋转后仍可点选**：新增 `pointerLocal(clientX, clientY)`（逆透视 + 逆旋转 2×2 线性方程求解）与 `localToClient(sx, sy)`（正向投影）。悬停、单击、双击、滚轮缩放及走线信息浮框锚点全部改用这套投影坐标，旋转到任意角度后悬停高亮、点选元件、点选整条走线依然精确。
- **交互提示**：立体视角开启时状态栏提示「按住画布拖动可围绕中心全方位旋转」，副标题「左右拖 = 绕竖轴 360° 旋转 · 上下拖 = 俯仰翻转 · 双击复位」；按钮 title 与底部 hint 同步更新。
- **测试与验证**：更新 T31（浮框锚点改用 `localToClient`），新增 T38（立体轨道旋转状态、变换函数、拖拽公式、反投影坐标、双击复位、旧静态倾斜已移除）；`npm test` 38/38 通过，`npx eslint` 0，`npx tsc --noEmit` 0。无头 Edge 实测：平面视图点击 U1 命中；进入立体视角拖拽后 transform 由 `rotateX(32deg) rotateY(-11deg)` 变为 `rotateX(57.2deg) rotateY(52deg)`；旋转后悬停反投影仍精确显示「U1 · X -1800 Y 500 mil」并成功点选 U1；双击复位回 32° / -11°；全程 0 JS 异常。
- 构建产物 `build/dist/pcb-anatomy_v1.14.0.eext`（同一版本号在 EDA 里重复导入不会刷新，装新版请确认版本号为 1.14.0）。

## 1.13.0（2026-12-19）

走线改为**写实清晰线稿**，去掉霓虹模糊；顺带修复原理图页仍显示图层控制条的问题：

- **走线去模糊、写实化**：新增 `trackDrawWidth(tr, s)`——原理图直线固定细线宽（1.5–2.2px），PCB 铜线按实际线宽×缩放（1.5–5.2px）。`drawRoutes` 普通走线不再用 `shadowBlur` 发光，改为先压一条暗色细衬边（`rgba(2,8,14,0.55)`，宽 +0.9/+1.1px）再画清晰同色实线；悬停只加粗 1.1px 并切到该层高亮色，原理图连线透明度 0.95；选中整条网络时其余线降到 0.22。
- **高亮与选中外框去霓虹**：`drawSelectedNet` 去掉 20/12 大范围模糊，改为窄幅同色提亮边（`lw + 4.2`，`shadowBlur = 6`）+ 清晰主线（`lw2 + 1.4`，无模糊）+ 1.8px 端点圆点，仍保持各层自身亮色不发白；元件选中/直连外圈由大光晕改为暗色衬边 + 清晰细框（1.8px / 1.4px）。
- **白点过孔与图层淡线同步线宽**：过孔白点半径跟随新线宽（含高亮网络 `+1.4`）；`drawLayerCopper` 淡色铺线按写实线宽 ×0.85（1.1–3.2px）清晰绘制。
- **原理图模式隐藏图层控制条**：在读取板数据 / 原理图数据 / 快照恢复 / 退回 PCB 四处切换 `state.schematicMode` 后调用 `syncLayerCtl()`，原理图页不再出现「表层/底层/透明度」控制条。
- **测试与验证**：T30 更新为写实高亮的透明度与线宽断言；新增 T37（写实线宽、暗边实线、无霓虹模糊、外框写实描边、原理图隐藏图层条）；`npm test` 37/37 通过，`npx eslint` 0，`npx tsc --noEmit` 0；无头 Edge 验收离线演示页（PCB 选中 U1）、密集原理图模拟（选中 U1，细线清晰无光晕）与 `mock_popout_test` 回归均 0 JS 异常。
- 构建产物 `build/dist/pcb-anatomy_v1.13.0.eext`（同一版本号在 EDA 里重复导入不会刷新，装新版请确认版本号为 1.13.0）。

## 1.12.0（2026-12-19）

保留真实元件封装造型，把板图那一层恢复为之前的深蓝透明板底，并补齐透明图层、过孔白点与中间层分色：

- **板框恢复之前的样式**：`#board` 移除 v1.11 的深绿哑光阻焊配色与金属板边，恢复深蓝半透明渐变（`rgba(12,46,82,0.55)` → `rgba(8,30,58,0.38)` → `rgba(10,40,76,0.5)`）+ 青色圆角描边与光晕 + 板内细框 + 100mil 青色点阵；工作区恢复深蓝网格底与青色角标；v1.11 按封装真实绘制的元件本体/引线/镀金焊盘/白色丝印位号全部保留。
- **透明图层：淡蓝底层 / 淡红表层，透明度可调**：板内自下而上叠加底层淡蓝透明层与表层淡红透明层；每个元件按所在层（`layerSideOf`，1=表层红、2=底层蓝）加半透明底片；未选中元件时以淡色平铺所有已读走线。画布右上角新增图层控制条（`#layerCtl`）：`表层` / `底层` 开关 + `透明度` 滑块（5%–95%，数值越大越透明）与百分比显示；`state.layerOpacity / showTopLayer / showBottomLayer` 由 `initLayerCtl()` 读写 `localStorage`（`pcb_anatomy_layer_view_v1`）自动记忆；关掉的图层其元件、走线与图层底片一起隐藏；原理图模式自动隐藏控制条。
- **过孔 = 线上等线宽白点**：新增 `drawViaWhiteDot(x, y, lineWidth, alpha)`（半径 = 线宽的一半，实心白色圆点）与 `netTrackWidth()`；`drawRoutes` 普通过孔、整条高亮网络的过孔、`drawLayerCopper` 淡色走线过孔统一改为白点，移除 `#ffd166` 金色圆环与 `#0a1a2a` 暗底。
- **顶层红 / 底层蓝 / 中间层每层各自颜色**：`INNER_PALETTE`（`#c06bff`、`#ffb340`、`#3fe08a`、`#ff7ad9`、`#6fe3ff`、`#e8e05a`、`#ff9557`、`#8f9bff`）与 `INNER_HOT_PALETTE` 高亮色板；`innerLayerIdx()` 按 EDA 图层号（≥3）、`INNERn` 层名或字符串哈希稳定取色；`trackColorOf` / `trackHotColorOf` / `trackLayerText` 改为可接收走线对象，`drawRoutes` 逐条走线取色，`drawSelectedNet` 按每条线所属层高亮，走线浮框显示「内层 N」；左上图例动态追加「内1 / 内2 …」颜色线段。演示数据补充 layer 3（GND）与 layer 4（VDD_3V3）中间层走线。
- **测试与验证**：T30 的透明度断言随滑块同步更新；T35 保留真实元件造型断言；新增 T36（旧板框恢复、透明图层 UI/持久化、等线白点过孔、中间层分色、演示数据含内层）；`npm test` 36/36 通过，`npx eslint` 0，`npx tsc --noEmit` 0；无头 Edge 验收离线演示页（默认/选中 U1/立体视角/关底层/透明度 85%/透明度 5%）、密集原理图模拟与 `mock_popout_test` 回归均 0 JS 异常。
- 构建产物 `build/dist/pcb-anatomy_v1.12.0.eext`（同一版本号在 EDA 里重复导入不会刷新，装新版请确认版本号为 1.12.0）。

## 1.11.0（2026-12-19）

板图视觉重做为**工业级 PCB 观感**（替代原先偏卡通的霓虹圆角块），并把打开入口与独立窗口握手补稳：

- **板图重做：专业 PCB 封装渲染**：`#board` 画布不再用霓虹青描边与糖果色圆角块。工作区改为石墨黑细网格 + 暗角；板子画成深绿哑光阻焊基板（斜向受光渐变 + 极淡磨砂丝纹 + 100mil 暗色定位点阵 + 金属细边与内倒角 + 板外投影，立体视角下带 drop-shadow）。
- **元件按封装绘制**：新增 `_pkgKind()` / `_bodyInset()` / `_drawCompBody()` / `_drawLeads()` / `_padDot()`：贴片阻容感/LED/二极管为陶瓷体 + 两端金属焊端（二极管带阴极色带、电容棕陶瓷、电感深铁氧体）；QFP/SOP/SOT-23/SOT-223/IC 为黑环氧本体 + 银色引脚 + 1 脚标点；晶振为金属屏蔽壳；USB-C 为银灰屏蔽壳 + 中缝；排针/端子座为塑料座；DC 座、蜂鸣器、按键、测试点各自成套；所有引脚统一为镀金焊盘（金属渐变 + 暗描边），原理图模式为深灰专业元件块（顶部受光棱 + 收敛的类别色标）。小元件在缩小视图下按屏幕最小 19×12px 等比放大（引脚保持真实坐标），位号按白色丝印排在封装下方（原理图仍在块内），命中检测同步加屏幕空间余量，避免缩放后点不到。
- **保留全部交互**：选中走线整条网络同色提亮（顶层红/底层蓝/原理图青绿，不变白）、只显示相连引脚并标 `#脚号 网络名`、丝印针脚名压在线路之上、走线可单独点选、走线信息框全窗口可拖动、网络橙框橙圈、步骤编号、立体视角均原样保留；图例/路径颜色未改。
- **顶部菜单直显 + 点击反馈**：`extension.json` 顶层新增 `"isShowAtHeaderMenu": true`，让「解剖台」直接出现在 EDA 顶部栏而不是折叠进「高级(A) → 扩展」；`src/index.ts` 新增 `toast()`（`sys_ToastMessage.showToastMessage` / 兼容 `showMessage`），点击打开/独立打开立即提示「正在打开 PCB 解剖台…」；`openAnatomy()` 打开前清掉残留的弹出请求，避免普通打开被旧标记误弹。
- **独立窗口握手防误弹**：`openAnatomyDetached()` 改为写入时间戳（`String(Date.now())`）而不是固定 `'1'`；模板轮询只响应 20 秒内的新鲜请求，过期残留（含旧版 `'1'`）自动清除并忽略，修复「隐藏 iframe 被节流导致 watcher 没清标记 → 下次普通打开意外弹出/看似没反应」。
- **测试与验证**：新增 T35（专业 PCB 渲染要素/旧霓虹渐变移除/顶部菜单直显/点击提示/时间戳与 20s 过期）；`npm test` 35/35 通过，`npx eslint` 0，`npx tsc --noEmit` 0；无头 Edge 截图验收：离线演示页（34 元件，未选中/选中 U1/立体视角）与密集原理图模拟（34 元件，未选中/选中 U1）均 0 JS 异常；`mock_popout_test` 回归通过（独立窗口弹出、hideIFrame、U1 实时联动、快照回退均正常）。
- 构建产物 `build/dist/pcb-anatomy_v1.11.0.eext`（同一版本号在 EDA 里重复导入不会刷新，装新版请确认版本号为 1.11.0）。

## 1.10.0（2026-12-19）

解剖台支持弹出为独立系统窗口（脱离嘉立创EDA 窗口，仍与 EDA 实时联动）；修正打开入口（原理图环境键 `schematic` + 全局快捷键）；修复立创编号把 STM32 误判成 LDO：

- **「⧉ 独立窗口」弹出**：`src/iframe-template.html` 顶栏新增按钮，`popOutDetached()` 用 `window.open(url + '#pcb-anatomy-popout=1', 'pcb_anatomy_popout', 'width=…,height=…,left=…,top=…,resizable=yes,…')` 打开独立系统窗口（EDA 桌面端为新的 Electron 窗口，有独立任务栏按钮和标题栏，可拖出 EDA 窗口/移到副屏）；弹出前把当前板数据写入 `localStorage['pcb_anatomy_popout_snapshot']`。
- **借用 EDA 接口实时联动**：新增独立窗口引导脚本（主脚本前）：识别 `window.name === 'pcb_anatomy_popout'` 或 URL hash `#pcb-anatomy-popout=1`，从 `window.opener.eda` 或打开的窗口注入的 `__ANATOMY_INJECT_EDA__` 取得同一份 `eda` 接口引用，独立窗口内刷新/选中/定位/网络高亮/AI 等全套功能与内嵌面板完全一致；`waitForEda` 在独立窗口里同步从 opener 拉取；`modeTag` 显示「独立窗口 · 与 EDA 实时联动」，`document.title` 改为「PCB 解剖台 · 独立窗口」。
- **腾出 EDA 窗口 + 降级兜底**：弹出成功后调用 `eda.sys_IFrame.hideIFrame('pcb-anatomy-panel')` 隐藏（不销毁）内嵌面板 iframe，EDA 接口通道继续存活；`popOutDetached` 还通过 150ms 定时器尝试 `w.eda = window.eda` 兜底（即使新窗口拿不到 opener）；无 opener / 原面板被销毁时，`waitForEda` 超时后自动 `loadPopoutSnapshot()` 以只读快照渲染（顶部标签「独立窗口 · 快照（未连接 EDA）」，3 个元件可正常浏览），状态栏说明并可点「刷新」重连。
- **菜单入口修正**：`extension.json` 顶部菜单键由已弃用的 `sch` 改为现行 `schematic`（EDA 4.1.128 的 `insertHeaderMenus` 支持表里两者都并到 sch，但规范键为 schematic），并把「解剖台」菜单补齐到 home / blank / schematic / symbol / pcb / footprint / pcbView / panel / panelView 全部环境（打开 / 在新窗口独立打开 / 有选中的页面含解剖当前选中的元件 / 关于）；定位到 EDA 会把扩展菜单收在顶部栏「∨」/ 高级(A) 里。`src/index.ts` 的 `activate()` 新增全局快捷键 `Alt+Shift+A`（`eda.sys_ShortcutKey.registerShortcutKey(['ALT','SHIFT','A'], '打开 PCB 解剖台', openAnatomy)`）；`openAnatomyDetached()` 写存储标记 `pcb_anatomy_popout=1` 再打开面板，模板 800ms 轮询读取到标记后自动调用 `popOutDetached()`；`openPanel()` 改为优先 `showIFrame`（隐藏过的面板重新显示）再 `openIFrame`。
- **修复 STM32F103C8T6TR 误判 LDO**：`haystackOf` 不再拼 `supplierId`，`BRIEF_PROP_KEYS` 去掉 `LCSC Part`（立创编号 `C279569` 的 `7956` 曾命中 `79L?\d{2}`）；LDO 正则对 78Lxx/79Lxx/HT75xx/HT73xx/HT7550/LDO 加字母数字边界（`(?<![A-Z0-9])…(?![A-Z0-9])`），真 LDO（AMS1117、78L05、79L05、HT7550、HT7333）与 Type=线性稳压器仍命中；U1 STM32F103C8T6TR 恢复识别为「主控/微控制器（MCU）」。
- **测试与验证**：新增 T33（9 个环境菜单/schematic 键/独立窗口菜单/快捷键/弹出按钮/借用 eda/hideIFrame/快照兜底）与 T34（C279569 回归 + 真 LDO 仍命中）；`npm test` 34/34 通过，`npx eslint` 0 错误，`npx tsc --noEmit` 0 错误；无头 Edge 模拟 EDA 壳（host 页创建 blob iframe 并注入 eda）端到端实测：内嵌面板读取 3 元件 → 点「⧉ 独立窗口」→ 新目标加载（hash `#pcb-anatomy-popout=1`、`hasEda=object`、`window.__ANATOMY_POPOUT__=true`、正常显示 3 元件与「原理图 · 直线连接」）→ host 日志出现 `hide:pcb-anatomy-panel` 且内嵌面板 display:none；在独立窗口点 U1 → host 日志新增 `clear → sel:U1 → zoom:100,100,2`（实时联动成立）；无 opener 的新标签等待 6s 后自动回退「独立窗口 · 快照（未连接 EDA）」并显示 3 个元件；全流程 0 JS 异常。
- 构建产物 `build/dist/pcb-anatomy_v1.10.0.eext`（同一版本号在 EDA 里重复导入不会刷新，装新版请确认版本号为 1.10.0）。

## 1.9.0（2026-12-19）

原理图图页也能用解剖台：同网络相连的元件之间用直线连接（青绿色），不再局限于 PCB 页：

- **新增原理图顶部菜单**：`extension.json` 新增 `sch` 菜单（打开 PCB 解剖台 / 解剖当前选中的元件 / 关于），分类加 `Schematic`；`src/index.ts` 的 `inspectSelected` 识别 `EDMT_EditorDocumentType.SCHEMATIC_PAGE(1)`，改用 `sch_SelectControl.getAllSelectedPrimitives_PrimitiveId` + `sch_PrimitiveComponent.get` 取选中位号。
- **读取原理图器件与网络**：iframe 内新增 `isSchematicDoc` / `docTypeLabel('原理图')` / `loadSchematicData` / `collectSchematicFromEda`：`sch_PrimitiveComponent.getAll(undefined,false)` 读当前图页元件（过滤 `#` 开头的伪位号），`getAllPinsByPrimitiveId`/`getAllPins` 读引脚坐标；`sch_Netlist.getNetlist('Protel2')` 优先、`sch_ManufactureData.getNetlistFile(...,'Protel2')` 备选解析网表（逐行块解析，兼容网络名里带括号），`core.netlistPinNet` 按位号+脚号匹配（大小写、前导 0 容错）；网表拿不到时 `sch_PrimitiveWire.getAll()` + `core.inferNetsFromWires` 按导线端点/T 接几何连通关系兜底。
- **元件之间直线连接**：新增核心 `core.buildSchematicRouting(components)`：每个网络每颗元件取一个代表引脚，按最小生成树（Prim）生成直线段（`kind:'line'`, `layer:'sch'`, `w:8`），`layerKindOf('sch')==='sch'`；三元件同网络 2 段、单颗元件不画线；`routeConnections` 新增 `schCount` 计数。模板绘制新增青绿色普通 `#2ee6a6` / 高亮 `#00ffb0`（同色外发光 + 加粗，不发白），图例「直连 · 相连 N 个元件 · M 段直线 · 点线高亮整条网络」，浮层显示「整条连线 N 段 · 连接 N+1 个节点」，状态栏显示「已选中整条连线」；右栏走线卡片改为「原理图连线（按网络直连元件）」。
- **原理图交互与安全隔离**：定位改用 `sch_SelectControl.clearSelected/doSelectPrimitives` + `zoomTo`；选中轮询改读 `sch_SelectControl` 并按文档类型分发；网络高亮改用 `sch_SelectControl.doCrossProbeSelect([], [], [net], true, false)`；步骤编号只叠在中间原理图、不写 EDA 画布；坐标栏标注 `（10mil/格）`、详情显示「页面：原理图页」、底部提示与标签切换为原理图文案；不调用任何 `pcb_*` 专用接口。
- **测试与验证**：新增 T32（网表解析、引脚匹配、MST 直线连接、sch 层归一化、导线兜底推断、sch 菜单与模板关键词），`npm test` 32/32 通过；`npx eslint` 0 错误、`npx tsc --noEmit` 0 错误、模板 3 段脚本 `node --check` 通过；无头浏览器 + 模拟 sch API 端到端验证：读取 3 个元件/3 个网络、4 段青绿色直线（2370 像素）、点 U1 后调用 clear/sel/zoom、右栏显示「在原理图中定位」、0 JS 异常；PCB 离线演示页旧交互回归（信息框拖动 1164>1117、夹取、点空白隐藏）通过。
- 构建产物 `build/dist/pcb-anatomy_v1.9.0.eext`（同一版本号在 EDA 里重复导入不会刷新，装新版请确认版本号为 1.9.0）。

# 更新记录

## 1.8.0（2026-12-19）

走线信息框改为全窗口浮层、可自由拖动（不再局限在 PCB 画布内、不再被侧栏挡住）：

- **浮框挂到整个窗口**：去掉原画布内绘制、按 PCB 画布宽高夹取的走线浮层，改为挂载在 `body` 上的 `position: fixed` DOM 浮框（z-index 120），可在插件窗口整个范围内显示——左栏、右栏、底部状态栏上方都能放，文字不再被画布边界或右侧详情栏截断。
- **可自由拖动**：按住浮框即可拖动（浮框左侧有 ⠿ 拖动把手，拖动时显示抓取光标），位置只受整个窗口边界约束，不会被 PCB 画布裁切；松手后保持在该位置，缩放/悬停重绘不会把浮框弹回原位；选择另一条走线时重新贴近新走线出现，点空白取消或切换元件自动隐藏。
- **边界与重绘**：初始位置按所点走线段中心换算成窗口坐标（贴近线路），拖动/窗口尺寸变化时自动夹在窗口可视范围内；浮框颜色仍跟随所点线层的高亮色（顶层亮红 / 底层亮蓝 / 内层亮紫），内容保持「网络 · 整条线 N 段 · 总长 M mil · 宽 W mil」。
- 实测：无头浏览器离线演示页选中 U1 → 点击 VDD_3V3 底层走线出现信息框（336×27）→ 拖到右侧详情栏上方（x=1164 > 画布右边界 1117，elementFromPoint 命中 routeTip）→ 拖到窗口右下角自动夹在窗口内 → 点空白取消后浮框隐藏；截图核对拖动把手、颜色与位置正常；`npm test` 31/31 通过（新增 T31），`npx eslint` 0 错误、`npx tsc --noEmit` 0 错误。
- 构建产物 `build/dist/pcb-anatomy_v1.8.0.eext`（同一版本号在 EDA 里重复导入不会刷新，装新版请确认版本号为 1.8.0）。
- **演示视频**：上传 `docs/pcb-anatomy-demo.mp4`（65 秒，1440×810 / 30fps，H.264 + AAC，中文字幕 + 中文旁白，片头片尾带统一话题 #嘉立创EDA AI生态热身赛）与封面 `docs/pcb-anatomy-demo-cover.jpg`，覆盖点选识件、悬停/单击走线整条网络同色高亮、信息框拖到右栏/底部/左栏、顶层红线红框、搜索 1117 查看 U2 AMS1117-3.3 及 AI 讲解入口。

## 1.7.0（2026-12-19）

点击走线 → 整条线全高亮，颜色用对应层的更亮更艳版本（不再变白）：

- **整条线全高亮**：单击任意一段走线，不再只亮这一小段，而是把同一网络的全部线段（跨顶层 / 底层 / 内层）和该网络过孔一起高亮——外发光 + 加粗主线 + 端点同色圆点，整条路径从起点到终点连贯醒目；其余不属于该网络的走线自动降到 30% 透明度当背景，选中网络一目了然。
- **颜色更亮更艳、不发白**：去掉原来的暖白高亮芯，改为同色系提亮——顶层亮红 `#ff2e55`、底层亮蓝 `#22b8ff`、内层亮紫 `#c06bff`，配同色外发光与加粗线宽；走线浮层边框与文字也跟随所点线层的亮色（点红线红框、点蓝线蓝框）。
- **浮层与状态栏改为整条线信息**：浮层显示「网络 · 整条线 N 段 · 总长 M mil · 宽 W mil」；状态栏显示「● 已选中整条走线 · 网络」+「整条线 N 段 · 总长 M mil · 过孔 V 个 · 点击段 层 宽 W mil · 点空白取消」。
- 实测：无头浏览器离线演示页选中 U1 → 点击 VDD_3V3 底层走线 → 状态栏显示「已选中整条走线 · VDD_3V3 / 整条线 18 段 · 总长 13480 mil · 过孔 8 个」，截图核对整条 VDD_3V3 网络的顶层红段与底层蓝段全部提亮、其余走线变淡、点击段中心像素为亮蓝 (33,184,255) 而非白色；`npm test` 30/30 通过（新增 T30），`npx eslint` 0 错误、`npx tsc --noEmit` 0 错误。
- 构建产物 `build/dist/pcb-anatomy_v1.7.0.eext`（同一版本号在 EDA 里重复导入不会刷新，装新版请确认版本号为 1.7.0）。

## 1.6.0（2026-12-19）

丝印针脚名压在走线之上，走线可单独点选高亮：

- **丝印针脚名/网络名始终在最上层**：元件绘制时先把针脚与网络标签收集进「优先 / 普通」两批（选中元件自身网络的标签优先），等走线、过孔、相连引脚、步骤编号全部画完后再统一做碰撞避让并绘制，红线/蓝线不会再盖住 `#1 3V3`、PA6/PB10 这类针脚名。
- **走线可单独点选高亮**：选中元件显示走线后，鼠标移到任意一条相关走线上会加粗并出现光晕、坐标栏显示「走线 · 网络 · 顶层/底层 · X Y mil」；单击该走线即单独选中——彩色粗光晕 + 暖白高亮芯 + 两端圆点，并弹出浮层显示「网络 · 层 · 长度(mil) · 线宽(mil)」，状态栏同步显示；点空白或切换元件取消。命中阈值随线宽/缩放自适应（5.5–10px），圆弧走线按采样折线逐段命中。
- **图例避让**：左上角走线图例（顶层红 / 底层蓝 · 相连 N 个元件 · M 段走线 · 点线路可单独选中）下移到 DOM 坐标读数下方，并把图例框、浮层框记入标签避让区，避免压住针脚名。
- **交互细节**：停在走线上光标变为手型；走线优先于元件命中（点在走线上选走线，点别处仍按原逻辑选元件）；窗口缩放/平移后命中随视图同步。
- 实测：无头浏览器打开离线演示页选中 U1 → 用真实鼠标事件点击 VDD_3V3 顶层走线中点 → 状态栏显示「● 已选中走线 · VDD_3V3 / 顶层走线 · 长 3570 mil · 线宽 10 mil · 点空白取消」，截图核对高亮芯/光晕/浮层与针脚名压线均正常；`npm test` 29/29 通过（新增 T29），`npx eslint` 0 错误、`npx tsc --noEmit` 0 错误。
- 构建产物 `build/dist/pcb-anatomy_v1.6.0.eext`（同一版本号在 EDA 里重复导入不会刷新，装新版请确认版本号为 1.6.0）。

## 1.5.0（2026-12-19）

选中元件即按真实走线点亮连接（顶层红 / 底层蓝），只显示相连的脚：

- **读取真实走线与过孔**：在 PCB 编辑页（或 3D/2D 预览页自动临时切到对应 PCB 读完切回）调用 `eda.pcb_PrimitiveLine.getAll()`、`eda.pcb_PrimitiveArc.getAll()`、`eda.pcb_PrimitiveVia.getAll()`，记录每段走线的网络、图层、起止坐标、线宽/圆弧角度；不写回、不修改 PCB。
- **选中元件后按走线连接周围元件**：把选中元件所有引脚的网络对应的走线全部画到解剖台板图上——**顶层走线红色（#ff4d5a）**、**底层走线蓝色（#3d9bff）**、内层紫色、过孔金色圆环；圆弧走线按角度还原弧度。板图左上角显示「顶层 / 底层」图例与相连元件数、走线段数。
- **相连元件只显示相连的脚**：有选中元件时，周围元件不再绘制无关引脚，只画与选中元件同网络、真正相连的焊盘——金色圆环 + 亮点 + 「#脚号 网络名」标注（自动避让重叠标签）；相连元件外框同步金色高亮。未选中时保持原有全部小圆点概览。
- **右栏新增「走线连接 · 顶层红 / 底层蓝」卡片**：显示本元件网络数、相关走线段数（顶层 / 底层 / 内层）、过孔数，以及相连元件清单与相连引脚；点相连元件行可直接切换查看。
- **离线演示数据同步**：`tests/fixtures/sample-board.json` 增加 126 段顶/底层演示走线与 61 个过孔，`demo/anatomy-preview.html` 打开即能体验选中→红蓝走线→只显示相连引脚。
- 实测：真实工程 PCB1 读出 1331 段直线走线、16 段圆弧走线、141 个过孔、117 个元件；`npm test` 28/28 通过（新增 T28），`npx eslint` 0 错误、`npx tsc --noEmit` 0 错误；无头浏览器打开离线演示页选中 U1 截图核对红/蓝走线、金色相连引脚与右侧走线连接卡片均正常。
- 构建产物 `build/dist/pcb-anatomy_v1.5.0.eext`（同一版本号在 EDA 里重复导入不会刷新，装新版请确认版本号为 1.5.0）。

## 1.4.0（2026-12-19）

大模型服务商补全：国内国外最流行的一起上（共 23 个预设，按分组下拉选择）：

- **国内主流 13 家**：DeepSeek、通义千问（阿里云百炼）、豆包 / 火山方舟（Ark）、腾讯混元、文心一言 / 百度智能云千帆、Kimi（月之暗面）、智谱 GLM、MiniMax 海螺、讯飞星火、阶跃星辰 StepFun、零一万物 Yi、百川智能、硅基流动 SiliconFlow（聚合）。
- **国外主流 8 家**：OpenAI（GPT）、Anthropic Claude、Google Gemini、xAI Grok、Mistral AI、Groq、OpenRouter（一个 Key 用多家模型）、Together AI。
- **本地 / 自定义 2 个**：Ollama 本机模型（免 Key）、自定义 OpenAI 兼容接口（中转 / 自建）。
- 服务商下拉改用 `optgroup` 分组（国内主流大模型 / 国外主流大模型 / 本地 / 自定义），由 `AI_PROVIDERS` 单一数据源自动生成；每个服务商带默认模型候选（可下拉选或手填）、API Key 获取地址与说明。
- 接口 URL 兼容增强：`chatCompletionsUrl` / `modelsUrl` 支持以 `/openai` 结尾的 Base URL（Google Gemini 的 OpenAI 兼容接口 `/v1beta/openai` 不再被误拼成 `/v1/chat/completions`），也支持直接填完整 `/chat/completions` 或 `/models` 地址；旧配置按域名自动识别服务商（新增火山方舟、混元、千帆、MiniMax、讯飞、阶跃、零一万物、百川、Anthropic、Gemini、xAI、Mistral、Groq、OpenRouter、Together）。
- 新增 T27，`npm test` 27/27 通过，`npx eslint` 0 错误、`npx tsc --noEmit` 0 错误；离线演示页用无头浏览器 + 模拟服务验证：下拉 23 项分 3 组、豆包/Claude/Gemini/Grok/千帆/OpenRouter/Groq 预填正确、Gemini `/v1beta/openai/models` 与 `/v1beta/openai/chat/completions` 探测与实时讲解往返成功、无脚本异常。
- 构建产物 `build/dist/pcb-anatomy_v1.4.0.eext`（同一版本号在 EDA 里重复导入不会刷新，装新版请确认版本号为 1.4.0）。

## 1.3.0（2026-12-19）

给别人也能直接用：内置 AI 服务商预设，选服务商 + 粘贴 API Key 即可实时讲解：

- **8 个 AI 服务商预设开箱即用**：AI 设置弹窗新增「AI 服务商」下拉——Ollama 本机模型（免 Key）、DeepSeek 深度求索、通义千问（阿里云百炼）、Kimi（月之暗面）、智谱 GLM（BigModel）、硅基流动 SiliconFlow、OpenAI、自定义 OpenAI 兼容接口（中转 / 自建）。
  - 切换服务商自动填好 Base URL、默认模型、模型下拉候选、API Key 获取地址提示；**用户只需要选服务商 → 粘贴 API Key → 检测连接 → 保存**，不用查接口地址和模型名。
  - 每个服务商的 Key 分开保存在本机（`localStorage` 的 `pcb_anatomy_ai_cfg_v1` 内 `keys`），只存本机不上传；v1.2.0 的旧配置自动识别并迁移，无需重填。
- **检测连接更聪明**：优先 `GET /models` 列出账号可用模型并填入下拉；若服务商不提供 /models，自动改用一次 `max_tokens:1` 的极小 chat 请求验证 Key 与模型是否可调用；401/402/403/404/429/5xx 给出中文可读原因（如「API Key 无效、填错或已过期（HTTP 401 · DeepSeek）」）。
- **未填 Key 的引导**：详情页「数据手册与 AI 实时讲解」卡改名为「AI 实时讲解」；选了需要 Key 的服务商但还没填时，卡片内直接提示去「⚙ AI 设置」粘贴 Key；回答新增「复制回答」按钮，可一键贴到维修记录/工单。
- **文档与测试**：新增 T26；`npm test` 26/26 通过，`npx eslint` 0 错误、`npx tsc --noEmit` 0 错误；离线演示页用无头浏览器 + 本地模拟 OpenAI 兼容服务完成端到端走查（服务商切换预填、未填 Key 拦截、检测列出模型、AI 实时讲解往返、401 友好报错、复制/清空回答），无脚本异常。
- 构建产物 `build/dist/pcb-anatomy_v1.3.0.eext`（同一版本号在 EDA 里重复导入不会刷新，装新版请确认版本号为 1.3.0）。

## 1.2.0（2026-12-19）

更精准的搜索 + 更好的推理 + 数据手册区块 + 接入 AI（解剖台内直接讲解）：

- **搜索更精准**：输入框按空格分词（多个词需同时命中），按相关度打分排序——位号全等 > 位号前缀 > 位号包含 > 型号全等/包含 > 厂商/立创编号/类别 > 网络名 > 功能描述/立创库描述/数据手册；可搜位号、型号、网络名、类别、作用、立创库描述等；列表顶部显示「关键词匹配 N 个元件（按相关度排序）」，按 Enter 直接选中第一个匹配并定位。
- **推理更好**：详情页新增「识别依据」行，明确写出该元件是按内置规则 / 立创元件库描述关键词兜底 / 位号前缀 / 自定义资料 中的哪条路径判定；新增「网络线索 · 推理」区，按引脚所连网络名识别 USB 差分线、VBUS、Type-C CC1/CC2、I2C、UART、SWD、SPI、晶振、复位、CAN、HDMI/TMDS 等接口线索并列出供电/接地网络；通用 IC 未命中具体规则时，追加「推理：…」结论（如 USB+VBUS/CC → 可能是 USB 接口/集线器/受电/桥接类芯片）。
- **数据手册单独成块**：读取元件属性/立创库自带的 Datasheet 链接（仅接受 http/https），提供「复制数据手册链接」；没有链接时给出提示；新增数据手册要点输入框，可粘贴供电范围、引脚定义、极限值等关键参数，按元件自动保存，并自动带入 AI 讲解与复制的提示词。
- **接入 AI 讲解**：详情页新增「AI 讲解」卡——点「✦ AI 讲解」后 AI 结合本元件数据、立创库描述、识别依据、网络线索、引脚网络、数据手册链接与要点、维修笔记生成结构化讲解（它是什么 / 板上作用 / 关键引脚与网络 / 怎么测与正常范围 / 常见故障排查顺序 / 数据手册核对要点，单独一节）；回答按元件保存，数据变化后自动失效；可「清空回答」。
  - 「⚙ AI 设置」支持两种接口：**本机 Ollama**（默认 `http://127.0.0.1:11434`、模型 `qwen3.5:4b`，`/api/chat`）与 **OpenAI 兼容接口**（DeepSeek / 通义 / OpenAI 等，`/chat/completions`，可填 Base URL 与 API Key）；可改超时（默认 60 秒）；「检测连接」可测试连通性并自动列出/填入可用模型。
  - 传输优先走 EDA 内置 `eda.sys_ClientUrl.request`，失败自动回退 `fetch`；失败/超时会给出可读原因并提示在 扩展管理器 → PCB 解剖台 → 权限设置 开启「允许外部交互」。无网络或不想配 AI 时，可点「复制 AI 提示词」把整理好的完整提示词（含手册要点）粘给任意 AI 对话窗口。
- **摘要与报告同步**：复制判断要点、全量诊断报告新增「识别依据」「网络线索」「数据手册链接」。
- **测试与验证**：新增 T25，`npm test` 25/25 通过，`npx eslint` 0 错误、`npx tsc --noEmit` 0 错误；离线演示页用无头浏览器 + 本地模拟 Ollama 服务完成端到端走查（搜索排序与计数、识别依据/网络线索/数据手册/AI 卡渲染、AI 设置检测连接、AI 讲解往返、手册要点进入提示词、复制提示词），无脚本异常。
- 构建产物 `build/dist/pcb-anatomy_v1.2.0.eext`（同一版本号在 EDA 里重复导入不会刷新，装新版请确认版本号为 1.2.0）。

## 1.1.9（2026-12-19）

直接读嘉立创（立创）元件库：打开解剖台后自动收集本板立创编号（C 编号），调用嘉立创EDA 内置接口 `eda.lib_Device.getByLcscIds` 批量查询立创系统库的型号名/完整描述/厂商/厂商型号，异步补全；立创库描述进入芯片位号的关键词兜底（如 FE2.1「USB 2.0 高速 7 端口集线器」、MT9700「高侧开关」、CH224K「USB PD 快充协议受电芯片」、GL823K「USB 转 SD」），并新增高侧/低侧开关、USB 转 SD/TF、USB PD/PD3.x、电流采样/放大、仪表放大器等描述关键词，非芯片位号不受影响；详情页「立创元件库信息」卡片新增「立创库数据」与「立创库直读」徽标及「↻ 重新读取立创库」按钮；查询结果按 C 编号缓存在本机（`pcb_anatomy_lcsc_lib_v1`，30 天、最多 400 条），EDA 离线/未登录/接口不可用时自动回退到元件自带属性与内置规则；新增 T24 测试，`npm test` 24/24、`npx eslint` 0 错误、`npx tsc --noEmit` 0 错误；运行中 EDA 实测本板 23 个立创编号 23/23 命中，117 元件分类与 v1.1.8 一致。

## 1.1.8（2026-12-19）

跨板通用性增强——换一块板子也尽量判准：`U / IC / NU / PU / MCU / SOC / DSP / FPGA / CPLD` 位号的元件不会再被连接器、蜂鸣器、阻容、电感、开关、结构件等规则抢走（即使立创名称/属性里带 USB 连接器、母座、蜂鸣器、LS5.0 等字样），优先按芯片规则判定，不认识则归为「集成电路（通用）」；匹配不再拼 Footprint 与 Description 长文，避免封装跨距和描述噪声误判，晶振位号 `Y / X / XTAL / OSC` 单独看封装/名称里的晶振特征归入具体晶振规则；常规规则全未命中且为芯片位号（或无位号）时，用立创名称/描述里的功能关键词兜底（MCU、LDO、DCDC、充电管理、功率监测、集线器、USB 转串口、电平转换、基准源、复位监控、RTC、音频功放、USB 信号切换、ADC/传感器、存储器、MOSFET、光耦等）；新增 `vref`、`reset-ic`、`audio-amp`、`usb-mux`、`rtc` 五类规则，并为 LDO / DCDC / 充电管理 / 功率监测 / MCU / 电平转换 / ADC 传感器 / USB 转串口 / EEPROM Flash / TVS ESD / 光耦补全常见型号与中文关键词（MT3608、XL6009、ME6219、CH342F、GD25Q64、INA240、ACS712、MAX31855、LTV-817S 等）；测试新增 T23，`npm test` 23/23 通过，`npx eslint` 0 错误，`npx tsc --noEmit` 0 错误。

## 1.1.7（2026-12-19）

修芯片功能误判 + 用立创元件库属性展示 + 自定义资料「添加窗口」：

- **修复芯片被判成连接器/蜂鸣器的问题**：
  - 连接器规则去掉了裸词 `USB`（过去 `U2 FE2.1` 的立创属性里有「USB 2.0 高速7端口集线器控制器」，结果整颗 Hub 芯片被判成「连接器/接插件」），连接器只认位号前缀、接口形态词与立创的「连接器类型 / 卡类型」字段；
  - 蜂鸣器规则把 `LS\d` 改为位号锚定 `^(LS|SPK|BZ|BUZZ)\d`（过去封装里的 `LS5.0 / LS6.0` 引脚跨距会被当成位号 LSx，把 INA226、GL823K、CH224K 等芯片误判成蜂鸣器）；
  - 规则匹配只用「位号 + 型号/值 + 立创库结构化字段（LCSC Part Name / Connector Type / Card Type / Type）」，不再拼 Footprint 与 Description 长文（避免封装 LS 跨距、描述里的“内置 LDO”等噪声干扰分类）。
- **新增器件规则**：USB Hub 集线器控制器（FE2.1 / FE2.1S / FE1.1 / SL2.1 / GL85xx / VL81x / CH334 等）、电流/功率监测芯片（INA219/INA226/INA228/INA230/INA233/INA236/INA238/INA260/INA3221 等）、USB PD / 快充协议受电芯片（CH224K / IP2721 / FUSB302 / HUSB238 等）、负载开关 / 限流配电开关（MT9700 / TPS255x / SY628x / AP21xx 等）、读卡器控制芯片（GL823K / GL32xx 等）、结构件（螺丝 / 定位柱）。
- **用立创元件库属性展示**：详情页新增「立创名称」与「立创元件库信息」卡片（立创名称、描述、立创编号，可一键复制立创商城链接 `https://www.lcsc.com/product-detail/<立创编号>.html`）；这些信息直接取自 EDA 元件自带的立创库属性，纯本地、不联网。
- **自定义资料「添加窗口」**：立创库里查不到、或内置规则判不准的元件，详情页点「＋ 补充 / 修正资料」→ 选择归类、填类别名称 / 作用 / 判断要点 / 常见故障 / 备注 → 保存后按型号（或立创编号，均无则按位号）对所有同型号元件生效；本机保存（`localStorage` + EDA 扩展配置），重开面板不丢，可随时编辑或删除恢复内置规则；自定义资料命中时显示「★ 自定义资料」徽标，导出的诊断报告与复制要点同步使用自定义内容。
- **实测板回归**：用「智能USB拓展坞」工程真实读出的 117 个元件核对：U2 FE2.1 → USB Hub 集线器控制器（通信/接口）、U1 MT9700 → 负载开关、U3/U5/U7–U12 INA226 → 电流/功率监测芯片（主控/逻辑）、U6 GL823K → 读卡器控制芯片、U4 CH224K → USB PD 受电芯片（电源/管理）、USB7 → 连接器、SCREW1–4 → 结构件，其余阻容/二极管/LED/晶振保持原判。
- **测试**：新增 T22（上述误判回归、新器件规则、立创信息字段、自定义资料按型号/立创编号命中与清空恢复、模板与产物含弹窗与入口），`npm test` 22/22 通过；`npx eslint` 0 错误、`tsc --noEmit` 0 错误。
- 构建产物 `build/dist/pcb-anatomy_v1.1.9.eext`（同一版本号在 EDA 里重复导入不会刷新，装新版请确认版本号为 1.1.7）。

## 1.1.6（2026-12-18）

3D PCB 预览页也能打开并查看解剖台：

- **顶部菜单新增 `pcbView` 环境**（`ESYS_HeaderMenuEnvironment.PCB_VIEW`，「PCB 预览（包括 2D、3D 预览）」）：在「3D PCB1」等 3D/2D 预览标签页上，顶部「解剖台 → 打开 PCB 解剖台 / 解剖当前选中的元件 / 关于」同样出现；原有 `home`、`pcb` 菜单不变。
- **预览页读取路径**：预览标签（`PCB_3D_PREVIEW=15` / `PCB_2D_PREVIEW=12` / `PANEL_3D_PREVIEW=27`）不是 PCB 编辑文档，`pcb_PrimitiveComponent` 等 PCB API 需 PCB 编辑文档处于激活状态。面板先尝试在预览页直读；读不到时按「预览文档 uuid → 标签页标题（如「3D PCB1」→ PCB1）→ 工程内唯一 PCB」判定对应 PCB（`core.resolvePreviewPcb()`），临时激活已打开的 PCB 编辑标签（没有就 `openDocument(pcb.uuid)`）读完元件与焊盘网络后**切回原预览标签**，临时打开的标签随即 `closeDocument()` 还原布局；多块 PCB 且判不出时不猜，README/提示里给出手动打开对应 PCB 的办法。
- **3D 预览页只读查看、不打扰**：在预览页点列表/板图元件只切换详情与板图高亮，不自动跳标签；网络高亮、步骤编号标注、焊盘定位在预览页自动降级为解剖台板图高亮并在状态栏说明；详情按钮「在 PCB 中定位」仍可用——点它会切到对应 PCB 编辑页后选中并缩放到该元件。用户在 PCB 编辑页与 3D 预览页之间手动切换时，右上角标签自动在「嘉立创EDA 扩展」与「3D 预览 · 只读查看」之间同步。
- **宿主侧 `inspectSelected`**：在预览页执行「解剖当前选中的元件」时不再提示"请先选中元件"，而是直接打开解剖台供只读查看（预览页没有可被 `pcb_SelectControl` 选中的元件）。
- **测试**：新增 T21（`pcbView` 菜单、`resolvePreviewPcb` 的 uuid/标题/单板兜底/多板不猜、模板里的切回与关闭临时标签逻辑、构建产物包含新逻辑），`npm test` 21/21 通过；`npx eslint` 0 错误、`tsc --noEmit` 0 错误。
- 构建产物 `build/dist/pcb-anatomy_v1.1.6.eext`。

## 1.1.5（2026-12-18）

导出细节收口、迁移更干净、lint 绿灯：

- **报告文件名精确到秒**：`stamp()` 由 `YYYYMMDD-HHMM` 改为 `YYYYMMDD-HHMMSS`，同一分钟内连导「精简」与「全量」不再互相覆盖。
- **报告写入「文档\PCB解剖台\」子目录**：`saveToDocuments()` 优先写入 `文档\PCB解剖台\<文件名>`（接口不保证自动建目录，子目录写入失败自动退回「文档」根目录并在状态栏说明）；导出成功提示按 md/png 是否同目录给出实际路径。
- **v1 老进度迁移后清掉裸键**：`adoptLegacyBoard()` 认领同名裸键到当前「工程::板名」后，删除其余所有裸键（无 `::` 工程前缀）；`adoptV1Store()` 迁移完成后同时清空 localStorage 与 `sys_Storage` 中的 `pcb_anatomy_progress_v1` 老键，防止旧数据被反复并回、别的工程同名板被误认领。
- **ESLint 配置对齐项目风格**：`eslint.config.mjs` 为 ES5 规则库（`src/anatomy-core.js`）关闭 `no-var`/`vars-on-top`/`prefer-template` 等只针对现代语法的风格规则与 regexp 风格规则，保留真实问题检查；忽略测试夹具与构建产物（`iframe/`、`demo/`、`tests/fixtures/`）；测试文件允许 `node:test` 与 `new Function` 加载规则库。`npm run lint` 从 1270 条错误降到 **0**。
- **清理真实的未使用变量**：去掉 `buildDiagnosis` 的无用 `options` 参数与 `buildPowerTree`/报告生成里的 3 个未使用局部变量。
- **测试**：新增 T20（文件名带秒、子目录优先与根目录兜底、裸键清理与 v1 老键清空、构建产物版本 1.1.5），`npm test` 20/20 通过。
- 构建产物 `build/dist/pcb-anatomy_v1.1.5.eext`。

## 1.1.4（2026-12-18）

1.1.2 的查漏补缺（代码同源，仅这一版做了产物与文档收口）：

- **异常器件置顶**：报告第 2 节开头先给一行「⚠ 已测异常 N 个」（位号 + 进度 + 备注），精简模式下异常元件排在逐件清单最前。
- **性能**：`analyzeBoard` 结果按同一份 `comps` 缓存，统计/图例/画布共用一次计算。
- **权限自愈**：静默写盘失败一次后记住原因（不再反复试），点「刷新」清掉该标记，勾上「允许外部交互」后立刻生效。
- **换版须知**：实测发现 EDA 对**同版本号**重复导入不会刷新已加载的 iframe，更新必须升版本号或先卸载再装（已写进 README 与复现说明）。
- **报告异常字段修复**：`progressSnapshot()` 原先只传 `steps`/`note`，`flag` 被丢掉，导致真机上「标异常」的元件在报告里既没有汇总行、也没有置顶（单元测试因为直接喂了 flag 而没暴露）。现已补上 `flag` 并加 T19 断言守卫。
- **换版实测**：同一版本号重复导入 EDA 不会刷新已加载的 iframe，必须升版本号（本版即由 1.1.3 升到 1.1.4 验证）。
- 构建产物 `build/dist/pcb-anatomy_v1.1.4.eext`。

## 1.1.2（2026-12-18）

把 1.1.1 的导出与进度做到「现场敢用」，并修掉评审提出的存档/合并隐患：

- **导出只点一次**：改用 `eda.sys_FileSystem.getDocumentsPath()` + `saveFileToFileSystem()` 把 `.md` 与 `.png` 静默写入系统「文档」目录，不再连弹两次系统保存框；该接口需开启扩展 **「允许外部交互」** 权限，未开启时自动退回 `saveFile`（原生另存为）并在状态栏说明原因、失败后记住不再反复试。
- **导出结果三态**：① 报告 + 板图都写成功；② 报告已写、板图没写进去（单独提示，附失败原因，让你自行截图）；③ 完全失败才把全文 `fallbackCopy` 到剪贴板。修掉「md 已存盘却提示『保存接口未生效』并覆盖剪贴板」。
- **报告精简 / 全量**：`core.buildReport(components, { mode })` 新增 `mode: 'brief' | 'full'`；工具栏「导出报告 ▾」出小菜单选择。精简模式逐件清单只写「已测过 / 有备注 / 标异常」的元件（无内容时给占位提示），全板速查表照旧全量并新增「已测」与「⚠」列；101 元件板从 104 KB 降到几 KB。
- **异常标记**：详情面板加「⚠ 标异常」（`isFlagged` / `toggleFlag`，随板+位号持久化），徽标、速查表、精简报告都带 ⚠。
- **进度不再串板**：存储升级为 `pcb_anatomy_progress_v2`，key 改为「工程 uuid::板名」（`boardIdentity()` 读 `eda.dmt_Project.getCurrentProjectInfo()`，取不到 uuid 用工程名）；老 v1 数据自动迁移。
- **取消的勾选不会被复活**：合并逻辑由「步骤取并集」改为「按板级 `ts` 整块取新」；`saveStore` / `flushStore` 每次写盘前刷新 `ts`。
- **版本号注入**：`scripts/build-iframe.mjs` 读 `extension.json` 的 `version` 注入模板占位符 `__ANATOMY_VERSION__`（与 `__ANATOMY_CORE__` 同机制），删掉 `exportReport()` 与 `buildReport()` 里硬编码的 `'1.1.1'`。
- **恢复位号不被轮询抢走**：`setComponents()` 恢复上次位号时同步 `state.lastEdaSel = primitiveId`。
- **README 权限表重写**：补上 `eda.sys_FileSystem.saveFile` / `getDocumentsPath` / `saveFileToFileSystem`、`sys_Storage` 的真实用途（整份进度与笔记、按工程隔离）、`dmt_Project.getCurrentProjectInfo`，并明确「唯一写本地磁盘的动作是导出报告」。
- **测试**：新增 T15 版本注入、T16 精简/全量报告、T17 存储 key 与时间戳合并、T18 导出静默写盘与三态提示、T19 异常置顶与单次 analyzeBoard，`npm test` 19/19 通过。
- 版本号升至 1.1.2，构建产物 `build/dist/pcb-anatomy_v1.1.2.eext`。

## 1.1.1（2026-12-18）

修 1.1.0 的现场问题，并把「排查进度」做成可续的工单：

- **刷新 / 关面板不再残留高亮与标注**：新增 `cleanupEdaOverlays()`，`setComponents()` 在重置状态前先 `unhighlightNet(旧网络)` + `removeIndicatorMarkers()`；同时注册 `pagehide` / `beforeunload`，直接关面板也会清画布叠加。修掉「刷新后旧网络还亮着、面板却忘了自己标过什么、再点同一网络取消不掉」。
- **「已测」进度持久化**：按「板名 + 位号 + 步骤」双写 `window.localStorage` 与 `eda.sys_Storage.setExtensionUserConfig`，重开面板 / 重启 EDA 都接着算；顶部新增「已测 n/m」整板进度，列表会恢复上次查看的位号。修掉进度只在内存里、换板串数据的问题。
- **维修笔记**：详情面板新增按元件保存的笔记框（输入即存），导出报告时一并带上。
- **导出整板诊断报告**（工具栏「导出报告」）：`core.buildReport()` 生成 Markdown 维修工单（电源树与上电顺序表、电源网络明细、逐件排查清单含 [x]/[ ] 已测勾选与焊盘提示、维修备注、全板作用速查表），再 `canvas.toDataURL('image/png')` 截板图，通过 `eda.sys_FileSystem.saveFile` 存成同名 `.md` + `.png`；离线预览页退回浏览器下载；接口不可用时自动把全文复制到剪贴板兜底。
- **电源树小瑕疵**：删掉未使用的 `protByNet` 死代码；保险丝方向不再按引脚顺序硬取，改为「连接器输入口 → 网络名（VIN/VBUS/USB/DCIN…）→ 引脚顺序」打分判定，脚号反了也不会层级倒挂；`inductor-generic`（FL/BEAD 等前缀）兜底的电感也参与 Buck 的 SW→电感→VCC 链路；点「上电测量顺序」某一步会同时定位器件并高亮该级电源网络。
- **测试**：新增 T11 保险丝方向、T12 电感兜底、T13 整板报告内容、T14 面板清理/持久化/报告入口静态校验，`npm test` 14/14 通过。
- 版本号升至 1.1.1，构建产物 `build/dist/pcb-anatomy_v1.1.1.eext`。
- 实测（未至_主板v0 · PCB1，101 元件 / 71 网络）：U4 勾第 1 步 → 顶部「已测 1/306」；点「刷新」→ 网络面板关闭、进度仍 1/306；关闭 EDA 重启再打开面板 → 仍 1/306 且自动回到 U4；电源树 +5V_SERVO 级「高亮 + 同网络追踪」→ 4 元件 / 5 引脚；「导出报告」→ 系统保存框两次，落盘 `诊断报告_Board1_1_20261218-1830.md`（104 KB，含电源树表 7 步、U4 逐条勾选与备注、全板速查表）+ 同名 `.png`（387 KB 板图）。

## 1.1.0（2026-12-18）

维修价值三件套（第一优先）上线，全部只读叠加、不改 PCB：

- **网络高亮 + 同网络追踪**：右栏引脚表里的网络名可点击 → 调 `eda.pcb_Net.highlightNet(net)` 在 EDA 画布高亮整条网络，同时右侧打开「网络面板」列出同网络全部元件/引脚（按网络聚合、去重），点任意一行 `locatePin` 定位到该焊盘并缩放；顺带调 `getNetLength(net)` 显示网络长度（未布线时显示 0 mil）。切网络/关面板会自动 `unhighlightNet`。
- **测量步骤画布标注**：点「辅助判断 · 怎么测」小节标题右侧的「画布标注」→ 调 `eda.dmt_EditorControl.generateIndicatorMarkers` 把每条步骤对应的焊盘用编号圆点直接标到 EDA 画布（API 不支持文字，编号用 7 段线段拼出）；切换元件时 `removeIndicatorMarkers` 清除并重画。步骤列表每步新增「定位」「☐ 待测 / ✓ 已测」按钮与「→ 对应焊盘 #…（网络）」行，点步骤可高亮对应焊盘、勾选进度（已测 n/m），当前步骤在画布上双环放大。
- **电源树与上电测量顺序**：新增左栏「电源树」标签，自动从元件和网络梳理出 输入口 → 保护（保险丝 / TVS / 防反接）→ 稳压/转换（LDO / DC-DC / 充电管理，带预期电压）→ 各路 VCC/VDD；每个节点可「定位这级」或「高亮 + 同网络追踪」；下方给出按上电先后排序的测量步骤（先 5V 后 3.3V）。
- **规则库修复**：`USBLC6 / SRV05 / NUPxx / SP05 / TPDxx / PESD` 等 ESD/TVS 保护阵列（即便位号是 U）不再被 LDO/DC-DC 规则抢走；电源 IC 规则对 R/C/L/D/F/Q/J/TP 等无源位号加前缀保护；`voltageFromPart` 只认型号末尾的电压后缀（`AMS1117-3.3`→3.3，`USBLC6-2SC6` 不再误读 2V），并兼容 `78M05` 传统命名。
- **电源树稳健性**：先预扫描电感与保险再进稳压器主循环（Buck 的 SW→L→VCC 链路、保险丝→子轨都能接上）；过滤只有 1 个负载且无来源的假电源轨。
- **测试**：`tests/anatomy-core.test.mjs` 增加 T6 网络索引与同网络追踪、T7 步骤→焊盘映射、T8 电源树与上电顺序、T9 构建产物钩子、T10 ESD 阵列误判回归；`npm test` 现为 10/10 通过。
- 版本号 `extension.json` / `package.json` 升至 1.1.0，构建产物 `build/dist/pcb-anatomy_v1.1.0.eext`。
- 实测（未至_主板v0 · PCB1）：点 +5V_SYS → 状态栏「● 已高亮网络 +5V_SYS · 同网络 12 个元件 / 12 个引脚 · EDA 画布已高亮整条网络」；U4 画布标注后打开「画布标注已开」；电源树输出 +5V_SYS / USB_VBUS / VBAT / CAM_3V3 / +5V_SERVO / +3V3 等节点与 8 条上电步骤，U5（USBLC6-2SC6）归为保护并挂在 USB_VBUS 下。

## 1.0.0（2026-12-18）

- 首个可用版本：嘉立创EDA专业版插件 pcb-anatomy「PCB 解剖台 · 元件作用助手」。
- 内置 11 大分类 / 37 条器件规则 + 前缀兜底 + 未识别器件通用排查步骤。
- 解剖台三栏 HUD：搜索/图例/列表 + Canvas 整板分布图 + 作用/辅助判断/引脚网络详情。
- EDA 联动：列表或画布点击元件 → EDA 画布选中并缩放 400%；EDA 画布选中 → 解剖台自动跟随。
- 修复：getState_Name() 返回 ={Manufacturer Part} 模板占位时改用 ManufacturerId 显示；
  zoomTo 本机 V4.1.128 实际按 100 倍解释缩放值，定位改用 4（400%）；
  点选改为 click + getBoundingClientRect 命中；定位前先 clearSelected 并忽略轮询回弹。
- 修正规则误判：2301/2302 不再把 MCP23017 当 MOS 管；新增 IO 扩展 / 接口扩展芯片规则。
- 提供 5 项自动测试（npm test）与离线演示页 demo/anatomy-preview.html。
