# PCB 解剖台 · 元件作用助手

> 嘉立创EDA 专业版插件 **pcb-anatomy** —— 在 EDA 里点一下任意元件，就知道它是什么、在电路里干什么用、怎么测、怎么判断好坏。

**#嘉立创EDA AI生态热身赛** 参赛作品（工具生态赛道 · EDA 插件方向）

仓库地址：https://github.com/zhang-6cmd/eda-pcb-anatomy

---

## 1. 项目定位

维修和调试一块板子时，难点常常不是"敢不敢焊"，而是面对 PCB 上密密麻麻的位号 **R17、U8、D3** 不知道从哪下手：

- 它是干什么用的？
- 它连着哪些网络、哪几个脚？
- 上电/断电该量哪里、量到多少算正常？
- 坏了会有什么症状？

**PCB 解剖台** 把嘉立创EDA专业版里已经画好的 PCB 数据读出来，在 EDA 内部弹出一个 HUD 风格的三栏工作台：

| 区域 | 内容 |
| --- | --- |
| 左栏 | 两个标签页：**元件列表**（搜索框 + 类别图例 + 分组元件列表）与 **电源树**（输入口 → 保护 → 稳压/转换 → 各路 VCC/VDD，可点击定位/高亮；下方是上电测量顺序） |
| 中栏 | 整板元件分布图（Canvas 2D，支持缩放 / 拖拽 / 双击适应 / 立体视角）；当前网络用橙框/橙圈叠加；打开「画布标注」后在对应焊盘上画编号圆点 |
| 右栏 | 选中元件的**作用**、**辅助判断·怎么测**（每步可定位 / 勾选已测 / 标注到画布）、常见故障、封装/型号/立创编号/坐标/所在层、引脚与网络表（网络名可点击展开同网络面板），以及「在 PCB 中定位」「复制判断要点」按钮 |

**核心交互**：
在解剖台里点元件（或左侧列表项）→ 自动在 EDA 画布中选中该元件并缩放定位到 400%；反过来在 EDA 画布选中元件，解剖台会自动联动显示对应详情（双向联动）。

### 1.1.0 新增：维修三件套

1. **网络高亮 + 同网络追踪**：点右栏引脚表里的网络名（或电源树节点的「高亮 + 同网络追踪」）→ 调 `eda.pcb_Net.highlightNet(net)` 在 EDA 画布高亮整条网络，右侧列出该网络连接的所有元件与引脚（如 `C9.2 / F1.1 / J4.1 …`）和 `getNetLength` 网络长度；点任意一行即定位到该焊盘。
2. **测量步骤直接标到 EDA 画布**：点「辅助判断 · 怎么测」旁的「画布标注」→ 调 `eda.dmt_EditorControl.generateIndicatorMarkers` 把每条步骤对应的焊盘用编号圆点画到画布（API 不支持文字，编号用线段拼出），切换元件时 `removeIndicatorMarkers` 清除并重画；步骤支持「定位 / 待测 / 已测」勾选。
3. **电源树与上电测量顺序**：左栏「电源树」自动梳理 输入口 → 保险丝 / TVS / 防反接 → LDO / DC-DC / 充电管理（带预期电压，如 AMS1117-3.3 → 3.3V）→ 各路 VCC/VDD，节点可定位或高亮，并给出按上电先后排序的测量步骤。

### 1.1.1 新增：进度可续 + 工单导出

1. **刷新 / 关面板不再残留高亮与标注**：`setComponents()` 重置前先 `unhighlightNet` + `removeIndicatorMarkers`，并注册 `pagehide` / `beforeunload`，关面板也会清画布叠加。
2. **「已测」进度持久化**：按「板名 + 位号 + 步骤」双写本地 `localStorage` 与 `eda.sys_Storage`，重开面板、重启 EDA 都接着算；顶部有「已测 n/m」整板进度，列表会回到上次查看的位号。详情面板新增**维修笔记**（输入即存，按元件隔离）。
3. **导出整板诊断报告**：工具栏「导出报告」→ Markdown 维修工单（电源树/上电顺序表、电源网络明细、逐件清单含 `[x]/[ ]` 已测勾选与焊盘提示、维修备注、全板作用速查）+ 同名板图 PNG，经 `eda.sys_FileSystem.saveFile` 落盘；离线预览页走浏览器下载，接口不可用时把全文复制到剪贴板兜底。
4. **电源树修正**：删死代码 `protByNet`；保险丝方向改为「连接器输入口 → 网络名 → 引脚顺序」打分判定（脚号反了不倒挂）；`inductor-generic` 兜底电感也参与 Buck 的 SW→电感→VCC 链路；点上电顺序某一步会同时定位器件并高亮该级网络。

