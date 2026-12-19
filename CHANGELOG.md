# 更新记录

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
