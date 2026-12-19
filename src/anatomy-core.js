/*!
 * PCB 解剖台 · 元件作用与辅助判断核心规则库
 * ------------------------------------------------------------
 * 纯逻辑、无依赖、可同时在嘉立创EDA扩展内联框架与 Node 测试中运行。
 * 设计原则：
 *   1. 不联网、不调用大模型、零外部数据；全部规则内置，离线可用。
 *   2. 先按位号前缀 + 型号/名称/封装关键词做“具体器件规则”匹配，再退回前缀大类。
 *   3. 所有“辅助判断”均为通用工程经验（供电/复位/时钟/通信分层排查、万用表二极管档与电压判断），
 *      页面会提示以器件手册与实测为准。
 */
(function (global) {
	'use strict';

	// 分类元数据：颜色与视觉规范（HUD 赛博工业风）一致
	var CATEGORIES = [
		{ id: 'compute', label: '主控/逻辑', short: '主控', color: '#38f2ff' },
		{ id: 'power', label: '电源/管理', short: '电源', color: '#ffb14a' },
		{ id: 'memory', label: '存储', short: '存储', color: '#7b8dff' },
		{ id: 'clock', label: '时钟', short: '时钟', color: '#a3e635' },
		{ id: 'interface', label: '通信/接口', short: '通信', color: '#39e6a0' },
		{ id: 'discrete', label: '分立半导体', short: '分立', color: '#ff5ea8' },
		{ id: 'protection', label: '保护/滤波', short: '保护', color: '#fb7185' },
		{ id: 'passive', label: '阻容感', short: '阻容感', color: '#8fb3d9' },
		{ id: 'connector', label: '连接器/结构', short: '连接器', color: '#9dd6ff' },
		{ id: 'indicator', label: '指示/交互', short: '指示', color: '#facc15' },
		{ id: 'other', label: '其他/调试', short: '其他', color: '#94a3b8' },
	];

	var CAT_MAP = {};
	for (var ci = 0; ci < CATEGORIES.length; ci++) CAT_MAP[CATEGORIES[ci].id] = CATEGORIES[ci];

	// 通用分层排查口诀（所有元件卡底部可复用）
	var LAYERED_TIPS = [
		'先供电与地，再复位/使能，再时钟，最后通信与程序。',
		'断电测阻值（二极管档/电阻档）发现明显短路，再上电测电压，避免带病上电扩大故障。',
	];

	// ------------------------------------------------------------------
	// 具体器件规则（按优先级从上到下匹配）
	// 每条: { id, cat, label, match: RegExp, purpose, checks[], faults[], pinMap?, note? }
	// ------------------------------------------------------------------
	var PART_RULES = [
		// ============ 电源 ============
		{
			id: 'load-switch',
			cat: 'power',
			label: '负载开关 / 限流配电开关',
			match: /MT970[0-9]|MT9701|TPS255[0-9]|TPS20[0-9]{2}|TPS229[0-9]{2}|SY628[0-9]|AP21[0-9]{2}|AP22[0-9]{2}|MIC20[0-9]{2}|FPF2[0-9]{3}|PW15[0-9]{2}|PW11[0-9]|NCP38[0-9]{2}|负载开关|限流开关|配电开关|电源分配开关|USB电源开关/i,
			purpose: '负载开关 / 限流配电开关：由 EN 脚控制后级电源通断，内部集成功率 MOS 与过流、过温保护，常用于 USB 口 5V 供电、外设供电通断与短路限流；后级异常时限制电流保护前级电源。',
			checks: [
				'测 VIN 输入电压（USB 口通常 5V）是否到位，再测 EN/ON 使能脚电平：EN 没到有效电平就不会有输出（查使能分压/上拉电阻）。',
				'测 VOUT 有无输出及带载压降：空载正常、带载跌落或发烫，多为后级过流触发限流或芯片导通内阻变大。',
				'限流阈值常由 ILIM/ISET 脚外接电阻设定（如 MT9700 常用外部电阻设定限流），核对电阻是否虚焊、阻值是否贴错。',
				'输出为 0 且输入、使能都正常：先断开后级排查短路，再怀疑芯片本身击穿开路。',
			],
			faults: [
				'后级无输出：EN 未拉高/使能虚焊、芯片过流保护或击穿开路',
				'上电即掉电/发烫：后级短路、限流阈值电阻异常或芯片损坏',
				'输出偏低：导通内阻变大或输入供电不足',
			],
			note: '常见于 USB 拓展坞每个下行口的 5V 供电开关；具体脚位（VIN/VOUT/EN/ILIM/GND）以器件手册为准。',
		},
		{
			id: 'usb-pd-sink',
			cat: 'power',
			label: 'USB PD / 快充协议受电芯片',
			match: /CH224|CH225|CH226|CH227|CH229|IP2721|IP2722|FUSB302|HUSB238|LDR6328|PW6606|快充.*受电|受电.*协议|受电控制器|诱骗芯片|PD诱骗|快充诱骗/i,
			purpose: 'USB PD / 快充协议受电（诱骗）芯片：通过 CC 线与 Type-C 快充适配器握手，按配置请求 5V/9V/12V/15V/20V 等电压，把快充充电器变成可用的直流电源；常用于 USB 拓展坞、小家电等提高输入功率。',
			checks: [
				'先测 CC1/CC2 引脚到 Type-C 口的连通与对地阻值：协议就靠 CC 线通信，CC 虚焊/短路是最常见原因。',
				'测 VBUS/VIN 电压：握手不成功通常只有 5V；配置脚（CFG/电阻或电平）决定请求档位，核对配置电阻。',
				'带载就掉压/重启：请求功率超过适配器能力或后级过流；检查前级限流开关与保护器件是否动作。',
				'芯片发烫或冒烟：输出过流、击穿，或 VBUS 与地短路。',
			],
			faults: [
				'只能出 5V：CC 脚虚焊/损坏、配置电阻不对或适配器不支持该协议',
				'反复重启/掉压：请求功率超过适配器能力或后级短路',
				'发烫：输出过流或芯片击穿',
			],
			note: '如 CH224K：Type-C 受电诱骗芯片，支持 PD 等快充协议；配置电阻决定请求电压，内置 LDO，VDD 脚通常外接退耦电容。',
		},
		{
			id: 'ldo',
			cat: 'power',
			label: '线性稳压器（LDO）',
			match: /AMS1117|AMS1085|LM1117|ME6211|ME6219|ME6206|RT9013|RT9193|XC6206|XC6219|XC6220|HT7833|LP2985|LP5907|SPX3819|TPS7A|LM3940|AP2112|AP2204|MIC5219|MCP1700|SE8117|SM1117|(?<![A-Z0-9])(?:HT7550|HT75\d\d|HT73\d\d|78L?\d{2}|79L?\d{2}|LDO)(?![A-Z0-9])|线性稳压/i,
			purpose: '线性稳压器（LDO，低压差线性稳压）：把输入电压线性降压并稳定到低压（常见 5V→3.3V、5V→1.8V），给主控、传感器等后级供电；外围通常只有输入/输出滤波电容，电路简单、噪声低但会发热。',
			checks: [
				'断电先测：VIN 对 GND、VOUT 对 GND 的二极管档阻值都应有几百以上；为 0Ω 说明本级或后级短路。',
				'上电先测输入脚 VIN 是否达到标称（如 5V），再测输出脚 VOUT：AMS1117-3.3 约 3.3V±2%，ADJ 可调版 VOUT=1.25V×(1+R2/R1)。',
				'压差 = VIN − VOUT：负载下压差过大、或 VIN 被拉低，查前级供电能力与输入滤波电容。',
				'输出为 0 且输入正常：先断开后级或换负载排除短路，再怀疑芯片本身。',
				'发烫但输出正常：按 (VIN−VOUT)×负载电流 核算功耗（SOT-223 无散热片温升明显），检查后级是否局部漏电。',
			],
			faults: [
				'输出偏低/抖动：输出电容失效、后级漏电、芯片基准损坏',
				'发烫：负载过流、输入反接、芯片击穿',
				'5V 正常但输出只有 1~2V：过温保护，或贴错电压版本（1.8V/2.5V）',
			],
			pinMap: { 1: 'GND/ADJ', 2: 'VOUT', 3: 'VIN', 4: 'VOUT(散热焊盘)' },
			note: 'AMS1117 常见 SOT-223 封装：1=GND/ADJ，2=VOUT，3=VIN，大焊盘与 2 脚同为输出。',
		},
		{
			id: 'dcdc-buck',
			cat: 'power',
			label: '开关降压（Buck DC-DC）',
			match: /MP1584|MP2307|MP2315|MP2359|MP2143|LM2596|LM2576|LM2577|XL4015|XL4005|XL1509|XL6009|XL6019|MT3608|MT2492|MT3410|CX88\d\d|JW5\d{2}|TPS5430|TPS5622|TPS5632|SY8\d{3}|RY8\d{3}|SY8089|AOZ\d|LP6485|ETA\d{4}|BUCK|DC-?DC|降压|升压/i,
			purpose: '开关降压（Buck）：内部开关管配合外部电感、续流二极管/同步管与输出电容，把较高电压降到目标电压，效率明显高于 LDO，适合大电流或大压差场景。',
			checks: [
				'测输入 VIN 与输出 VOUT 是否稳定（如 12V→5V、5V→3.3V）；输出 = VFB × (1 + R上/R下)，核对分压电阻。',
				'示波器看 SW（开关节点）应有方波，频率常见 100kHz~1MHz；无开关波形先查 EN/使能脚电压与输入欠压。',
				'断电测 SW 对 GND、VOUT 对 GND 阻值，排除短路；续流二极管正向压降异常应更换。',
				'输出纹波大/偏低：查输出电容 ESR、电感虚焊、反馈电阻受潮或走线干扰。',
			],
			faults: [
				'无输出：EN 未拉高、电感虚焊、自举电容或反馈电阻开路',
				'输出偏低且纹波大：输出电容老化、续流二极管漏电',
				'芯片炸裂：输入耐压不足，或输入电容离引脚太远引起尖峰',
			],
		},
		{
			id: 'charge',
			cat: 'power',
			label: '锂电池充电管理',
			match: /TP4056|TP5100|TP4057|IP2312|IP5306|IP2315|CN3065|CN3791|CN3767|ETA\d{4}|BQ25\d{2}|BQ24\d{2}|SLM4054|LP4056|充电管理|锂电池.*充电|充电(芯片|IC)/i,
			purpose: '锂电池充电管理：TP4056 为 1A 线性充电，PROG 脚电阻决定恒流电流 Ibat=1200/Rprog（常见 1.2kΩ→1A）；CHRG/STDBY 为状态指示输出。',
			checks: [
				'测输入 VIN≈5V、电池端 BAT 电压应随充电上升；电池 0V 可能保护板锁死，先用带载/激活或换电芯测试。',
				'充电中测 PROG 脚电压约 1V；充电电流不对先核对 PROG 电阻。',
				'芯片发烫异常先降充电电流（加大 PROG 电阻），并量电池内阻与输入压降。',
			],
			faults: [
				'不充电：输入 5V 缺失、PROG 开路、BAT 虚焊',
				'充不满/反复重启：电池老化内阻大，或散热不足触发热调节',
			],
		},
		{
			id: 'vref',
			cat: 'power',
			label: '电压基准 / 基准源',
			match: /TL431|LM431|AZ431|KA431|REF30\d\d|REF31\d\d|REF50\d\d|LM4040|LM385|ADR5\d\d|ADR4\d\d|电压基准|基准源|Voltage Reference/i,
			purpose: '电压基准（如 TL431、REF30xx）：给 ADC、比较器或开关电源反馈环路提供稳定参考电压；TL431 是可控精密稳压源（REF 脚约 2.5V，VKA = VREF×(1+R1/R2)）。',
			checks: [
				'测阴极 K 与阳极 A 之间电压是否与分压电阻设定值一致（TL431：VKA≈2.5V×(1+R上/R下)）。',
				'测 REF 脚电压约 2.5V（TL431）；偏低/为零查 REF 脚对地电容是否漏电、分压电阻是否虚焊或阻值贴错。',
				'示波器看基准输出纹波/噪声：基准不稳会导致 ADC 读数漂移或电源输出抖动。',
				'TL431 常见 SOT-23 / TO-92 封装，注意引脚排列（K/REF/A）与丝印核对。',
			],
			faults: [
				'基准偏低：分压电阻贴错、REF 电容漏电或芯片损坏',
				'输出抖动：反馈环路电容/负载不稳或假货基准器件',
				'基准为零：REF 脚虚焊或器件击穿',
			],
		},
		{
			id: 'reset-ic',
			cat: 'compute',
			label: '复位 / 电压监控芯片',
			match: /MAX809|MAX810|MAX811|TPS3823|TPS3828|MCP130|MCP131|XC61C|XC61CN|S808|HT7033|CAT809|APX803|IMP809|STM809|复位芯片|电压监控|电源监控/i,
			purpose: '复位 / 电压监控芯片：监测主电源电压，上电时保持 RESET 低电平约 100~300ms 待电源稳定后再释放，掉电/欠压时重新拉低复位，防止 MCU 跑飞；也常用于外部手动复位。',
			checks: [
				'测 VCC 供电与 RESET 输出脚：上电瞬间 RESET 应为低电平一段时间后变高（高有效输出型或低有效型按型号区分）。',
				'RESET 一直低：先查是否有人为按下复位键、复位电容漏电或后级短路；再怀疑该监控芯片本身。',
				'RESET 一直高不动作：测芯片 VCC 是否正常、阈值电压（如 3.0V/3.3V/4.63V 版本）是否选型匹配。',
				'若 RESET 被外部电路强行拉低，先断开后级确认是前级还是后级故障。',
			],
			faults: ['MCU 反复复位：供电跌落、复位芯片误触发或复位线受干扰', '一直复位：复位电容漏电/虚焊短路或芯片损坏', '发烫：VCC 与 GND 短路'],
		},
		// ============ 主控/逻辑 ============
		{
			id: 'power-monitor',
			cat: 'compute',
			label: '电流 / 功率监测芯片（INA2xx）',
			match: /INA219|INA226|INA228|INA230|INA233|INA236|INA237|INA238|INA239|INA240|INA260|INA181|INA190|INA199|INA180|INA293|INA3221|ACS712|ACS758|ACS7120|电流.*监测|功率监控|电流监控|功率计|电量计|库仑计/i,
			purpose: '高精度电流 / 功率监测芯片（如 INA226）：测量串联在回路里的分流电阻两端微小压降得到电流，同时测总线电压，经 I2C 输出电流、电压与功率，并可通过 ALERT 脚报警；常用于 USB 各端口电流/功耗监控与过流保护。',
			checks: [
				'测 VS 供电（常见 3.3V）与 I2C 上拉：SDA/SCL 空闲应为高电平（3.3V），被拉死为 0V 查上拉或总线占用。',
				'测 IN+ / IN− 两脚：应跨接在分流电阻两端，断电测两脚间阻值很小（分流电阻常见 0.02Ω/0.1Ω，丝印如 R020 / R100）。',
				'读数恒为 0：查分流电阻是否虚焊/阻值变大、IN± 是否接反（双向模式下电流符号会反）；读数满偏或跳变：查 A0/A1 地址脚配置是否与其他芯片冲突。',
				'与万用表串联电流对比：若明显偏差，核对采样电阻阻值与增益配置（INA226 满量程由 Rshunt 决定）。',
			],
			faults: [
				'通过 I2C 读不到：上拉缺失、地址脚配置冲突或供电缺失',
				'电流读数为 0 / 跳动：分流电阻虚焊、IN± 接触不良',
				'频繁告警：限流阈值寄存器配置或后级确实过流',
			],
			note: 'INA226 常见 MSOP-10 / VSSOP-10 封装，支持 0~36V 共模电压、I2C 接口；分流电阻一般用毫欧级采样电阻，点检时可直接测其两端压降换算电流（I = U / R）。',
		},
		{
			id: 'mcu',
			cat: 'compute',
			label: '主控/微控制器（MCU）',
			match: /STM32|STM8|GD32|CH32|CH57\d|CH579|CH571|ESP32|ESP8266|CC25\d\d|CC254\d|STC(8|12|15|32)|ATmega|ATtiny|AT89|PIC\d|MSP430|NRF52|NRF24|C8051|LPC\d|RA4M|R7FA|MIMXRT|K64|S32K|AT32|HC32|MM32|APM32|BL602|BL702|BL702|BK72\d\d|W806|Hi3861|RTL87\d\d|TXW8\d|MCU|单片机|微控制器/i,
			purpose: '主控/微控制器：按固件完成采集、控制与通信。芯片要正常工作，供电、复位、时钟、BOOT/下载口四件事必须同时成立。',
			checks: [
				'沿每个电源脚量电压（3.3V/1.8V 等）并看就近去耦电容；不要只量稳压器输出。',
				'测复位脚 NRST/RST：上电瞬间低电平后回到高电平；持续被拉低则芯片不运行（查复位电容/按键/看门狗）。',
				'看晶振两端（8MHz/12MHz 等）是否起振；无示波器时量两端直流偏置，并查负载电容是否漏电、是否虚焊。',
				'检查 BOOT0/BOOT 引脚电平与下载口（SWD/JTAG/UART ISP）能否识别。',
				'排查顺序：供电 → 复位 → 时钟 → 启动脚 → 固件；能烧录就说明供电/时钟基本正常。',
			],
			faults: [
				'供电正常但无反应：复位被拉低、晶振不起振、固件损坏或启动脚配置错误',
				'发烫：IO 对地短路或内部击穿（常见 5V 倒灌进 3.3V 引脚）',
				'能烧录不运行：时钟不符、启动地址错误、看门狗反复复位',
			],
		},
		{
			id: 'opamp',
			cat: 'compute',
			label: '运放/比较器',
			match: /LM358|LM324|LM393|LM2903|LM2904|OP07|OPA\d|MCP600|AD8\d{3}|TLV\d|NE5532|JRC4558|比较器|运放|OPAMP/i,
			purpose: '运算放大器/电压比较器：做信号放大、滤波、跟随或阈值比较；同相/反相输入端之间的微小压差决定输出。',
			checks: [
				'测电源脚电压（单电源常见 5V/3.3V）；先确认输出是否有直流偏置（单电源下输出不会为负）。',
				'比较器输出是开关量（高/低），运放输出应随输入线性变化；怀疑比较器时短接/拉偏输入看输出是否翻转。',
				'量两输入端压差与输出关系，判断是反馈网络问题还是器件损坏。',
			],
			faults: [
				'输出恒高/恒低：反馈电阻开路、输入悬空或器件击穿',
				'输出失真/振荡：去耦不良、容性负载或反馈走线过长',
			],
		},
		{
			id: 'audio-amp',
			cat: 'compute',
			label: '音频功放 / 音频驱动',
			match: /PAM8\d{3}|LM386|MAX98357|NS41\d\d|NS42\d\d|TDA2822|TDA7052|CD8002|8002A|XPT8871|MIX2018|音频功放|功率放大|音频放大/i,
			purpose: '音频功率放大芯片（如 PAM8403、MAX98357）：把 MCU/DAC 的微弱音频信号放大后驱动扬声器；D 类功放效率高，常配 LC 输出滤波或直接驱动喇叭。',
			checks: [
				'测 PVDD/VDD 供电与使能/关断脚（如 PAM8403 的 SHUTDOWN 应为高电平使能）；测输入端是否有音频信号。',
				'无声：先查输入耦合电容与静音控制脚电平，再看输出端是否接有喇叭并测输出中点直流电压（单电源约 VDD/2）。',
				'输出端发烫/电流大：怀疑喇叭短路、输出电容击穿或芯片内部 MOS 击穿。',
				'声音破音/失真：供电不足、喇叭阻抗不匹配或输入信号过大。',
			],
			faults: ['完全无声：芯片未使能、电源缺失或输出端虚焊', '一边有声一边无声：对应通道损坏或喇叭引线断', '发烫：喇叭短路或负载阻抗过低'],
		},
		{
			id: 'timer555',
			cat: 'compute',
			label: '定时器（NE555 类）',
			match: /NE555|LM555|TLC555|ICM7555|NA555|SA555/,
			purpose: '555 定时器：通过外接 RC 产生延时、振荡（PWM）或单稳态脉冲；脚 2 触发、脚 6 阈值、脚 3 输出、脚 7 放电。',
			checks: [
				'测 VCC 与 RESET（4 脚，高电平有效）是否正常；复位脚被拉低会一直无输出。',
				'测 OUT（3 脚）是否有方波/脉冲；单稳态看触发脚 2 有无触发沿。',
				'振荡频率 f≈1.44/((R1+2R2)·C)，核对 RC 元件；电位器/电容虚焊是最常见原因。',
			],
			faults: ['无输出：RESET 拉低、阈值脚电压卡死', '频率漂移：电容漏电或电位器接触不良'],
		},
		{
			id: 'logic',
			cat: 'compute',
			label: '逻辑门/缓冲器',
			match: /74(HC|HCT|LVC|LV|AHC|AC|LS|ALS|AVC)\d{2,4}|SN74|CD40\d{2}|NC7S|TXS01\d\d|TXB01\d\d|PCA9306|LVC16T245|逻辑门|反相器|缓冲器|电平转换|电平移位/i,
			purpose: '数字逻辑门/电平缓冲/反相器：做信号整形、电平隔离、门控或简单组合逻辑；常见 74HC 系列。',
			checks: [
				'测 VCC 电压与去耦电容；测输入/输出逻辑电平是否与真值表一致。',
				'未用输入端必须接固定电平，悬空 CMOS 输入会导致输出不确定与额外功耗。',
				'若输出高电平明显低于 VCC，检查是否与 5V 器件混接或后级短路。',
			],
			faults: ['输出异常：输入悬空、地线虚焊或芯片静电击穿', '功耗大/发烫：输入浮空或输出对地短路'],
		},
		{
			id: 'driver',
			cat: 'compute',
			label: '驱动阵列/电机驱动',
			match: /ULN2003|ULN2004|ULN2803|ULN2804|L298|L9110|TB6612|DRV88\d\d|DRV82\d\d|A4950|A4988|TMC220|步进驱动|电机驱动/i,
			purpose: '驱动阵列或电机驱动器：把 MCU 的小电流信号放大成能驱动继电器、步进/直流电机等感性负载的功率输出；达林顿阵列自带续流二极管。',
			checks: [
				'测驱动电源 VM/VCC 与逻辑供电（如有）是否都在；共地是否连接。',
				'量输入端 IN 是否有高低变化，输出端 OUT 是否跟随；H 桥输出两脚压差决定电机转向。',
				'带感性负载异常先查续流路径、输出对地/对电源是否短路；驱动芯片发烫多为负载过大或堵转。',
			],
			faults: ['某一路不输出：对应通道击穿开路或虚焊', '一上电就转/发烫：输入悬空或上下管直通'],
		},
		{
			id: 'adc-sensor',
			cat: 'compute',
			label: 'ADC/传感器芯片',
			match: /HX711|HX710|CS1237|ADS1\d{2,3}|PCF8591|MAX3010\d|MAX6675|MAX3185\d|MAX31865|DS18B20|DHT1\d|DHT2\d|AM2302|SHT[234]\d|BMP[23]\d\d|MPU6\d\d|MPU9\d\d|ICM20\d|ICM42\d\d|QMI8658|QMC5883|LIS3DH|HMC5883|VL53L\d|TM1637|A3144|OH137|ADC|传感器|温湿度|加速度计|陀螺仪|霍尔|气压/i,
			purpose: '专用采样/传感器器件：把压力、称重、温度、姿态等物理量转成数字/模拟信号给 MCU；多数对供电和参考电压敏感。',
			checks: [
				'测电源与参考电压（如 HX711 的 AVDD 与 DVDD），看是否干净稳定。',
				'测 I2C 的 SCL/SDA 空闲应被上拉到高电平；SPI 看片选与时钟是否有时序波形。',
				'读数跳变：先看传感器供电去耦、走线长短与地回流，再判断器件本身。',
			],
			faults: ['无读数/通信失败：上拉电阻缺失、地址不对或传感器虚焊', '读数漂移：供电噪声或参考端不稳'],
		},
		// ============ 通信 ============
		{
			id: 'usb-mux',
			cat: 'interface',
			label: 'USB / 信号切换开关（多路复用）',
			match: /CH440|CH442|CH443|CH444|TS3USB221|TS3USB30|TS5USBC|FSA2567|PI3USB|TMUX\d+|SGM722|SGM7222|WAS4726|USB切换|USB复用|信号切换/i,
			purpose: 'USB / 高速信号切换（多路复用）开关：用 SEL/D 选择脚在两路信号之间切换，常用于 USB 口在 Hub、烧录口、OTG 或不同接口之间复用（如 CH440 为 1:2 双向高速模拟开关）。',
			checks: [
				'测 VCC 供电与 SEL/选择脚电平：SEL 电平决定通道 A/B，控制脚悬空可能导致通道乱跳。',
				'断电测公共端到 A/B 两路的通断：常闭通道应导通（几 Ω），选中通道导通电阻一般几 Ω 以内。',
				'某一路不通：先查 SEL 电平是否切换，再测对应通道引脚是否虚焊、ESD 器件是否击穿。',
				'高速信号眼图/掉速：走线等长、供电纹波与开关导通电容影响，优先确认信号完整性。',
			],
			faults: ['通道切不过来：SEL 控制脚虚焊/驱动缺失', '某路不通：通道引脚虚焊或内部开关损坏', '信号误码：ESD 器件击穿漏电或供电异常'],
		},
		{
			id: 'usb-hub',
			cat: 'interface',
			label: 'USB Hub 集线器控制器',
			match: /FE2\.1|FE1\.1|SL2\.1|GL85[0-9]{2}|GL3510|GL3520|GL3523|VL812|VL813|VL815|VL817|CH334|CH335|CH336|CH338|RTS5411|RTS5400|TUSB40[0-9]{2}|TUSB80[0-9]{2}|USB251[0-9]|USB2422|CY7C656|集线器控制器|USB集线器|USB HUB|HUB控制器|7端口集线器|4端口集线器/i,
			purpose: 'USB Hub 集线器控制器：把一个上行 USB 口扩展成多个下行 USB 口（如 FE2.1 为 USB 2.0 集线器控制器），负责设备枚举、端口电源管理和数据中继；需要外部晶振提供时钟，并控制各下行口的 VBUS 供电开关。',
			checks: [
				'先测供电：3.3V 与内核电压（1.8V / 1.2V，部分型号由内部稳压器外接电容输出）是否齐全，逐脚核对电源脚并查就近去耦电容。',
				'测 XTAL1/XTAL2（或 XIN/XOUT）是否起振：晶振或负载电容虚焊会导致电脑完全不识别 Hub。',
				'测 RESET 复位脚是否已释放（正常工作为高电平）；测上行 D+/D− 到 Type-C/上行口的通断与串联电阻、ESD 器件是否击穿。',
				'某个下行口无 5V：查该口 PWRON/EN 控制脚与外接限流负载开关；所有口都不识别先查上行线与 3.3V 供电。',
				'识别为未知设备或频繁掉线：查 3.3V 纹波、晶振频偏与 D+/D− 走线。',
			],
			faults: [
				'电脑完全不识别：供电缺失、晶振不起振、复位被拉低或上行 D+/D− 虚焊',
				'部分端口不工作：对应的端口限流开关损坏或下游供电不足',
				'反复掉线 / 发烫：供电不足、ESD 器件击穿或芯片内部损坏',
			],
			note: 'FE2.1 是常见的 USB 2.0 集线器控制器，大量用于 USB 拓展坞；具体引脚定义以数据手册为准。',
		},
		{
			id: 'card-reader',
			cat: 'interface',
			label: '读卡器控制芯片（SD/TF）',
			match: /GL82[36]|GL817|GL322[0-9]|GL323[0-9]|GL827|GL835|AU698[0-9]|AU643[0-9]|SM331|SM327|读卡器控制|读卡器芯片|存储卡控制|USB读卡/i,
			purpose: 'USB 读卡器控制芯片（如 GL823K）：把 MicroSD / TF 卡的 SD 总线协议转换为 USB，实现电脑直接读写存储卡；通常配套 24MHz 晶振、3.3V 供电与卡座。',
			checks: [
				'测 3.3V 供电与内核/稳压引脚外接电容是否正常；查晶振是否起振。',
				'插卡后电脑无盘符：先目检 TF 卡座引脚是否虚焊/变形（卡座最常见），再查卡检测 CD/DAT3 脚电平与卡座到芯片的 CLK/CMD/DAT0~3 通断。',
				'能识别卡但读写报错：查 3.3V 供电纹波、卡座接触，换卡测试排除存储卡本身。',
				'芯片发烫：卡座引脚短路或 3.3V 对地短路。',
			],
			faults: [
				'不识别卡：卡座虚焊、卡检测脚异常或芯片供电/晶振问题',
				'提示 I/O 错误：数据线虚焊或卡座弹片氧化',
				'整板不识别设备：USB 差分线虚焊或 ESD 器件击穿',
			],
			note: 'GL823K 为 USB 2.0 SD/TF 读卡器控制芯片，常见 SSOP-16 封装；引脚定义以数据手册为准。',
		},
		{
			id: 'usb-uart',
			cat: 'interface',
			label: 'USB 转串口（桥接芯片）',
			match: /CH340|CH341|CH342|CH343|CH344|CH347|CH9102|CP2102|CP2104|CP2108|CP2102N|FT232|FT2232|FT230|FT231|PL2303|USB.?UART|USB.?TTL|USB转串口/i,
			purpose: 'USB 转串口桥接芯片：把电脑 USB 转为 TTL 串口（TXD/RXD），用于下载程序、打印调试日志或与上位机通信。',
			checks: [
				'CH340：VCC 5V 时 V3 脚应约 3.3V（外接电容到地）；V3 异常先查电容与芯片。',
				'TXD/RXD 交叉连接：电脑 TXD 接 MCU RXD；空闲时 TXD/RXD 应接近高电平（3.3V/5V）。',
				'系统不识别设备：查 USB D+/D− 是否虚焊、串联/ESD 器件是否损坏、12MHz 晶振（若需外置）是否起振。',
				'能识别但不能下载：查 TXD/RXD 是否接反、目标板是否需断电复位或按 BOOT、波特率是否匹配。',
			],
			faults: ['识别为未知设备：D+/D− 线序或 ESD 器件击穿', '能识别但无法通信：TX/RX 接反或电平不匹配', '发烫：USB 5V 与 3.3V/地短路'],
		},
		{
			id: 'rs232',
			cat: 'interface',
			label: 'RS232 电平转换',
			match: /MAX3232|SP3232|MAX232|SP232|ST3232|ADM3202|ADM202|RS.?232/i,
			purpose: 'RS232 电平转换收发器：MCU 的 3.3V/5V TTL 串口 ↔ RS232 的 ±10V 左右电平；需要 0.1µF 电荷泵电容（C1±、C2±、V+/V−）。',
			checks: [
				'测 VCC 与电荷泵脚 V+（约 +5~10V）/ V−（约 −5~−10V）；缺失先查 4 颗 0.1µF 电容是否虚焊、漏电。',
				'环路测试：短接 TX/RX 看回显；或测 RS232 侧静态电平（负电平代表逻辑 1）。',
				'排查串口不通：确认 DB9 是直连还是交叉线，TX/RX/地是否接对。',
			],
			faults: ['无法发送：电荷泵电容损坏或 DB9 线序不对', '乱码：波特率不匹配或 V− 不足'],
		},
		{
			id: 'rs485',
			cat: 'interface',
			label: 'RS485 收发器',
			match: /MAX485|MAX487|MAX13487|MAX3485|SP3485|ADM2483|ADM485|SN75176|ST485|RS.?485/i,
			purpose: 'RS485 差分收发器：把 UART 转为 A/B 差分信号，适合长距离、抗干扰通信；DE/RE 控制收发方向。',
			checks: [
				'A 比 B 高约 +0.2~5V 为逻辑 1；空闲时 A/B 间应有确定电平（偏置电阻）。',
				'断电测 A-B 间电阻：总线两端各 120Ω 终端时约 60Ω；无穷大查终端电阻与断线。',
				'收发异常先查 DE/RE 方向控制脚时序，再查 A/B 是否接反。',
			],
			faults: ['收发不了：方向控制脚错误或收发器击穿（A/B 对地短路）', '时好时坏：缺终端/偏置电阻，或屏蔽线未共地'],
		},
		{
			id: 'can',
			cat: 'interface',
			label: 'CAN 总线收发器',
			match: /TJA1050|TJA1042|TJA1040|TJA1020|SN65HVD|SN65HVDA|VP230|SIT1050|MCP2551|MAX3051|MAX3050|CAN.?TRANS/i,
			purpose: 'CAN 总线收发器：把 MCU 的 CAN 控制器单端信号转成 CANH/CANL 差分信号，用于汽车 ECU、工业总线等。',
			checks: [
				'断电测 CANH-CANL 阻值：总线两端各 120Ω 终端时约 60Ω；无穷大查终端电阻或断线。',
				'上电空闲时 CANH≈CANL≈2.5V（隐性）；发显性帧时 CANH≈3.5V、CANL≈1.5V。',
				'TXD 脚空闲应为高电平；收发异常先查 CAN_H/CAN_L 是否反接、波特率与终端。',
				'车载板卡：单个收发器损坏可拖死整条 CAN 总线，可逐个断开节点定位。',
			],
			faults: ['整条总线瘫痪：某节点 CANH/CANL 对地短路、终端丢失', '收不到帧：TXD 被拉死低或收发器击穿'],
		},
		{
			id: 'ethernet',
			cat: 'interface',
			label: '以太网接口芯片',
			match: /W5500|W5100|ENC28J60|LAN8720|LAN8742|RTL8201|KSZ8081|DP83848|YT85\d\d|ETHERNET|PHY/i,
			purpose: '以太网 PHY/协议栈芯片：负责网口差分信号收发与 MAC 层通信；常配 25MHz 晶振与网络变压器。',
			checks: [
				'测电源（多路 3.3V/1.2V 等）与复位、晶振是否正常。',
				'看 LINK/ACT 指示灯与网口差分对 A+/A−、B+/B− 是否虚焊；测 PHY 复位脚。',
				'能识别但不通：查 IP/子网、变压器中心抽头供电与网络变压器是否损坏。',
			],
			faults: ['不识别：晶振未起振、PHY 复位异常', '丢包/断连：网络变压器或差分线对不良'],
		},
		{
			id: 'io-expander',
			cat: 'interface',
			label: 'IO 扩展 / 接口扩展芯片',
			match: /MCP23017|MCP23008|MCP23018|PCA9555|PCA9535|PCA9554|PCF8574|PCF8575|TCA9555|XL9535|AW9523|74HC595|74HC165/i,
			purpose: 'IO 扩展 / 移位寄存器类接口芯片：通过 I2C/SPI/串行接口把 MCU 的少量引脚扩展成多路 GPIO，用于驱动 LED、按键、继电器或采集开关量，常见于主控引脚不够或需要远程 IO 的场景。',
			checks: [
				'先查通信总线：I2C 的 SDA/SCL 空闲应被上拉到 3.3V/5V；SPI 查 SCK/MOSI/MISO/CS 通断。',
				'测 VDD 供电与 VSS 共地；RESET 脚应为高电平（低有效复位被拉低时芯片不响应）。',
				'I2C 扫描应能读到地址（MCP23017 常见 0x20~0x27，由 A0~A2 决定）：读不到先查上拉、地址脚电平与虚焊。',
				'写输出寄存器并翻转到对应引脚，看电平是否变化；IO 不动作时先查方向寄存器（IODIR）是否配置为输出。',
			],
			faults: ['总线无应答：地址脚悬空、上拉缺失或芯片击穿', '个别 IO 不动作：方向寄存器配置错误或引脚虚焊', '上电发烫：输出对地短路或电源接反'],
		},
		// ============ 存储 ============
		{
			id: 'eeprom-flash',
			cat: 'memory',
			label: 'EEPROM / NOR Flash',
			match: /AT24C|24C\d{2}|24AA\d+|24FC\d+|CAT24|M24C\d|93C\d{2}|W25Q|25Q\d|25X\d|GD25|BY25|XT25|EN25|FM25|AT45|SST25|MX25|W25X|FM24|EEPROM|FLASH|SPI.?FLASH|NOR.?FLASH/i,
			purpose: '非易失存储：EEPROM（24Cxx，I2C）存配置/校准参数；NOR Flash（W25Qxx，SPI）存固件、字库、图片等。',
			checks: [
				'测 VCC（常见 3.3V）与去耦；I2C 型看 SCL/SDA 是否有上拉（约 4.7kΩ）到 VCC。',
				'测 WP 写保护脚（应接高或悬空按设计）与 CS 片选是否被正确拉低；HOLD 脚不能被拉低。',
				'读出全 0/全 F：多为 SPI 数据线虚焊、片选错误或器件已擦除。',
			],
			faults: ['读写出错：上拉缺失、CS 干扰、供电不稳', '器件发热：VCC 与 GND 反接或击穿'],
		},
		{
			id: 'memory-dram',
			cat: 'memory',
			label: 'RAM/SDRAM 存储芯片',
			match: /SDRAM|DDR\d?|PSRAM|SRAM|AS4C|IS42S|MT48LC|W98|HY57|K4B\d|W25N|NAND/i,
			purpose: '运行内存（SDRAM/DDR/PSRAM）：给 MCU/SoC 提供运行空间；布线等长、阻抗与供电纹波对稳定性影响很大。',
			checks: [
				'测多路电源（如 3.3V/1.8V/1.1V）与 VREF 是否精确（常见 0.5×VDDQ）。',
				'测时钟输入、片选/行地址有效；数据线虚焊会导致随机死机/花屏。',
				'跑不起来先降频、查供电压降与去耦，再查焊接与反射（等长/端接）。',
			],
			faults: ['开机不稳定：电源纹波大、VREF 偏移', '随机死机：数据线虚焊或时序/等长问题'],
		},
		// ============ 时钟 ============
		{
			id: 'rtc',
			cat: 'clock',
			label: '实时时钟（RTC）芯片',
			match: /PCF8563|PCF8523|PCF85063|DS1302|DS1307|DS3231|RX8025|RV-?3028|RV-?8803|MCP7940|SD3078|实时时钟|RTC/i,
			purpose: '实时时钟（RTC）芯片：外接 32.768kHz 晶振（部分型号内置）提供年月日时分秒计时，主电源掉电后由纽扣电池/VBAT 维持计时，通过 I2C/SPI 三线口给 MCU 提供时间。',
			checks: [
				'测主供电 VCC 与备用电池电压 VBAT/BACKUP（常见 3V 纽扣电池）：掉电不走时先测备电与二极管/充电回路。',
				'测 32.768kHz 晶振两端是否起振（示波器探头会拉停，需高阻或看频率输出脚）；不起振查负载电容与焊接。',
				'I2C 地址扫描能读到（PCF8563 常见 0x51，DS3231 0x68）；读不到查 SDA/SCL 上拉与 INT 脚是否被拉低。',
				'走时不准：晶振频偏/负载电容不匹配或电池电压低导致寄存器复位。',
			],
			faults: ['掉电不走：备用电池耗尽/虚焊或 VBAT 供电路径断开', 'I2C 读不到：上拉缺失、地址冲突或芯片供电缺失', '时间乱跳：晶振虚焊受潮或寄存器配置错误'],
		},
		{
			id: 'crystal',
			cat: 'clock',
			label: '晶振/振荡器',
			match: /CRYSTAL|XTAL|OSC\d|HC-?49|32\.768|无源晶振|有源晶振|谐振器/i,
			purpose: '时钟源：无源晶振与 MCU 内部反相器构成皮尔斯振荡器，提供系统主时钟或 RTC 32.768kHz；有源晶振直接输出时钟。',
			checks: [
				'无源晶振必须配对负载电容（常见 12~22pF）接地，电容漏电/虚焊会不起振。',
				'上电后用示波器（高阻探头）看是否起振；无示波器时可换同规格晶振对比。',
				'示波器探头负载会把 32.768kHz 振停，测量结果仅供参考。',
				'MCU 不跑：先查晶振两端波形/偏置，再查 MCU 供电与复位。',
			],
			faults: ['不起振：负载电容错误、晶振虚焊/受潮、MCU 振荡脚损坏', 'RTC 走时不准：负载电容偏大偏小或晶振频偏'],
		},
		// ============ 分立 ============
		{
			id: 'diode-schottky-rect',
			cat: 'discrete',
			label: '二极管（肖特基/整流/开关）',
			match: /SS\d{2,4}|1N5819|1N5822|BAT54|BAT46|MBR|1N400[1-7]|1N4148|1N914|BAV99|^M7\d|\bM7\b|^RS1|^ES1|S3M|US1|肖特基|整流管|开关二极管|DIODE/i,
			purpose: '二极管：利用单向导电做整流、续流、防反接、钳位或开关。肖特基正向压降低、速度快；整流管耐压高；开关管（1N4148）速度快。',
			checks: [
				'万用表二极管档：红笔接阳极、黑笔接阴极，肖特基显示约 0.15~0.35V，硅管约 0.5~0.7V；反接应显示 OL（溢出）。',
				'正反向都接近 0V → 击穿短路；正反向都 OL → 开路（注意拆下或断开一端再测，避免被并联回路干扰）。',
				'上电测正向压降/压差：肖特基 0.2~0.4V，硅管 0.6~0.8V；异常偏大查虚焊或过流。',
				'续流/保护二极管发烫：流过电流过大或耐压/电流选型不足。',
			],
			faults: ['电源防反接二极管击穿：上电短路、前级保护/保险动作', '整流管断路：无输出或输出电压不足', '续流二极管损坏：开关管/继电器线圈反峰击穿'],
		},
		{
			id: 'tvs-zener',
			cat: 'protection',
			label: 'TVS/ESD/稳压二极管',
			match: /SMAJ|SMBJ|SMCJ|SMF\d|P6KE|PESD|ESD\w|ESD[0-9]|TVS|BZX|BZT|MM3Z|MMSZ|USBLC|SRV05|NUP\d|SP05|TPD\d|DESD|CDSOT|SM712|WE05|ULC\d|1N47\d\d|1N52\d\d|ZENER|稳压管|瞬态抑制|静电保护/i,
			purpose: '过压保护器件：TVS/ESD 在受到静电或浪涌时迅速导通把电压钳在安全范围，保护后级；稳压二极管利用反向击穿做基准或钳位。',
			checks: [
				'断电二极管档：TVS 单向型正向 0.5~0.7V、反向 OL；双向型正反均 OL 或对称压降；稳压管正向 0.7V、反向为稳压值附近（普通档不一定能量出）。',
				'正反都接近 0V → TVS 已击穿短路，这是保护后最常见的现象；后级通常暂时完好，更换同型号即可。',
				'检查是否接在电源/信号入口，核对极性（单向 TVS 阴极接正）；极性装反会持续导通漏电。',
			],
			faults: ['电源/信号对地短路：TVS 击穿（先排查后级是否也有问题）', '保护失效：器件开路或漏装，浪涌直接打坏后级'],
		},
		{
			id: 'led',
			cat: 'indicator',
			label: '发光二极管（LED）',
			match: /^LED|发光二极管|发光|WS2812|SK6812|RGB/i,
			purpose: '指示/照明/背光：正向导通发光，需串限流电阻或在恒流驱动下工作；RGB/WS2812 内含驱动与恒流。',
			checks: [
				'二极管档：正向应亮且约 1.6~3.0V（红 1.8V、蓝白 2.8~3.2V 左右）；不亮看极性/焊点。',
				'不亮先量限流电阻两端压降与 LED 两端压降：电阻有压差而 LED 无压降 → LED 开路或虚焊；两者都无压降 → 驱动端无输出。',
				'MCU 直接驱动时核对电流（GPIO 通常 ≤ 8~20mA），限流电阻 (VCC−VF)/I 是否合理。',
			],
			faults: ['不亮：极性装反、限流电阻过大或虚焊', '常亮/闪烁异常：驱动三极管击穿或程序引脚配置错误'],
		},
		{
			id: 'mosfet',
			cat: 'discrete',
			label: 'MOS 管（场效应管）',
			match: /MOSFET|NMOS|PMOS|场效应|AO3\d{3}|AO4\d{3}|IRF\d|IRL\d|SI2\d{3}|SS23\d\d|2N7002|(?:^|[^0-9A-Za-z])230[12](?![0-9])|DMP|DMN|NCE\d/i,
			purpose: 'MOS 管：电压控制型开关，用于负载开关、电机驱动、同步整流、电平转换。N 沟道常用于低边，P 沟道常用于高边。',
			checks: [
				'断电二极管档测体二极管：源极 S 到漏极 D 应有 0.4~0.7V 压降（N 沟道红笔 S 黑笔 D）；D-S 反向 OL；三脚间不能全通。',
				'G-S 间电阻常态几百 kΩ 以上，应为 0 欧则应检查是否击穿；栅极悬空会误导通。',
				'上电测 G 极驱动电压：逻辑电平 MOS 栅压 3.3~10V，未达到导通阈值会半导通发热。',
				'带载发烫：驱动不足、并联体二极管导通或负载短路。',
			],
			faults: ['D-S 短路：击穿（多为过压/过流/ESD）', '不导通：栅极驱动丢失或 G-S 击穿', '半导通发热：栅极电压不足或斜率太慢'],
		},
		{
			id: 'bjt',
			cat: 'discrete',
			label: '三极管（BJT）',
			match: /S8050|S8550|S9012|S9013|S9014|2N3904|2N3906|2N2222|2N2907|BC847|BC807|MMBT|SS8050|SS8550|三极管/i,
			purpose: '双极型三极管：小电流控制大电流，用于开关、放大或电平转换；基极电流控制集电极电流，需基极限流电阻。',
			checks: [
				'二极管档：基极 B 到集电极 C / 发射极 E 应单向导通约 0.6~0.7V（NPN 红笔 B）；C-E 之间正反都应 OL。',
				'任意两脚都为 0V → 击穿；某脚 OL 且正反都不通 → 开路（断开一端再测更准）。',
				'上电测 B-E 约 0.6~0.7V（导通时）、C-E 饱和压降约 0.1~0.3V；导通时 Vce 过高说明驱动不足或负载过流。',
			],
			faults: ['C-E 击穿：负载常通不停', 'B-E 开路：负载不动作', '放大区工作发热：偏置不对或负载过重'],
		},
		{
			id: 'optocoupler',
			cat: 'discrete',
			label: '光耦（光电耦合器）',
			match: /PC817|PC81\d|PC123|EL357|EL81\d|LTV-?\d+|TLP-?\d{3}|6N137|6N136|4N35|TCMT|光耦|OPTO/i,
			purpose: '光电耦合器：用光把输入侧与输出侧电气隔离，常用于开关电源反馈、PLC 输入隔离、通信隔离；输入为内部 LED，输出为光电三极管。',
			checks: [
				'输入侧（1/2 脚或 LED 脚）二极管档应约 1.0~1.3V 点亮/有压降；开路的先查限流电阻。',
				'输出侧三极管：C-E 应单向有压降，不应击穿短路；重点检查长期高压侧是否击穿。',
				'开关电源反馈光耦：光耦异常会导致输出电压漂移或打嗝；可短时在输出侧模拟导通验证。',
			],
			faults: ['原副边击穿：安全隔离失效（危险，需整体更换并检查反馈环路）', '输入 LED 老化：CTR 下降、反馈失效'],
		},
		{
			id: 'relay',
			cat: 'indicator',
			label: '继电器',
			match: /RELAY|继电器|HFE|JQC|SRD|G5LE|G6|T73/i,
			purpose: '继电器：用线圈小电流控制触点大电流，实现弱电控强电与电气隔离；线圈两端通常需并联续流二极管。',
			checks: [
				'测线圈电阻（常见 70~400Ω），开路即坏；线圈通电应能听到吸合声，测常开/公共端是否导通。',
				'线圈两端续流二极管装反或击穿会导致不吸合或电源短路。',
				'驱动三极管/MOS 是否饱和：测驱动端对地电压与线圈电压。',
			],
			faults: ['不吸合：线圈开路、驱动管损坏、续流二极管短路', '触点粘连/接触电阻大：触点烧蚀，需更换'],
		},
		{
			id: 'fuse',
			cat: 'protection',
			label: '保险丝/自恢复保险',
			match: /PPTC|PTC|自恢复|保险|FUSE|^F\d+/i,
			purpose: '过流保护：一次性保险丝熔断后断开；自恢复保险丝（PPTC）过流时发热呈高阻，冷却后恢复。',
			checks: [
				'断电电阻档：保险丝应为 0~几 Ω，开路=无穷大；PPTC 常态几欧到几十欧。',
				'保险丝熔断通常意味着后级有短路，先测后级对地阻值再换，否则换一个烧一个。',
			],
			faults: ['开路：后级短路或过载', 'PPTC 老化：内阻变大、压降大导致后级欠压'],
		},
		{
			id: 'varistor',
			cat: 'protection',
			label: '压敏电阻',
			match: /VARISTOR|压敏|VR\d|RV\d|MOV|14D\d|10D\d|7D\d/i,
			purpose: '压敏电阻：浪涌/过压时电阻骤降吸收能量，保护后级；常接在电源输入端或配合保险丝。',
			checks: [
				'断电测两端电阻应为高阻（MΩ 级）；只有几十欧或 0Ω 说明已损坏（常见爆裂、发黑）。',
				'压敏损坏常伴随保险丝熔断，更换时核对压敏电压（如 14D471K 约 470V）。',
			],
			faults: ['电源输入端短路：压敏击穿（需连同保险丝一起检查）'],
		},
		// ============ 阻容感 ============
		{
			id: 'inductor',
			cat: 'passive',
			label: '电感/磁珠',
			match: /^(L|FB)\d|INDUCTOR|电感|磁珠|FERRITE|BEAD|功率电感|共模/i,
			purpose: '电感/磁珠：电感储能、滤波、升压/降压储能；磁珠抑制高频噪声。功率电感常见于 DC-DC 输出回路。',
			checks: [
				'断电电阻档：功率电感直流电阻很小（几十 mΩ~几 Ω），开路即损坏；磁珠也应为接近 0Ω。',
				'电感外观鼓包/发黑/开裂、焊盘虚焊是 DC-DC 无输出的常见原因。',
				'判断磁珠 vs 电感：看位号与封装（FB 多为磁珠，L 为电感）；饱和电流与封装相关。',
			],
			faults: ['开路/虚焊：DC-DC 无输出或供电断路', '磁珠烧断：后级短路导致过流'],
		},
		{
			id: 'capacitor',
			cat: 'passive',
			label: '电容',
			match: /^(C|EC|CE|TC)\d|CAP|电容|电解|钽|MLCC|铝电解|ECAP|TANT/i,
			purpose: '电容：储能滤波、去耦、耦合、定时。靠近芯片电源脚的小电容是去耦（滤高频噪声）；大容量电解/钽电容多用于电源输入输出储能。',
			checks: [
				'断电二极管档/电阻档：健康电容应有“充电”过程——阻值从低往上爬；正反都 0Ω → 击穿短路（常见失效），都 OL → 可能开路或容量失效。',
				'电解/钽电容注意极性：钽电容反接或超压会短路失效，鼓包/漏液直接更换。',
				'电源纹波大/芯片复位：优先怀疑去耦电容虚焊或失效，可并联好电容试验。',
			],
			faults: ['电源对地短路：贴片电容/钽电容击穿（可用热成像或逐个拆下定位）', '容量衰减：纹波增大、系统不稳定'],
		},
		{
			id: 'resistor',
			cat: 'passive',
			label: '电阻/排阻',
			match: /^(R|RN|RP|RT|RS|R_)\d|电阻|排阻|毫欧/i,
			purpose: '电阻：限流、分压、上拉/下拉、采样。上拉电阻把信号线拉到固定高电平；0Ω 电阻用作跳线/隔离。',
			checks: [
				'断电测阻值：读色环/丝印或从 BOM 获知标称值，并联回路会影响在线测量，必要时拆一端。',
				'上电测两端压降：U=IR，可据此推算电流是否正常；压降异常大说明过流或阻值变大。',
				'0Ω 电阻常作调试断点，烧断会导致供电/信号不通。',
			],
			faults: ['阻值变大/开路：过流烧断或虚焊', '阻值变小：受潮/并联回路，或贴错料'],
		},
		{
			id: 'potentiometer',
			cat: 'passive',
			label: '电位器/可调电阻',
			match: /POT|电位器|可调电阻|VR\d|TRIM/i,
			purpose: '电位器：分压或调节阻值，用于音量、阈值、电压微调；三脚两端固定、中间滑动。',
			checks: [
				'断电测两端总阻值是否与标称一致；再量滑动端到两端阻值，旋转时是否平滑变化。',
				'读数跳变/断断续续：触点氧化或磨损，可喷接触清洁剂或更换。',
			],
			faults: ['调节无效：滑动端开路或焊点虚焊', '跳变：碳膜磨损'],
		},
		// ============ 连接器/结构 ============
		{
			id: 'structure',
			cat: 'connector',
			label: '结构件（螺丝/定位/固定）',
			match: /^(SCREW|STANDOFF|BOLT|NUT|HOLE|MOUNT|SPACER)\d/i,
			purpose: '结构 / 安装件：用于安装固定、支撑或定位（如 M2 螺丝、铜柱、定位孔），不参与电路工作。',
			checks: [
				'确认金属螺丝/铜柱与 PCB 走线、焊盘、过孔无短路风险（周围应留安全间距）。',
				'拆装后检查螺丝是否松动、滑牙；扭力过大会压裂元件或使焊盘剥离。',
			],
			faults: ['金属螺丝/铜柱压伤走线或元件造成短路', '螺丝松动导致接触不良或机械应力'],
		},
		{
			id: 'connector',
			cat: 'connector',
			label: '连接器/接插件',
			// 注意：不能再放裸词 USB —— U2/FE2.1 的立创属性里有「USB 2.0 集线器控制器」，曾把核心 Hub 芯片误判成连接器；
			// 连接器只认位号前缀、明确的接口形态词与立创“连接器类型/卡类型”字段
			match: /^((J|P|CN|CON|H|JP|USB|HDMI|TF|SD|RJ|DC|XT|PH|XH|ZH|GH|SH|SM|WJ|KF|DB|CARD)\d)|HEADER|CONN|SOCKET|TYPE-?C|MICRO-?SD|TF卡|SD卡|卡座|卡槽|连接器类型|排针|排母|插座|端子|母座|连接器/i,
			purpose: '连接器/接插件：对外供电、通信或烧录的物理接口；常见故障是插拔受力导致的虚焊、引脚弯曲、相邻脚短路。',
			checks: [
				'先目检焊点：供电与地脚最容易虚焊/裂焊，补焊后复测。',
				'断电测电源脚对地阻值（防反接/短路）；再上电量各脚电压是否与定义一致（如 USB 5V、VCC 3.3V/5V）。',
				'数据线不通用：万用表通断档逐针量到板内对应网络；注意线序（交叉/直连）与外壳屏蔽脚。',
			],
			faults: ['接触不良：插针氧化、焊盘虚焊、座子内部弹片变形', '电源脚短路：插拔带电或异物/焊锡桥连'],
		},
		{
			id: 'switch',
			cat: 'indicator',
			label: '按键/开关',
			match: /^((SW|KEY|K|S|BTN)\d)|BUTTON|SWITCH|按键|开关|轻触/i,
			purpose: '按键/开关：给 MCU 输入电平变化（通常低有效，配 10k 上拉与 100nF 消抖电容），或直接切断电源。',
			checks: [
				'断电通断档：按下时两脚应导通（0Ω），松开断开；多脚轻触开关注意哪两脚是常通。',
				'上电测按下前后信号脚电平是否变化（常见 3.3V→0V）；无变化查上拉电阻/虚焊。',
				'电源开关接触电阻大：测开关两端压降，压差大导致后级欠压。',
			],
			faults: ['按不动/不灵敏：触点氧化或弹片疲劳', '一直导通：触点粘连或焊锡短路'],
		},
		{
			id: 'buzzer',
			cat: 'indicator',
			label: '蜂鸣器/扬声器',
			// 位号锚定：老规则 /LS\d/ 会命中封装里的 LS5.0/LS6.0（引脚跨距），把 INA226/GL823K 等芯片误判成蜂鸣器
			match: /BUZZER|BEEP|蜂鸣|SPEAKER|扬声器|喇叭|^(LS|SPK|BZ|BUZZ)\d/i,
			purpose: '发声器件：有源蜂鸣器给电即响，无源蜂鸣器需 2~4kHz 方波驱动；二者不可直接互换。',
			checks: [
				'断电测阻抗：压电式几 kΩ 以上，电磁式几十 Ω；开路即坏。',
				'上电测驱动端电压/波形（无源应为方波），三极管/MOS 驱动时检查驱动管是否导通。',
			],
			faults: ['不响：驱动管损坏、无源蜂鸣器没有 PWM 信号', '声音小/沙哑：谐振频率不对或驱动电压不足'],
		},
		{
			id: 'testpoint',
			cat: 'other',
			label: '测试点/调试针',
			match: /^(TP|TEST)\d|TESTPOINT|测试点|焊盘测试/i,
			purpose: '测试点：引出关键网络（电源、地、复位、通信）方便调试与量产检测；本身不是器件，但能快速定位故障网络。',
			checks: [
				'对照原理图/丝印确认该测试点对应的网络，再按要求测电压或波形。',
				'测试点焊盘脱落/氧化会造成误判，先确认接触可靠。',
			],
			faults: ['测不到信号：测试点网络名与实际不符，或探针没接触焊盘'],
		},
	];

	// 前缀默认规则（兜底）
	var PREFIX_RULES = [
		{
			id: 'ic-generic',
			cat: 'compute',
			label: '集成电路（IC）',
			match: /^U\d+|^IC\d+|^N\d+|^D\d+(?=.*(IC|芯片))/i,
			purpose: '通用集成电路：具体功能需结合型号（丝印）与原理图确认；先查供电脚、使能脚与输入/输出信号。',
			checks: [
				'测每个电源脚电压是否正常、去耦电容是否就近；测使能/复位脚电平。',
				'测输入信号是否到达、输出是否跟随；对照手册核对外围阻容参数。',
				'芯片发烫先测电源对地是否短路，排除后级后再判断芯片本身。',
			],
			faults: ['无输出：供电缺失、使能未拉高、外围元件虚焊', '发烫/短路：内部击穿或电源反接'],
		},
		{
			id: 'transistor-generic',
			cat: 'discrete',
			label: '三极管/场效应管',
			match: /^(Q|V|VT|T)\d+/i,
			purpose: '开关管/放大管：用小信号控制负载通断；具体型号需看丝印（S8050/S8550/AO3400/2N7002 等）。',
			checks: [
				'断电用二极管档测各 PN 结（B-E、B-C 单向 0.6~0.7V；D-S 体二极管 0.4~0.7V），全通即击穿。',
				'上电测控制端（B 极约 0.6~0.7V 导通，G 极 3~12V 导通），再看负载端是否动作。',
			],
			faults: ['击穿短路：负载常通或电源对地短路', '开路：负载不动作'],
		},
		{
			id: 'diode-generic',
			cat: 'discrete',
			label: '二极管',
			match: /^(D|VD|ZD|DZ)\d+/i,
			purpose: '二极管：单向导电，用于整流、续流、防反、钳位；根据丝印与电路位置确认是普通/肖特基/TVS/稳压。',
			checks: [
				'二极管档正反测：正向 0.2~0.7V、反向 OL；都通=击穿，都断=开路。',
				'上电测两端压差判断是否导通、电流是否过大（发烫）。',
			],
			faults: ['击穿短路：电源保护动作/负载常通', '开路：无输出或无续流保护'],
		},
		{
			id: 'resistor-generic',
			cat: 'passive',
			label: '电阻',
			match: /^R(N|P|T|S)?\d+/i,
			purpose: '电阻：限流、分压、上下拉或采样；具体阻值看丝印（贴片电阻多为 3~4 位代码）或 BOM。',
			checks: [
				'断电测阻值是否与丝印标称一致（在线测量可能受并联回路影响）。',
				'上电测两端压降推算电流；异常大说明过流或阻值漂移。',
			],
			faults: ['开路/变大：过流烧断或虚焊', '阻值变小于标称：并联回路或贴错料'],
		},
		{
			id: 'capacitor-generic',
			cat: 'passive',
			label: '电容',
			match: /^C\d+/i,
			purpose: '电容：去耦/滤波/耦合/定时；小封装（0402/0603）多为去耦，大封装/黄色/黑色块多为储能与电解类。',
			checks: [
				'断电二极管档看充放电：阻值从低上升为正常；0Ω=击穿短路，OL 可能开路或小容量正常。',
				'电源异常先查去耦电容是否虚焊或短路；电解/钽电容注意极性与鼓包。',
			],
			faults: ['击穿短路：电源对地短路', '容量失效：纹波大、复位异常'],
		},
		{
			id: 'inductor-generic',
			cat: 'passive',
			label: '电感/磁珠',
			match: /^(L|FB|FL|BEAD)\d+/i,
			purpose: '电感/磁珠：滤波、储能、抑制噪声；位号 L 多为电感，FB 多为磁珠。',
			checks: ['断电测直流电阻应很小（接近 0Ω）；开路=虚焊/烧断。', '上电发热/压降大说明后级过流或选型不足。'],
			faults: ['开路：供电/滤波通路断开', '烧断：后级短路'],
		},
		{
			id: 'crystal-generic',
			cat: 'clock',
			label: '晶振/时钟器件',
			match: /^(Y|X|XTAL|OSC)\d+/i,
			purpose: '时钟源：为 MCU、通信芯片提供基准时钟；无源晶振需配套负载电容。',
			checks: ['看是否起振（示波器高阻探头），查负载电容是否漏电、晶振是否虚焊。', '起振但频率偏差大：负载电容不匹配或晶振参数错误。'],
			faults: ['不起振：芯片不跑、通信波特率不对'],
		},
		{
			id: 'connector-generic',
			cat: 'connector',
			label: '连接器/接插件',
			match: /^(J|P|CN|CON|H|JP|USB|HDMI|TF|SD|RJ|DC|XT|PH|XH|ZH|GH)\d+/i,
			purpose: '连接器/接插件：电源与信号出入口；插拔受力易导致焊点开裂或引脚短路。',
			checks: ['目检+补焊供电脚；断电测电源脚对地；上电量各脚电压。', '数据线不通用断档逐针查线序。'],
			faults: ['虚焊/短路/线序错'],
		},
		{
			id: 'other-generic',
			cat: 'other',
			label: '其他元器件',
			match: /.*/,
			purpose: '未归类的元器件：请结合丝印型号、封装与原理图确认具体作用。',
			checks: [
				'先看位号、丝印型号与所在电路区域（电源/接口/主控周围），再查手册。',
				'按“供电与地 → 复位/使能 → 时钟 → 通信”的顺序排查。',
			],
			faults: ['结合对应区域共性故障判断'],
		},
	];

	// ------------------------------------------------------------------
	// 工具函数
	// ------------------------------------------------------------------
	function upper(v) {
		return String(v === undefined || v === null ? '' : v).toUpperCase();
	}

	function prefixOf(designator) {
		var m = /^([A-Za-z]+)/.exec(String(designator || '').trim());
		return m ? m[1].toUpperCase() : '';
	}

	// 只取立创元件库里对“识别器件功能”有用的几个结构化字段：
	// - 不拼 Footprint / 3D 模型等无关文本：封装里的 LS5.0 / LS6.0（引脚跨距）曾被误当成蜂鸣器位号 LSx
	// - 不拼 Description 长文：像 CH224 的“内置高压 LDO”会把受电诱骗芯片误判成 LDO
	// Description 只在界面展示，不参与规则匹配
	// 不含 LCSC Part（立创编号 Cxxxxxx 如 C279569 里的 7956 会误中 79xx 稳压器等数字规则）；描述性长文仍不参与匹配
	var BRIEF_PROP_KEYS = /^(LCSC Part Name|Connector Type|Card Type|Type)$/i;
	function propsText(props) {
		if (!props) return '';
		if (typeof props === 'string') return props;
		var parts = [];
		for (var k in props) {
			if (!Object.prototype.hasOwnProperty.call(props, k)) continue;
			if (props[k] === undefined || props[k] === null) continue;
			if (!BRIEF_PROP_KEYS.test(String(k).trim())) continue;
			var v = String(props[k]).trim();
			if (!v || v === '-' || v === '—') continue;
			// 同一段文本里重复的关键字段（Type 泛词如“受电控制器”等）保留，供具体规则命中
			parts.push(v);
		}
		return parts.join(' ');
	}

	// 取立创元件库属性里的单个字段（用于界面展示：立创名称 / 立创描述）
	function propField(props, key) {
		if (!props || typeof props !== 'object') return '';
		var want = String(key).toLowerCase();
		for (var k in props) {
			if (Object.prototype.hasOwnProperty.call(props, k) && String(k).trim().toLowerCase() === want) {
				var v = props[k];
				if (v === undefined || v === null) return '';
				var s = String(v).trim();
				return (s === '-' || s === '—') ? '' : s;
			}
		}
		return '';
	}

	function haystackOf(c) {
		// 不再拼 footprint：封装串里的 LS5.0（引脚跨距）、SOT-23、USB-C-SMD 等字样容易误伤规则
		// 不含 supplierId：立创编号 C279569 里的 7956 曾让 STM32F103C8T6TR 误判成线性稳压器（命中 79xx）
		return [c.designator, c.name, c.value, c.manufacturer, c.manufacturerId, propsText(c.props)]
			.map(upper)
			.join(' ');
	}

	// 描述性文本（立创名称 / 描述 / 类型 + 型号名 + 立创元件库在线数据）：仅在常规规则都没命中、且位号是芯片类（U/IC/无位号）时做兜底功能识别
	function descHayOf(c) {
		c = c || {};
		var lib = c.lcscLib || {};
		return [propField(c.props, 'LCSC Part Name'), propField(c.props, 'Description'), propField(c.props, 'Type'), c.name, c.value, lib.name, lib.description]
			.map(upper)
			.join(' ');
	}

	// 电源 IC 类规则不允许被纯无源/分立位号（R/C/L/D/F/Q/J/TP…）命中，避免元器件属性文本里带关键词造成误分类
	var POWER_IC_RULE_IDS = { 'load-switch': 1, 'usb-pd-sink': 1, ldo: 1, 'dcdc-buck': 1, charge: 1 };
	var NON_IC_PREFIX = /^(R|RN|RP|C|CE|L|FB|D|LED|ZD|TVS|F|FU|PPTC|TP|J|CN|P|H|SW|KEY|Q|Y|X|BZ|LS|SPK|ANT|MH|FID|BT|MIC|FAN|MOTOR|USB|CARD|SCREW|CONN?|JP)$/;
	// 保护器件型号（ESD/TVS 阵列等）：即使位号是 U，也不能被 LDO/DC-DC/充电管理规则当成电源 IC
	var PROTECT_DEVICE_RE = /USBLC|SRV05|NUP\d|SP05|TPD\d|PESD|ESD\d|SMBJ|SMAJ|SMCJ|P6KE|TVS|BZX|MM3Z|MMSZ/i;

	// 芯片位号（U / IC 等）优先按“芯片”理解：不允许被连接器 / 阻容感 / 蜂鸣器 / 开关 / 结构件等规则抢走
	// （连接器常用 J/CN/USB/P 等，电容 C、电阻 R、电感 L 都有各自位号前缀，互不干扰）
	var IC_PREFIX = /^(U|IC|NU|PU|MCU|SOC|DSP|FPGA|CPLD)$/;
	var IC_SKIP_RULE_IDS = {
		connector: 1,
		'connector-generic': 1,
		switch: 1,
		buzzer: 1,
		structure: 1,
		testpoint: 1,
		relay: 1,
		resistor: 1,
		'resistor-generic': 1,
		capacitor: 1,
		'capacitor-generic': 1,
		inductor: 1,
		'inductor-generic': 1,
		potentiometer: 1,
	};

	// 描述关键词兜底（另一块板子上遇到未收录型号时，靠立创名称/描述里“它是干什么的”归类）
	// 只返回内置规则 id，具体文案复用 PART_RULES；顺序：先具体功能，后泛称
	var KEYWORD_RULES = [
		{ re: /集线器|USB\s*HUB|HUB\s*(控制|芯片)/i, id: 'usb-hub' },
		{ re: /读卡器|SD\/TF.*(控制|芯片)|存储卡.*(控制|芯片)|USB\s*转\s*(SD|TF|MMC)/i, id: 'card-reader' },
		{ re: /快充.*(受电|诱骗|协议|IC|芯片)|受电(芯片|控制)|诱骗(芯片|协议)|PD\s*协议|USB\s*PD|PD\s*[23]\.\d/i, id: 'usb-pd-sink' },
		{ re: /负载开关|限流开关|配电开关|电源分配开关|USB\s*电源开关|高侧开关|低侧开关|高边开关|低边开关/i, id: 'load-switch' },
		{ re: /电流.*(监测|监控|检测|采样|分流|放大)|功率监控|功率计|电量计|库仑计/, id: 'power-monitor' },
		{ re: /USB.*(转|to).*(串口|UART|TTL)|串口.*(桥接|转换)/i, id: 'usb-uart' },
		{ re: /RS-?232/i, id: 'rs232' },
		{ re: /RS-?485/i, id: 'rs485' },
		{ re: /CAN\s*(收发|总线|控制|收发器)/i, id: 'can' },
		{ re: /以太网|ETHERNET|网络\s*PHY/i, id: 'ethernet' },
		{ re: /SD\s*卡|存储卡/i, id: 'card-reader' },
		{ re: /IO\s*扩展|移位寄存器/i, id: 'io-expander' },
		{ re: /EEPROM|NOR\s*FLASH|SPI\s*FLASH|NAND|闪存/i, id: 'eeprom-flash' },
		{ re: /SDRAM|DDR\d?|PSRAM|SRAM|运行内存/i, id: 'memory-dram' },
		{ re: /实时时钟|RTC/i, id: 'rtc' },
		{ re: /基准(源|电压)|Voltage\s*Reference/i, id: 'vref' },
		{ re: /复位(芯片|IC|监控)|电压监控|电源监控/i, id: 'reset-ic' },
		{ re: /音频(功放|放大|驱动)|功率放大/, id: 'audio-amp' },
		{ re: /USB.*(切换|复用)|信号切换|模拟开关/i, id: 'usb-mux' },
		{ re: /微控制器|单片机|MCU|Cortex-?M\d|RISC-?V.*(处理器|内核)|处理器/i, id: 'mcu' },
		{ re: /运算放大器|运放|比较器|仪表放大器|差分放大/, id: 'opamp' },
		{ re: /逻辑(门|IC|芯片)|缓冲器|反相器|电平转换|电平移位|施密特/i, id: 'logic' },
		{ re: /电机驱动|步进驱动|达林顿|驱动阵列/, id: 'driver' },
		{ re: /模数转换|ADC|传感器|温湿度|加速度计|陀螺仪|霍尔|气压/i, id: 'adc-sensor' },
		{ re: /线性稳压|低压差|LDO/i, id: 'ldo' },
		{ re: /降压|升压|升降压|开关稳压|稳压器/, id: 'dcdc-buck' },
		{ re: /锂电池.*充电|充电管理|充电(芯片|IC)|Charger/i, id: 'charge' },
		{ re: /晶振|振荡器|谐振器/, id: 'crystal' },
		{ re: /静电(保护|抑制)|瞬态抑制|TVS|ESD/i, id: 'tvs-zener' },
		{ re: /肖特基|整流二极管|开关二极管|二极管/, id: 'diode-schottky-rect' },
		{ re: /MOSFET|MOS\s*管|场效应|N沟道|P沟道/i, id: 'mosfet' },
		{ re: /三极管|BJT|双极型/i, id: 'bjt' },
		{ re: /光耦|光电耦合/, id: 'optocoupler' },
		{ re: /继电器|RELAY/i, id: 'relay' },
		{ re: /发光二极管|LED/i, id: 'led' },
		{ re: /蜂鸣器|扬声器|喇叭/, id: 'buzzer' },
		{ re: /按键|轻触开关|拨动开关|拨码开关/, id: 'switch' },
	];
	var RULE_BY_ID = null;
	function ruleById(id) {
		if (!RULE_BY_ID) {
			RULE_BY_ID = {};
			var i;
			for (i = 0; i < PART_RULES.length; i++) RULE_BY_ID[PART_RULES[i].id] = PART_RULES[i];
			for (i = 0; i < PREFIX_RULES.length; i++) if (!RULE_BY_ID[PREFIX_RULES[i].id]) RULE_BY_ID[PREFIX_RULES[i].id] = PREFIX_RULES[i];
		}
		return RULE_BY_ID[id] || null;
	}
	// 芯片位号（U/IC）用描述关键词兜底时，不允许被“发光二极管/蜂鸣器/按键/继电器”这类非芯片类别抢走
	var IC_KEYWORD_SKIP_IDS = { led: 1, buzzer: 1, switch: 1, relay: 1, crystal: 1 };
	// 最近一次 findRule 的判定依据（classifyComponent / buildDiagnosis 返回给界面展示「识别依据」）
	var lastBasis = '';
	function keywordRuleFor(comp, isIcPref) {
		var dh = descHayOf(comp);
		if (!dh) return null;
		for (var i = 0; i < KEYWORD_RULES.length; i++) {
			if (!KEYWORD_RULES[i].re.test(dh)) continue;
			if (isIcPref && IC_KEYWORD_SKIP_IDS[KEYWORD_RULES[i].id]) continue;
			var r = ruleById(KEYWORD_RULES[i].id);
			if (r) {
				var libHayK = upper([(comp.lcscLib && comp.lcscLib.name) || '', (comp.lcscLib && comp.lcscLib.description) || ''].join(' '));
				lastBasis = (libHayK && KEYWORD_RULES[i].re.test(libHayK)) ? ('立创元件库描述关键词兜底 → ' + r.label) : ('元件属性描述关键词兜底 → ' + r.label);
				return r;
			}
		}
		return null;
	}

	// ------------------------------------------------------------------
	// 用户自定义元件资料（立创库里没有 / 规则判不准时，用面板里的「添加窗口」补充）
	// 按 型号(manufacturerId) → 名称/值 → 立创编号 → '#位号' 顺序命中；同一型号全工程通用
	// 结构: { [KEY]: { cat, label, purpose, checks:[], faults:[], note } }
	// ------------------------------------------------------------------
	var customParts = {};
	function upperKey(v) { return String(v === undefined || v === null ? '' : v).trim().toUpperCase(); }
	function customKeysOf(comp) {
		comp = comp || {};
		var keys = [];
		var cands = [comp.manufacturerId, comp.name, comp.value, comp.supplierId];
		for (var i = 0; i < cands.length; i++) {
			var k = upperKey(cands[i]);
			if (k && !/^=\s*\{/.test(k) && keys.indexOf(k) < 0) keys.push(k);
		}
		var d = upperKey(comp.designator);
		if (d) keys.push('#' + d);
		return keys;
	}
	function customKeyOf(comp) {
		var keys = customKeysOf(comp);
		return keys.length ? keys[0] : '';
	}
	function findCustomPart(comp) {
		var keys = customKeysOf(comp);
		for (var i = 0; i < keys.length; i++) {
			if (Object.prototype.hasOwnProperty.call(customParts, keys[i])) return { key: keys[i], entry: customParts[keys[i]] };
		}
		return null;
	}
	function setCustomParts(map) {
		customParts = {};
		if (map && typeof map === 'object') {
			for (var k in map) {
				if (!Object.prototype.hasOwnProperty.call(map, k)) continue;
				var e = map[k];
				if (!e || typeof e !== 'object') continue;
				var key = upperKey(k);
				if (!key) continue;
				var toList = function (v) {
					if (Array.isArray(v)) return v.map(function (x) { return String(x).trim(); }).filter(Boolean).slice(0, 30);
					if (typeof v === 'string') {
						return v.split(/\r?\n/).map(function (x) { return x.replace(/^\s*[-*\d.、]+\s*/, '').trim(); }).filter(Boolean).slice(0, 30);
					}
					return [];
				};
				customParts[key] = {
					cat: CAT_MAP[e.cat] ? String(e.cat) : 'other',
					label: String(e.label || '自定义元件').slice(0, 40),
					purpose: String(e.purpose || '').slice(0, 2000),
					checks: toList(e.checks),
					faults: toList(e.faults),
					note: String(e.note || '').slice(0, 400),
				};
			}
		}
		return customParts;
	}
	function getCustomParts() { return customParts; }

	function findRule(comp) {
		comp = comp || {};
		// 0) 用户自定义资料优先
		var cp = findCustomPart(comp);
		if (cp) {
			var ce = cp.entry;
			lastBasis = '自定义资料（按型号命中）';
			return {
				id: 'custom',
				custom: true,
				cat: ce.cat,
				label: ce.label || '自定义元件',
				purpose: ce.purpose || '（自定义资料未填写作用说明）',
				checks: ce.checks.length ? ce.checks : ['（尚未填写判断要点：点「补充 / 修正资料」可补上怎么测、怎么判断好坏）'],
				faults: ce.faults.length ? ce.faults : ['（尚未填写常见故障）'],
				note: ce.note || '',
			};
		}
		var hay = haystackOf(comp);
		var i;
		var pref0 = prefixOf(comp.designator);
		var isIcPref = !!(pref0 && IC_PREFIX.test(pref0));
		var pnText = upper([comp.name, comp.value].join(' '));
		var isProtect = PROTECT_DEVICE_RE.test(pnText);
		for (i = 0; i < PART_RULES.length; i++) {
			var pr = PART_RULES[i];
			if (POWER_IC_RULE_IDS[pr.id] && ((pref0 && NON_IC_PREFIX.test(pref0)) || isProtect)) continue;
			if (isIcPref && IC_SKIP_RULE_IDS[pr.id]) continue;
			if (pr.match.test(hay)) { lastBasis = '内置规则：' + pr.label + '（按位号/型号/立创属性关键词匹配）'; return pr; }
		}
		// 1) 晶振位号（Y/X/XTAL/OSC）：封装或名称里带晶振特征时归入具体“晶振/振荡器”规则（haystack 已不含 footprint，这里单独看）
		if (/^(Y|X|XTAL|OSC)$/.test(pref0) && /CRYSTAL|XTAL|HC-?49|3225|5032|OSC/i.test(upper(comp.footprint) + ' ' + upper(comp.name) + ' ' + upper(comp.value))) {
			var cr0 = ruleById('crystal');
			if (cr0) { lastBasis = '晶振位号 + 封装/名称晶振特征'; return cr0; }
		}
		// 2) 常规规则没命中：芯片类位号（或没写位号）再看立创名称/描述里的功能关键词
		if (isIcPref || !pref0) {
			var kwr = keywordRuleFor(comp, isIcPref);
			if (kwr) return kwr;
		}
		// 2) 前缀匹配：优先用位号前缀匹配（对 U/R/C 等更准确）
		var pref = pref0;
		if (pref) {
			for (i = 0; i < PREFIX_RULES.length; i++) {
				var r = PREFIX_RULES[i];
				if (r.id !== 'other-generic' && r.match.test(pref + '9')) { lastBasis = '位号前缀 ' + pref + ' → ' + r.label; return r; }
			}
		}
		for (i = 0; i < PREFIX_RULES.length; i++) {
			if (PREFIX_RULES[i].match.test(hay)) { lastBasis = '位号/属性匹配 → ' + PREFIX_RULES[i].label; return PREFIX_RULES[i]; }
		}
		lastBasis = '通用兜底（规则库未命中）';
		return PREFIX_RULES[PREFIX_RULES.length - 1];
	}

	/**
	 * 分类：返回 { catId, catLabel, color, ruleId, label }
	 */
	function classifyComponent(comp) {
		var rule = findRule(comp || {});
		var cat = CAT_MAP[rule.cat] || CAT_MAP.other;
		return {
			catId: cat.id,
			catLabel: cat.label,
			catShort: cat.short,
			color: cat.color,
			ruleId: rule.id,
			partType: rule.label,
			custom: !!rule.custom,
			basis: lastBasis,
		};
	}

	function guessPinRole(pin, rule) {
		var num = String(pin.number === undefined ? '' : pin.number);
		if (rule && rule.pinMap && rule.pinMap[num]) return rule.pinMap[num];
		var net = upper(pin.net);
		if (!net) return '未连接/孤岛';
		if (/^(GND|AGND|DGND|PGND|EARTH|VSS|0V)/.test(net) || /GND/.test(net)) return '地（GND）';
		if (/VCC|VDD|VIN|VBAT|VREF|VREG|3V3|3\.3V|5V|12V|24V|V_?BUS|VBUS|PWR/.test(net)) return '电源（' + pin.net + '）';
		if (/RESET|NRST|RST|BOOT/.test(net)) return '复位/启动';
		if (/SWD|SWCLK|SWDIO|TXD|RXD|TX|RX|SCL|SDA|MISO|MOSI|SCK|CS|CAN|USB|D\+|D\-|DP|DM|CLK|SDA|SCL/.test(net)) return '信号（' + pin.net + '）';
		return pin.net || '—';
	}

	// 网络线索推理：按引脚所连网络名判断这个元件接的是什么总线/电源，给维修判断和 AI 讲解提供依据
	// （尤其对规则库没认出来的通用集成电路，给出“可能是哪类芯片”的线索）
	function inferNetHints(comp, ruleId) {
		var pins = (comp && Array.isArray(comp.pins)) ? comp.pins : [];
		var nets = [];
		for (var i = 0; i < pins.length; i++) {
			var n = upper(pins[i] && pins[i].net);
			if (n && n !== 'NC' && nets.indexOf(n) < 0) nets.push(n);
		}
		var hints = [];
		if (!nets.length) return hints;
		var has = function (re) { for (var k = 0; k < nets.length; k++) if (re.test(nets[k])) return true; return false; };
		var usbData = has(/USB.*(D\+|D-|DP|DM)|^D\+$|^D-$|^DP$|^DM$|^USBD[+-]$/);
		var vbus = has(/VBUS|USB.*5V/);
		var cc = has(/^CC[12]$|CC1|CC2/);
		var i2c = has(/SCL/) && has(/SDA/);
		var uart = has(/TXD|UART.*TX|(^|_)TX($|_)/) && has(/RXD|UART.*RX|(^|_)RX($|_)/);
		var swd = has(/SWDIO|SWCLK|SWD_/);
		var spi = (has(/MOSI/) || has(/MISO/)) && has(/SCK|SCLK/);
		var xtal = has(/XTAL|OSCIN|OSCOUT|^XIN|^XOUT/);
		var reset = has(/NRST|(^|_)RST($|_)|RESET/);
		var can = has(/CANH|CANL/);
		var hdmi = has(/TMDS|HDMI/);
		var powerNets = [];
		for (var q = 0; q < nets.length; q++) {
			if (/^(VCC|VDD|VIN|VBAT|VREG|3V3|5V|12V|24V|AVDD|DVDD|PVDD|V_?SYS|VDDIO|VCCA|VCCIO|V_?BUS|VBUS)/.test(nets[q])) powerNets.push(nets[q]);
		}
		if (usbData) hints.push('USB 差分数据线（D+ / D−）');
		if (vbus) hints.push('USB 电源（VBUS）');
		if (cc) hints.push('Type-C 配置通道（CC1 / CC2）');
		if (i2c) hints.push('I2C 总线（SCL / SDA）');
		if (uart) hints.push('串口 UART（TX / RX）');
		if (swd) hints.push('SWD 调试接口（SWDIO / SWCLK）');
		if (spi) hints.push('SPI 总线（MOSI / MISO / SCK）');
		if (xtal) hints.push('晶振 / 时钟引脚（XTAL / OSC）');
		if (reset) hints.push('复位 / 使能引脚（RST / EN）');
		if (can) hints.push('CAN 总线（CANH / CANL）');
		if (hdmi) hints.push('HDMI / TMDS 差分线');
		if (powerNets.length) hints.push('供电网络：' + powerNets.slice(0, 4).join('、'));
		if (has(/GND|VSS/)) hints.push('接地（GND / VSS）');
		// 通用集成电路（没匹配到具体功能规则）的网络推断
		if (ruleId === 'ic-generic' || ruleId === 'other-generic') {
			if (usbData && (vbus || cc)) hints.push('推理：网络上有 USB 差分线' + (cc ? '与 Type-C CC 通道' : (vbus ? '与 VBUS' : '')) + '，可能是 USB 接口 / 集线器 / 受电或桥接类芯片，建议对照数据手册确认具体功能。');
			else if (usbData) hints.push('推理：网络上有 USB 差分数据线，可能是 USB 接口 / 桥接 / 保护类器件。');
			else if (swd) hints.push('推理：网络上有 SWD 调试接口，可能是主控 MCU / SoC。');
			else if (i2c) hints.push('推理：网络上有 I2C 总线（SCL / SDA），可能是传感器、EEPROM、电源管理或接口扩展类芯片。');
			else if (xtal && reset) hints.push('推理：网络上有晶振 / 时钟与复位引脚，可能是主控 MCU 或专用控制器。');
			else if (can) hints.push('推理：网络上有 CAN 总线，可能是 CAN 收发器或带 CAN 的控制器。');
		}
		return hints;
	}

	/**
	 * 生成单个元件的完整解剖信息（作用 + 辅助判断 + 常见故障 + 引脚）
	 */
	function buildDiagnosis(comp) {
		comp = comp || {};
		var rule = findRule(comp);
		var basis0 = lastBasis;
		var netHints = inferNetHints(comp, rule.id);
		var cat = CAT_MAP[rule.cat] || CAT_MAP.other;
		var rawPins = Array.isArray(comp.pins) ? comp.pins : [];
		var pins = [];
		for (var i = 0; i < rawPins.length; i++) {
			var p = rawPins[i] || {};
			pins.push({
				number: p.number !== undefined ? String(p.number) : String(p.padNumber || ''),
				net: p.net !== undefined ? String(p.net) : '',
				x: typeof p.x === 'number' ? p.x : null,
				y: typeof p.y === 'number' ? p.y : null,
				role: guessPinRole({ number: p.number !== undefined ? p.number : p.padNumber, net: p.net }, rule),
			});
		}
		// 按数字优先、字母后缀排序，便于阅读
		pins.sort(function (a, b) {
			var na = parseInt(a.number, 10);
			var nb = parseInt(b.number, 10);
			if (!isNaN(na) && !isNaN(nb) && na !== nb) return na - nb;
			return a.number.localeCompare(b.number);
		});

		var checks = (rule.checks || []).slice();
		var faults = (rule.faults || []).slice();
		var notes = [];
		if (rule.note) notes.push(rule.note);
		var layer = String(comp.layer === undefined ? '' : comp.layer);
		if (comp.layer === 2 || /back|bottom/i.test(layer)) notes.push('该元件位于板子背面，测量时注意翻面与镜像丝印。');
		// 立创元件库信息：立创名称 / 描述用于界面展示（部分原理图只保留了立创编号或固定属性模板，没有直接给出能理解功能的型号说明）
		var lcscName = propField(comp.props, 'LCSC Part Name');
		var lcscDesc = propField(comp.props, 'Description');
		// 立创元件库在线补全（面板通过 EDA 的 lib_Device.getByLcscIds 按立创 C 编号读取，缓存在本机）
		var lib = (comp.lcscLib && typeof comp.lcscLib === 'object') ? comp.lcscLib : null;
		var libName = lib && lib.name ? String(lib.name).trim() : '';
		var libDesc = lib && lib.description ? String(lib.description).trim() : '';
		var sup = String(comp.supplierId || (lib && lib.supplierId) || '').trim();
		if (!lcscName && libName) lcscName = libName;
		if (libDesc && lcscDesc === libDesc) lcscDesc = '';
		var lcscUrl = /^C\d+$/i.test(sup) ? ('https://www.lcsc.com/product-detail/' + sup.toUpperCase() + '.html') : '';
		var dsUrl = String(propField(comp.props, 'Datasheet') || (lib && lib.datasheet) || '').trim();
		if (!/^https?:\/\//i.test(dsUrl)) dsUrl = '';

		return {
			id: comp.id || '',
			primitiveId: comp.primitiveId || comp.id || '',
			designator: comp.designator || '(无位号)',
			name: comp.name || comp.value || libName || '',
			footprint: comp.footprint || '',
			manufacturer: comp.manufacturer || (lib && lib.manufacturer) || '',
			manufacturerId: comp.manufacturerId || (lib && lib.manufacturerId) || '',
			supplierId: sup,
			lcscName: lcscName,
			lcscDescription: lcscDesc,
			lcscLib: !!(libName || libDesc),
			lcscLibName: libName,
			lcscLibDescription: libDesc,
			lcscUrl: lcscUrl,
			datasheetUrl: dsUrl,
			basis: basis0,
			netHints: netHints,
			custom: !!rule.custom,
			layer: comp.layer,
			layerText: (comp.layer === 2 || /back|bottom/i.test(layer)) ? '底层' : '顶层',
			x: typeof comp.x === 'number' ? comp.x : null,
			y: typeof comp.y === 'number' ? comp.y : null,
			rotation: typeof comp.rotation === 'number' ? comp.rotation : 0,
			catId: cat.id,
			catLabel: cat.label,
			color: cat.color,
			ruleId: rule.id,
			partType: rule.label,
			purpose: rule.purpose,
			checks: checks,
			faults: faults,
			notes: notes,
			tips: LAYERED_TIPS,
			pins: pins,
		};
	}

	/**
	 * 汇总整板信息
	 */
	function analyzeBoard(components) {
		var list = Array.isArray(components) ? components : [];
		var byCat = {};
		var nets = {};
		var i, j;
		for (i = 0; i < CATEGORIES.length; i++) byCat[CATEGORIES[i].id] = 0;
		for (i = 0; i < list.length; i++) {
			var c = list[i] || {};
			var cls = classifyComponent(c);
			byCat[cls.catId] = (byCat[cls.catId] || 0) + 1;
			var pins = c.pins || [];
			for (j = 0; j < pins.length; j++) {
				var net = pins[j] && pins[j].net;
				if (net) nets[String(net)] = true;
			}
		}
		var groups = [];
		for (i = 0; i < CATEGORIES.length; i++) {
			var cat = CATEGORIES[i];
			if (byCat[cat.id] > 0) groups.push({ id: cat.id, label: cat.label, short: cat.short, color: cat.color, count: byCat[cat.id] });
		}
		return {
			total: list.length,
			netCount: Object.keys(nets).length,
			byCat: byCat,
			groups: groups,
		};
	}

	/**
	 * 生成“可复制”的纯文本判断摘要
	 */
	function formatSummary(diag) {
		if (!diag) return '';
		var lines = [];
		lines.push('【' + diag.designator + '】' + (diag.name || '') + ' · ' + diag.partType + '（' + diag.catLabel + '）');
		lines.push('作用：' + diag.purpose);
		if (diag.basis) lines.push('识别依据：' + diag.basis);
		if (diag.netHints && diag.netHints.length) lines.push('网络线索：' + diag.netHints.join('；'));
		if (diag.datasheetUrl) lines.push('数据手册：' + diag.datasheetUrl);
		if (diag.checks && diag.checks.length) {
			lines.push('辅助判断：');
			for (var i = 0; i < diag.checks.length; i++) lines.push('  ' + (i + 1) + '. ' + diag.checks[i]);
		}
		if (diag.faults && diag.faults.length) {
			lines.push('常见故障：');
			for (var k = 0; k < diag.faults.length; k++) lines.push('  - ' + diag.faults[k]);
		}
		if (diag.pins && diag.pins.length) {
			var p = [];
			for (var m = 0; m < diag.pins.length; m++) {
				p.push('#' + diag.pins[m].number + ' ' + (diag.pins[m].net || 'NC') + '（' + diag.pins[m].role + '）');
			}
			lines.push('引脚：' + p.join('；'));
		}
		lines.push('提示：以上为通用工程经验，具体以器件手册与实测为准。');
		return lines.join('\n');
	}

	// ------------------------------------------------------------------
	// 网络索引 / 同网络追踪
	// ------------------------------------------------------------------
	function indexNets(components) {
		var list = Array.isArray(components) ? components : [];
		var map = {};
		for (var i = 0; i < list.length; i++) {
			var c = list[i] || {};
			var cls = classifyComponent(c);
			var pins = Array.isArray(c.pins) ? c.pins : [];
			for (var j = 0; j < pins.length; j++) {
				var p = pins[j] || {};
				var net = p.net ? String(p.net) : '';
				if (!net) continue;
				if (!map[net]) map[net] = { name: net, pins: [] };
				var num = p.number !== undefined ? p.number : p.padNumber;
				map[net].pins.push({
					designator: c.designator || '(无位号)',
					pin: num !== undefined && num !== null ? String(num) : '',
					net: net,
					x: typeof p.x === 'number' ? p.x : null,
					y: typeof p.y === 'number' ? p.y : null,
					partType: cls.partType,
					catId: cls.catId,
					catLabel: cls.catLabel,
					color: cls.color,
					compIndex: i,
				});
			}
		}
		return map;
	}

	function traceNet(components, net) {
		var idx = indexNets(components);
		var info = idx[String(net)];
		if (!info) return { net: String(net), pins: [], comps: [], pinCount: 0, compCount: 0 };
		var comps = [];
		var seen = {};
		for (var i = 0; i < info.pins.length; i++) {
			var d = info.pins[i].designator;
			if (!seen[d]) { seen[d] = true; comps.push(d); }
		}
		return { net: String(net), pins: info.pins.slice(), comps: comps, pinCount: info.pins.length, compCount: comps.length };
	}

	// ------------------------------------------------------------------
	// 辅助判断步骤 → 对应焊盘（用于画布标注）
	// 返回与 checks 等长的数组：[{ step, pins:[脚号], nets:[网络名], matched:bool }]
	// ------------------------------------------------------------------
	var STEP_HINT_RULES = [
		{ re: /复位|NRST|RST|RESET/i, pin: function (p) { return /RESET|NRST|RST/i.test((p.role || '') + ' ' + (p.net || '')); } },
		{ re: /地\b|GND|VSS/i, pin: function (p) { return /地/.test(p.role || '') || /^(GND|AGND|DGND|PGND|VSS|0V)/i.test(p.net || ''); } },
		{ re: /晶振|时钟|起振|XTAL|OSC/i, pin: function (p) { return /XTAL|OSC|CLK|XI|XO/i.test(p.net || '') || /时钟|晶振/.test(p.role || ''); } },
		{ re: /BOOT|启动|下载|烧录|SWD|JTAG|ISP/i, pin: function (p) { return /BOOT|SWD|SWCLK|SWDIO|TXD|RXD|ISP/i.test((p.net || '') + ' ' + (p.role || '')); } },
		{ re: /输入|VIN|V_?BUS|VBUS/i, pin: function (p) { return /VIN|VBUS|IN\b|输入/i.test((p.role || '') + ' ' + (p.net || '')); } },
		{ re: /输出|VOUT/i, pin: function (p) { return /VOUT|OUT\b|输出/i.test((p.role || '') + ' ' + (p.net || '')); } },
		{ re: /使能|EN\b/i, pin: function (p) { return /(^|[^A-Z])EN([^A-Z]|$)/i.test((p.net || '') + ' ' + (p.role || '')); } },
		{ re: /反馈|FB|分压/i, pin: function (p) { return /(^|[^A-Z])FB([^A-Z]|$)/i.test((p.net || '') + ' ' + (p.role || '')); } },
		{ re: /CANH|CANL|终端|CAN总线/i, pin: function (p) { return /CANH|CANL/i.test(p.net || ''); } },
		{ re: /D\+|D-|DP|DM|USB/i, pin: function (p) { return /D\+|D-|DP|DM|USB/i.test((p.net || '') + ' ' + (p.role || '')); } },
		{ re: /TXD|RXD|TX\b|RX\b|串口/i, pin: function (p) { return /TXD|RXD|TX\b|RX\b/i.test(p.net || ''); } },
		{ re: /SCL|SDA|I2C/i, pin: function (p) { return /SCL|SDA/i.test(p.net || ''); } },
		{ re: /PROG|充电电流/i, pin: function (p) { return /PROG/i.test((p.net || '') + ' ' + (p.role || '')); } },
		{ re: /BAT|电池/i, pin: function (p) { return /BAT/i.test((p.net || '') + ' ' + (p.role || '')); } },
		{ re: /电源脚|供电|VCC|VDD|电源/i, pin: function (p) { return /^电源/.test(p.role || '') || /VCC|VDD|VBAT/i.test(p.net || ''); } },
	];

	function stepTextMatchesToken(text, token) {
		if (!token) return false;
		var up = upper(text), t = upper(token);
		if (t.length >= 3) return up.indexOf(t) >= 0;
		var re = new RegExp('(^|[^A-Z0-9])' + t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '([^A-Z0-9]|$)');
		return re.test(up);
	}

	function mapStepsToPins(diag) {
		var checks = (diag && diag.checks) || [];
		var pins = (diag && diag.pins) || [];
		var out = [];
		for (var i = 0; i < checks.length; i++) {
			var text = String(checks[i] || '');
			var hit = {};
			var k, p;
			// 1) 直接按网络名/脚号/角色关键词匹配
			for (k = 0; k < pins.length; k++) {
				p = pins[k];
				var net = String(p.net || '');
				var role = String(p.role || '');
				if (net && stepTextMatchesToken(text, net)) { hit[p.number] = true; continue; }
				// 角色里的英文代号（VIN/VOUT/EN/FB/SW…）
				var toks = (role + ' ' + net).toUpperCase().match(/[A-Z][A-Z0-9+_\-]{1,}/g) || [];
				for (var t = 0; t < toks.length; t++) {
					if (toks[t].length >= 2 && stepTextMatchesToken(text, toks[t])) { hit[p.number] = true; break; }
				}
			}
			// 2) 语义提示规则
			if (!Object.keys(hit).length) {
				for (var r = 0; r < STEP_HINT_RULES.length; r++) {
					if (!STEP_HINT_RULES[r].re.test(text)) continue;
					for (k = 0; k < pins.length; k++) {
						try { if (STEP_HINT_RULES[r].pin(pins[k])) hit[pins[k].number] = true; } catch (e) {}
					}
					if (Object.keys(hit).length) break;
				}
			}
			var nums = Object.keys(hit).slice(0, 6);
			var nets = [];
			for (k = 0; k < nums.length; k++) {
				for (var q = 0; q < pins.length; q++) {
					if (String(pins[q].number) === String(nums[k]) && pins[q].net && nets.indexOf(pins[q].net) < 0) nets.push(pins[q].net);
				}
			}
			out.push({ step: i, pins: nums, nets: nets, matched: nums.length > 0 });
		}
		return out;
	}

	// ------------------------------------------------------------------
	// 电源树与上电测量顺序
	// ------------------------------------------------------------------
	function voltageFromPart(name) {
		var s = upper(name).replace(/\(.*?\)/g, ' ').replace(/\s+/g, ' ').trim();
		// 电压后缀必须位于型号末尾：AMS1117-3.3 / LM2596-5.0 / MP1584-3.3V；避免把 USBLC6-2SC6 的 "-2" 当成 2V
		var head = s.split('/')[0].trim();
		var m = /[-_ ](\d{1,2}(?:\.\d{1,2})?)\s*V?\s*$/.exec(head);
		if (m) {
			var v = parseFloat(m[1]);
			if (v >= 0.5 && v <= 36) return v;
		}
		// 兼容 78M05 / 78L05 / 7805 这类传统命名
		m = /\b(?:78|79)L?M?(\d{2})\b/.exec(head);
		if (m) { var v2 = parseInt(m[1], 10); if (v2 >= 5 && v2 <= 36) return v2; }
		return null;
	}

	function voltageFromNetName(net) {
		var n = upper(net);
		if (/VBUS|USB_?5V|VUSB/.test(n)) return 5;
		if (/VBAT/.test(n)) return 3.7;
		var m = /(?:^|[^0-9A-Z])(\d)[V\.](\d)(?!\d)/.exec(n);
		if (m) return parseFloat(m[1] + '.' + m[2]);
		m = /(?:^|[^0-9A-Z])(\d{1,2})V(?![0-9])/.exec(n);
		if (m) { var v = parseInt(m[1], 10); if (v >= 1 && v <= 48) return v; }
		return null;
	}

	function isGroundNet(net) {
		return /^(GND|AGND|DGND|PGND|EARTH|VSS|VSSA|0V)/i.test(upper(net)) || /GND|VSS/i.test(upper(net));
	}

	function isPowerNetName(net) {
		if (!net || isGroundNet(net)) return false;
		return voltageFromNetName(net) !== null || /^(VCC|VDD|VIN|VBUS|VBAT|AVDD|DVDD|VREF|PWR|V_)/i.test(upper(net));
	}

	function fmtVolt(v) { return (Math.round(v * 100) / 100) + 'V'; }

	// 电感规则：PART_RULES 的 inductor 与 PREFIX_RULES 兜底的 inductor-generic 视为同一类
	function isInductorRule(ruleId) {
		return ruleId === 'inductor' || ruleId === 'inductor-generic';
	}

	// 保险丝方向打分：连接器输入口 > 网络名（VIN/VBUS/USB/DCIN…）> 引脚顺序
	// 返回 { inNet, outNet }；引脚顺序反了也不会把层级倒挂
	function inputScoreOf(net, inputNets) {
		if (!net) return 0;
		var s = 0;
		if (inputNets && inputNets[net]) s += 5;
		if (/^(VIN|VBUS|V_BUS|DCIN|DC_IN|USB|ADAPTER|PWR_IN|V_IN)/i.test(net)) s += 4;
		if (/(^|_)(VIN|VBUS|USB|DCIN|ADAPTER|PWRIN)($|_|\d)/i.test(net)) s += 2;
		if (/^(VOUT|VSYS|VCC|VDD|SYS|OUT)/i.test(net)) s -= 3;
		if (/(^|_)(VOUT|VCC|VDD|VSYS|SYS)($|_|\d)/i.test(net)) s -= 2;
		return s;
	}
	function fuseDirection(netA, netB, inputNets) {
		var sA = inputScoreOf(netA, inputNets), sB = inputScoreOf(netB, inputNets);
		if (sB > sA) return { inNet: netB, outNet: netA };
		return { inNet: netA, outNet: netB };
	}

	function buildPowerTree(components) {
		var list = Array.isArray(components) ? components : [];
		var i, j;
		var diags = [], classes = [];
		for (i = 0; i < list.length; i++) {
			diags.push(buildDiagnosis(list[i]));
			classes.push(classifyComponent(list[i]));
		}
		function pinNets(d) {
			var out = [];
			for (var k = 0; k < d.pins.length; k++) {
				var n = d.pins[k].net;
				if (n && !isGroundNet(n) && out.indexOf(n) < 0) out.push(String(n));
			}
			return out;
		}
		function roleNets(d, re) {
			var out = [];
			for (var k = 0; k < d.pins.length; k++) {
				var p = d.pins[k];
				if (!p.net || isGroundNet(p.net)) continue;
				if (re.test(String(p.role || '') + ' ' + String(p.net || ''))) {
					if (out.indexOf(p.net) < 0) out.push(String(p.net));
				}
			}
			return out;
		}
		var regs = [];    // 稳压/转换器
		var fuses = [];   // 保险/自恢复保险
		var inductors = []; // {designator, a, b}
		var inputNets = {}; // 连接器引出的电源网络（判定保险丝方向用）
		// 预扫描 1：先收集连接器引出的电源网络，作为“谁在上游”的判断依据
		for (i = 0; i < list.length; i++) {
			var icls = classes[i];
			if (icls.ruleId !== 'connector' && icls.ruleId !== 'connector-generic') continue;
			var icn = pinNets(diags[i]);
			for (j = 0; j < icn.length; j++) if (isPowerNetName(icn[j])) inputNets[icn[j]] = true;
		}
		// 预扫描 2：电感 / 保险，保证稳压器解析 SW 节点时能找到续流电感
		// 保险方向不按引脚顺序硬取，先用「连接器输入口 → 网络名」定方向，避免脚号反了层级倒挂
		for (i = 0; i < list.length; i++) {
			var pd = diags[i], pcls = classes[i];
			if (isInductorRule(pcls.ruleId)) {
				var pn2 = pinNets(pd);
				if (pn2.length >= 2) inductors.push({ designator: pd.designator, a: pn2[0], b: pn2[1] });
			} else if (pcls.ruleId === 'fuse') {
				var pn3 = pinNets(pd);
				if (pn3.length >= 2) {
					var fdir = fuseDirection(pn3[0], pn3[1], inputNets);
					fuses.push({ designator: pd.designator, label: pd.partType, inNet: fdir.inNet, outNet: fdir.outNet });
				}
			}
		}
		for (i = 0; i < list.length; i++) {
			var d = diags[i], cls = classes[i];
			var rid = cls.ruleId;
			if (isInductorRule(rid) || rid === 'fuse') continue;
			// 保护器件（TVS/压敏）归「保护器件、连接器、负载」环节统一处理
			if (rid === 'tvs-zener' || rid === 'varistor') continue;
			if (rid !== 'ldo' && rid !== 'dcdc-buck' && rid !== 'charge') continue;
			// 稳压/充电 IC 只认 IC 位号前缀（U/IC/VR/REG/PS…），避免电阻等被误当稳压器
			var rp = prefixOf(d.designator);
			if (rp && !/^(U|IC|VR|REG|PS|PU|DC|LDO|PMIC|PWR)/.test(rp)) continue;

			var pNets = pinNets(d);
			if (!pNets.length) continue;
			var inNet = '', outNet = '', swNet = '', outV = null, vText = '';
			if (rid === 'ldo') {
				var li = roleNets(d, /VIN|IN\b|输入/i);
				var lo = roleNets(d, /VOUT|OUT\b|输出/i);
				inNet = li[0] || '';
				outNet = lo[0] || '';
				if (!inNet || !outNet) {
					// 兜底：按网络名电压高低排序，输入取较高者，输出取较低者
					var sorted = pNets.slice().sort(function (a, b) { return (voltageFromNetName(b) || 0) - (voltageFromNetName(a) || 0); });
					if (!inNet) inNet = sorted[0];
					if (!outNet) {
						for (var s2 = 0; s2 < sorted.length; s2++) { if (sorted[s2] !== inNet) { outNet = sorted[s2]; break; } }
					}
				}
				outV = voltageFromPart(d.name) || voltageFromPart(d.manufacturerId);
				if (outV === null) outV = voltageFromNetName(outNet);
				if (outV !== null) vText = fmtVolt(outV);
				else if (/ADJ/i.test(d.name)) vText = 'ADJ 可调（1.25V×(1+R2/R1)）';
				else vText = '按型号确认';
			} else if (rid === 'dcdc-buck') {
				var sw = roleNets(d, /SW|LX|PH|SWITCH|VSW/i);
				swNet = sw[0] || '';
				for (j = 0; j < inductors.length && !outNet; j++) {
					if (inductors[j].a === swNet) outNet = inductors[j].b;
					else if (inductors[j].b === swNet) outNet = inductors[j].a;
				}
				var vo = roleNets(d, /VOUT|OUT\b/i);
				if (!outNet) outNet = vo[0] || '';
				if (!outNet) {
					for (j = 0; j < pNets.length; j++) {
						if (pNets[j] !== swNet && isPowerNetName(pNets[j]) && pNets[j] !== inNet) { outNet = pNets[j]; break; }
					}
				}
				var vi = roleNets(d, /VIN|IN\b/i);
				inNet = vi[0] || '';
				if (!inNet) {
					var best = -1;
					for (j = 0; j < pNets.length; j++) {
						if (pNets[j] === outNet || pNets[j] === swNet) continue;
						var vv = voltageFromNetName(pNets[j]);
						if (vv !== null && vv > best && isPowerNetName(pNets[j])) { best = vv; inNet = pNets[j]; }
					}
				}
				if (!inNet) inNet = pNets.filter(function (n) { return n !== outNet && n !== swNet; })[0] || '';
				outV = voltageFromNetName(outNet);
				vText = outV !== null ? (fmtVolt(outV) + '（按网络名，需结合 FB 分压核对）') : '可调（VFB×(1+R上/R下)）';
			} else if (rid === 'charge') {
				inNet = (roleNets(d, /VIN|VBUS|IN\b|输入/i)[0]) || pNets[0] || '';
				outNet = (roleNets(d, /BAT|电池/i)[0]) || pNets.filter(function (n) { return n !== inNet; })[0] || '';
				vText = '4.2V（锂电充满）';
			}
			regs.push({
				designator: d.designator, kind: rid, label: d.partType,
				inNet: inNet, outNet: outNet, swNet: swNet, outV: outV, voltageText: vText,
			});
		}

		// 建立电源网络节点
		var railMap = {};
		function ensureRail(net) {
			if (!railMap[net]) {
				railMap[net] = {
					net: net,
					voltage: voltageFromNetName(net),
					sources: [], feeders: [], protections: [], loads: [],
				};
			}
			return railMap[net];
		}
		// 稳压器：确保输入/输出网络都建节点，并挂 feeder
		for (i = 0; i < regs.length; i++) {
			var r = regs[i];
			if (r.outNet) {
				var ro = ensureRail(r.outNet);
				ro.feeders.push({ designator: r.designator, kind: r.kind, label: r.label, from: r.inNet, voltageText: r.voltageText });
			}
			if (r.inNet) ensureRail(r.inNet);
		}
		// 保险：inNet -> outNet
		var fuseEdges = [];
		for (i = 0; i < fuses.length; i++) {
			var f = fuses[i];
			if (!isPowerNetName(f.inNet) && !isPowerNetName(f.outNet)) continue;
			ensureRail(f.inNet);
			var fo = ensureRail(f.outNet);
			fo.feeders.push({ designator: f.designator, kind: 'fuse', label: f.label, from: f.inNet, voltageText: '' });
			fuseEdges.push({ from: f.inNet, to: f.outNet, designator: f.designator, label: f.label });
		}
		// 保护器件、连接器、负载
		for (i = 0; i < list.length; i++) {
			var dd = diags[i], cl = classes[i];
			if (cl.ruleId === 'ldo' || cl.ruleId === 'dcdc-buck' || cl.ruleId === 'charge' || cl.ruleId === 'fuse' || isInductorRule(cl.ruleId)) continue;
			var nn = pinNets(dd);
			for (j = 0; j < nn.length; j++) {
				var netName = nn[j];
				if (!isPowerNetName(netName)) continue;
				var rail = ensureRail(netName);
				if ((cl.ruleId === 'connector' || cl.ruleId === 'connector-generic') && !/^(TP|MH|FID)/.test(prefixOf(dd.designator))) {
					rail.sources.push({ designator: dd.designator, label: dd.partType + (dd.name ? ' ' + dd.name : '') });
				} else if (cl.ruleId === 'tvs-zener' || cl.ruleId === 'varistor') {
					rail.protections.push({ designator: dd.designator, label: dd.partType });
				} else if (cl.catId !== 'passive' && cl.ruleId !== 'testpoint' && cl.ruleId !== 'switch') {
					if (!rail.loads.some(function (x) { return x.designator === dd.designator; })) {
						rail.loads.push({ designator: dd.designator, label: dd.partType });
					}
				}
			}
		}
		// 深度：从没有上游 feeder 的网络出发 BFS
		var rails = Object.keys(railMap).map(function (k) { return railMap[k]; }).filter(function (r) {
			return r.feeders.length || r.sources.length || r.protections.length || r.loads.length >= 2;
		});
		var byNet = railMap;
		for (i = 0; i < rails.length; i++) rails[i].depth = -1;
		var queue = [];
		for (i = 0; i < rails.length; i++) {
			if (!rails[i].feeders.length) { rails[i].depth = 0; queue.push(rails[i]); }
		}
		// 兜底：全是环时从第一个开始
		if (!queue.length && rails.length) { rails[0].depth = 0; queue.push(rails[0]); }
		while (queue.length) {
			var cur = queue.shift();
			for (i = 0; i < regs.length; i++) {
				var rg = regs[i];
				if (rg.inNet === cur.net && rg.outNet && byNet[rg.outNet] && byNet[rg.outNet].depth < 0) {
					byNet[rg.outNet].depth = cur.depth + 1; queue.push(byNet[rg.outNet]);
				}
			}
			for (i = 0; i < fuseEdges.length; i++) {
				if (fuseEdges[i].from === cur.net && byNet[fuseEdges[i].to] && byNet[fuseEdges[i].to].depth < 0) {
					byNet[fuseEdges[i].to].depth = cur.depth + 1; queue.push(byNet[fuseEdges[i].to]);
				}
			}
		}
		for (i = 0; i < rails.length; i++) { if (rails[i].depth < 0) rails[i].depth = 0; }
		rails.sort(function (a, b) {
			if (a.depth !== b.depth) return a.depth - b.depth;
			var va = a.voltage === null ? -1 : a.voltage, vb = b.voltage === null ? -1 : b.voltage;
			return vb - va;
		});
		// 上电测量顺序
		var steps = [];
		for (i = 0; i < rails.length; i++) {
			var rl = rails[i];
			var vText2 = rl.voltage !== null ? '约 ' + fmtVolt(rl.voltage) : '电压未知（按网络名无法判断）';
			// 若 feeder 是稳压器，优先用其带出来的电压说明
			for (j = 0; j < rl.feeders.length; j++) {
				var fdk = rl.feeders[j].kind;
				if (rl.feeders[j].voltageText && (fdk === 'ldo' || fdk === 'charge' || (fdk === 'dcdc-buck' && rl.voltage === null))) {
					vText2 = rl.feeders[j].voltageText; break;
				}
			}
			var srcText = '';
			if (rl.sources.length) srcText = ' 输入口：' + rl.sources.map(function (s) { return s.designator; }).join('/');
			var feedText = '';
			if (rl.feeders.length) {
				feedText = ' ← ' + rl.feeders.map(function (fd) {
					return fd.designator + ' ' + fd.label + (fd.from ? '（' + fd.from + ' → ' + rl.net + '）' : '');
				}).join('；');
			}
			var loadText = rl.loads.length ? ' 负载：' + rl.loads.slice(0, 6).map(function (l) { return l.designator; }).join(' ') + (rl.loads.length > 6 ? ' 等' + rl.loads.length + '个' : '') : '';
			var locDes = '';
			if (rl.feeders.length) locDes = rl.feeders[rl.feeders.length - 1].designator;
			else if (rl.sources.length) locDes = rl.sources[0].designator;
			else if (rl.loads.length) locDes = rl.loads[0].designator;
			steps.push({
				step: i + 1,
				net: rl.net,
				voltageText: vText2,
				text: '量 ' + rl.net + '（' + vText2 + '）' + srcText + feedText + loadText,
				designator: locDes,
				depth: rl.depth,
			});
		}
		var warnings = [];
		if (!regs.length) warnings.push('未识别到稳压器（LDO/DC-DC/充电管理）：电源树仅按网络名列出电源网络。');
		if (!steps.length) warnings.push('未识别到电源网络（VCC/VDD/3V3/5V 等）。');
		return { rails: rails, steps: steps, regs: regs, warnings: warnings };
	}

	// ------------------------------------------------------------------
	// 整板诊断报告（Markdown 维修工单）：含已测进度、维修备注、电源树与板图文件名
	// opts = { boardName, generatedAt, progress:{设计位号:{steps:{步号:1}, note:''}}, imageName, version }
	// ------------------------------------------------------------------
	function catOrderIndex(catId) {
		for (var i = 0; i < CATEGORIES.length; i++) if (CATEGORIES[i].id === catId) return i;
		return 99;
	}
	function cutText(s, n) {
		s = String(s === undefined || s === null ? '' : s).replace(/\s+/g, ' ').trim();
		return s.length > n ? s.slice(0, n - 1) + '…' : s;
	}
	function fmtDateTime(d) {
		function p(n) { return (n < 10 ? '0' : '') + n; }
		return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate()) + ' ' + p(d.getHours()) + ':' + p(d.getMinutes());
	}

	function buildReport(components, opts) {
		opts = opts || {};
		var list = Array.isArray(components) ? components : [];
		var boardName = String(opts.boardName || '当前 PCB');
		var when = opts.generatedAt instanceof Date ? opts.generatedAt : new Date();
		var progress = opts.progress || {};
		var imageName = String(opts.imageName || '');
		var version = String(opts.version || '');
		var brief = opts.mode === 'brief';
		var a = analyzeBoard(list);
		var tree = buildPowerTree(list);
		var diags = [], classes = [], i, j;
		for (i = 0; i < list.length; i++) {
			diags.push(buildDiagnosis(list[i]));
			classes.push(classifyComponent(list[i]));
		}
		var order = [];
		for (i = 0; i < list.length; i++) order.push(i);
		order.sort(function (x, y) {
			var ix = catOrderIndex(classes[x].catId), iy = catOrderIndex(classes[y].catId);
			if (ix !== iy) return ix - iy;
			var dx = String(diags[x].designator || ''), dy = String(diags[y].designator || '');
			var nx = parseInt(dx.replace(/\D+/g, ''), 10), ny = parseInt(dy.replace(/\D+/g, ''), 10);
			if (isNaN(nx)) nx = 99999;
			if (isNaN(ny)) ny = 99999;
			return nx - ny || dx.localeCompare(dy);
		});
		function recOf(des) {
			var r = progress[des];
			return r && typeof r === 'object' ? r : null;
		}
		function doneSteps(des) {
			var r = recOf(des), out = [];
			if (r && r.steps) for (var k in r.steps) if (r.steps[k]) out.push(parseInt(k, 10));
			out.sort(function (x, y) { return x - y; });
			return out;
		}
		var doneTotal = 0, allTotal = 0, touched = 0;
		for (i = 0; i < diags.length; i++) {
			allTotal += diags[i].checks.length;
			var dn = doneSteps(diags[i].designator).length;
			if (dn) { doneTotal += dn; touched++; }
		}

		var L = [];
		L.push('# PCB 诊断报告 · ' + boardName);
		L.push('');
		L.push('> 生成时间：' + fmtDateTime(when) + '　工具：PCB 解剖台 · 元件作用助手' + (version ? ' v' + version : '') + '（嘉立创EDA 专业版插件）');
		L.push('');
		L.push('- 元件：**' + a.total + '** 个　网络：**' + a.netCount + '** 条　类别：**' + a.groups.length + '** 类');
		L.push('- 排查进度：**已确认 ' + doneTotal + ' / ' + allTotal + '** 步（涉及 ' + touched + ' 个元件）');
		L.push('- 适用：断电电阻/二极管档测量 + 上电电压测量；结论以器件手册与实测为准。');
		L.push('');

		// 1. 电源树
		L.push('## 1. 电源树与上电测量顺序');
		L.push('');
		if (tree.warnings.length) {
			for (i = 0; i < tree.warnings.length; i++) L.push('> ⚠ ' + tree.warnings[i]);
			L.push('');
		}
		if (tree.steps.length) {
			L.push('| 步 | 电源网络 | 预期电压 | 定位元件 | 测量要点 |');
			L.push('|---|---|---|---|---|');
			for (i = 0; i < tree.steps.length; i++) {
				var st = tree.steps[i];
				L.push('| ' + st.step + ' | ' + st.net + ' | ' + String(st.voltageText || '').replace(/\|/g, '/') + ' | ' + (st.designator || '—') + ' | ' + cutText(st.text, 90).replace(/\|/g, '/') + ' |');
			}
			L.push('');
		} else {
			L.push('未识别到电源网络（VCC/VDD/3V3/5V 等），请按原理图手工确认上电顺序。');
			L.push('');
		}
		if (tree.rails.length) {
			L.push('### 电源网络明细');
			L.push('');
			for (i = 0; i < tree.rails.length; i++) {
				var rl = tree.rails[i];
				var vTxt = rl.voltage !== null ? '≈ ' + fmtVolt(rl.voltage) : '电压未知';
				L.push('- **' + rl.net + '**（第 ' + (rl.depth + 1) + ' 级，' + vTxt + '）');
				if (rl.sources.length) L.push('  - 输入口：' + rl.sources.map(function (s0) { return s0.designator; }).join(' / '));
				if (rl.protections.length) L.push('  - 保护器件：' + rl.protections.map(function (s0) { return s0.designator + ' ' + s0.label; }).join('；'));
				if (rl.feeders.length) L.push('  - 来自：' + rl.feeders.map(function (fd) { return fd.designator + ' ' + fd.label + (fd.from ? '（' + fd.from + ' → ' + rl.net + '）' : ''); }).join('；'));
				if (rl.loads.length) L.push('  - 负载：' + rl.loads.slice(0, 10).map(function (l0) { return l0.designator; }).join(' ') + (rl.loads.length > 10 ? ' 等 ' + rl.loads.length + ' 个' : ''));
			}
			L.push('');
		}

		// 2. 逐元件排查清单
		L.push('## 2. 逐元件排查清单');
		L.push('');
		// 标了「已测异常」的元件先汇总一遍，维修时不用在 100 多个元件里翻
		var flaggedList = [];
		for (i = 0; i < order.length; i++) {
			var fIdx = order[i], fD = diags[fIdx], fRec = recOf(fD.designator);
			if (!fRec || !fRec.flag) continue;
			flaggedList.push({
				des: fD.designator,
				label: (fD.name || fD.partType || '') + '（' + fD.catLabel + '）',
				done: doneSteps(fD.designator).length,
				total: fD.checks.length,
				memo: String(fRec.note || ''),
			});
		}
		if (flaggedList.length) {
			L.push('> ⚠ **已测异常 ' + flaggedList.length + ' 个**：' + flaggedList.map(function (ff0) {
				return ff0.des + '（' + ff0.done + '/' + ff0.total + ' 步' + (ff0.memo ? '，' + cutText(ff0.memo, 40) : '') + '）';
			}).join('；'));
			L.push('');
		}
		// 精简模式把异常元件排在最前，剩下按类别/位号
		var briefOrder = order;
		if (brief && flaggedList.length) {
			briefOrder = [];
			for (i = 0; i < order.length; i++) {
				var bRec = recOf(diags[order[i]].designator);
				if (bRec && bRec.flag) briefOrder.push(order[i]);
			}
			for (i = 0; i < order.length; i++) {
				var bRec2 = recOf(diags[order[i]].designator);
				if (!(bRec2 && bRec2.flag)) briefOrder.push(order[i]);
			}
		}
		var listed = 0;
		for (i = 0; i < briefOrder.length; i++) {
			var idx = briefOrder[i];
			var d = diags[idx];
			var doneList = doneSteps(d.designator);
			var rec = recOf(d.designator);
			var memo = (rec && rec.note) || '';
			var flagged = !!(rec && rec.flag);
			// 精简模式：只写「已确认过 / 有备注 / 标了异常」的元件，其余只在速查表里出现
			if (brief && !doneList.length && !memo && !flagged) continue;
			listed++;
			L.push('### ' + (d.designator || '(无位号)') + ' · ' + (d.name || '无型号') + '（' + d.catLabel + ' · ' + d.partType + '）' + (flagged ? '　⚠ 异常' : ''));
			L.push('');
			L.push('- 作用：' + cutText(d.purpose, 160));
			if (d.basis) L.push('- 识别依据：' + d.basis);
			if (d.netHints && d.netHints.length) L.push('- 网络线索：' + d.netHints.join('；'));
			if (d.datasheetUrl) L.push('- 数据手册：' + d.datasheetUrl);
			L.push('- 进度：' + doneList.length + ' / ' + d.checks.length + ' 步已测');
			if (d.checks.length) {
				var stepMap = mapStepsToPins(d);
				for (j = 0; j < d.checks.length; j++) {
					var sm = stepMap[j] || {};
					var hint = sm.matched && sm.pins && sm.pins.length ? '　→ 焊盘 #' + sm.pins.join(' #') : '';
					L.push('- [' + (doneList.indexOf(j) >= 0 ? 'x' : ' ') + '] ' + (j + 1) + '. ' + cutText(d.checks[j], 200) + hint);
				}
			}
			if (memo) L.push('- 维修备注：' + cutText(memo, 400));
			if (d.faults && d.faults.length && (flagged || !brief)) L.push('- 常见故障：' + d.faults.slice(0, 4).map(function (f0) { return cutText(f0, 60); }).join('；'));
			L.push('');
		}
		if (brief && !listed) {
			L.push('（本次为精简导出：还没有勾选任何步骤、也没有备注或异常标记，逐件清单为空；需要全部元件的排查细节请用「导出全部」。）');
			L.push('');
		}

		// 3. 全板作用速查
		L.push('## 3. 全板作用速查');
		L.push('');
		L.push('| 位号 | 型号 | 类别 | 已测 | 作用 |');
		L.push('|---|---|---|---|---|');
		for (i = 0; i < order.length; i++) {
			var d3 = diags[order[i]];
			var rec3 = recOf(d3.designator);
			var dn3 = doneSteps(d3.designator).length;
			var mark3 = (rec3 && rec3.flag ? '⚠ ' : '') + (dn3 ? dn3 + '/' + d3.checks.length : '—');
			L.push('| ' + (d3.designator || '—') + ' | ' + (d3.name || d3.partType || '—') + ' | ' + d3.catLabel + ' | ' + mark3 + ' | ' + cutText(d3.purpose, 60).replace(/\|/g, '/') + ' |');
		}
		L.push('');

		// 4. 板图
		if (imageName) {
			L.push('## 4. 板图快照');
			L.push('');
			L.push('![' + boardName + ' 板图](' + imageName + ')');
			L.push('');
		}
		L.push('---');
		L.push('');
		L.push('※ 本报告由内置规则库（按位号前缀 + 型号关键词匹配）自动生成，用于维修定位与交接；不作为器件参数依据。');
		L.push('');
		return L.join('\n');
	}

	// 预览页（3D / 2D 预览标签）→ 找出它对应的 PCB 文档：预览页本身不是 PCB 编辑文档，
	// 需要靠 uuid、标签页标题（如「3D PCB1」→ PCB1）或工程内唯一 PCB 来判定读哪块板。
	// 返回 pcb 对象；多 PCB 且无法判定时返回 null（不猜，避免读错板）。
	function previewTitleCandidates(title) {
		var out = [];
		function push(s) {
			s = String(s === undefined || s === null ? '' : s).replace(/\s+/g, ' ').trim();
			if (s && out.indexOf(s) < 0) out.push(s);
		}
		var t = String(title === undefined || title === null ? '' : title).replace(/\s+/g, ' ').trim();
		if (!t) return out;
		push(t);
		// 「3D PCB1」「3D-PCB1」「3D：PCB1」→ 去掉前缀 3D
		push(t.replace(/^\s*3D\s*[\-:：]?\s*/i, ''));
		// 「PCB1 3D」「PCB1 3D 预览」「PCB1 预览」「PCB1(3D)」→ 去掉后缀标记
		push(t.replace(/\s*[（(]?\s*(3D\s*)?(预览|preview)?\s*[）)]?\s*$/i, ''));
		push(t.replace(/\s*[（(]?\s*3D\s*[）)]?\s*$/i, ''));
		// 兜底：删掉所有 3D / 预览 字样
		push(t.replace(/\b3D\b/gi, '').replace(/预览|preview/gi, ''));
		return out;
	}

	function resolvePreviewPcb(pcbs, docUuid, tabTitle) {
		var list = [];
		var i;
		if (pcbs && pcbs.length) {
			for (i = 0; i < pcbs.length; i++) {
				if (pcbs[i] && (pcbs[i].uuid || pcbs[i].name)) list.push(pcbs[i]);
			}
		}
		if (!list.length) return null;
		// 1) 预览文档 uuid 与某个 PCB uuid 相同（部分版本 3D 预览直接沿用 PCB uuid）
		if (docUuid) {
			for (i = 0; i < list.length; i++) {
				if (list[i].uuid && String(list[i].uuid) === String(docUuid)) return list[i];
			}
		}
		// 2) 标签页标题比对 PCB 名称
		var cands = previewTitleCandidates(tabTitle);
		var c;
		for (c = 0; c < cands.length; c++) {
			for (i = 0; i < list.length; i++) {
				var nm = String(list[i].name === undefined || list[i].name === null ? '' : list[i].name).replace(/\s+/g, ' ').trim();
				if (nm && nm === cands[c]) return list[i];
			}
		}
		// 3) 工程里只有一块 PCB → 只能是它
		if (list.length === 1) return list[0];
		return null;
	}

	// ---------------- 走线连接（顶层红 / 底层蓝） ----------------
	// EDA 图层号：1=顶层，2=底层（EPCB_LayerId.TOP / BOTTOM）；其他内层归为 inner
	function layerKindOf(layer) {
		if (layer === 1) return 'top';
		if (layer === 2) return 'bottom';
		var t = String(layer === undefined || layer === null ? '' : layer).trim().toUpperCase();
		if (t === '1' || t === 'TOP' || t === 'TOP_LAYER' || t === 'TOPLAYER') return 'top';
		if (t === '2' || t === 'BOTTOM' || t === 'BOTTOM_LAYER' || t === 'BOTTOMLAYER') return 'bottom';
		// 原理图页：没有铜层/走线，按网表把相连元件用直线连接
		if (t === 'SCH' || t === 'SCH_LINK' || t === 'LINK' || t === 'SCHEMATIC') return 'sch';
		return 'inner';
	}

	function normalizeRouting(routing) {
		var out = { tracks: [], vias: [] };
		if (!routing || typeof routing !== 'object') return out;
		var src = Array.isArray(routing.tracks) ? routing.tracks : [];
		for (var i = 0; i < src.length; i++) {
			var tr = src[i];
			if (!tr) continue;
			var x1 = Number(tr.x1), y1 = Number(tr.y1), x2 = Number(tr.x2), y2 = Number(tr.y2);
			if (!isFinite(x1) || !isFinite(y1) || !isFinite(x2) || !isFinite(y2)) continue;
			out.tracks.push({
				kind: tr.kind === 'arc' ? 'arc' : 'line',
				net: String(tr.net || ''),
				layer: tr.layer,
				lk: layerKindOf(tr.layer),
				x1: x1, y1: y1, x2: x2, y2: y2,
				angle: Number(tr.angle) || 0,
				w: Number(tr.w) || 0,
			});
		}
		var vv = Array.isArray(routing.vias) ? routing.vias : [];
		for (var j = 0; j < vv.length; j++) {
			var v = vv[j];
			if (!v) continue;
			var vx = Number(v.x), vy = Number(v.y);
			if (!isFinite(vx) || !isFinite(vy)) continue;
			out.vias.push({ net: String(v.net || ''), x: vx, y: vy, layer: v.layer, lk: layerKindOf(v.layer) });
		}
		return out;
	}

	function buildRouteIndex(routing) {
		var nr = normalizeRouting(routing);
		var byNet = {}, viaByNet = {};
		for (var i = 0; i < nr.tracks.length; i++) {
			var tr = nr.tracks[i];
			if (!tr.net) continue;
			if (!byNet[tr.net]) byNet[tr.net] = [];
			byNet[tr.net].push(tr);
		}
		for (var j = 0; j < nr.vias.length; j++) {
			var v = nr.vias[j];
			if (!v.net) continue;
			if (!viaByNet[v.net]) viaByNet[v.net] = [];
			viaByNet[v.net].push(v);
		}
		return { tracks: nr.tracks, vias: nr.vias, byNet: byNet, viaByNet: viaByNet };
	}

	// 选中元件后：哪些网络、哪些走线（顶/底）、相连的其它元件及它们真正相连的引脚
	function routeConnections(components, routing, selectedId) {
		var idx = buildRouteIndex(routing);
		var comps = components || [];
		var sel = null, i, j;
		for (i = 0; i < comps.length; i++) {
			if (comps[i] && String(comps[i].id) === String(selectedId)) { sel = comps[i]; break; }
		}
		var res = {
			selectedId: selectedId ? String(selectedId) : '',
			nets: [], netSet: {}, connected: [], pinCount: 0,
			trackCount: 0, topCount: 0, bottomCount: 0, innerCount: 0, schCount: 0, viaCount: 0,
			totalTracks: idx.tracks.length, totalVias: idx.vias.length,
		};
		if (!sel) return res;
		var pins = Array.isArray(sel.pins) ? sel.pins : [];
		for (i = 0; i < pins.length; i++) {
			var n = String((pins[i] && pins[i].net) || '');
			if (n && !res.netSet[n]) { res.netSet[n] = 1; res.nets.push(n); }
		}
		res.pinCount = res.nets.length;
		for (i = 0; i < comps.length; i++) {
			var c = comps[i];
			if (!c || String(c.id) === String(selectedId)) continue;
			var cp = Array.isArray(c.pins) ? c.pins : [];
			var hits = [], seen = {};
			for (j = 0; j < cp.length; j++) {
				var pn = cp[j] && cp[j].net ? String(cp[j].net) : '';
				if (!pn || !res.netSet[pn]) continue;
				var num = String((cp[j] && cp[j].number) || '');
				var key = num + '|' + pn;
				if (seen[key]) continue;
				seen[key] = 1;
				hits.push({ number: num, net: pn });
			}
			if (hits.length) res.connected.push({ id: String(c.id), designator: String(c.designator || ''), name: String(c.name || ''), pins: hits });
		}
		res.connected.sort(function (a, b) { return a.designator.localeCompare(b.designator, 'zh-CN', { numeric: true }); });
		for (i = 0; i < res.nets.length; i++) {
			var tn = res.nets[i], arr = idx.byNet[tn] || [];
			res.trackCount += arr.length;
			for (j = 0; j < arr.length; j++) {
				if (arr[j].lk === 'top') res.topCount++;
				else if (arr[j].lk === 'bottom') res.bottomCount++;
				else if (arr[j].lk === 'sch') res.schCount++;
				else res.innerCount++;
			}
			res.viaCount += (idx.viaByNet[tn] || []).length;
		}
		return res;
	}

	// ---------------- 原理图页：网表解析 + 按网络用直线连接元件 ----------------
	// Protel2 网表格式（嘉立创EDA SCH_Netlist.getNetlist / getNetlistFile 均可导出）：
	// (
	// GND
	// R2-2 0603WAF1002T5E-2 Input
	// C1-2 CC0603KRX7R9BB104-2 Passive
	// )
	function parseProtelNetlist(text) {
		var out = { nets: [], map: {}, pinNet: {} };
		if (!text || typeof text !== 'string') return out;
		var rawLines = text.split(/\r?\n/);
		var inBlock = false;
		var net = '';
		var curMembers = [];
		function flushBlock() {
			if (!net) return;
			if (!out.map[net]) { out.map[net] = []; out.nets.push(net); }
			for (var m = 0; m < curMembers.length; m++) {
				out.map[net].push(curMembers[m]);
				var key0 = curMembers[m].designator + '|' + curMembers[m].pinNumber;
				if (!out.pinNet[key0]) out.pinNet[key0] = net;
			}
		}
		for (var i = 0; i < rawLines.length; i++) {
			var ln = String(rawLines[i] || '').trim();
			if (!ln) continue;
			if (!inBlock) {
				if (ln.charAt(0) === '(') {
					inBlock = true;
					net = '';
					curMembers = [];
					var rest0 = ln.replace(/^\(+/, '').trim();
					if (rest0 && rest0 !== ')') net = rest0;
				}
				continue;
			}
			if (ln.charAt(0) === ')') { inBlock = false; flushBlock(); continue; }
			if (!net) { net = ln.replace(/\s+/g, ' ').trim(); continue; }
			var tok = ln.split(/\s+/)[0];
			var cut = tok.lastIndexOf('-');
			if (cut <= 0 || cut >= tok.length - 1) continue;
			var des = tok.slice(0, cut).trim().toUpperCase();
			var pin = tok.slice(cut + 1).trim();
			if (!des || !pin) continue;
			curMembers.push({ designator: des, pinNumber: pin });
		}
		if (inBlock) flushBlock();
		return out;
	}

	function netlistPinNet(parsed, designator, pinNumber) {
		if (!parsed || !parsed.pinNet) return '';
		var des = String(designator || '').trim().toUpperCase();
		var pin = String(pinNumber === undefined || pinNumber === null ? '' : pinNumber).trim();
		if (!des || !pin) return '';
		var k = des + '|' + pin;
		if (parsed.pinNet[k]) return String(parsed.pinNet[k]);
		// 位号/引脚号偶有大小写或前导 0 差异：U1-01 与 U1-1 视为同一脚
		if (/^\d+$/.test(pin)) {
			var n = pin.replace(/^0+(?=\d)/, '');
			if (parsed.pinNet[des + '|' + n]) return String(parsed.pinNet[des + '|' + n]);
		}
		return '';
	}

	// 导线段归一化：[x1,y1,x2,y2,...] 或 [[x1,y1,x2,y2], ...] → [{x1,y1,x2,y2}, ...]
	function flattenWireSegments(line) {
		var segs = [];
		if (!Array.isArray(line)) return segs;
		if (line.length && Array.isArray(line[0])) {
			for (var i = 0; i < line.length; i++) {
				var seg = line[i];
				if (!Array.isArray(seg) || seg.length < 4) continue;
				for (var j = 0; j + 3 < seg.length; j += 2) {
					var a1 = Number(seg[j]), b1 = Number(seg[j + 1]), a2 = Number(seg[j + 2]), b2 = Number(seg[j + 3]);
					if (isFinite(a1) && isFinite(b1) && isFinite(a2) && isFinite(b2)) segs.push({ x1: a1, y1: b1, x2: a2, y2: b2 });
				}
			}
			return segs;
		}
		for (var k = 0; k + 3 < line.length; k += 2) {
			var x1 = Number(line[k]), y1 = Number(line[k + 1]), x2 = Number(line[k + 2]), y2 = Number(line[k + 3]);
			if (isFinite(x1) && isFinite(y1) && isFinite(x2) && isFinite(y2)) segs.push({ x1: x1, y1: y1, x2: x2, y2: y2 });
		}
		return segs;
	}

	function distPointSeg2(px, py, ax, ay, bx, by) {
		var vx = bx - ax, vy = by - ay, l2 = vx * vx + vy * vy;
		if (!l2) return Math.sqrt((px - ax) * (px - ax) + (py - ay) * (py - ay));
		var t = ((px - ax) * vx + (py - ay) * vy) / l2;
		t = t < 0 ? 0 : (t > 1 ? 1 : t);
		var qx = ax + vx * t, qy = ay + vy * t;
		return Math.sqrt((px - qx) * (px - qx) + (py - qy) * (py - qy));
	}

	// 网表拿不到时的兜底：用原理图导线几何把引脚接起来（同一条导线/相连导线的引脚归同一网络）
	function inferNetsFromWires(components, wires) {
		var segs = [];
		var ws = Array.isArray(wires) ? wires : [];
		for (var i = 0; i < ws.length; i++) {
			var w = ws[i];
			if (!w) continue;
			var parts = flattenWireSegments(w.line || w.lines);
			for (var j = 0; j < parts.length; j++) {
				var s = parts[j];
				if (Math.abs(s.x1 - s.x2) < 1e-6 && Math.abs(s.y1 - s.y2) < 1e-6) continue;
				segs.push({ x1: s.x1, y1: s.y1, x2: s.x2, y2: s.y2, net: String(w.net || '') });
			}
		}
		if (!segs.length) return 0;
		var n = segs.length, parent = [];
		for (var p = 0; p < n; p++) parent.push(p);
		function find(a) { while (parent[a] !== a) { parent[a] = parent[parent[a]]; a = parent[a]; } return a; }
		function uni(a, b) { a = find(a); b = find(b); if (a !== b) parent[b] = a; }
		var tol = 2.5;
		// 端点哈希 & 粗网格：端点重合 / 端点落在另一段中部（T 接）都归并
		var cell = 200, buckets = {};
		function cellKey(gx, gy) { return gx + ',' + gy; }
		for (var bi = 0; bi < n; bi++) {
			var bs = segs[bi];
			var gx0 = Math.floor((Math.min(bs.x1, bs.x2) - tol) / cell), gx1 = Math.floor((Math.max(bs.x1, bs.x2) + tol) / cell);
			var gy0 = Math.floor((Math.min(bs.y1, bs.y2) - tol) / cell), gy1 = Math.floor((Math.max(bs.y1, bs.y2) + tol) / cell);
			for (var gx = gx0; gx <= gx1; gx++) for (var gy = gy0; gy <= gy1; gy++) {
				var ck = cellKey(gx, gy);
				if (!buckets[ck]) buckets[ck] = [];
				buckets[ck].push(bi);
			}
		}
		for (var a = 0; a < n; a++) {
			var sa = segs[a];
			for (var ea = 0; ea < 2; ea++) {
				var px = ea ? sa.x2 : sa.x1, py = ea ? sa.y2 : sa.y1;
				var cand = buckets[cellKey(Math.floor(px / cell), Math.floor(py / cell))] || [];
				for (var ci = 0; ci < cand.length; ci++) {
					var b = cand[ci];
					if (b === a) continue;
					var sb = segs[b];
					if (distPointSeg2(px, py, sb.x1, sb.y1, sb.x2, sb.y2) <= tol) uni(a, b);
				}
			}
		}
		var rootNet = {};
		for (var r = 0; r < n; r++) {
			var rt = find(r);
			if (!rootNet[rt] && segs[r].net) rootNet[rt] = segs[r].net;
		}
		var seq = 0;
		for (var r2 = 0; r2 < n; r2++) {
			var rt2 = find(r2);
			if (!rootNet[rt2]) rootNet[rt2] = 'N$' + (++seq);
		}
		var comps = Array.isArray(components) ? components : [];
		var hit = 0;
		for (var co = 0; co < comps.length; co++) {
			var comp = comps[co];
			if (!comp || !Array.isArray(comp.pins)) continue;
			for (var pi = 0; pi < comp.pins.length; pi++) {
				var pin = comp.pins[pi];
				if (!pin || pin.net || typeof pin.x !== 'number' || typeof pin.y !== 'number') continue;
				var bx = Math.floor(pin.x / cell), by = Math.floor(pin.y / cell);
				var found = '';
				for (var dx = -1; dx <= 1 && !found; dx++) for (var dy = -1; dy <= 1 && !found; dy++) {
					var list = buckets[cellKey(bx + dx, by + dy)] || [];
					for (var li = 0; li < list.length; li++) {
						var ss = segs[list[li]];
						if (distPointSeg2(pin.x, pin.y, ss.x1, ss.y1, ss.x2, ss.y2) <= tol) { found = rootNet[find(list[li])]; break; }
					}
				}
				if (found) { pin.net = String(found); hit++; }
			}
		}
		return hit;
	}

	// 原理图直线连接：每个网络里每个元件取一个代表引脚，按最小生成树画直线（元件↔元件），layer='sch'
	function buildSchematicRouting(components) {
		var comps = Array.isArray(components) ? components : [];
		var byNet = {};
		for (var i = 0; i < comps.length; i++) {
			var c = comps[i];
			if (!c || !Array.isArray(c.pins)) continue;
			var cid = String(c.id !== undefined ? c.id : (c.designator || i));
			for (var j = 0; j < c.pins.length; j++) {
				var p = c.pins[j];
				if (!p) continue;
				var pinNet = String(p.net || '');
				if (!pinNet || typeof p.x !== 'number' || typeof p.y !== 'number' || !isFinite(p.x) || !isFinite(p.y)) continue;
				if (!byNet[pinNet]) byNet[pinNet] = [];
				var arr = byNet[pinNet], dup = false;
				for (var k = 0; k < arr.length; k++) if (arr[k].cid === cid) { dup = true; break; }
				if (!dup) arr.push({ cid: cid, x: p.x, y: p.y, number: String(p.number || '') });
			}
		}
		var tracks = [];
		var netNames = Object.keys(byNet);
		for (var ni = 0; ni < netNames.length; ni++) {
			var netName = netNames[ni], pts = byNet[netName];
			if (!pts || pts.length < 2) continue;
			var used = [];
			for (var u = 0; u < pts.length; u++) used.push(false);
			used[0] = true;
			for (var step = 1; step < pts.length; step++) {
				var best = -1, bestFrom = -1, bestD = Infinity;
				for (var a = 0; a < pts.length; a++) {
					if (used[a]) continue;
					for (var b = 0; b < pts.length; b++) {
						if (!used[b]) continue;
						var dx = pts[a].x - pts[b].x, dy = pts[a].y - pts[b].y;
						var d = dx * dx + dy * dy;
						if (d < bestD) { bestD = d; best = a; bestFrom = b; }
					}
				}
				if (best < 0 || bestFrom < 0) break;
				used[best] = true;
				var pa = pts[bestFrom], pb = pts[best];
				if (Math.abs(pa.x - pb.x) < 1e-6 && Math.abs(pa.y - pb.y) < 1e-6) continue;
				tracks.push({
					kind: 'line', net: netName, layer: 'sch',
					x1: pa.x, y1: pa.y, x2: pb.x, y2: pb.y, w: 8,
				});
			}
		}
		return { tracks: tracks, vias: [] };
	}

	var API = {
		resolvePreviewPcb: resolvePreviewPcb,
		parseProtelNetlist: parseProtelNetlist,
		netlistPinNet: netlistPinNet,
		inferNetsFromWires: inferNetsFromWires,
		buildSchematicRouting: buildSchematicRouting,
		previewTitleCandidates: previewTitleCandidates,
		CATEGORIES: CATEGORIES,
		CAT_MAP: CAT_MAP,
		PART_RULES: PART_RULES,
		PREFIX_RULES: PREFIX_RULES,
		LAYERED_TIPS: LAYERED_TIPS,
		classifyComponent: classifyComponent,
		buildDiagnosis: buildDiagnosis,
		setCustomParts: setCustomParts,
		getCustomParts: getCustomParts,
		customKeyOf: customKeyOf,
		customKeysOf: customKeysOf,
		analyzeBoard: analyzeBoard,
		formatSummary: formatSummary,
		prefixOf: prefixOf,
		indexNets: indexNets,
		traceNet: traceNet,
		mapStepsToPins: mapStepsToPins,
		buildPowerTree: buildPowerTree,
		buildReport: buildReport,
		voltageFromNetName: voltageFromNetName,
		voltageFromPart: voltageFromPart,
		layerKindOf: layerKindOf,
		normalizeRouting: normalizeRouting,
		buildRouteIndex: buildRouteIndex,
		routeConnections: routeConnections,
	};

	global.AnatomyCore = API;
})(typeof globalThis !== 'undefined' ? globalThis : this);