## 2. 功能清单

- **内置规则库**：覆盖 11 大分类、37 条器件规则（MCU、LDO、DC-DC、充电管理、运放、555、逻辑门、驱动阵列、ADC/传感器、USB 转串口、RS232/RS485/CAN、以太网、EEPROM/Flash、DRAM、晶振、二极管、TVS/稳压（含 USBLC6/SRV05/NUP/TPD 等 ESD 阵列）、LED、MOS、三极管、光耦、继电器、保险丝、压敏、电感/磁珠、电容、电阻、电位器、连接器、按键、蜂鸣器、测试点、IO 扩展/移位寄存器），带位号前缀兜底规则与通用排查步骤。
- **同网络追踪**：按网络聚合所有引脚与元件，支持 EDA 原生高亮、定位到焊盘与网络长度。
- **测量步骤画布标注**：步骤→焊盘自动映射，编号圆点直接叠在 EDA 画布上，可逐步勾选已测。
- **电源树**：自动识别输入口、保护、稳压器（型号带预期电压）与各路电源轨，生成上电测量顺序。
- **自动识别引脚角色**：按网络名/脚号识别电源、地、复位、启动、晶振、USB D+/D-、CANH/CANL、I2C SCL/SDA 等。
- **读取真实 EDA 数据**：元件位号、型号、封装、立创编号、坐标、层、厂商，以及每个焊盘的脚号与所属网络。
- **定位与选中**：调用 EDA 的画布选择与缩放 API，真正落到 EDA 编辑器上，不是只读界面。
- **离线预览**：`demo/anatomy-preview.html` 是注入演示板数据（AX-7，36 个元件）的单文件离线页，不装 EDA 也能直接双击在浏览器里体验界面与规则库。
- **纯本地、零联网**：不发起任何网络请求、不写回 PCB、不修改工程文件。

## 3. 安装与使用

### 安装（两种方式任选其一）

**方式 A：在嘉立创EDA 扩展管理器导入**

1. 打开 嘉立创EDA 专业版（本插件基于 API 3.2+，实测客户端版本 V4.1.128）。
2. 打开任意 PCB 工程 → 顶部菜单 `高级 → 扩展管理器(E)...` 或开始页的扩展管理器入口。
3. 点击 `导入`，选择 `pcb-anatomy_v1.1.1.eext`（或仓库 Releases / `build/dist` 下的构建产物）。
4. 导入成功后扩展列表出现「PCB 解剖台 · 元件作用助手」。

**方式 B：从源码构建**

```bash
npm install
npm test          # 14 项测试（T1–T5 基础、T6 网络、T7 步骤焊盘、T8 电源树、T9 产物钩子、T10 ESD 误判、T11 保险丝方向、T12 电感兜底、T13 报告内容、T14 清理/持久化静态校验）
npm run build     # 生成 build/dist/pcb-anatomy_v1.1.1.eext
```

### 使用步骤

1. 在嘉立创EDA 专业版中打开一个有元件的 PCB 工程，切到 **PCB** 编辑页（如本项目实测工程「未至_主板v0 / PCB1」）。
2. 顶部菜单找到 **解剖台**：
   - 窗口宽度足够时，菜单栏直接显示 `解剖台` → `打开 PCB 解剖台`；
   - 窗口较窄被折叠时：点顶部菜单右侧 `…`（折叠箭头）→ `高级` → `解剖台` → `打开 PCB 解剖台`。
   - 子菜单还有 `解剖当前选中的元件`（先在 EDA 画布选中元件再点，自动聚焦该元件）与 `关于 PCB 解剖台...`。
