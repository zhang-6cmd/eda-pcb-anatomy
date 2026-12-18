# 更新记录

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
