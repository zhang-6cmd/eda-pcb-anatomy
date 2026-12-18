# PCB 解剖台 · 元件作用助手

> 嘉立创EDA 专业版插件 **pcb-anatomy** —— 在 EDA 里点一下任意元件，就知道它是什么、在电路里干什么用、怎么测、怎么判断好坏。

**#嘉立创EDA AI生态热身赛** 参赛作品（工具生态赛道 · EDA 插件方向）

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
| 左栏 | 搜索框 + 类别图例（主控/电源/通信/保护/阻容感/连接器…）+ 分组元件列表 |
| 中栏 | 整板元件分布图（Canvas 2D，支持缩放 / 拖拽 / 双击适应 / 立体视角） |
| 右栏 | 选中元件的**作用**、**辅助判断·怎么测**步骤、常见故障、封装/型号/立创编号/坐标/所在层、引脚与网络表，以及「在 PCB 中定位」「复制判断要点」按钮 |

**核心交互**：
在解剖台里点元件（或左侧列表项）→ 自动在 EDA 画布中选中该元件并缩放定位到 400%；反过来在 EDA 画布选中元件，解剖台会自动联动显示对应详情（双向联动）。

## 2. 功能清单

- **内置规则库**：覆盖 11 大分类、37 条器件规则（MCU、LDO、DC-DC、充电管理、运放、555、逻辑门、驱动阵列、ADC/传感器、USB 转串口、RS232/RS485/CAN、以太网、EEPROM/Flash、DRAM、晶振、二极管、TVS/稳压、LED、MOS、三极管、光耦、继电器、保险丝、压敏、电感/磁珠、电容、电阻、电位器、连接器、按键、蜂鸣器、测试点、IO 扩展/移位寄存器），带位号前缀兜底规则与通用排查步骤。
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
3. 点击 `导入`，选择 `pcb-anatomy_v1.0.0.eext`（或仓库 Releases / `build/dist` 下的构建产物）。
4. 导入成功后扩展列表出现「PCB 解剖台 · 元件作用助手」。

**方式 B：从源码构建**

```bash
npm install
npm test          # 5 项测试（T1 分类 / T2 内容 / T3 统计 / T4 摘要 / T5 产物）
npm run build     # 生成 build/dist/pcb-anatomy_v1.0.0.eext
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

> 实测记录（未至_主板v0 · PCB1）：读取 101 个元件 / 71 个网络 / 8 个类别；点击 U1（ESP32-S3-WROOM-1）→ EDA 选中并缩放，详情显示主控/微控制器（MCU）作用与 5 条判断步骤；点击 U8（MCP23017-E/SO）→ 分类为「通信/接口 · IO 扩展 / 接口扩展芯片」。

## 4. 工具权限与安全说明（重要）

本插件只使用以下嘉立创EDA 扩展 API，**全部为读取/定位类**，没有写回 PCB 或联网的调用：

| API | 用途 | 性质 |
| --- | --- | --- |
| `eda.pcb_PrimitiveComponent.getAll()` / `getAllPins()` | 读取元件、焊盘脚号与网络 | 只读 |
| `eda.pcb_SelectControl.doSelectPrimitives` / `clearSelected` / `getAllSelectedPrimitives_PrimitiveId` | 选中/取消选中元件，轮询画布选中状态 | 仅改变界面选中态 |
| `eda.dmt_EditorControl.zoomTo` | 把 EDA 画布缩放到所选元件 | 仅改变视图 |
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

测试命令：`npm test`（当前 5/5 通过）。详见 [docs/复现说明.md](./docs/复现说明.md) 与 [docs/目标验收表.md](./docs/目标验收表.md)。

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
├─ docs/                     # 验收表 / 复现说明 / 演示录屏
├─ images/logo.png           # 插件图标
└─ build/dist/pcb-anatomy_v1.0.0.eext
```

## 7. 演示与录屏

- 离线预览：双击 `demo/anatomy-preview.html` 即可在浏览器体验（不依赖 EDA）。
- 实操录屏：`docs/pcb-anatomy-demo.mp4`（在嘉立创EDA V4.1.128 中真实操作：打开「未至_主板v0」→ 菜单打开解剖台 → 点选元件 → EDA 画布联动定位）。

## 8. 许可证

Apache-2.0（SDK 框架部分沿用官方 Apache-2.0 许可）。