3. 面板打开后会自动读取当前 PCB：顶部显示已读取的元件数、网络数、类别数。
4. 在中间板图或左侧列表中点击任意元件：右侧显示它的作用、怎么测、常见故障与引脚网络；EDA 画布同时选中并缩放到该元件（400%）。
5. 在 EDA 画布中另选元件，解剖台详情会自动跟着切换；右上角「刷新」重新读取，「适应」重新铺满板图，「立体视角」可切换 3D 风格。
6. 维修三件套用法：
   - **同网络追踪**：点右栏引脚表里任意网络名 → 顶部出现网络面板（元件数 / 引脚数 / 长度），EDA 画布高亮整条网络；点面板里任意一行定位到对应焊盘；点右上「×」或切到别的网络取消高亮。
   - **步骤标注到画布**：右栏「辅助判断 · 怎么测」标题右侧点「画布标注」→ 画布出现编号圆点；在步骤列表点「定位」或直接点步骤可高亮焊盘并放大当前步骤的编号；点「☐ 待测」变成「✓ 已测」；切换元件会自动清除旧标注重画。
   - **电源树**：左栏切到「电源树」标签 → 看各级电源轨与预期电压，点节点「定位这级」或「高亮 + 同网络追踪」；下方「上电测量顺序」按 1、2、3… 依次测量。

> 实测记录（未至_主板v0 · PCB1）：读取 101 个元件 / 71 个网络 / 8 个类别；点击 U1（ESP32-S3-WROOM-1）→ EDA 选中并缩放，详情显示主控/微控制器（MCU）作用与 5 条判断步骤；点击 U8（MCP23017-E/SO）→ 分类为「通信/接口 · IO 扩展 / 接口扩展芯片」；点 +5V_SYS →「同网络 12 个元件 / 12 个引脚 · EDA 画布已高亮整条网络」；U4 打开画布标注 → 步骤编号标到 4 个焊盘；电源树输出 +5V_SYS / USB_VBUS / VBAT / CAM_3V3 / +5V_SERVO / +3V3 与 8 条上电步骤。

## 4. 工具权限与安全说明（重要）

本插件只使用以下嘉立创EDA 扩展 API，**全部为读取/定位类**，没有写回 PCB 或联网的调用：

| API | 用途 | 性质 |
| --- | --- | --- |
| `eda.pcb_PrimitiveComponent.getAll()` / `getAllPins()` | 读取元件、焊盘脚号与网络 | 只读 |
| `eda.pcb_SelectControl.doSelectPrimitives` / `clearSelected` / `getAllSelectedPrimitives_PrimitiveId` | 选中/取消选中元件，轮询画布选中状态 | 仅改变界面选中态 |
| `eda.dmt_EditorControl.zoomTo` | 把 EDA 画布缩放到所选元件 | 仅改变视图 |
| `eda.pcb_Net.highlightNet` / `unhighlightNet` / `getNetLength` | 高亮/取消高亮整条网络、读网络长度（未布线时为 0） | 只读 + 界面高亮；失败自动降级为板图橙框标注 |
| `eda.dmt_EditorControl.generateIndicatorMarkers` / `removeIndicatorMarkers` | 把测量步骤对应的焊盘以编号圆点叠加到 EDA 画布 / 清除；切换元件或关闭面板时清除 | 只读画布叠加标注，不改 PCB |
| `eda.dmt_Board.getCurrentBoardInfo` / `eda.dmt_SelectControl.getCurrentDocumentInfo` | 取当前 PCB 名称 | 只读 |
| `eda.sys_IFrame.openIFrame` | 打开解剖面板 iframe | 打开窗口 |
| `eda.sys_Storage.get/setExtensionUserConfig` | 存储 `pcb_anatomy_focus`（跨菜单聚焦的位号） | 仅存一个位号字符串 |
| `eda.sys_Dialog.showInformationMessage` | 「解剖当前选中的元件」未选中时的提示 | 弹提示 |

- 无任何 `fetch` / `XMLHttpRequest` / WebSocket / 外部 CDN 引用；界面 iframe 为单文件内联 CSS+JS，无外部脚本与样式。
- 不读取工程之外的本地文件，不上传任何数据到网络。
- 判断要点是通用工程经验（LDO/MCU/CAN 等常见电路的测量方法），结论请以器件手册与实际测量为准；弹窗「关于」中也作了同样声明。

## 5. 测试案例

