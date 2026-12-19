/**
 * PCB 解剖台 · 元件作用助手 —— 扩展入口（宿主侧）
 *
 * 宿主侧只负责：注册顶部菜单入口、打开内联框架（iframe/index.html）、
 * 读取当前 PCB 选中元件并带位号聚焦到解剖台。
 * 界面、规则库与 EDA 数据读取逻辑都在 iframe 内（iframe 中可直接访问全局 eda API）。
 */
import extensionConfig from '../extension.json' with { type: 'json' };

const IFRAME_ID = 'pcb-anatomy-panel';
const IFRAME_PATH = '/iframe/index.html';
const FOCUS_KEY = 'pcb_anatomy_focus';
const POPOUT_KEY = 'pcb_anatomy_popout';

function toast(msg: string, type: 'info' | 'warn' | 'error' | 'success' = 'info'): void {
	try {
		const tm = eda.sys_ToastMessage as unknown as { showToastMessage?: (text: string, ty?: string) => void; showMessage?: (text: string) => void };
		if (tm && typeof tm.showToastMessage === 'function') {
			tm.showToastMessage(msg, type);
		}
		else if (tm && typeof tm.showMessage === 'function') {
			tm.showMessage(msg);
		}
	}
	catch {
		// 提示不可用时静默
	}
}

export function activate(): void {
	// 菜单在 extension.json 的 headerMenus 中声明（EDA 会放在「高级(A) → 扩展」或顶部栏「∨」更多里）
	// 为了不用找菜单，再注册一个全局快捷键 Alt+Shift+A：任意页面直接打开解剖台
	try {
		if (eda.sys_ShortcutKey && typeof eda.sys_ShortcutKey.registerShortcutKey === 'function')
			eda.sys_ShortcutKey.registerShortcutKey(['ALT', 'SHIFT', 'A'], '打开 PCB 解剖台', openAnatomy).catch(() => {});
	}
	catch {
		// 快捷键注册失败不影响菜单与面板
	}
}

async function openPanel(): Promise<void> {
	try {
		// 面板可能只是被「独立窗口」隐藏了（iframe 仍存活以保持 EDA 接口通道），优先重新显示而不是重复创建
		if (eda.sys_IFrame && typeof eda.sys_IFrame.showIFrame === 'function') {
			try {
				const shown = await eda.sys_IFrame.showIFrame(IFRAME_ID);
				if (shown)
					return;
			}
			catch {
				// 忽略：继续走新开面板
			}
		}
		await eda.sys_IFrame.openIFrame(IFRAME_PATH, 1320, 840, IFRAME_ID, {
			maximizeButton: true,
			minimizeButton: true,
		});
	}
	catch (err) {
		eda.sys_Dialog.showInformationMessage(
			`打开 PCB 解剖台失败：${err instanceof Error ? err.message : String(err)}\n请确认当前处于 PCB 编辑页面、原理图图页或 3D PCB 预览页面，且扩展已正确安装。`,
			'PCB 解剖台',
		);
	}
}

/** 菜单：打开 PCB 解剖台 */
export function openAnatomy(): void {
	toast('正在打开 PCB 解剖台…', 'info');
	void (async () => {
		// 先清掉可能残留的「弹出独立窗口」请求，避免普通打开被旧标记误触发弹出
		try {
			await eda.sys_Storage.setExtensionUserConfig(POPOUT_KEY, '');
		}
		catch {
			// 忽略：清除失败不影响打开
		}
		await openPanel();
	})();
}

/** 菜单：在新窗口独立打开解剖台（脱离嘉立创EDA 窗口，仍与 EDA 实时联动） */
export async function openAnatomyDetached(): Promise<void> {
	toast('正在打开解剖台独立窗口…', 'info');
	try {
		// 写入时间戳而非固定 '1'：iframe 只响应 20 秒内的请求，过期残留标记自动忽略并清除
		await eda.sys_Storage.setExtensionUserConfig(POPOUT_KEY, String(Date.now()));
	}
	catch {
		// 存储失败时面板仍会打开，用户可在面板右上角点「⧉ 独立窗口」
	}
	await openPanel();
}

/** 菜单：解剖当前选中的元件（把位号带给解剖台并自动选中） */
export async function inspectSelected(): Promise<void> {
	let designator = '';
	let isSchematicPage = false;
	// 3D / 2D 预览页（EDMT_EditorDocumentType：12=PCB 2D 预览、15=PCB 3D 预览、27=面板 3D 预览）没有可选中的 PCB 元件：
	// 直接打开解剖台，由面板在预览页里读取对应 PCB 供只读查看；原理图图页（1）用原理图选中接口读取位号
	try {
		const doc = await eda.dmt_SelectControl.getCurrentDocumentInfo();
		const dt = doc ? Number(doc.documentType) : Number.NaN;
		if (dt === 12 || dt === 15 || dt === 27) {
			await openPanel();
			return;
		}
		if (dt === 1)
			isSchematicPage = true;
	}
	catch {
		// 取不到文档信息时按 PCB 编辑器原流程走
	}
	try {
		const ids = isSchematicPage
			? await eda.sch_SelectControl.getAllSelectedPrimitives_PrimitiveId()
			: await eda.pcb_SelectControl.getAllSelectedPrimitives_PrimitiveId();
		if (ids && ids.length) {
			for (const id of ids) {
				const comp = isSchematicPage
					? await eda.sch_PrimitiveComponent.get(id)
					: await eda.pcb_PrimitiveComponent.get(id);
				const des = comp && comp.getState_Designator && comp.getState_Designator();
				if (des && String(des).charAt(0) !== '#') {
					designator = String(des);
					break;
				}
			}
		}
	}
	catch {
		// 忽略：下方统一提示
	}

	if (!designator) {
		eda.sys_Dialog.showInformationMessage(
			'请先在 PCB 画布或原理图画布中选中一个元件，再执行「解剖当前选中的元件」。\n也可以直接打开「PCB 解剖台」，在解剖台界面里点选任意元件。',
			'PCB 解剖台',
		);
		return;
	}

	try {
		await eda.sys_Storage.setExtensionUserConfig(FOCUS_KEY, designator);
	}
	catch {
		// 存储失败不影响打开面板，用户可在面板里手动点选
	}
	await openPanel();
}

/** 菜单：关于 */
export function about(): void {
	eda.sys_Dialog.showInformationMessage(
		`PCB 解剖台 · 元件作用助手 v${extensionConfig.version}\n\n`
		+ '在 PCB 编辑器、原理图图页与 3D PCB 预览页中图形化查看元件分布；点选元件即高亮定位并显示（3D 预览页为只读查看，定位时自动切到 PCB 编辑页；原理图页按网表把同网络相连的元件用直线连接）：\n'
		+ '· 面板右上角「⧉ 独立窗口」可弹出为独立窗口（脱离嘉立创EDA 窗口，可拖到其他屏幕，仍实时联动）\n'
		+ '· 打开入口：顶部「高级(A) → 扩展 → 解剖台」或顶部栏右侧「∨」更多菜单，也可按快捷键 Alt+Shift+A\n'
		+ '· 它在电路里的作用\n'
		+ '· 辅助判断：断电/上电怎么测、正常值范围\n'
		+ '· 常见故障与排查方向\n'
		+ '· 引脚与网络对照表\n\n'
		+ '所有规则均内置、离线可用；判断要点为通用工程经验，具体以器件手册与实测为准。\n'
		+ '出品：至境 ZhiJing',
		'关于 PCB 解剖台',
	);
}
