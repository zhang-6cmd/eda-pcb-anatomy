import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
/**
 * 测试总入口：node --test tests/
 * 用例覆盖：
 *   T1 元件分类准确性（规则库）
 *   T2 元件作用 + 辅助判断内容质量
 *   T3 整板统计与引脚角色识别
 *   T4 复制摘要格式
 *   T5 构建产物完整性（iframe/index.html 与 demo/anatomy-preview.html）
 *   T6 同网络追踪 / T7 步骤映射焊盘 / T8 电源树 / T9 维修增强钩子 / T10 ESD 误判
 *   T11 保险丝方向 / T12 电感兜底 / T13 整板诊断报告
 *   T14 叠加清理与持久化 / T15 版本注入 / T16 精简与全量报告 / T17 存储 key 与时间戳合并 / T18 导出静默写盘与三态提示
 */
import test from 'node:test';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const fixture = JSON.parse(fs.readFileSync(path.join(root, 'tests/fixtures/sample-board.json'), 'utf-8'));

// 加载核心规则库（经典脚本，挂到 globalThis.AnatomyCore）
const coreCode = fs.readFileSync(path.join(root, 'src/anatomy-core.js'), 'utf-8');
new Function(coreCode)();
const core = globalThis.AnatomyCore;

function compByDes(des) {
	const c = fixture.components.find(x => x.designator === des);
	assert.ok(c, `fixture 缺少 ${des}`);
	return c;
}