| 用例 | 内容 | 断言要点 |
| --- | --- | --- |
| T1 元件分类准确性 | 25 种真实器件（AMS1117、MP1584、STM32F103、LM358、NE555、CH340C、TJA1050、W25Q64、AT24C02、SMAJ5.0A、SS34、1N4148、AO3400A、S8050、PC817…）+ MCP23017/Si2301 回归 | 分类与规则命中逐一正确，覆盖误判回归（TVS 不被二极管抢、MCP23017 不被 "2301" 当 MOS） |
| T2 作用与辅助判断内容 | 取 LDO/CAN/MCU/TVS/LED/电阻/未知器件 | 作用、判断步骤数量、关键词（VIN/VOUT、60Ω、复位、时钟、击穿短路…）与引脚角色排序 |
| T3 整板统计与引脚角色 | 36 元件演示板 | 总元件数、网络数、≥8 个分类分组、分类计数、VDD/VSS/NRST 引脚角色识别 |
| T4 复制摘要格式 | 生成文本摘要 | 含【位号】、作用、辅助判断、常见故障、CANH、免责声明行 |
| T5 构建产物完整性 | `iframe/index.html` / `demo/anatomy-preview.html` / `extension.json` | 占位符已替换、内联无外链、含关键 EDA 调用、配置含 3 个菜单项 |
| T6 网络索引与同网络追踪 | `indexNets` / `traceNet` | VCC_5V 网络 ≥8 个元件、含 U2.3 与 F1.2；不存在的网络优雅返回空结构 |
| T7 测量步骤映射焊盘 | `mapStepsToPins` | LDO 第 1 步含 #2/#3；MCU 复位步含 #7；CANH 步 ≥2 个脚；无匹配步骤不报错 |
| T8 电源树与上电顺序 | `buildPowerTree` | VCC_12V/USB_5V/VCC_5V/VDD_3V3 存在且层级正确；U2 LDO 输出 3.3V；VCC_5V 关联 U6 Buck + F1；5V 步骤排在 3.3V 之前；空板不报错 |
| T9 构建产物钩子 | 构建后的 `iframe/index.html` | 含 `highlightNet` / `getNetLength` / `generateIndicatorMarkers` / `removeIndicatorMarkers` / `buildPowerTree` / 电源树标签 / 已测勾选，且无外链脚本样式 |
| T10 ESD 阵列误判回归 | `classifyComponent` / `voltageFromPart` | USBLC6-2SC6、SRV05-4、PESD、TPD、NUP、SP05 归保护而非 LDO；AMS1117/MP1584 仍正确；`USBLC6-2SC6` 不再解析出 2V；USB 差分线不产生假电源轨 |

测试命令：`npm test`（当前 14/14 通过）。详见 [docs/复现说明.md](./docs/复现说明.md) 与 [docs/目标验收表.md](./docs/目标验收表.md)。

## 6. 目录结构

```
eda-pcb-anatomy/
├─ extension.json            # 插件清单（菜单、版本、入口）
├─ src/
│  ├─ anatomy-core.js        # 纯规则库：分类/作用/判断步骤/整板统计/摘要格式化
│  ├─ iframe-template.html   # 解剖台 UI 模板（三栏 HUD、Canvas 板图、EDA 接入）
│  └─ index.ts               # 扩展宿主入口（openAnatomy / inspectSelected / about）
├─ scripts/build-iframe.mjs  # 合成 iframe/index.html 与 demo/anatomy-preview.html
├─ iframe/index.html         # 构建产物（扩展内嵌页）
├─ demo/anatomy-preview.html # 离线演示页（注入演示板数据，浏览器直接打开）
├─ tests/                    # node:test 测试与 fixture 演示板
├─ docs/                     # 验收表 / 复现说明 / 参赛提交清单 / 演示录屏
├─ images/logo.png           # 插件图标
└─ build/dist/pcb-anatomy_v1.1.1.eext   # 可直接导入的成品（已随仓库提交）
```

> 参赛提交清单与评委体验路径见 [docs/参赛提交清单.md](./docs/参赛提交清单.md)。

## 7. 演示与录屏

- 离线预览：双击 `demo/anatomy-preview.html` 即可在浏览器体验（不依赖 EDA；已含 v1.1.0 的电源树、同网络追踪面板与步骤勾选界面）。
- 实操录屏：`docs/pcb-anatomy-demo.mp4`（v1.0.0 阶段在嘉立创EDA V4.1.128 中真实操作：打开「未至_主板v0」→ 菜单打开解剖台 → 点选元件 → EDA 画布联动定位；v1.1.0 新增的网络高亮/画布标注/电源树按上文「维修三件套用法」体验）。

## 8. 许可证

Apache-2.0（SDK 框架部分沿用官方 Apache-2.0 许可）。