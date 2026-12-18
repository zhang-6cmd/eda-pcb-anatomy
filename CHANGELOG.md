# 更新记录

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