test('T1 元件分类准确性', () => {
	const expect = [
		['U2', 'power', 'ldo'], // AMS1117-3.3
		['U6', 'power', 'dcdc-buck'], // MP1584EN
		['U1', 'compute', 'mcu'], // STM32F103C8T6
		['U7', 'compute', 'opamp'], // LM358
		['U9', 'compute', 'timer555'], // NE555
		['U3', 'interface', 'usb-uart'], // CH340C
		['U4', 'interface', 'can'], // TJA1050
		['U5', 'memory', 'eeprom-flash'], // W25Q64
		['U8', 'memory', 'eeprom-flash'], // AT24C02
		['D1', 'discrete', 'diode-schottky-rect'], // SS34
		['D2', 'protection', 'tvs-zener'], // SMAJ5.0A 不能被二极管规则抢走
		['D3', 'discrete', 'diode-schottky-rect'], // 1N4148
		['LED1', 'indicator', 'led'],
		['Y1', 'clock', 'crystal'],
		['L1', 'passive', 'inductor'],
		['FB1', 'passive', 'inductor'],
		['C1', 'passive', 'capacitor'],
		['R3', 'passive', 'resistor'],
		['Q1', 'discrete', 'mosfet'], // AO3400A
		['Q2', 'discrete', 'bjt'], // S8050
		['F1', 'protection', 'fuse'],
		['J1', 'connector', 'connector'],
		['SW1', 'indicator', 'switch'],
		['BZ1', 'indicator', 'buzzer'],
		['TP1', 'other', 'testpoint'],
	];
	for (const [des, cat, ruleId] of expect) {
		const cls = core.classifyComponent(compByDes(des));
		assert.equal(cls.catId, cat, `${des} 应归为 ${cat}，实际 ${cls.catId}`);
		assert.equal(cls.ruleId, ruleId, `${des} 规则应为 ${ruleId}，实际 ${cls.ruleId}`);
	}
	// 回归：MCP23017 是 I2C IO 扩展芯片，不能被 MOS 管规则的 "2301" 误伤
	const mcp = core.classifyComponent({ designator: 'U8', name: 'MCP23017-E/SO' });
	assert.equal(mcp.catId, 'interface', 'MCP23017 应归为通信/接口');
	assert.equal(mcp.ruleId, 'io-expander', 'MCP23017 应命中 io-expander 规则');
	const mos = core.classifyComponent({ designator: 'Q9', name: 'Si2301' });
	assert.equal(mos.ruleId, 'mosfet', 'Si2301 仍应识别为 MOS 管');
	// 每个分类都有配色
	assert.match(core.classifyComponent(compByDes('U1')).color, /^#[0-9a-f]{6}$/i);
});

test('T2 作用与辅助判断内容', () => {
	const ldo = core.buildDiagnosis(compByDes('U2'));
	assert.match(ldo.partType, /LDO|线性稳压/);
	assert.match(ldo.purpose, /降压|稳压/);
	assert.ok(ldo.checks.length >= 4, 'LDO 应给出至少 4 条测量/判断步骤');
	assert.ok(ldo.checks.some(s => /VIN/.test(s) && /VOUT/.test(s)), 'LDO 判断应包含输入/输出电压');
	assert.ok(ldo.checks.some(s => /0Ω|短路/.test(s)), 'LDO 判断应包含短路排查');
	// AMS1117 引脚映射：2 脚 VOUT
	const pin2 = ldo.pins.find(p => p.number === '2');
	assert.ok(pin2, '应包含 2 脚');
	assert.match(pin2.role, /VOUT/);
	// 排序：数字引脚在前，按编号递增
	assert.deepEqual(ldo.pins.map(p => p.number), ['1', '2', '3', '4']);

	const can = core.buildDiagnosis(compByDes('U4'));
	assert.ok(can.checks.some(s => /60Ω|120Ω/.test(s)), 'CAN 判断应包含终端电阻 60Ω/120Ω');
	assert.ok(can.checks.some(s => /2\.5V/.test(s)), 'CAN 判断应包含隐性电平 2.5V');

	const mcu = core.buildDiagnosis(compByDes('U1'));
	assert.ok(mcu.checks.some(s => /复位/.test(s)));
	assert.ok(mcu.checks.some(s => /时钟|晶振/.test(s)));

	const tvs = core.buildDiagnosis(compByDes('D2'));
	assert.ok(tvs.checks.some(s => /击穿|短路/.test(s)), 'TVS 判断应提到击穿短路');
	assert.ok(tvs.faults.length >= 1);

	const led = core.buildDiagnosis(compByDes('LED1'));
	assert.ok(led.checks.some(s => /限流|极性/.test(s)));

	const r = core.buildDiagnosis(compByDes('R1'));
	assert.ok(r.checks.some(s => /压降|阻值/.test(s)));

	const unknown = core.buildDiagnosis({ designator: 'ZZ9', name: 'MysteryPart' });
	assert.match(unknown.partType, /其他/);
	assert.ok(unknown.checks.length >= 2, '未知器件也应有通用排查步骤');
});

test('T3 整板统计与引脚角色', () => {
	const stats = core.analyzeBoard(fixture.components);
	assert.equal(stats.total, fixture.components.length);
	assert.ok(stats.netCount >= 20, `网络数应 ≥ 20，实际 ${stats.netCount}`);
	assert.ok(stats.groups.length >= 8, `应覆盖至少 8 个分类，实际 ${stats.groups.length}`);

	// 分类计数
	const by = stats.byCat;
	assert.equal(by.power, 2); // U2 U6
	assert.ok(by.compute >= 3); // U1 U7 U9
	assert.equal(by.connector, 4); // J1..J4
	assert.equal(by.clock, 2); // Y1 Y2
	assert.equal(by.other, 2); // TP1 TP2

	// 引脚角色
	const u1 = core.buildDiagnosis(compByDes('U1'));
	const roleOf = (des, n) => u1.pins.find(p => p.number === n).role;
	assert.match(roleOf('U1', '8'), /^电源/, 'VDD_3V3 应识别为电源');
	assert.match(roleOf('U1', '1'), /电源/, 'VBAT 应识别为电源');
	assert.match(roleOf('U1', '23'), /^地/, 'VSS 应识别为地');
	assert.match(roleOf('U1', '7'), /复位/, 'NRST 应识别为复位');
});

test('T4 复制摘要格式', () => {
	const text = core.formatSummary(core.buildDiagnosis(compByDes('U4')));
	assert.match(text, /^【U4】/);
	assert.match(text, /作用：/);
	assert.match(text, /辅助判断：/);
	assert.match(text, /常见故障：/);
	assert.match(text, /CANH/);
	assert.match(text, /以器件手册与实测为准/);
});

test('T5 构建产物完整性', () => {
	const extHtml = path.join(root, 'iframe/index.html');
	const demoHtml = path.join(root, 'demo/anatomy-preview.html');
	assert.ok(fs.existsSync(extHtml), '缺少 iframe/index.html（先运行 npm run build:iframe）');
	assert.ok(fs.existsSync(demoHtml), '缺少 demo/anatomy-preview.html');
	const ext = fs.readFileSync(extHtml, 'utf-8');
	assert.ok(!ext.includes('/*__ANATOMY_CORE__*/'), 'iframe/index.html 仍有未替换占位符');
	assert.ok(!ext.includes('/*__DEMO_DATA__*/'), 'iframe/index.html 仍有未替换占位符');
	assert.match(ext, /AnatomyCore/);
	assert.match(ext, /eda\.pcb_PrimitiveComponent\.getAll\(\)/);
	assert.match(ext, /eda\.pcb_SelectControl\.doSelectPrimitives/);
	assert.match(ext, /eda\.dmt_EditorControl\.zoomTo/);
	assert.ok(!/\bsrc=["']https?:/.test(ext), 'iframe 不应引用外部脚本');
	assert.ok(!/\bhref=["']https?:/.test(ext), 'iframe 不应引用外部样式');
	const demo = fs.readFileSync(demoHtml, 'utf-8');
	assert.match(demo, /__ANATOMY_DEMO__/);
	assert.ok(demo.length > ext.length, '离线预览应比扩展页多出演示数据');
	// 扩展包内的 iframe 不应把演示数据标记带进去
	const cfg = JSON.parse(fs.readFileSync(path.join(root, 'extension.json'), 'utf-8'));
	assert.equal(cfg.name, 'pcb-anatomy');
	assert.ok(cfg.headerMenus.pcb[0].menuItems.some(m => m.registerFn === 'openAnatomy'));
	assert.ok(cfg.headerMenus.pcb[0].menuItems.some(m => m.registerFn === 'inspectSelected'));
});

test('T6 网络索引与同网络追踪', () => {
	const idx = core.indexNets(fixture.components);
	assert.ok(idx.GND, '应索引到 GND 网络');
	assert.ok(idx.VCC_5V, '应索引到 VCC_5V 网络');
	const t = core.traceNet(fixture.components, 'VCC_5V');
	// VCC_5V 连接：F1.2、L1.2、U2.3(VIN)、U3/U4/U7/U9/BZ1/D2/FB1/C1 等
	assert.ok(t.compCount >= 8, `VCC_5V 应连接至少 8 个元件，实际 ${t.compCount}`);
	assert.equal(t.pinCount, t.pins.length);
	assert.equal(t.comps.length, t.compCount);
	const has = (des, pin) => t.pins.some(p => p.designator === des && p.pin === pin);
	assert.ok(has('U2', '3'), 'VCC_5V 应包含 U2.3（LDO 输入）');
	assert.ok(has('F1', '2'), 'VCC_5V 应包含 F1.2（保险输出）');
	// 每个引脚都带定位信息与分类颜色
	for (const p of t.pins) {
		assert.ok(p.designator, '引脚应带位号');
		assert.match(p.color, /^#[0-9a-f]{6}$/i);
	}
	// 不存在的网络返回空结构而不是抛错
	const miss = core.traceNet(fixture.components, 'NO_SUCH_NET');
	assert.equal(miss.pinCount, 0);
	assert.deepEqual(miss.comps, []);
});

test('T7 测量步骤映射焊盘', () => {
	// LDO：第 1、2 步应能定位到 VIN/VOUT/GND 焊盘
	const ldo = core.buildDiagnosis(compByDes('U2'));
	const lm = core.mapStepsToPins(ldo);
	assert.equal(lm.length, ldo.checks.length, '映射结果应与步骤数一一对应');
	assert.ok(lm[0].matched && lm[0].pins.includes('3'), 'LDO 第 1 步（断电测对地）应命中 VIN 焊盘 #3');
	assert.ok(lm[0].pins.includes('2'), '应命中 VOUT 焊盘 #2');
	assert.ok(lm[1].matched && lm[1].pins.includes('3'), 'LDO 第 2 步（测输入输出）应命中引脚');
	// MCU：复位步骤命中 NRST 脚，时钟步骤命中晶振脚
	const mcu = core.buildDiagnosis(compByDes('U1'));
	const mm = core.mapStepsToPins(mcu);
	const resetStep = mm.find(x => /复位/.test(mcu.checks[x.step]));
	assert.ok(resetStep && resetStep.matched, '复位步骤应匹配到焊盘');
	assert.ok(resetStep.pins.includes('7'), '复位步骤应包含 NRST 焊盘 #7');
	const clkStep = mm.find(x => /晶振/.test(mcu.checks[x.step]));
	assert.ok(clkStep && clkStep.matched, '时钟步骤应匹配到焊盘');
	assert.ok(clkStep.nets.some(n => /OSC|XTAL|CLK|Y1|8MHz/i.test(n)) || clkStep.pins.length > 0);
	// CAN：CANH/CANL 步骤命中差分脚
	const can = core.buildDiagnosis(compByDes('U4'));
	const cm = core.mapStepsToPins(can);
	const canStep = cm.find(x => /CANH/.test(can.checks[x.step]));
	assert.ok(canStep && canStep.matched && canStep.pins.length >= 2, 'CANH/CANL 步骤应命中至少 2 个焊盘');
	// 通用信号元件（保险）：无具体焊盘时 graceful 返回 matched=false
	const fuse = core.buildDiagnosis(compByDes('F1'));
	const fm = core.mapStepsToPins(fuse);
	assert.equal(fm.length, fuse.checks.length);
	for (const x of fm) assert.equal(typeof x.matched, 'boolean');
});

test('T8 电源树与上电测量顺序', () => {
	const tree = core.buildPowerTree(fixture.components);
	const netOf = n => tree.rails.find(r => r.net === n);
	// 关键电源轨都应被识别
	const v12 = netOf('VCC_12V');
	const usb = netOf('USB_5V');
	const v5 = netOf('VCC_5V');
	const v33 = netOf('VDD_3V3');
	assert.ok(v12 && usb && v5 && v33, `应识别 VCC_12V/USB_5V/VCC_5V/VDD_3V3，实际 ${tree.rails.map(r => r.net).join(',')}`);
	// 层级：输入 → 保险/稳压 → 3.3V
	assert.ok(v12.depth < v33.depth, 'VCC_12V 应早于 VDD_3V3');
	assert.ok(v5.depth < v33.depth, 'VCC_5V 应早于 VDD_3V3');
	//  feeders：VDD_3V3 由 U2 AMS1117-3.3 产生
	assert.ok(v33.feeders.some(f => f.designator === 'U2' && f.kind === 'ldo'), 'VDD_3V3 应由 U2 LDO 输出');
	assert.equal(v33.voltage, 3.3, 'VDD_3V3 预期电压应为 3.3V');
	// VCC_5V 由 U6 的 Buck + 续流电感 L1 推导出，并经过保险 F1
	assert.ok(v5.feeders.some(f => f.designator === 'U6' && f.kind === 'dcdc-buck'), 'VCC_5V 应关联 U6 Buck');
	assert.ok(v5.feeders.some(f => f.designator === 'F1' && f.kind === 'fuse'), 'VCC_5V 应关联 F1 保险');
	// 输入口识别：J4 12V / J1 USB_5V
	assert.ok(v12.sources.some(s => s.designator === 'J4'));
	assert.ok(usb.sources.some(s => s.designator === 'J1'));
	// 上电步骤：按顺序编号，且 3.3V 排在 5V 之后
	assert.ok(tree.steps.length >= 4, `至少应有 4 个上电测量步骤，实际 ${tree.steps.length}`);
	const names = tree.steps.map(s => s.net);
	assert.ok(names.indexOf('VCC_5V') < names.indexOf('VDD_3V3'), '5V 应先于 3.3V 测量');
	assert.ok(names.indexOf('USB_5V') < names.indexOf('VDD_3V3'));
	tree.steps.forEach((s, i) => {
		assert.equal(s.step, i + 1);
		assert.ok(s.net && s.text.includes(s.net));
		assert.ok(s.designator, '每个测量步骤应带可定位的元件位号');
	});
	// 电压推断
	assert.equal(core.voltageFromNetName('VDD_3V3'), 3.3);
	assert.equal(core.voltageFromNetName('VCC_5V'), 5);
	assert.equal(core.voltageFromNetName('VCC_12V'), 12);
	assert.equal(core.voltageFromNetName('NRST'), null);
	// 空板不报错
	const empty = core.buildPowerTree([]);
	assert.deepEqual(empty.rails, []);
	assert.ok(empty.warnings.length >= 1);
});

test('T9 构建产物包含维修增强功能钩子', () => {
	const ext = fs.readFileSync(path.join(root, 'iframe/index.html'), 'utf-8');
	assert.match(ext, /eda\.pcb_Net\.highlightNet/, '应调用 highlightNet 高亮网络');
	assert.match(ext, /eda\.pcb_Net\.getNetLength/, '应调用 getNetLength 读取网络长度');
	assert.match(ext, /generateIndicatorMarkers/, '应调用 generateIndicatorMarkers 标注测量步骤');
	assert.match(ext, /removeIndicatorMarkers/, '应调用 removeIndicatorMarkers 清除标注');
	assert.match(ext, /buildPowerTree/, '应包含电源树逻辑');
	assert.match(ext, /id="tabPower"/, '左栏应有电源树标签');
	assert.match(ext, /id="powerTree"/);
	assert.match(ext, /data-step-done/, '步骤应支持勾选已测');
	assert.ok(!/\bsrc=["']https?:/.test(ext), 'iframe 不应引用外部脚本');
	assert.ok(!/\bhref=["']https?:/.test(ext), 'iframe 不应引用外部样式');
});

test('T10 ESD 保护阵列不被误判为 LDO，型号电压解析不误读', () => {
	// USBLC6-2SC6（SOT-23-6，ESD 保护）位号是 U，但绝不能当 LDO/DC-DC
	const usb = core.classifyComponent({ designator: 'U5', name: 'USBLC6-2SC6', footprint: 'SOT-23-6', props: {} });
	assert.equal(usb.ruleId, 'tvs-zener');
	assert.equal(usb.catId, 'protection');
	// 其他常见 ESD/TVS 阵列
	for (const nm of ['SRV05-4', 'PESD5V0S1UL', 'TPD4E05U06', 'NUP2105LT1G', 'SP0503BAHT']) {
		assert.equal(core.classifyComponent({ designator: 'U9', name: nm, props: {} }).catId, 'protection', `${nm} 应归为保护`);
	}
	// 电源 IC 仍然正常识别
	assert.equal(core.classifyComponent({ designator: 'U4', name: 'AMS1117-3.3', props: {} }).ruleId, 'ldo');
	assert.equal(core.classifyComponent({ designator: 'U6', name: 'MP1584EN', props: {} }).ruleId, 'dcdc-buck');
	// 型号电压解析：只认末尾的电压后缀
	assert.equal(core.voltageFromPart('AMS1117-3.3'), 3.3);
	assert.equal(core.voltageFromPart('LM2596T-5.0'), 5);
	assert.equal(core.voltageFromPart('MP1584EN-LF-Z'), null);
	assert.equal(core.voltageFromPart('USBLC6-2SC6'), null);
	assert.equal(core.voltageFromPart('78M05'), 5);
	// 真实场景：U5 USBLC6 接在 USB_DN/USB_DP 上不应产生假电源轨
	const comps = [
		{ designator: 'J1', name: 'USB', pins: [{ number: '1', net: 'USB_DP' }, { number: '2', net: 'USB_DN' }, { number: '3', net: 'GND' }] },
		{ designator: 'U5', name: 'USBLC6-2SC6', pins: [{ number: '1', net: 'USB_DN' }, { number: '2', net: 'GND' }, { number: '3', net: 'USB_DP' }, { number: '4', net: 'USB_DP' }, { number: '5', net: 'USB_VBUS' }, { number: '6', net: 'USB_DN' }] },
	];
	const tree = core.buildPowerTree(comps);
	assert.ok(!tree.rails.some(r => /USB_DN|USB_DP/.test(r.net)), 'USB_DN/USB_DP 不应成为电源轨');
	assert.ok(!tree.steps.some(s => /USB_DN|USB_DP/.test(s.text || s.rail || '')), '上电步骤不应出现 USB 差分线');
});

test('T11 保险丝方向按输入口/网络名判断，不按引脚顺序', () => {
	// 故意把 F1 的引脚顺序反过来（脚 1 = VCC_5V 输出侧，脚 2 = USB_5V 输入侧）
	const comps = [
		{ designator: 'J1', name: 'USB-Type-C', pins: [{ number: '1', net: 'USB_5V' }, { number: '2', net: 'GND' }] },
		{ designator: 'F1', name: 'PPTC 500mA', pins: [{ number: '1', net: 'VCC_5V' }, { number: '2', net: 'USB_5V' }] },
		{ designator: 'U4', name: 'LM358', pins: [{ number: '1', net: 'VCC_5V' }, { number: '2', net: 'GND' }] },
	];
	const tree = core.buildPowerTree(comps);
	const usb = tree.rails.find(r => r.net === 'USB_5V');
	const v5 = tree.rails.find(r => r.net === 'VCC_5V');
	assert.ok(usb && v5, `应识别 USB_5V 与 VCC_5V，实际 ${tree.rails.map(r => r.net).join(',')}`);
	assert.ok(!usb.feeders.some(f => f.kind === 'fuse'), 'USB_5V 是输入口侧，不应被 F1 供电');
	assert.ok(v5.feeders.some(f => f.designator === 'F1' && f.from === 'USB_5V'), 'VCC_5V 应由 F1 从 USB_5V 供电');
	assert.ok(usb.depth < v5.depth, `输入口层级应早于保险后级（USB_5V=${usb.depth}, VCC_5V=${v5.depth}）`);
});

test('T12 走 inductor-generic 兜底的电感也能推导 Buck 输出', () => {
	const comps = [
		{ designator: 'J1', name: 'DC-005', pins: [{ number: '1', net: 'VIN_12V' }, { number: '2', net: 'GND' }] },
		{ designator: 'U1', name: 'MP1584EN', pins: [{ number: '1', net: 'VIN_12V' }, { number: '2', net: 'SW' }, { number: '3', net: 'GND' }, { number: '4', net: 'FB' }] },
		// FL1：位号前缀走 PREFIX_RULES 的 inductor-generic（型号里没有电感关键词）
		{ designator: 'FL1', name: '10uH', pins: [{ number: '1', net: 'SW' }, { number: '2', net: 'RAIL_5V' }] },
		{ designator: 'U2', name: 'LM358', pins: [{ number: '1', net: 'RAIL_5V' }, { number: '2', net: 'GND' }] },
	];
	const cls = core.classifyComponent({ designator: 'FL1', name: '10uH', props: {} });
	assert.equal(cls.ruleId, 'inductor-generic', 'FL1 应走 inductor-generic 兜底规则');
	const tree = core.buildPowerTree(comps);
	const rail = tree.rails.find(r => r.net === 'RAIL_5V');
	assert.ok(rail, `应识别 RAIL_5V，实际 ${tree.rails.map(r => r.net).join(',')}`);
	assert.ok(rail.feeders.some(f => f.designator === 'U1' && f.kind === 'dcdc-buck'), 'RAIL_5V 应关联 U1 Buck（经 FL1 电感）');
});

test('T13 整板诊断报告：含电源树、逐件清单、已测勾选与备注', () => {
	const md = core.buildReport(fixture.components, {
		boardName: '测试板 v0',
		generatedAt: new Date('2026-12-18T20:30:00+08:00'),
		progress: { U2: { steps: { 0: 1, 1: 1 }, note: '输入 5.02V，输出 3.29V 正常' } },
		imageName: '诊断报告_测试板.png',
		version: '1.1.1',
	});
	assert.match(md, /^# PCB 诊断报告 · 测试板 v0/);
	assert.match(md, /2026-12-18 20:30/, '应带生成时间');
	assert.match(md, /已确认 2 \/ \d+/, '应统计已测步数');
	assert.match(md, /## 1\. 电源树与上电测量顺序/);
	assert.match(md, /## 2\. 逐元件排查清单/);
	assert.match(md, /### U2 · AMS1117-3\.3/);
	assert.match(md, /- \[x\] 1\./, '已测步骤应打勾');
	assert.match(md, /- \[ \] 2\./, '未测步骤应为空框');
	assert.match(md, /维修备注：输入 5\.02V，输出 3\.29V 正常/);
	assert.match(md, /## 3\. 全板作用速查/);
	assert.match(md, /!\[测试板 v0 板图\]\(诊断报告_测试板\.png\)/, '应引用同名板图');
	assert.match(md, /\| 4 \|/, '电源树表格应列出测量步骤');
	// 无进度 / 空板也不应抛错
	const md2 = core.buildReport([], { boardName: '空板' });
	assert.match(md2, /空板/);
});

test('T14 面板重开/刷新会清理画布叠加，进度可持久化，报告入口就绪', () => {
	const ext = fs.readFileSync(path.join(root, 'iframe/index.html'), 'utf-8');
	// 1. 刷新/切换板前先清高亮与标注
	assert.match(ext, /async function cleanupEdaOverlays/, '应有统一的叠加清理函数');
	const setComp = ext.slice(ext.indexOf('async function setComponents'));
	const cleanAt = setComp.indexOf('await cleanupEdaOverlays()');
	const resetAt = setComp.indexOf('state.comps = (rawList');
	assert.ok(cleanAt >= 0 && resetAt > cleanAt, 'setComponents 必须先清理再重置状态');
	assert.match(ext, /addEventListener\('pagehide'/, '关闭面板应清理叠加');
	assert.match(ext, /addEventListener\('beforeunload'/);
	// 2. 进度持久化：localStorage + EDA sys_Storage，按板名+位号隔离
	assert.match(ext, /pcb_anatomy_progress_v2/);
	assert.match(ext, /sys_Storage\.setExtensionUserConfig/);
	assert.match(ext, /function isStepDone\(c, i\)/, '已测状态应按元件+步骤键读取');
	assert.match(ext, /b\.last/, '应记住上次查看的位号');
	// 3. 报告导出入口
	assert.match(ext, /id="btnReport"/);
	assert.match(ext, /async function exportReport/);
	assert.match(ext, /canvas\.toDataURL\('image\/png'\)/, '报告应带板图 PNG');
	assert.match(ext, /sys_FileSystem\.saveFile/, '应通过 EDA 保存文件');
	// 4. 电源树点步骤同时高亮网络
	assert.match(ext, /if \(snet\) openNet\(snet\)/);
	// 5. 维修笔记输入即保存
	assert.match(ext, /id="memoBox"/);
	assert.match(ext, /setNote\(c, t\.value\)/);
});

test('T15 版本号由 extension.json 注入，界面不再硬编码', () => {
	const extJson = JSON.parse(fs.readFileSync(path.join(root, 'extension.json'), 'utf-8'));
	const pkg = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf-8'));
	assert.equal(extJson.version, pkg.version, 'extension.json 与 package.json 版本必须一致');
	const ext = fs.readFileSync(path.join(root, 'iframe/index.html'), 'utf-8');
	const demo = fs.readFileSync(path.join(root, 'demo/anatomy-preview.html'), 'utf-8');
	for (const [name, html] of [['iframe', ext], ['demo', demo]]) {
		assert.ok(!html.includes('__ANATOMY_VERSION__'), `${name} 里不应残留版本占位符`);
		assert.ok(html.includes(`var ANATOMY_VERSION = '${extJson.version}'`), `${name} 应注入 extension.json 的版本号`);
	}
	const tpl = fs.readFileSync(path.join(root, 'src/iframe-template.html'), 'utf-8');
	assert.ok(!/version:\s*'\d+\.\d+\.\d+'/.test(ext), '导出的报告版本号不应硬编码');
	assert.match(tpl, /version: ANATOMY_VERSION/, '模板应使用注入的版本常量');
	const core = fs.readFileSync(path.join(root, 'src/anatomy-core.js'), 'utf-8');
	assert.ok(!/opts\.version \|\| '\d+\.\d+\.\d+'/.test(core), 'buildReport 默认版本应为空，交给调用方注入');
});

test('T16 精简模式只导已确认/有备注/标异常，全量导出全部元件', () => {
	const progress = {
		U2: { steps: { 0: 1 }, note: '输出 3.29V' },
		U1: { steps: {}, note: '', flag: 1 },
	};
	const opts = { boardName: '测试板 v0', progress, version: '1.1.2' };
	const brief = core.buildReport(fixture.components, { ...opts, mode: 'brief' });
	const full = core.buildReport(fixture.components, { ...opts, mode: 'full' });
	// 精简：已勾选 + 标异常的进清单，其余不进；速查表始终全量
	assert.match(brief, /### U2 ·/, '已测且有备注的元件应出现在精简清单');
	assert.match(brief, /### U1 ·/, '标异常的元件应出现在精简清单');
	assert.ok(!/### J1 ·/.test(brief), '既没测也没备注的元件不应出现在精简清单');
	assert.match(brief, /\| J1 \|/, '速查表仍应覆盖全板元件');
	assert.match(brief, /⚠/, '速查表应带异常标记列');
	// 全量：包含所有元件且更长
	assert.match(full, /### J1 ·/);
	assert.ok(full.length > brief.length * 1.5, `全量应明显长于精简（brief=${brief.length}, full=${full.length}）`);
	// 精简且什么都没有时给提示而不是空章节
	const empty = core.buildReport(fixture.components, { boardName: '空进度板', progress: {}, mode: 'brief' });
	assert.match(empty, /逐件清单为空/, '无进度时应给出占位提示');
});

test('T17 存储按工程+板名隔离，合并按时间戳取新', () => {
	const tpl = fs.readFileSync(path.join(root, 'src/iframe-template.html'), 'utf-8');
	// board key 带工程 uuid（或工程名）
	assert.match(tpl, /async function boardIdentity\(\)/, '应有板身份解析（工程 + 板名）');
	assert.match(tpl, /getCurrentProjectInfo/, '应从 dmt_Project 取当前工程信息');
	assert.match(tpl, /projTag \+ '::'.*boardName/, '存储 key 应为「工程::板名」');
	// 保存时刷新时间戳，避免防抖窗口内关面板导致取消的勾选被合并回来
	assert.match(tpl, /function touchBoardTs\(\)/, '应有板级时间戳刷新');
	const saveAt = tpl.indexOf('function saveStore()');
	const flushAt = tpl.indexOf('function flushStore()');
	assert.ok(saveAt > 0 && flushAt > 0);
	assert.ok(tpl.slice(saveAt, saveAt + 400).includes('touchBoardTs()'), 'saveStore 应刷新时间戳');
	assert.ok(tpl.slice(flushAt, flushAt + 400).includes('touchBoardTs()'), 'flushStore 应刷新时间戳');
	// v2 结构 + 按 ts 取新
	assert.match(tpl, /pcb_anatomy_progress_v2/);
	assert.match(tpl, /\.ts/, '板记录应带 ts');
	// v1（只有板名、旧存储键）的老进度要能并进来
	assert.match(tpl, /var LS_KEY_V1 = 'pcb_anatomy_progress_v1'/, '应能读到 v1 老存储键');
	assert.match(tpl, /async function adoptV1Store\(\)/, '应有 v1 → v2 迁移');
	assert.match(tpl, /function adoptLegacyBoard\(\)/, '应把只有板名的老 key 认领到「工程::板名」');
});

test('T18 导出：静默写入文档目录，md/png 结果三态提示', () => {
	const ext = fs.readFileSync(path.join(root, 'iframe/index.html'), 'utf-8');
	assert.match(ext, /async function saveToDocuments/, '应有静默写盘函数');
	assert.match(ext, /getDocumentsPath\(\)/, '应先取文档目录');
	assert.match(ext, /saveFileToFileSystem\(uri, f \|\| blob, name, true\)/, '应静默写文件而不是弹保存框');
	// 先静默、失败才退回保存对话框
	const fnAt = ext.indexOf('async function exportReport');
	const body = ext.slice(fnAt, fnAt + 4200);
	const docAt = body.indexOf('await saveToDocuments(mdName');
	const dlgAt = body.indexOf('await saveBlob(mdName');
	assert.ok(docAt >= 0 && dlgAt > docAt, '应优先静默写盘，失败再退回保存对话框');
	// 三态：两份都成功 / 报告成功板图失败 / 全失败复制
	assert.match(body, /报告已保存，板图未写入/, 'md 成功 png 失败要有单独提示');
	assert.match(body, /报告已保存，板图未保存/, '保存框路径下也要区分');
	assert.match(body, /fallbackCopy\(md\)/, '完全失败才复制全文');
	// 报告精简/全量菜单
	assert.match(ext, /id="reportMenu"/, '应有精简/全量菜单');
	assert.match(ext, /exportReport\(t \? t\.getAttribute\('data-mode'\) : 'brief'\)/, '菜单应按模式导出');
	assert.match(ext, /mode: mode,/, 'buildReport 应收到 mode');
	// 异常标记 UI 与恢复态基线
	assert.match(ext, /data-action="flag"/, '详情应有「标异常」按钮');
	assert.match(ext, /state\.lastEdaSel = lc\.primitiveId/, '恢复上次位号时应同步选中基线');
});

test('T19 报告置顶异常元件，且列表只算一次 analyzeBoard', () => {
	const progress = { U2: { steps: {}, note: '', flag: 1 }, U1: { steps: { 0: 1 }, note: '供电正常' } };
	const brief = core.buildReport(fixture.components, { boardName: '测试板', progress, mode: 'brief' });
	const mark = brief.indexOf('已测异常');
	assert.ok(mark > 0, '应有一段「已测异常」汇总');
	assert.ok(mark > brief.indexOf('## 2.'), '异常汇总应在第 2 节内');
	assert.ok(mark < brief.indexOf('### ', brief.indexOf('## 2.')), '异常汇总应出现在逐件清单之前');
	// 精简模式：标异常元件排在其他已测元件之前
	const iFlag = brief.indexOf('### U2 ·');
	const iDone = brief.indexOf('### U1 ·');
	assert.ok(iFlag > 0 && iDone > 0 && iFlag < iDone, `异常元件应排在前面（U2@${iFlag}, U1@${iDone}）`);
	// 速查表保留 ⚠ 标记
	assert.match(brief, /\| U2 \|.*⚠/, '速查表该行应带 ⚠');
	// 无异常时不出现空汇总
	const clean = core.buildReport(fixture.components, { boardName: '测试板', progress: {}, mode: 'brief' });
	assert.ok(!/已测异常/.test(clean), '没有异常元件时不应出现汇总行');

	const tpl = fs.readFileSync(path.join(root, 'src/iframe-template.html'), 'utf-8');
	const statsCalls = (tpl.match(/core\.analyzeBoard\(/g) || []).length;
	assert.equal(statsCalls, 1, `analyzeBoard 应只在缓存函数里调用一次，实际 ${statsCalls} 次`);
	assert.match(tpl, /function boardStats\(\)/, '应有 analyzeBoard 结果缓存');
	assert.match(tpl, /state\.noFs = false;[\s\S]{0,80}if \(DEMO\)/, '刷新时应重置静默写盘失败标记');
	assert.match(tpl, /noFs: false,/, 'state 里应声明 noFs');
	// 报告要拿到异常标记：progressSnapshot 必须把 flag 传给 buildReport（v1.1.3 曾漏掉，报告里看不到异常）
	const snapAt = tpl.indexOf('function progressSnapshot()');
	const snapBody = tpl.slice(snapAt, snapAt + 500);
	assert.match(snapBody, /flag: r\.flag \|\| 0/, 'progressSnapshot 应带上 flag，否则报告里的异常汇总永远为空');
});

test('T20 v1.1.5：报告文件名带秒、写入「文档/PCB解剖台」子目录、迁移后清掉裸键', () => {
	const tpl = fs.readFileSync(path.join(root, 'src/iframe-template.html'), 'utf-8');
	const ext = fs.readFileSync(path.join(root, 'iframe/index.html'), 'utf-8');
	// 1) 文件名精确到秒，避免同一分钟内两次导出互相覆盖
	assert.match(tpl, /p\(d\.getHours\(\)\) \+ p\(d\.getMinutes\(\)\) \+ p\(d\.getSeconds\(\)/, 'stamp() 文件名应包含秒');
	// 2) 优先写入子目录，失败退回文档根目录
	assert.match(tpl, /var REPORT_SUBDIR = 'PCB解剖台'/, '应定义报告子目录名');
	const saveAt = tpl.indexOf('async function saveToDocuments');
	const saveBody = tpl.slice(saveAt, saveAt + 2600);
	const subAt = saveBody.indexOf('base + REPORT_SUBDIR + sep + name');
	const rootAt = saveBody.indexOf('var uri = base + name');
	assert.ok(subAt > 0 && rootAt > subAt, '应先试子目录，失败再退回文档根目录');
	// 3) 迁移：认领当前板后删除其余裸键，并清掉 v1 老键
	const adoptAt = tpl.indexOf('function adoptLegacyBoard()');
	const adoptBody = tpl.slice(adoptAt, adoptAt + 1400);
	assert.match(adoptBody, /indexOf\('::'\) < 0/, '应识别裸键（无工程前缀）');
	assert.match(adoptBody, /delete bs\[k\]/, '迁移应删除其余裸键');
	const v1At = tpl.indexOf('async function adoptV1Store()');
	const v1Body = tpl.slice(v1At, v1At + 1600);
	assert.match(v1Body, /removeItem\(LS_KEY_V1\)/, '迁移完成后应清掉 localStorage 里的 v1 老键');
	assert.match(v1Body, /setExtensionUserConfig\(LS_KEY_V1, ''\)/, '迁移完成后应清掉 sys_Storage 里的 v1 老键');
	// 4) 构建产物里也包含以上改动与版本号
	assert.match(ext, /var REPORT_SUBDIR = 'PCB解剖台'/);
	const curVer = JSON.parse(fs.readFileSync(path.join(root, 'extension.json'), 'utf-8')).version;
	assert.match(ext, new RegExp(`var ANATOMY_VERSION = '${String(curVer).replace(/\./g, '\\.')}'`), `构建产物应注入当前版本号 ${curVer}`);
});

test('T21 v1.1.6：3D/2D 预览页支持（pcbView 菜单、预览→PCB 判定、临时切 PCB 读取并切回、预览页只读降级）', () => {
	// 1) extension.json 增加 pcbView（PCB 预览，含 2D/3D 预览）顶部菜单
	const cfg = JSON.parse(fs.readFileSync(path.join(root, 'extension.json'), 'utf-8'));
	const menus = cfg.headerMenus || {};
	assert.ok(Array.isArray(menus.pcbView) && menus.pcbView.length, '应声明 pcbView 顶部菜单');
	assert.ok(menus.pcbView[0].menuItems.some(m => m.registerFn === 'openAnatomy'), 'pcbView 菜单应含「打开 PCB 解剖台」');
	assert.ok(menus.pcb && menus.home, '原有 home / pcb 菜单不能丢');
	// 2) 纯函数：uuid 命中 / 「3D PCB1」标题命中 / 只有一块板兜底 / 多板无法判定不猜
	const pcbs = [{ uuid: 'a', name: 'PCB1' }, { uuid: 'b', name: 'PCB2' }];
	assert.equal(core.resolvePreviewPcb(pcbs, 'b', '3D PCB1').name, 'PCB2');
	assert.equal(core.resolvePreviewPcb(pcbs, '', '3D PCB1').name, 'PCB1');
	assert.equal(core.resolvePreviewPcb(pcbs, '', '3D-PCB1').name, 'PCB1');
	assert.equal(core.resolvePreviewPcb(pcbs, '', 'PCB2 3D 预览').name, 'PCB2');
	assert.equal(core.resolvePreviewPcb(pcbs, '', 'PCB1 预览').name, 'PCB1');
	assert.equal(core.resolvePreviewPcb(pcbs, '', '未知标签'), null, '多块板判不出时应返回 null，避免读错板');
	assert.equal(core.resolvePreviewPcb([{ uuid: 'x', name: '主控板' }], '', '未知标签').name, '主控板');
	assert.equal(core.resolvePreviewPcb([], '', '3D PCB1'), null);
	// 3) 模板：识别预览文档、临时切到 PCB 标签读取、读完切回预览标签、临时打开的标签关掉
	const tpl = fs.readFileSync(path.join(root, 'src/iframe-template.html'), 'utf-8');
	assert.match(tpl, /PCB_3D_PREVIEW/);
	assert.match(tpl, /getCurrentDocumentInfo/);
	assert.match(tpl, /async function loadBoardData/);
	const loadAt = tpl.indexOf('async function loadBoardData');
	const loadBody = tpl.slice(loadAt, loadAt + 3200);
	assert.match(loadBody, /activateDocument\(doc\.tabId\)/, '读完应切回原预览标签');
	assert.match(loadBody, /closeDocument\(openedTabId\)/, '临时打开的 PCB 标签应关掉');
	assert.match(tpl, /async function canvasAvailable/, '预览页的板图级高亮不应自动切标签');
	assert.match(tpl, /async function canvasReady/, '「在 PCB 中定位」才允许切到 PCB 编辑页');
	// 4) 构建产物里包含新逻辑
	const built = fs.readFileSync(path.join(root, 'iframe/index.html'), 'utf-8');
	assert.match(built, /async function loadBoardData/);
	assert.match(built, /resolvePreviewPcb/);
});

test('T22 v1.1.7：芯片误判修复（立创库属性/封装 LS 误匹配）、新器件规则、立创信息展示与自定义资料窗口', () => {
	// 1) 实测板（智能USB拓展坞）真实误判回归
	const fe21 = {
		designator: 'U2',
		name: 'FE2.1-CQFP48A',
		value: 'FE2.1-CQFP48A',
		footprint: 'LQFP-48_L7.0-W7.0-P0.50-LS9.0-BL',
		manufacturer: 'TERMINUS',
		manufacturerId: 'FE2.1-CQFP48A',
		supplierId: 'C39693',
		props: { 'LCSC Part Name': 'FE2.1 USB 2.0 高速7端口集线器控制器', 'USB Protocol': 'USB 2.0', 'Description': '应用功能:-;USB协议版本:USB 2.0;' },
	};
	let c = core.classifyComponent(fe21);
	assert.equal(c.ruleId, 'usb-hub', 'FE2.1 应为 USB Hub 集线器控制器');
	assert.equal(c.catId, 'interface', 'FE2.1 应归通信/接口，而不是连接器');
	assert.notEqual(c.catId, 'connector');

	// 封装里的 LS5.0（引脚跨距）不能把 INA226 误判成蜂鸣器
	const ina = { designator: 'U3', name: 'INA226AIDGSR', footprint: 'MSOP-10_L3.0-W3.0-P0.50-LS5.0-BL', props: { 'LCSC Part Name': 'INA226AIDGSR' } };
	c = core.classifyComponent(ina);
	assert.equal(c.ruleId, 'power-monitor', 'INA226 应为电流/功率监测芯片');
	assert.notEqual(c.ruleId, 'buzzer', '封装 LS5.0 不应命中蜂鸣器');

	// 负载开关 / 快充受电 / 读卡器 / Type-C 连接器 / 结构件
	assert.equal(core.classifyComponent({ designator: 'U1', name: 'MT9700', footprint: 'SOT-23-5_L3.0-W1.7-P0.95-LS2.8-BR' }).ruleId, 'load-switch');
	const ch224 = core.classifyComponent({
		designator: 'U4',
		name: 'CH224K',
		supplierId: 'C970699',
		footprint: 'ESSOP-10_L4.9-W3.9-P1.0-LS6.0-TL-EP',
		props: { 'LCSC Part Name': 'USBPD等多快充协议受电芯片CH224', 'Type': '受电控制器', 'Description': 'CH224Q/CH224A 为支持USB PD3.2 的USB PD 快充协议受电芯片…芯片内置高压LDO…' },
	});
	assert.equal(ch224.ruleId, 'usb-pd-sink', 'CH224K 应为快充受电芯片，描述里的“内置 LDO”不应误判成 LDO');
	assert.equal(ch224.catId, 'power');
	assert.equal(core.classifyComponent({ designator: 'U6', name: 'GL823K-HCY04', footprint: 'SSOP-16_L4.9-W3.9-P0.64-LS6.0-BL' }).ruleId, 'card-reader');
	assert.equal(core.classifyComponent({ designator: 'USB7', name: 'KH-TYPE-C-16P', props: { 'LCSC Part Name': 'Type-C 母 卧贴', 'Connector Type': 'Type-C' } }).ruleId, 'connector');
	assert.equal(core.classifyComponent({ designator: 'CARD1', name: 'TF-01A', props: { 'Connector Type': '卡座', 'Card Type': 'MicroSD卡(TF卡)' } }).ruleId, 'connector');
	assert.equal(core.classifyComponent({ designator: 'SCREW1', name: '', footprint: 'M2螺丝' }).ruleId, 'structure');
	// 真蜂鸣器（位号 LS1/SPK1/BZ1）仍要能识别
	assert.equal(core.classifyComponent({ designator: 'LS1', name: '', footprint: '' }).ruleId, 'buzzer');
	assert.equal(core.classifyComponent({ designator: 'SPK1', name: '', footprint: 'SPEAKER' }).ruleId, 'buzzer');
	assert.equal(core.classifyComponent({ designator: 'U9', name: 'FE2.1 USB HUB' }).catId, 'interface');

	// 2) 立创元件库信息进入诊断结果，供界面展示
	const diag = core.buildDiagnosis(fe21);
	assert.match(diag.lcscName, /FE2\.1 USB 2\.0/, '应带出立创名称');
	assert.match(diag.lcscUrl, /lcsc\.com\/product-detail\/C39693/i, '有立创编号应生成立创链接');
	assert.equal(diag.ruleId, 'usb-hub');
	assert.equal(diag.custom, false);

	// 3) 自定义资料：立创库查不到/判不准的型号，按型号（或立创编号）覆盖规则
	core.setCustomParts({
		'MY-CHIP-X': { cat: 'power', label: '自定义电源芯片', purpose: '这是一个测试作用', checks: ['测 VIN', '测 VOUT'], faults: ['无输出'], note: '备注' },
		'C123456': { cat: 'interface', label: '按立创编号补充', purpose: '按编号命中的自定义资料' },
	});
	c = core.classifyComponent({ designator: 'U99', name: 'MY-CHIP-X' });
	assert.equal(c.ruleId, 'custom');
	assert.equal(c.catId, 'power');
	assert.equal(c.partType, '自定义电源芯片');
	assert.equal(c.custom, true);
	const cd = core.buildDiagnosis({ designator: 'U99', name: 'MY-CHIP-X', pins: [] });
	assert.equal(cd.purpose, '这是一个测试作用');
	assert.deepEqual(cd.checks, ['测 VIN', '测 VOUT']);
	assert.equal(cd.custom, true);
	// 立创编号也能作为 key 命中；位号兜底（无型号时）
	c = core.classifyComponent({ designator: 'U98', name: '', supplierId: 'C123456' });
	assert.equal(c.ruleId, 'custom');
	assert.equal(c.partType, '按立创编号补充');
	assert.equal(core.customKeyOf({ designator: 'u98', name: 'my-chip-x' }), 'MY-CHIP-X');
	// 清空自定义资料后恢复内置规则
	core.setCustomParts({});
	assert.equal(core.classifyComponent(fe21).ruleId, 'usb-hub');

	// 4) 模板与构建产物：立创信息块、自定义资料弹窗与保存/删除入口
	const tpl = fs.readFileSync(path.join(root, 'src/iframe-template.html'), 'utf-8');
	for (const needle of ['pcb_anatomy_custom_parts_v1', 'id="partModalMask"', 'data-action="editPart"', 'lcsc-box', 'function reapplyCustom', 'function loadCustomParts', 'function savePartModal', 'function deletePartModal', 'core.setCustomParts']) {
		assert.ok(tpl.includes(needle), `模板应包含 ${needle}`);
	}
	const built = fs.readFileSync(path.join(root, 'iframe/index.html'), 'utf-8');
	for (const needle of ['partModalMask', 'lcsc-box', 'setCustomParts', 'usb-hub', 'power-monitor']) {
		assert.ok(built.includes(needle), `构建产物应包含 ${needle}`);
	}
});
test('T23 v1.1.8：换板子也准——芯片位号保护、描述关键词兜底、扩展常见器件规则', () => {
	// 1) 位号 U/IC 保护：即使属性/描述里有连接器、蜂鸣器、阻容字样，也不能把芯片判成非芯片
	let c = core.classifyComponent({
		designator: 'U2',
		name: 'XYZ-HUB-7',
		footprint: 'LQFP-48_L7.0-W7.0-P0.50-LS9.0-BL',
		props: { 'LCSC Part Name': 'USB 2.0 高速7端口集线器控制器（带 USB 接口连接器说明）' },
	});
	assert.equal(c.ruleId, 'usb-hub', 'U2 应判为 usb-hub');
	assert.equal(c.catId, 'interface');
	c = core.classifyComponent({ designator: 'U3', name: 'ABC-UNKNOWN', props: { 'LCSC Part Name': '16P Type-C 连接器母座' } });
	assert.notEqual(c.catId, 'connector', 'U 位号不能被连接器规则抢走');
	assert.notEqual(c.ruleId, 'buzzer');
	c = core.classifyComponent({ designator: 'U4', name: 'DEF-UNKNOWN', props: { 'LCSC Part Name': 'LS5.0 蜂鸣器' } });
	assert.equal(c.ruleId, 'ic-generic', 'U 位号兜底应为集成电路');

	// 2) 未收录型号：靠立创名称/描述关键词兜底（只在常规规则未命中且为芯片位号时启用）
	const byDesc = [
		['U50', 'UNKNOWN-1', '这是一颗基于 ARM Cortex-M3 的微控制器，内置 Flash', 'mcu', 'compute'],
		['U51', 'UNKNOWN-2', '3.3V 低压差线性稳压器（LDO），最大输出 500mA', 'ldo', 'power'],
		['U52', 'UNKNOWN-3', '高精度电流监测芯片，I2C 接口输出功率', 'power-monitor', 'compute'],
		['U53', 'UNKNOWN-4', 'USB 2.0 集线器控制器，4 端口', 'usb-hub', 'interface'],
		['U54', 'UNKNOWN-5', 'USB 转串口芯片，支持 3Mbps', 'usb-uart', 'interface'],
		['U55', 'UNKNOWN-6', '2.5V 电压基准源，SOT-23', 'vref', 'power'],
		['U56', 'UNKNOWN-7', '实时时钟 RTC 芯片，I2C 接口', 'rtc', 'clock'],
		['U57', 'UNKNOWN-8', '3W D 类音频功放芯片', 'audio-amp', 'compute'],
		['U58', 'UNKNOWN-9', 'USB 信号切换开关（1:2 多路复用）', 'usb-mux', 'interface'],
		['U59', 'UNKNOWN-10', '电源电压监控芯片，上电复位输出', 'reset-ic', 'compute'],
		['U60', 'UNKNOWN-11', '8 位双向电平转换芯片，TXS 系列', 'logic', 'compute'],
		['U61', 'UNKNOWN-12', '16Mbit SPI NOR Flash 存储器', 'eeprom-flash', 'memory'],
		['U62', 'UNKNOWN-13', '肖特基二极管', 'diode-schottky-rect', 'discrete'],
		['U63', 'UNKNOWN-14', 'N 沟道 MOSFET 场效应管', 'mosfet', 'discrete'],
	];
	for (const [des, name, desc, ruleId, catId] of byDesc) {
		c = core.classifyComponent({ designator: des, name, props: { Description: desc } });
		assert.equal(c.ruleId, ruleId, `${des}（${desc}）应判为 ${ruleId}，实际 ${c.ruleId}`);
		assert.equal(c.catId, catId, `${des} 类别应为 ${catId}`);
	}
	// 描述里同时出现“内置 LDO”的芯片：强功能优先（MCU / 快充受电）
	assert.equal(core.classifyComponent({ designator: 'U70', name: 'MY-MCU', props: { Description: 'MCU 内置 LDO 和复位电路' } }).ruleId, 'mcu');
	// 非芯片位号不会被描述关键词劫持
	assert.equal(core.classifyComponent({ designator: 'R1', name: 'TEST', props: { Description: '这颗电阻用于电流检测' } }).ruleId, 'resistor');
	assert.equal(core.classifyComponent({ designator: 'C1', name: 'TEST', props: { Description: 'LDO 输出滤波电容' } }).ruleId, 'capacitor');
	assert.equal(core.classifyComponent({ designator: 'D1', name: 'SMBJ5.0CA', props: { Description: 'TVS 静电保护' } }).ruleId, 'tvs-zener');
	// 真实型号里出现 ESD/TVS 的 U 位号仍归保护，不会被电源 IC 规则误判
	assert.equal(core.classifyComponent({ designator: 'U95', name: 'USBLC6-2SC6' }).ruleId, 'tvs-zener');

	// 3) 新增/扩展的常见器件规则
	const expect2 = [
		[{ designator: 'U80', name: 'TL431' }, 'vref', 'power'],
		[{ designator: 'U81', name: 'PCF8563T' }, 'rtc', 'clock'],
		[{ designator: 'U82', name: 'PAM8403' }, 'audio-amp', 'compute'],
		[{ designator: 'U83', name: 'TS3USB221A' }, 'usb-mux', 'interface'],
		[{ designator: 'U84', name: 'MAX809' }, 'reset-ic', 'compute'],
		[{ designator: 'U85', name: 'TXS0108EPWR' }, 'logic', 'compute'],
		[{ designator: 'U86', name: 'MT3608' }, 'dcdc-buck', 'power'],
		[{ designator: 'U87', name: 'XL6009E1' }, 'dcdc-buck', 'power'],
		[{ designator: 'U88', name: 'ME6219A33M3G' }, 'ldo', 'power'],
		[{ designator: 'U89', name: 'CH342F' }, 'usb-uart', 'interface'],
		[{ designator: 'U90', name: 'GD25Q64' }, 'eeprom-flash', 'memory'],
		[{ designator: 'U91', name: 'INA240A2' }, 'power-monitor', 'compute'],
		[{ designator: 'U92', name: 'ACS712ELCTR-05B-T' }, 'power-monitor', 'compute'],
		[{ designator: 'U93', name: 'MAX31855' }, 'adc-sensor', 'compute'],
		[{ designator: 'U94', name: 'LTV-817S' }, 'optocoupler', 'discrete'],
	];
	for (const [comp, ruleId, catId] of expect2) {
		c = core.classifyComponent(comp);
		assert.equal(c.ruleId, ruleId, `${comp.name} 应为 ${ruleId}，实际 ${c.ruleId}`);
		assert.equal(c.catId, catId, `${comp.name} 类别应为 ${catId}`);
	}

	// 4) 真实板 117 元件回归里的易错件依然正确
	assert.equal(core.classifyComponent({ designator: 'USB7', name: 'KH-TYPE-C-16P', props: { 'LCSC Part Name': 'Type-C 母 卧贴', 'Connector Type': 'Type-C' } }).ruleId, 'connector');
	assert.equal(core.classifyComponent({ designator: 'C1', name: 'CGA0603X5R106K100JT' }).ruleId, 'capacitor');
	assert.equal(core.classifyComponent({ designator: 'R6', name: 'JER1206F1R020' }).ruleId, 'resistor');
});
test('T24 v1.1.9：立创元件库在线数据（lcscLib）参与识别与展示', () => {
	// 1) 未知型号芯片：靠立创元件库 description 兜底识别
	const cases = [
		[{ designator: 'U99', name: 'ABC-UNKNOWN', lcscLib: { name: 'ABC-UNKNOWN', description: 'FE2.1 是一个高度集成、高性能、低功耗且低成本的解决方案，适用于USB 2.0高速7端口集线器。' } }, 'usb-hub', 'interface'],
		[{ designator: 'U98', name: 'XYZ-1', lcscLib: { description: '类型:高侧开关;通道数:1;最大连续电流:2A' } }, 'load-switch', 'power'],
		[{ designator: 'U97', name: 'XYZ-2', lcscLib: { description: 'CH224Q/CH224A 为支持USB PD3.2 的USB PD 快充协议受电芯片，最高支持PD3.2 EPR 140W 功率' } }, 'usb-pd-sink', 'power'],
		[{ designator: 'U96', name: 'XYZ-3', lcscLib: { description: '应用功能:USB转SD;USB协议版本:USB 2.0;数据速率:480Mbps' } }, 'card-reader', 'interface'],
		[{ designator: 'U95', name: 'XYZ-4', lcscLib: { description: '3.3V 低压差线性稳压器，最大输出 500mA' } }, 'ldo', 'power'],
	];
	for (const [comp, ruleId, catId] of cases) {
		const c = core.classifyComponent(comp);
		assert.equal(c.ruleId, ruleId, `${comp.designator} 应判为 ${ruleId}，实际 ${c.ruleId}`);
		assert.equal(c.catId, catId, `${comp.designator} 类别应为 ${catId}`);
	}
	// 2) 非芯片位号不会被立创库描述劫持
	assert.equal(core.classifyComponent({ designator: 'R1', name: 'TEST', lcscLib: { description: '类型:高侧开关' } }).ruleId, 'resistor');
	assert.equal(core.classifyComponent({ designator: 'C1', name: 'TEST', lcscLib: { description: 'USB 2.0 高速7端口集线器' } }).ruleId, 'capacitor');
	// 3) 诊断结果带上立创库型号/描述/来源标记；没有 lcscLib 时保持原样
	const d = core.buildDiagnosis({
		id: 'x',
		designator: 'U2',
		name: 'FE2.1-CQFP48A',
		supplierId: 'C39693',
		props: { 'LCSC Part Name': 'FE2.1 USB 2.0 高速7端口集线器控制器', 'Description': '应用功能:-;USB协议版本:USB 2.0;' },
		lcscLib: { supplierId: 'C39693', name: 'FE2.1-CQFP48A', description: 'FE2.1 是一个高度集成、高性能、低功耗且低成本的解决方案，适用于USB 2.0高速7端口集线器。', manufacturer: 'TERMINUS(汤铭科技)', manufacturerId: 'FE2.1-CQFP48A' },
	});
	assert.equal(d.lcscLib, true);
	assert.equal(d.lcscLibName, 'FE2.1-CQFP48A');
	assert.ok(/USB 2.0高速7端口集线器/.test(d.lcscLibDescription));
	assert.ok(/C39693\.html$/.test(d.lcscUrl));
	assert.equal(d.partType, 'USB Hub 集线器控制器');
	const d2 = core.buildDiagnosis({ id: 'y', designator: 'R1', name: '10K', props: { Description: '10kΩ' } });
	assert.equal(d2.lcscLib, false);
	assert.equal(d2.lcscLibDescription, '');
	assert.equal(d2.lcscDescription, '10kΩ');
	// 4) 模板已接入 EDA 内置立创库接口与缓存/刷新入口
	const tpl = fs.readFileSync(new URL('../src/iframe-template.html', import.meta.url), 'utf8');
	for (const kw of ['lib_Device.getByLcscIds', 'pcb_anatomy_lcsc_lib_v1', '立创库直读', 'refreshLcsc', 'lcscLibDescription', 'enrichBoardFromLcscLib']) {
		assert.ok(tpl.includes(kw), `模板应包含 ${kw}`);
	}
});

test('T25 v1.2.0：识别依据 / 网络线索推理 / 数据手册链接 / 搜索与 AI 接入', () => {
	// 1) 识别依据 basis：内置规则 / 立创库描述兜底 / 位号前缀
	const mcu = core.buildDiagnosis({ designator: 'U1', name: 'STM32F103C8T6' });
	assert.ok(/内置规则/.test(mcu.basis), `已知型号应标明内置规则命中，实际：${mcu.basis}`);
	const libHit = core.buildDiagnosis({ designator: 'U98', name: 'XYZ-1', lcscLib: { description: '类型:高侧开关;通道数:1', datasheet: 'https://example.com/a.pdf' } });
	assert.ok(/立创元件库描述关键词兜底/.test(libHit.basis), `立创库兜底应写明来源，实际：${libHit.basis}`);
	const prefHit = core.buildDiagnosis({ designator: 'U97', name: 'XYZ-UNKNOWN-77', props: { Description: '其它' } });
	assert.ok(/位号前缀|兜底/.test(prefHit.basis), `未知型号应给出位号前缀或兜底依据，实际：${prefHit.basis}`);

	// 2) 网络线索推理 netHints
	const swd = core.buildDiagnosis({
		designator: 'U1',
		name: 'STM32F103C8T6',
		pins: [
			{ number: 1, net: 'SWDIO' },
			{ number: 2, net: 'SWCLK' },
			{ number: 3, net: 'NRST' },
			{ number: 4, net: 'XTAL_IN' },
			{ number: 5, net: 'VDD_3V3' },
			{ number: 6, net: 'GND' },
		],
	});
	const joined = swd.netHints.join(' | ');
	assert.ok(/SWD 调试接口/.test(joined), `应识别 SWD：${joined}`);
	assert.ok(/晶振/.test(joined) && /复位/.test(joined), `应识别晶振与复位：${joined}`);
	assert.ok(/供电网络：VDD_3V3/.test(joined) && /接地/.test(joined), `应列出供电与接地：${joined}`);
	const usb = core.buildDiagnosis({
		designator: 'U77',
		name: 'FOO',
		props: { Description: '未知器件' },
		pins: [{ number: 1, net: 'USB_DP' }, { number: 2, net: 'USB_DM' }, { number: 3, net: 'VBUS' }, { number: 4, net: 'CC1' }, { number: 5, net: 'GND' }],
	});
	const uj = usb.netHints.join(' | ');
	assert.ok(/USB 差分数据线/.test(uj) && /VBUS/.test(uj) && /CC1 \/ CC2/.test(uj), `应识别 USB/Type-C 线索：${uj}`);
	assert.ok(/推理：/.test(uj), `通用 IC 应附带网络推理结论：${uj}`);

	// 3) 数据手册链接 datasheetUrl：属性优先，立创库兜底，非法链接丢弃
	const ds1 = core.buildDiagnosis({ designator: 'U98', name: 'XYZ-1', props: { Datasheet: 'https://example.com/ds.pdf' }, lcscLib: { description: '类型:高侧开关', datasheet: 'https://example.com/a.pdf' } });
	assert.equal(ds1.datasheetUrl, 'https://example.com/ds.pdf');
	const ds2 = core.buildDiagnosis({ designator: 'U98', name: 'XYZ-1', lcscLib: { description: '类型:高侧开关', datasheet: 'https://example.com/a.pdf' } });
	assert.equal(ds2.datasheetUrl, 'https://example.com/a.pdf');
	const ds3 = core.buildDiagnosis({ designator: 'R1', name: '10K', props: { Datasheet: 'not-a-url' } });
	assert.equal(ds3.datasheetUrl, '');

	// 4) 复制摘要 / 报告带上识别依据、网络线索、数据手册链接
	const sum = core.formatSummary(swd);
	assert.ok(sum.includes('识别依据：') && sum.includes('网络线索：'), '摘要应包含识别依据与网络线索');
	const md = core.buildReport([{ id: 'u1', designator: 'U1', name: 'STM32F103C8T6', pins: [{ number: 1, net: 'SWDIO' }, { number: 5, net: 'VDD_3V3' }], props: { Datasheet: 'https://example.com/ds.pdf' } }], { boardName: 'T', mode: 'full' });
	assert.ok(md.includes('识别依据：') && md.includes('数据手册：https://example.com/ds.pdf'), '全量报告应包含识别依据与数据手册链接');

	// 5) 模板已接入：精准搜索 / 数据手册卡 / AI 配置与讲解
	const tpl = fs.readFileSync(new URL('../src/iframe-template.html', import.meta.url), 'utf8');
	for (const kw of ['tokenScore', 'search-count', 'basis-line', 'net-hints', 'dsNoteBox', 'datasheetUrl', 'pcb_anatomy_ai_cfg_v1', 'buildAiPrompt', 'callAi', 'aiExplainFor', 'probeAi', 'bindAiModal', 'aiExplain', 'copyAiPrompt']) {
		assert.ok(tpl.includes(kw), `模板应包含 ${kw}`);
	}
});

test('T26 v1.3.0：AI 服务商预设（别人只需选服务商 + 粘贴 API Key 即可实时讲解）', () => {
	const tpl = fs.readFileSync(new URL('../src/iframe-template.html', import.meta.url), 'utf8');
	// 1) 内置 8 个服务商预设与各自接口地址
	const must = [
		['id: \'ollama\'', 'Ollama 本机'],
		['id: \'deepseek\'', 'https://api.deepseek.com/v1'],
		['id: \'dashscope\'', 'https://dashscope.aliyuncs.com/compatible-mode/v1'],
		['id: \'moonshot\'', 'https://api.moonshot.cn/v1'],
		['id: \'zhipu\'', 'https://open.bigmodel.cn/api/paas/v4'],
		['id: \'siliconflow\'', 'https://api.siliconflow.cn/v1'],
		['id: \'openai\'', 'https://api.openai.com/v1'],
		['id: \'custom\'', '自定义 OpenAI 兼容'],
	];
	for (const [a, b] of must) {
		assert.ok(tpl.includes(a), `AI_PROVIDERS 应包含 ${a}`);
		assert.ok(tpl.includes(b), `应包含服务商配置 ${b}`);
	}
	// 2) 弹窗与交互入口：服务商下拉、Key 获取提示、模型 datalist、检测/保存
	for (const kw of ['id="aiProvider"', 'id="aiKeyLabel"', 'id="aiModelList"', 'applyAiProviderToModal', 'refreshAiModelList', '检测连接 / 列出模型', 'API Key 只存在本机']) {
		assert.ok(tpl.includes(kw), `模板应包含 ${kw}`);
	}
	// 3) 兼容层：v1 旧配置自动推断服务商、按服务商存 Key、友好错误提示、最小请求探测、复制回答
	for (const kw of ['inferProviderId', 'cfg.keys', 'friendlyHttpError', 'API Key 无效、填错或已过期', 'chatCompletionsUrl', 'modelsUrl', 'max_tokens: 1', 'aiCopyAns', '复制回答', '实时讲解', '还没有填写 ']) {
		assert.ok(tpl.includes(kw), `模板应包含 ${kw}`);
	}
	// 4) 文档与版本
	const ext = JSON.parse(fs.readFileSync(new URL('../extension.json', import.meta.url), 'utf8'));
	assert.ok(/^1\.\d+\.\d+$/.test(ext.version) && Number(ext.version.split('.')[1]) >= 3, '版本应不小于 1.3');
	assert.ok(/API Key/.test(ext.description), '扩展描述应说明填 API Key 即可用 AI');
});

test('T27 v1.4.0：国内外主流大模型服务商全覆盖（国内 13 + 国外 8 + 本地/自定义 2）', () => {
	const tpl = fs.readFileSync(new URL('../src/iframe-template.html', import.meta.url), 'utf8');
	// 国内主流
	for (const [id, base] of [
		['deepseek', 'https://api.deepseek.com/v1'],
		['dashscope', 'https://dashscope.aliyuncs.com/compatible-mode/v1'],
		['doubao', 'https://ark.cn-beijing.volces.com/api/v3'],
		['hunyuan', 'https://api.hunyuan.cloud.tencent.com/v1'],
		['qianfan', 'https://qianfan.baidubce.com/v2'],
		['moonshot', 'https://api.moonshot.cn/v1'],
		['zhipu', 'https://open.bigmodel.cn/api/paas/v4'],
		['minimax', 'https://api.minimaxi.com/v1'],
		['spark', 'https://spark-api-open.xf-yun.com/v1'],
		['stepfun', 'https://api.stepfun.com/v1'],
		['yi', 'https://api.lingyiwanwu.com/v1'],
		['baichuan', 'https://api.baichuan-ai.com/v1'],
		['siliconflow', 'https://api.siliconflow.cn/v1'],
	]) {
		assert.ok(tpl.includes(`id: '${id}',`), `缺少国内服务商 ${id}`);
		assert.ok(tpl.includes(base), `${id} 的 Base URL 不对`);
	}
	// 国外主流
	for (const [id, base] of [
		['openai', 'https://api.openai.com/v1'],
		['anthropic', 'https://api.anthropic.com/v1'],
		['gemini', 'https://generativelanguage.googleapis.com/v1beta/openai'],
		['xai', 'https://api.x.ai/v1'],
		['mistral', 'https://api.mistral.ai/v1'],
		['groq', 'https://api.groq.com/openai/v1'],
		['openrouter', 'https://openrouter.ai/api/v1'],
		['together', 'https://api.together.xyz/v1'],
	]) {
		assert.ok(tpl.includes(`id: '${id}',`), `缺少国外服务商 ${id}`);
		assert.ok(tpl.includes(base), `${id} 的 Base URL 不对`);
	}
	assert.ok(tpl.includes('id: \'ollama\',') && tpl.includes('id: \'custom\','), '应保留 Ollama 与自定义接口');
	// 分组下拉与 URL 兼容（Gemini /openai 结尾、Claude /v1 等）
	for (const kw of ['populateAiProviderSelect', '国内主流大模型', '国外主流大模型', '本地 / 自定义', 'optgroup', '/\\/openai$/', 'chatCompletionsUrl', 'modelsUrl', 'if (b.indexOf(\'volces.com\') >= 0', 'if (b.indexOf(\'anthropic\') >= 0', 'if (b.indexOf(\'openrouter\') >= 0']) {
		assert.ok(tpl.includes(kw), `模板应包含 ${kw}`);
	}
	// 版本
	const ext = JSON.parse(fs.readFileSync(new URL('../extension.json', import.meta.url), 'utf8'));
	assert.equal(ext.version, '1.17.1');
});

test('T28 v1.5.0：选中元件后按实际走线连接（顶层红 / 底层蓝）并只显示相连引脚', () => {
	const tpl = fs.readFileSync(path.join(root, 'src/iframe-template.html'), 'utf-8');
	// 图层：1=顶层(红)，2=底层(蓝)
	assert.equal(core.layerKindOf(1), 'top');
	assert.equal(core.layerKindOf(2), 'bottom');
	assert.equal(core.layerKindOf('TOP'), 'top');
	assert.equal(core.layerKindOf('BOTTOM'), 'bottom');
	assert.equal(core.layerKindOf(101), 'inner');
	// 走线清洗：无效坐标被丢弃，net/lk 归一化
	const nr = core.normalizeRouting({ tracks: [
		{ kind: 'line', net: 'N1', layer: 1, x1: 0, y1: 0, x2: 10, y2: 0, w: 10 },
		{ kind: 'arc', net: 'N1', layer: 2, x1: 10, y1: 0, x2: 20, y2: 0, angle: 90 },
		{ kind: 'line', net: 'BAD', layer: 1, x1: 'x', y1: 0, x2: 1, y2: 1 },
	] });
	assert.equal(nr.tracks.length, 2);
	assert.equal(nr.tracks[0].lk, 'top');
	assert.equal(nr.tracks[1].lk, 'bottom');
	assert.equal(nr.tracks[1].kind, 'arc');
	// 离线 fixture 自带演示走线，选中 U1 后应算出相连元件与顶/底层走线
	assert.ok(fixture.routing && fixture.routing.tracks.length > 0, 'fixture 应包含演示走线');
	const u1 = fixture.components.find(x => x.designator === 'U1');
	const conn = core.routeConnections(fixture.components, fixture.routing, u1.id);
	assert.ok(conn.nets.length > 0, 'U1 应解析出网络');
	assert.ok(conn.connected.length > 0, 'U1 应有同网络相连元件');
	for (const cc of conn.connected) {
		assert.notEqual(cc.id, u1.id, '相连元件不应包含自身');
		assert.ok(cc.pins.length > 0, '相连元件应至少列出一个相连引脚');
		for (const pin of cc.pins) assert.ok(conn.netSet[pin.net], '只应列出与选中元件同网络的引脚');
	}
	assert.ok(conn.trackCount > 0, '应统计到相关走线');
	assert.ok(conn.topCount > 0 && conn.bottomCount > 0, '演示走线应同时包含顶层与底层');
	// 模板必须实现：读走线、顶层红/底层蓝绘制、只画相连引脚
	for (const kw of ['pcb_PrimitiveLine', 'pcb_PrimitiveArc', 'pcb_PrimitiveVia', 'collectRouting', 'drawRoutes', '#ff4d5a', '#3d9bff', '只画真正相连的脚', 'data-jump', '走线连接 · 顶层红 / 底层蓝']) {
		assert.ok(tpl.includes(kw), `模板应包含 ${kw}`);
	}
});

test('T29 v1.6.0：丝印针脚名/网络名压在走线之上，走线可单独点选并高亮', () => {
	const tpl = fs.readFileSync(path.join(root, 'src/iframe-template.html'), 'utf-8');
	// 走线悬停 / 点选 / 高亮 / 浮层
	for (const kw of ['function hitTestRoute', 'function selectRoute', 'function clearTrackSel', 'function drawSelectedNet', 'function syncRouteTip', 'function trackTooltipText', 'function trackLengthMil', '已选中整条走线', '点空白取消', '点线路高亮整条线', 'canvas.style.cursor = (th || hid) ? \'pointer\' : \'grab\'']) {
		assert.ok(tpl.includes(kw), `模板应包含 ${kw}`);
	}
	// 丝印针脚名延后到最后绘制：先收集、最后 flush；且 draw() 里 flushPinLabels 在 drawRoutes 之后
	assert.ok(tpl.includes('function pushPinLabel') && tpl.includes('function flushPinLabels'), '应把针脚标签延后绘制');
	assert.ok(tpl.includes('state._priorityLabels') && tpl.includes('state._deferredLabels'), '标签应分优先/普通两批避让');
	const drawStart = tpl.indexOf('function draw() {');
	const drawEnd = tpl.indexOf('function pushPinLabel(', drawStart);
	const drawBody = tpl.slice(drawStart, drawEnd);
	const iRoutes = drawBody.indexOf('drawRoutes(conn, s)');
	const iFlush = drawBody.indexOf('flushPinLabels()');
	assert.ok(iRoutes > 0 && iFlush > 0, 'draw() 应调用 drawRoutes 与 flushPinLabels');
	assert.ok(iFlush > iRoutes, 'flushPinLabels 必须在 drawRoutes 之后执行，保证针脚名压在走线之上');
	// 图例与走线浮层占用标签避让区
	assert.ok(tpl.includes('state._labelRects.push({ x: 12, y: lgy') && tpl.includes('function syncRouteTip'), '图例应预留标签避让区，走线信息框用 DOM 浮框');
	// 点击走线优先于点元件（命中走线直接 selectRoute 并返回）
	const clickIdx = tpl.indexOf('canvas.addEventListener(\'click\'');
	const clickBody = tpl.slice(clickIdx, clickIdx + 900);
	assert.ok(clickBody.includes('hitTestRoute') && clickBody.includes('if (thit) { selectRoute(thit.tr); return; }'), '点击走线应优先单选走线');
	// 版本
	const ext = JSON.parse(fs.readFileSync(new URL('../extension.json', import.meta.url), 'utf8'));
	assert.equal(ext.version, '1.17.1');
});

test('T30 v1.7.0：点击走线高亮整条网络，按对应层色更亮更艳（不变白），其余走线变淡', () => {
	const tpl = fs.readFileSync(path.join(root, 'src/iframe-template.html'), 'utf-8');
	// 高亮色：对应层的更亮更艳同色系，不使用暖白
	for (const kw of ['function trackHotColorOf', 'lk === \'top\' ? \'#ff2e55\'', 'lk === \'bottom\' ? \'#22b8ff\'', 'lk === \'sch\' ? \'#00ffb0\' : \'#c06bff\'']) {
		assert.ok(tpl.includes(kw), `模板应包含高亮色定义 ${kw}`);
	}
	assert.ok(!tpl.includes('#fff6c2'), '高亮不应再画暖白芯');
	// 整条网络：取同一网络全部线段，跳过普通过程后统一高亮，其余走线降透明
	for (const kw of ['function netHighlightInfo', 'function drawSelectedNet', 'var selNet = (state.selTrack && conn.netSet[state.selTrack.net]) ? state.selTrack.net : null', 'var selTrs = selNet ? (idx.byNet[selNet] || []) : []', '(selNet && tr.net === selNet)', 'ctx.globalAlpha = selNet ? (isHover ? 0.9 : 0.22) : (isHover ? 1 : (isSch ? 0.95 : (0.55 + lopR * 0.4)))', 'drawSelectedNet(selTrs, s)', '整条线 ', '已选中整条走线', '总长 ', '点线路高亮整条线']) {
		assert.ok(tpl.includes(kw), `模板应包含 ${kw}`);
	}
	// drawSelectedNet 内：外发光 + 同色主线，不得出现白色/暖白填充
	const fnStart = tpl.indexOf('function drawSelectedNet(');
	const fnEnd = tpl.indexOf('function drawRoutes(', fnStart);
	const fnBody = tpl.slice(fnStart, fnEnd);
	assert.ok(fnBody.includes('shadowColor = col') && fnBody.includes('strokeStyle = col2'), '高亮光晕与主线都使用同色');
	assert.ok(!/fff|white|#f[0-9a-f]f[0-9a-f]f/i.test(fnBody.replace(/fff6/gi, '')), '高亮主体不应使用白色');
	assert.ok(fnBody.includes('lw + 4.2') && fnBody.includes('lw2 + 1.4'), '整条线应加粗并带窄幅同色提亮边');
	// 版本
	const ext = JSON.parse(fs.readFileSync(new URL('../extension.json', import.meta.url), 'utf8'));
	assert.equal(ext.version, '1.17.1');
});

test('T31 v1.8.0：走线信息框覆盖整个窗口可任意拖动，不局限在 PCB 画布内', () => {
	const tpl = fs.readFileSync(path.join(root, 'src/iframe-template.html'), 'utf-8');
	// 旧画布内浮层已移除，改为挂在 body 上的 fixed DOM 浮框
	assert.ok(!tpl.includes('_tooltipBox') && !tpl.includes('function drawTrackTooltip'), '画布内走线浮层应移除');
	assert.ok(tpl.includes('<div class="route-tip" id="routeTip"'), '应有 body 级浮框元素');
	const cssStart = tpl.indexOf('.route-tip {');
	const cssEnd = tpl.indexOf('}', cssStart);
	const css = tpl.slice(cssStart, cssEnd);
	for (const kw of ['position: fixed', 'z-index:', 'cursor: move']) assert.ok(css.includes(kw), `浮框样式应包含 ${kw}`);
	assert.ok(tpl.includes('.route-tip.dragging') && tpl.includes('cursor: grabbing'), '拖动时应有抓取光标样式');
	// 全窗口定位 + 可拖动
	for (const kw of ['function tipClamp', 'window.innerWidth', 'window.innerHeight', 'function syncRouteTip', 'function hideRouteTip', 'function initRouteTipDrag', 'setPointerCapture', 'releasePointerCapture', 'pointerdown', 'pointermove', 'pointerup', 'tipPos = { x: p.x, y: p.y, user: true }', 'state.tipPos = null', 'hideRouteTip();', 'info框可拖到任意位置'.replace('info', '信息')]) {
		assert.ok(tpl.includes(kw), `模板应包含 ${kw}`);
	}
	// 初始位置按整个窗口坐标换算（canvas rect + 走线锚点），不再用 canvas._w/_h 夹取
	const syncStart = tpl.indexOf('function syncRouteTip()');
	const syncEnd = tpl.indexOf('function hideRouteTip()', syncStart);
	const syncBody = tpl.slice(syncStart, syncEnd);
	assert.ok(syncBody.includes('localToClient(anc.x, anc.y)') && syncBody.includes('ap.x + 12'), '初始位置应换算为窗口坐标（立体视角下也跟随真实锚点）');
	assert.ok(!syncBody.includes('canvas._w') && !syncBody.includes('canvas._h'), '初始位置不应被限制在画布尺寸内');
	// draw() 末尾调用 syncRouteTip
	const drawStart = tpl.indexOf('function draw() {');
	const drawEnd = tpl.indexOf('function pushPinLabel(', drawStart);
	assert.ok(tpl.slice(drawStart, drawEnd).includes('syncRouteTip();'), 'draw() 应同步 DOM 浮框');
	// 版本
	const ext = JSON.parse(fs.readFileSync(new URL('../extension.json', import.meta.url), 'utf8'));
	assert.equal(ext.version, '1.17.1');
});

test('T32 v1.9.0：原理图页可用——读取网表/导线，把同网络相连的元件用直线连接', () => {
	const tpl = fs.readFileSync(path.join(root, 'src/iframe-template.html'), 'utf-8');
	const ext = JSON.parse(fs.readFileSync(new URL('../extension.json', import.meta.url), 'utf8'));
	assert.equal(ext.version, '1.17.1');
	// 原理图菜单入口 + 分类
	assert.ok(Array.isArray(ext.headerMenus.schematic) && ext.headerMenus.schematic.length > 0, 'extension.json 应声明 sch 顶部菜单');
	const schMenu = ext.headerMenus.schematic[0].menuItems.map(x => x.registerFn);
	assert.ok(schMenu.includes('openAnatomy') && schMenu.includes('inspectSelected') && schMenu.includes('about'), 'sch 菜单应包含打开/解剖选中/关于');
	assert.ok((ext.categories || []).includes('Schematic'), '分类应包含 Schematic');
	// 图层类型：原理图直线（sch）
	assert.equal(core.layerKindOf('sch'), 'sch');
	assert.equal(core.layerKindOf('LINK'), 'sch');
	assert.equal(core.layerKindOf(1), 'top');
	// Protel2 网表解析（SCH_Netlist / getNetlistFile 导出格式）
	const text = '(\nGND \nR2-2 0603-2 Input\nC1-2 CC-2 Passive\n)\n(\nVCC \nR2-1 0603-1 Input\nU1-8 LQFP-8 Power\nU1-9 LQFP-9 Power\n)\n(\nSIG_A\nU1-1 LQFP-1 Bidirectional\nR1-1 0603-1 Passive\n)\n(\nNet-(U1-Pad9)\nU1-4 LQFP-4 Passive\n)\n';
	const parsed = core.parseProtelNetlist(text);
	assert.deepEqual(parsed.nets.sort(), ['GND', 'Net-(U1-Pad9)', 'SIG_A', 'VCC'].sort());
	assert.equal(parsed.pinNet['U1|4'], 'Net-(U1-Pad9)', '网络名里带括号也不应截断');
	assert.equal(parsed.pinNet['R2|2'], 'GND');
	assert.equal(parsed.pinNet['U1|8'], 'VCC');
	assert.equal(core.netlistPinNet(parsed, 'r2', '02'), 'GND', '位号大小写/引脚前导 0 应能匹配');
	assert.equal(core.netlistPinNet(parsed, 'U1', '1'), 'SIG_A');
	assert.equal(core.netlistPinNet(parsed, 'U9', '1'), '');
	// 按网络在元件之间画直线：每个网络每颗元件取一个代表引脚，生成最小生成树
	const comps = [
		{ id: 'u1', designator: 'U1', pins: [{ number: '8', net: 'VCC', x: 100, y: 100 }, { number: '9', net: 'VCC', x: 100, y: 120 }, { number: '1', net: 'SIG_A', x: 100, y: 140 }] },
		{ id: 'r2', designator: 'R2', pins: [{ number: '2', net: 'GND', x: 300, y: 100 }, { number: '1', net: 'VCC', x: 300, y: 140 }] },
		{ id: 'c1', designator: 'C1', pins: [{ number: '2', net: 'GND', x: 300, y: 220 }] },
		{ id: 'r1', designator: 'R1', pins: [{ number: '1', net: 'SIG_A', x: 50, y: 260 }] },
	];
	const routing = core.buildSchematicRouting(comps);
	assert.equal(routing.tracks.length, 3, 'VCC / GND / SIG_A 各 1 段直线');
	for (const tr of routing.tracks) {
		assert.equal(tr.kind, 'line');
		assert.equal(tr.layer, 'sch');
		const nr = core.normalizeRouting({ tracks: [tr] }).tracks[0];
		assert.equal(nr.lk, 'sch', '原理图直线层类型应为 sch');
	}
	const conn = core.routeConnections(comps, routing, 'r2');
	assert.equal(conn.connected.length, 2, 'R2 应连到 C1 和 U1');
	assert.equal(conn.trackCount, 2);
	assert.equal(conn.schCount, 2);
	assert.equal(conn.topCount, 0);
	assert.equal(conn.bottomCount, 0);
	// 三个元件同一网络 → 最小生成树 2 段直线（元件↔元件）
	const three = [
		{ id: 'a', designator: 'A', pins: [{ number: '1', net: 'N', x: 0, y: 0 }] },
		{ id: 'b', designator: 'B', pins: [{ number: '1', net: 'N', x: 100, y: 0 }] },
		{ id: 'c', designator: 'C', pins: [{ number: '1', net: 'N', x: 200, y: 0 }] },
	];
	assert.equal(core.buildSchematicRouting(three).tracks.length, 2);
	assert.equal(core.buildSchematicRouting([three[0]]).tracks.length, 0, '单颗元件不画线');
	// 网表拿不到时用导线几何兜底推断（T 接/端点相接，兼容平铺与嵌套坐标）
	const wcomps = [
		{ id: 'wa', pins: [{ number: '1', net: '', x: 0, y: 0 }] },
		{ id: 'wb', pins: [{ number: '1', net: '', x: 200, y: 0 }] },
	];
	const hit = core.inferNetsFromWires(wcomps, [{ line: [0, 0, 100, 0], net: '' }, { line: [[100, 0, 200, 0]], net: '' }]);
	assert.equal(hit, 2);
	assert.ok(wcomps[0].pins[0].net && wcomps[0].pins[0].net === wcomps[1].pins[0].net, '两段相接导线上的引脚应归同一网络');
	// 模板接入：原理图 API、网表/导线读取、直线路由、交互定位、配色与图例
	for (const kw of ['sch_PrimitiveComponent', 'collectSchematicFromEda', 'fetchSchematicNetlist', 'Protected'.replace('Protected', 'Protel2'), 'loadSchematicData', 'buildSchematicRouting', 'parseProtelNetlist', 'inferNetsFromWires', 'collectSchematicWires', 'isSchematicDoc', 'sch_SelectControl', 'doCrossProbeSelect', '原理图 · 直线连接', '原理图直线连接', '在原理图中定位', '原理图连线（红）'.replace('（红）', `${'（按网络直连元件）'.slice(0, 0)}（按网络直连元件）`), '#2ee6a6', '#00ffb0', '原理图连线', 'layer: \'sch\'', 'var ids;']) {
		assert.ok(tpl.includes(kw), `模板应包含原理图支持：${kw}`);
	}
	// 现有 PCB 走线逻辑仍保留
	assert.ok(tpl.includes('lk === \'top\' ? \'顶层\'') && tpl.includes('#ff4d5a') && tpl.includes('#3d9bff'));
});

test('T33 v1.10.0：独立窗口（脱离 EDA 窗口弹出）、菜单入口修正（schematic/快捷键）与借用 EDA 接口实时联动', () => {
	const cfg = JSON.parse(fs.readFileSync(path.join(root, 'extension.json'), 'utf-8'));
	assert.equal(cfg.version, '1.17.1');
	// 1) 菜单：每个页面环境都声明「解剖台」，且修复原理图环境键名（schematic，不再使用已弃用的 sch）
	const envs = ['home', 'blank', 'schematic', 'symbol', 'pcb', 'footprint', 'pcbView', 'panel', 'panelView'];
	for (const env of envs) {
		assert.ok(Array.isArray(cfg.headerMenus[env]) && cfg.headerMenus[env].length, `extension.json 应声明 ${env} 顶部菜单`);
		const fns = cfg.headerMenus[env][0].menuItems.map(m => m.registerFn);
		assert.ok(fns.includes('openAnatomy') && fns.includes('openAnatomyDetached') && fns.includes('about'), `${env} 菜单应含 打开/独立打开/关于`);
	}
	assert.ok(!('sch' in cfg.headerMenus), '不再使用已弃用的 sch 键，统一用 schematic');
	assert.ok(cfg.headerMenus.schematic[0].menuItems.some(m => m.registerFn === 'inspectSelected'), 'schematic 菜单应含「解剖当前选中的元件」');
	// 2) 入口代码：独立窗口菜单、重新显示隐藏面板、全局快捷键 Alt+Shift+A
	const idxTs = fs.readFileSync(path.join(root, 'src/index.ts'), 'utf8');
	for (const kw of ['openAnatomyDetached', 'showIFrame', 'registerShortcutKey', '[\'ALT\', \'SHIFT\', \'A\']', 'pcb_anatomy_popout', '独立窗口'])
		assert.ok(idxTs.includes(kw), `src/index.ts 应包含：${kw}`);
	// 3) 模板：弹出按钮、独立窗口识别、借用 eda 接口、隐藏内嵌面板（不销毁）、快照兜底
	const tpl = fs.readFileSync(path.join(root, 'src/iframe-template.html'), 'utf-8');
	for (const kw of ['btnPopout', '__ANATOMY_POPOUT__', 'popOutDetached', 'loadPopoutSnapshot', 'pcb_anatomy_popout_snapshot', '#pcb-anatomy-popout=1', 'window.open(url, target, feat)', 'hideIFrame(\'pcb-anatomy-panel\')', 'w.eda = window.eda', '__ANATOMY_INJECT_EDA__', 'window.opener.eda', 'window.name === \'pcb_anatomy_popout\''.replace('pcb_anatomy_popout', 'pcb_anatomy_popout'), '独立窗口 · 与 EDA 实时联动', '独立窗口 · 快照（未连接 EDA）', 'Alt+Shift+A', '高级(A) → 扩展 → 解剖台'])
		assert.ok(tpl.includes(kw), `模板应包含独立窗口支持：${kw}`);
	// 4) 独立窗口仍复用同一套 EDA 接口（定位/高亮/读取代码不变）
	assert.ok(tpl.includes('eda.pcb_SelectControl.doSelectPrimitives') && tpl.includes('eda.dmt_EditorControl.zoomTo'));
});

test('T34 v1.10.0：立创编号 C279569 不再把 STM32F103C8T6TR 误判成线性稳压器（79xx 误命中修复）', () => {
	const base = { name: 'STM32F103C8T6TR', value: 'STM32F103C8T6TR', manufacturer: 'STMicroelectronics', manufacturerId: 'STM32F103C8T6TR', supplierId: 'C279569', props: { 'LCSC Part': 'C279569', 'LCSC Part Name': '主流增强型ARM Cortex-M3 MCU，具有128 KB Flash、72 MHz CPU、电机控制、USB和CAN' } };
	const mcu = core.classifyComponent(Object.assign({ designator: 'U1' }, base));
	assert.equal(mcu.ruleId, 'mcu', 'STM32F103C8T6TR（立创编号 C279569）应识别为主控 MCU');
	assert.equal(mcu.catId, 'compute');
	// 真正线性稳压器型号仍命中 LDO（含 78xx / 79xx / HT75xx / HT73xx / AMS1117）
	for (const nm of ['AMS1117-3.3', '78L05', '79L05', 'HT7550-1', 'HT7333-A']) {
		const r = core.classifyComponent({ designator: 'U2', name: nm, value: nm, supplierId: 'C1234', props: {} });
		assert.equal(r.ruleId, 'ldo', `${nm} 应仍识别为线性稳压器`);
	}
	// 型号/属性真的写了线性稳压器（Type 字段）仍识别为 LDO
	const typed = core.classifyComponent({ designator: 'U3', name: 'XYZ123', value: 'XYZ123', props: { Type: '线性稳压器（LDO）' } });
	assert.equal(typed.ruleId, 'ldo');
	// 源码：匹配串与 props 字段设计（不再把 supplierId / LCSC Part 当规则文本）
	const src = fs.readFileSync(path.join(root, 'src/anatomy-core.js'), 'utf-8');
	assert.ok(!src.includes('c.manufacturerId, c.supplierId, propsText'), 'haystackOf 不应包含 supplierId');
	assert.ok(!/BRIEF_PROP_KEYS = \/\^\(LCSC Part Name\|LCSC Part\|/.test(src), 'BRIEF_PROP_KEYS 不应包含 LCSC Part 编号');
});

test('T35 v1.11.0：板图工业级 PCB 视觉重做（哑光阻焊/金属焊盘/按封装绘制）+ 顶部菜单直显 + 独立窗口残留标记防误弹', () => {
	const tpl = fs.readFileSync(path.join(root, 'src/iframe-template.html'), 'utf-8');
	const ext = JSON.parse(fs.readFileSync(path.join(root, 'extension.json'), 'utf-8'));
	const idxTs = fs.readFileSync(path.join(root, 'src/index.ts'), 'utf-8');
	// 1) 真实元件造型：按封装绘制的本体/金属焊盘/金属引线（板框配色在 T36 中按 v1.12 要求恢复为深蓝旧板框）
	for (const kw of ['function _pkgKind', 'function _padDot', 'function _drawCompBody', '#f2dcae', '#1a1f25'])
		assert.ok(tpl.includes(kw), `模板应包含专业 PCB 元件渲染要素：${kw}`);
	// 2) 顶部菜单直显字段 + 点击修复后反馈提示
	assert.equal(ext.isShowAtHeaderMenu, true, 'extension.json 应声明 isShowAtHeaderMenu 让菜单直接出现在顶部栏');
	assert.ok(idxTs.includes('showToastMessage') && idxTs.includes('正在打开 PCB 解剖台'), '点击菜单应有即时反馈提示');
	// 3) 独立窗口请求带时间戳，过期残留标记自动清除，避免普通打开被旧标记误弹
	assert.ok(idxTs.includes('Date.now()'), '独立窗口请求应写入时间戳');
	assert.ok(tpl.includes('popFresh') && tpl.includes('20000'), '模板应只响应 20 秒内的弹出请求并清理过期标记');
});

test('T36 v1.12.0：板框恢复旧深蓝底 + 淡蓝透明底层/淡红透明表层（透明度可调）+ 过孔等线白点 + 中间层各自颜色', () => {
	const tpl = fs.readFileSync(path.join(root, 'src/iframe-template.html'), 'utf-8');
	const ext = JSON.parse(fs.readFileSync(new URL('../extension.json', import.meta.url), 'utf8'));
	assert.equal(ext.version, '1.17.1');
	// 1) 板框恢复之前的深蓝底 + 青色描边 + 100mil 点阵；v1.11 的绿色阻焊板色已移除
	for (const kw of ['rgba(12, 46, 82, 0.55)', 'rgba(8, 30, 58, 0.38)', 'rgba(10, 40, 76, 0.5)', 'rgba(56, 242, 255, 0.85)', 'rgba(56, 242, 255, 0.12)'])
		assert.ok(tpl.includes(kw), `模板应恢复旧板框要素：${kw}`);
	assert.ok(!tpl.includes('#14382d') && !tpl.includes('#0d2a20'), 'v1.11 的深绿阻焊板色应已移除');
	// 2) 透明图层：底层淡蓝、表层淡红，透明度可调且持久化
	for (const kw of ['id="chkTopLayer"', 'id="chkBottomLayer"', 'id="layerOpacity"', 'id="layerOpacityVal"', 'function initLayerCtl', 'initLayerCtl();', 'function loadLayerPrefs', 'function saveLayerPrefs', 'LAYER_PREF_KEY', 'localStorage', 'layerOpacity:', 'showTopLayer', 'showBottomLayer', '透明图层：底层 = 淡蓝透明', 'rgba(58, 146, 255, ', 'rgba(255, 82, 82, ', 'function drawLayerCopper', 'function layerSideOf', 'opacity: state.layerOpacity'])
		assert.ok(tpl.includes(kw), `模板应包含透明图层能力：${kw}`);
	// 3) 过孔 = 线上等线宽白点；不再用金色圆环
	for (const kw of ['function drawViaWhiteDot', 'ctx.fillStyle = \'#ffffff\'', 'lineWidth * 0.5', 'drawViaWhiteDot(vp.x, vp.y, vLineW', 'drawViaWhiteDot(hp.x, hp.y, hLineW'])
		assert.ok(tpl.includes(kw), `模板应包含过孔白点绘制：${kw}`);
	assert.ok(!tpl.includes('ctx.strokeStyle = \'#ffd166\'; ctx.stroke()') && !tpl.includes('var hc = \'#ffd166\''), '过孔不应再画金色圆环');
	// 4) 顶层红 / 底层蓝 / 中间层每层自己的颜色
	for (const kw of ['var INNER_PALETTE', 'var INNER_HOT_PALETTE', 'function innerLayerIdx', 'function trackColorOf(trOrLk)', 'function trackHotColorOf(trOrLk)', '\'#c06bff\', \'#ffb340\', \'#3fe08a\'', 'trackColorOf(tr)', 'trackHotColorOf(tr)', 'trackHotColorOf(tr2)', 'trackHotColorOf(tr3)'])
		assert.ok(tpl.includes(kw), `模板应包含中间层分色能力：${kw}`);
	assert.ok(tpl.includes('lk === \'top\' ? \'#ff4d5a\'') && tpl.includes('lk === \'bottom\' ? \'#3d9bff\''), '顶层红 / 底层蓝保持不变');
	// drawRoutes 逐条走线取色（内层各层不同色）
	const rs = tpl.indexOf('function drawRoutes(conn, s) {');
	const re = tpl.indexOf('// 板图左上角图例', rs);
	const routeBody = tpl.slice(rs, re);
	assert.ok(routeBody.includes('isHover ? trackHotColorOf(tr) : trackColorOf(tr)'), '走线应按每条线所属层取色（悬停提亮）');
	// 5) 演示数据包含中间层（layer 3 / 4），用于展示各层颜色
	assert.ok(fixture.routing.tracks.some(t => t.layer === 3) && fixture.routing.tracks.some(t => t.layer === 4), '演示数据应含中间层走线');
});

test('T37 v1.13.0：走线写实化——去霓虹模糊/细线清晰暗边，原理图模式隐藏图层控制条', () => {
	const tpl = fs.readFileSync(path.join(root, 'src/iframe-template.html'), 'utf-8');
	const ext = JSON.parse(fs.readFileSync(new URL('../extension.json', import.meta.url), 'utf8'));
	assert.equal(ext.version, '1.17.1');
	// 线宽：原理图细而清晰，PCB 按 mil×缩放并收紧上下限
	for (const kw of ['function trackDrawWidth', 'if (tr && tr.lk === \'sch\') return clamp(1.5 + num(s, 0) * 1.1, 1.5, 2.2)', 'clamp(num(tr && tr.w, 8) * num(s, 0), 1.5, 5.2)'])
		assert.ok(tpl.includes(kw), `应包含写实线宽逻辑：${kw}`);
	// drawRoutes：无霓虹 shadowBlur，改为暗色细边 + 清晰实线
	const rs = tpl.indexOf('function drawRoutes(conn, s) {');
	const re = tpl.indexOf('// 板图左下', rs) > 0 ? tpl.indexOf('// 板图左下', rs) : tpl.indexOf('// 板图左上角图例', rs);
	const routeBody = tpl.slice(rs, re > rs ? re : rs + 6000);
	assert.ok(routeBody.includes('ctx.strokeStyle = \'rgba(2, 8, 14, 0.55)\';') && routeBody.includes('ctx.lineWidth = lw + (isSch ? 0.9 : 1.1);'), '应先画暗色细衬边再画清晰实线');
	assert.ok(routeBody.includes('ctx.shadowBlur = 0;'), '普通过线不应用霓虹模糊');
	assert.ok(!routeBody.includes('isHover ? 13 :'), '悬停不应再有大范围发光模糊');
	assert.ok(!routeBody.includes('ctx.shadowBlur = selNet ? 0 :'), '普通走线不应按 total 开 shadowBlur');
	// drawSelectedNet：去掉 20/12 大模糊，改窄幅提亮边 + 清晰主线
	const ss = tpl.indexOf('function drawSelectedNet(trs, s) {');
	const se = tpl.indexOf('var tipDrag', ss);
	const fnBody = tpl.slice(ss, se);
	assert.ok(fnBody.includes('ctx.shadowBlur = 6') && fnBody.includes('lw + 4.2') && fnBody.includes('lw2 + 1.4'), '高亮应改为窄提亮边 + 清晰主线');
	assert.ok(!fnBody.includes('shadowBlur = 20') && !fnBody.includes('shadowBlur = 12'), '高亮不再使用大范围模糊');
	// 元件选中/直连外圈：暗色衬边 + 清晰细框，无大光晕
	for (const kw of ['ctx.shadowBlur = 0;', 'ctx.strokeStyle = \'rgba(2, 10, 18, 0.8)\'; ctx.lineWidth = 3.4;', 'ctx.strokeStyle = \'rgba(255, 205, 110, 0.92)\'; ctx.lineWidth = 1.4;'])
		assert.ok(tpl.includes(kw), `元件外框应写实描边：${kw}`);
	assert.ok(!tpl.includes('ctx.shadowColor = col; ctx.shadowBlur = 18;'), '选中元件外圈不应再用大光晕');
	// 原理图模式切换时同步隐藏图层控制条（loadBoardData / 快照恢复 / 退回 PCB）
	const cnt = (tpl.match(/\n\s*syncLayerCtl\(\);/g) || []).length;
	assert.ok(cnt >= 4, '应在初始化 + 板数据/原理图/快照切换处同步图层控制条显隐');
	assert.ok(tpl.includes('state.schematicMode = !!res.schematic;\n\t\t\t\tsyncLayerCtl();'), '读取原理图后应隐藏图层控制条');
});

test('T38 v1.16.0：立体视角为画布内真 3D 渲染（真实元件封装外观 + 写实比例 + 板厚 + 分层铜箔 + 屏幕空间拾取）', () => {
	const tpl = fs.readFileSync(path.join(root, 'src/iframe-template.html'), 'utf-8');
	const ext = JSON.parse(fs.readFileSync(new URL('../extension.json', import.meta.url), 'utf8'));
	assert.equal(ext.version, '1.17.1');
	// 1) 不再用 CSS 平面变换假立体：移除旧 CSS transform 方案，改为画布内 3D 投影渲染
	assert.ok(!tpl.includes('isoTransformCss'), '旧的 CSS transform 平面倾斜方案应移除');
	assert.ok(!tpl.includes('canvas.style.transform = state.iso'), '画布不应再整体套 CSS 3D 变换');
	for (const kw of ['isoRx: 32', 'isoRy: -11', 'var ISO_PERSP = 1600', 'var ISO_ZEXAG = 1.9', 'var ISO_BOARD_T = 63', 'var ISO_HEIGHT =', 'var ISO_BODY_COLOR =', 'function isoActive()', 'function isoProj(wx, wy, zmil)', 'function isoUnproject(clientX, clientY, zmil)', 'function drawIso3D()', 'function isoShade(hex, f)', 'function isoConvexHull(pts)', 'function pointInPoly(px, py, poly)', 'function isoBoardOutline()', 'function isoPickAt(sx, sy)'])
		assert.ok(tpl.includes(kw), `应包含真 3D 渲染能力：${kw}`);
	// 2) 3D 几何：板厚侧壁、板面、立体元件盒体（侧面按深度排序 + 受光顶面）、分层走线、过孔、丝印
	for (const kw of ['function drawBoardFace(z, alpha)', 'function drawBoardSide()', 'function drawCompBox(c, isVisibleSide)', 'function drawCompsPass(side, visible)', 'function drawOneTrack(tr, z, pickable)', 'function drawTracksByKind(lk)', 'function drawInnerTracks(asc)', 'function drawVias(zSurf)', 'function drawSilk(side)', 'function drawPlaneText(text, wx, wy, z, px, fill)', 'isoPolyPath(qf.pts)', 'isoShade(baseCol, qf.shade)', 'var capCol = \'#c8ced6\';', 'isoConvexHull(mainPrism.qBase.concat(mainPrism.qOut))', 'drawCompsPass(\'bottom\', false)', 'drawCompsPass(\'top\', true)', 'drawInnerTracks(true)', 'drawInnerTracks(false)', 'drawVias(hs + 2.4)', 'drawVias(-hs - 2.4)', 'drawSilk(\'top\')', 'drawSilk(\'bottom\')'])
		assert.ok(tpl.includes(kw), `应包含 3D 几何绘制：${kw}`);
	// 3) draw() 在立体视角下走 3D 渲染分支
	assert.ok(tpl.includes('if (isoActive()) { if (state.official3d) drawOfficial3D(); else drawIso3D(); return; }'), 'draw() 应分发到 drawOfficial3D / drawIso3D');
	// 3b) 原理图页也支持立体视角：isoActive 不再排除 schematicMode，sch 连线在 3D 中画为青绿细线
	for (const kw of ['function isoActive() { return !!state.iso; }', 'if (tr.lk === \'sch\') return hs + 2.2;', 'var isSchMode = !!state.schematicMode;', 'drawTracksByKind(\'sch\');', '原理图 3D 立体视图'])
		assert.ok(tpl.includes(kw), `应包含原理图 3D 立体支持：${kw}`);
	// 4) 拖拽：立体视角下绕中心旋转（左右转 isoRy 不限角度，上下转 isoRx 限制 ±88°），重绘 3D 场景
	const dragStart = tpl.indexOf('canvas.addEventListener(\'pointerdown\'');
	const dragEnd = tpl.indexOf('canvas.addEventListener(\'click\'', dragStart);
	const dragBody = tpl.slice(dragStart, dragEnd);
	for (const kw of ['drag.rx = num(state.isoRx, 32)', 'drag.ry = num(state.isoRy, -11)', 'if (isoActive()) {', 'state.isoRy = drag.ry + dx * 0.42;', 'state.isoRx = clamp(drag.rx - dy * 0.42, -88, 88);', 'draw();', 'state.view.tx = drag.tx + dx; state.view.ty = drag.ty + dy;', 'transition: none'])
		assert.ok(dragBody.includes(kw) || tpl.includes(kw), `拖拽应实现 3D 轨道旋转：${kw}`);
	assert.ok(!dragBody.includes('canvas.style.transform'), '拖拽旋转应重绘画布而非 CSS transform');
	// 5) 旋转后精确交互：屏幕空间拾取 + 对应高度反投影读数 + 走线浮框投影锚点
	for (const kw of ['var sp = pointerScreen(e.clientX, e.clientY);', 'var pk = isoPickAt(sp.x, sp.y);', 'isoUnproject(e.clientX, e.clientY, zq)', 'var qi = isoProj(mw[0], mw[1], zt);', 'connNets[tr.net]'])
		assert.ok(tpl.includes(kw), `应包含 3D 拾取/反投影：${kw}`);
	assert.ok((tpl.match(/isoPickAt\(sp\.x, sp\.y\)/g) || []).length >= 2, '悬停与点击都应使用屏幕空间 3D 拾取');
	// 6) 按钮提示与双击复位
	for (const kw of ['真实 3D 板厚与元件立体封装', '按住画布拖动 = 绕中心 360° 旋转 / 俯仰翻转', 'if (isoActive()) { state.isoRx = 32; state.isoRy = -11; }'])
		assert.ok(tpl.includes(kw), `应包含 3D 立体视角提示与复位：${kw}`);
	// 7) v1.16.0 真实电子元器件外观：统一立体基元 + 按封装区分的写实模型 + 写实高度比例
	for (const kw of [
		'function isoPrism(',
		'function isoDisc(',
		'function isoPost(',
		'var capCol = \'#c8ced6\';',
		'// 贴片阻容感 / 二极管 / LED：低矮芯片 + 两端金属电极 + 顶面标记',
		'kind === \'led\'',
		'kind === \'diode\'',
		'kind === \'crystal\' || kind === \'usbc\' || kind === \'testpoint\'',
		'if (kind === \'header\')',
		'isoPost(hp0.x, hp0.y',
		'\'#d9b25c\'',
		'if (kind === \'terminal\')',
		'if (kind === \'switch\')',
		'if (kind === \'buzzer\')',
		'if (kind === \'barrel\')',
		'if (isSchMode) hMil = Math.max(9, Math.min(hMil, Math.min(ins.bw, ins.bh) * 0.55));',
		'var ISO_HEIGHT = { qfp: 50, sop: 60, sot23: 38, sot223: 55, res: 20, cap: 22',
		'var ISO_ZEXAG = 1.9;',
	]) assert.ok(tpl.includes(kw), `应包含真实元件外观与写实比例：${kw}`);
});

test('T39 v1.17.0：在嘉立创 3D 预览页时立体视角直接搬入官方 3D 渲染画面', () => {
	const tpl = fs.readFileSync(path.join(root, 'src/iframe-template.html'), 'utf-8');
	const ext = JSON.parse(fs.readFileSync(new URL('../extension.json', import.meta.url), 'utf8'));
	assert.equal(ext.version, '1.17.1');
	// 1) 使用 EDA 官方 API getCurrentRenderedAreaImage(tabId) 读取 3D 预览页渲染图像
	for (const kw of [
		'eda.dmt_EditorControl',
		'getCurrentRenderedAreaImage',
		'is3DPreviewDocType',
		'function captureOfficial3D',
		'function tryEnterOfficial3D',
		'function drawOfficial3D',
		'function pollOfficial3D',
		'function startOfficialPoll',
		'function stopOfficialPoll',
		'● 官方 3D 实景 · 嘉立创EDA 3D 渲染',
		'已直接搬入当前 3D 预览页画面',
		'if (isoActive()) { if (state.official3d) drawOfficial3D(); else drawIso3D(); return; }',
		'official3d: false',
		'officialZoom: 1',
		'officialPanX: 0',
		'officialPanY: 0',
	]) assert.ok(tpl.includes(kw), `应包含官方 3D 搬运能力：${kw}`);
	// 2) 3D 预览页类型判定（PCB_3D_PREVIEW=15 / PANEL_3D_PREVIEW=27）
	assert.ok(tpl.includes('t === 15 || t === 27') && tpl.includes('t === \'PCB_3D_PREVIEW\''), '应识别 3D 预览文档类型');
	// 3) 官方模式下：拖拽平移、滚轮缩放、双击刷新并复位、退出清理
	const dragStart = tpl.indexOf('canvas.addEventListener(\'pointerdown\'');
	const dragEnd = tpl.indexOf('canvas.addEventListener(\'click\'', dragStart);
	const dragBody = tpl.slice(dragStart, dragEnd);
	assert.ok(dragBody.includes('if (state.official3d)') && dragBody.includes('state.officialPanX = drag.panX + dx; state.officialPanY = drag.panY + dy;'), '官方 3D 画面应支持拖拽平移');
	assert.ok(tpl.includes('if (isoActive() && state.official3d) {') && tpl.includes('state.officialZoom = nz;'), '官方 3D 画面应支持滚轮缩放');
	assert.ok(tpl.includes('try { captureOfficial3D(); } catch (e) {}'), '双击应刷新官方 3D 画面');
	assert.ok(tpl.includes('URL.revokeObjectURL(state.officialBlobUrl)'), '退出/重进应释放旧画面 URL');
	// 4) 官方画面模式下隐藏图层控制条，并标注「官方 3D 实景」
	assert.ok(tpl.includes('(state.schematicMode || (state.iso && state.official3d)) ? \'none\' : \'\''), '官方 3D 模式应隐藏图层控制条');
	assert.ok(tpl.includes('ctx.drawImage(img, dx, dy, dw, dh)'), '应把官方 3D 渲染图像画到画布上');
	// 5) 非 3D 预览页仍回退到内置 3D
	assert.ok(tpl.includes('if (!ok) { state.official3d = false; return false; }') && tpl.includes('else drawIso3D()'), '非 3D 预览页应回退内置 3D');
});

test('T40 v1.17.1：适配嘉立创EDA v4 的 sys_IFrame 调用（修复 3D 预览页点解剖台没反应）', () => {
	const idx = fs.readFileSync(path.join(root, 'src/index.ts'), 'utf-8');
	const ext = JSON.parse(fs.readFileSync(new URL('../extension.json', import.meta.url), 'utf8'));
	assert.equal(ext.version, '1.17.1');
	assert.ok(String(ext.engines.eda).includes('3.2.0'), '应声明兼容 EDA 3.2+');
	// EDA v3 位置参数 + v4 对象参数双兼容
	for (const kw of [
		'async function showExistingPanel()',
		'api.showIFrame(IFRAME_ID)',
		'api.showIFrame({ id: IFRAME_ID })',
		'async function openNewPanel()',
		'api.openIFrame(IFRAME_PATH, PANEL_W, PANEL_H, IFRAME_ID, props)',
		'api.openIFrame({',
		'extensionUuid: extensionConfig.uuid',
		'htmlFileName: IFRAME_PATH',
		'if (!res.ok)',
		'打开 PCB 解剖台失败：',
	]) assert.ok(idx.includes(kw), `应包含 EDA v3/v4 IFrame 双兼容入口：${kw}`);
	// 不再忽略 openIFrame 失败（v4 下旧写法会静默返回 false 导致“没反应”）
	assert.ok(idx.includes('const res = await openNewPanel();') && idx.includes('async function openPanel()'), 'openPanel 应检查打开结果并给出错误提示');
});
