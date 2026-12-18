/**
 * 生成自包含的 iframe/index.html（内联规则库）与 demo/anatomy-preview.html（离线预览）。
 * 单一数据源：
 *   - src/anatomy-core.js      规则库 + 分类/诊断逻辑（无 import/export，可同时跑在浏览器与 Node 测试）
 *   - src/iframe-template.html 界面模板（含占位符）
 *   - tests/fixtures/sample-board.json 模拟板数据（同时供测试与离线预览）
 *   - extension.json           版本号唯一来源（注入 __ANATOMY_VERSION__，避免界面里硬编码版本）
 */
import fs from 'node:fs';
import path from 'node:path';
import process from 'node:process';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = p => fs.readFileSync(path.join(root, p), 'utf-8');

const template = read('src/iframe-template.html');
const core = read('src/anatomy-core.js');
const demo = JSON.parse(read('tests/fixtures/sample-board.json'));
const ext = JSON.parse(read('extension.json'));
const VERSION = String(ext.version || '').trim();

for (const marker of ['/*__ANATOMY_CORE__*/', '/*__DEMO_DATA__*/']) {
	if (!template.includes(marker)) {
		console.error(`模板缺少占位符: ${marker}`);
		process.exit(1);
	}
}
if (!template.includes('__ANATOMY_VERSION__')) {
	console.error('模板缺少占位符: __ANATOMY_VERSION__');
	process.exit(1);
}
if (!VERSION) {
	console.error('extension.json 缺少 version，无法注入版本号');
	process.exit(1);
}
if (core.includes('</script')) {
	console.error('anatomy-core.js 含 </script>，无法内联');
	process.exit(1);
}

const noDemo = '/* 嘉立创EDA扩展环境：没有离线演示数据，由 eda API 读取当前 PCB */';
function fill(html) {
	return html
		.replace('/*__ANATOMY_CORE__*/', () => core)
		.replace(/__ANATOMY_VERSION__/g, () => VERSION);
}

const extHtml = fill(template).replace('/*__DEMO_DATA__*/', () => noDemo);

const demoJson = JSON.stringify(demo);
const demoScript = `window.__ANATOMY_DEMO__ = ${demoJson.replace(/</g, '\\u003c')};`;
const demoHtml = fill(template).replace('/*__DEMO_DATA__*/', () => demoScript);

fs.mkdirSync(path.join(root, 'iframe'), { recursive: true });
fs.mkdirSync(path.join(root, 'demo'), { recursive: true });
fs.writeFileSync(path.join(root, 'iframe/index.html'), extHtml, 'utf-8');
fs.writeFileSync(path.join(root, 'demo/anatomy-preview.html'), demoHtml, 'utf-8');

const kb = (extHtml.length / 1024).toFixed(1);
console.log(`已生成 iframe/index.html（${kb} KB）与 demo/anatomy-preview.html（${(demoHtml.length / 1024).toFixed(1)} KB），版本 v${VERSION}`);
