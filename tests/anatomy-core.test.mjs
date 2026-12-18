/**
 * 测试总入口：node --test tests/
 * 用例覆盖：
 *   T1 元件分类准确性（规则库）
 *   T2 元件作用 + 辅助判断内容质量
 *   T3 整板统计与引脚角色识别
 *   T4 复制摘要格式
 *   T5 构建产物完整性（iframe/index.html 与 demo/anatomy-preview.html）
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const fixture = JSON.parse(fs.readFileSync(path.join(root, 'tests/fixtures/sample-board.json'), 'utf-8'));

// 加载核心规则库（经典脚本，挂到 globalThis.AnatomyCore）
const coreCode = fs.readFileSync(path.join(root, 'src/anatomy-core.js'), 'utf-8');
new Function(coreCode)();
const core = globalThis.AnatomyCore;

function compByDes(des) {
	const c = fixture.components.find((x) => x.designator === des);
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
	assert.ok(ldo.checks.some((s) => /VIN/.test(s) && /VOUT/.test(s)), 'LDO 判断应包含输入/输出电压');
	assert.ok(ldo.checks.some((s) => /0Ω|短路/.test(s)), 'LDO 判断应包含短路排查');
	// AMS1117 引脚映射：2 脚 VOUT
	const pin2 = ldo.pins.find((p) => p.number === '2');
	assert.ok(pin2, '应包含 2 脚');
	assert.match(pin2.role, /VOUT/);
	// 排序：数字引脚在前，按编号递增
	assert.deepEqual(ldo.pins.map((p) => p.number), ['1', '2', '3', '4']);

	const can = core.buildDiagnosis(compByDes('U4'));
	assert.ok(can.checks.some((s) => /60Ω|120Ω/.test(s)), 'CAN 判断应包含终端电阻 60Ω/120Ω');
	assert.ok(can.checks.some((s) => /2\.5V/.test(s)), 'CAN 判断应包含隐性电平 2.5V');

	const mcu = core.buildDiagnosis(compByDes('U1'));
	assert.ok(mcu.checks.some((s) => /复位/.test(s)));
	assert.ok(mcu.checks.some((s) => /时钟|晶振/.test(s)));

	const tvs = core.buildDiagnosis(compByDes('D2'));
	assert.ok(tvs.checks.some((s) => /击穿|短路/.test(s)), 'TVS 判断应提到击穿短路');
	assert.ok(tvs.faults.length >= 1);

	const led = core.buildDiagnosis(compByDes('LED1'));
	assert.ok(led.checks.some((s) => /限流|极性/.test(s)));

	const r = core.buildDiagnosis(compByDes('R1'));
	assert.ok(r.checks.some((s) => /压降|阻值/.test(s)));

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
	const roleOf = (des, n) => u1.pins.find((p) => p.number === n).role;
	assert.match(roleOf('U1', '8'), /^电源/, 'VDD_3V3 应识别为电源');
	assert.match(roleOf('U1', '1'), /电源|电源（VBAT）/, 'VBAT 应识别为电源');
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
	assert.ok(cfg.headerMenus.pcb[0].menuItems.some((m) => m.registerFn === 'openAnatomy'));
	assert.ok(cfg.headerMenus.pcb[0].menuItems.some((m) => m.registerFn === 'inspectSelected'));
});