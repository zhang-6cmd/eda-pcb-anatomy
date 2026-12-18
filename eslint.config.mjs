import antfu from '@antfu/eslint-config';

export default antfu(
	{
		stylistic: {
			indent: 'tab',
			quotes: 'single',
			semi: true,
		},

		typescript: true,

		ignores: [
			'build/dist/',
			'coverage/',
			'dist/',
			'node_modules/',
			'.eslintcache',
			'debug.log',
			// 测试夹具为单行 JSON（测试与离线演示共用），不按源码风格要求排版
			'tests/fixtures/',
			// 构建产物：内联了规则库与模拟数据的 iframe / 离线演示页
			'iframe/',
			'demo/',
		],

		rules: {
			'no-console': ['warn', { allow: ['log', 'warn', 'error'] }],
		},
	},
	{
		// 规则库刻意写成 ES5 风格：同一份文件既跑在 EDA iframe 里，也被 Node vm 直接加载，
		// 不依赖构建转译。因此关闭只针对现代语法的风格规则，保留能发现真实问题的规则。
		name: 'pcb-anatomy/eda-es5-core',
		files: ['src/anatomy-core.js'],
		rules: {
			'no-var': 'off',
			'vars-on-top': 'off',
			'one-var': 'off',
			'object-shorthand': 'off',
			'prefer-template': 'off',
			'prefer-arrow-callback': 'off',
			'unicorn/prefer-includes': 'off',
			'unicorn/prefer-number-properties': 'off',
			'unicorn/prefer-string-starts-ends-with': 'off',
			'antfu/if-newline': 'off',
			'antfu/curly': 'off',
			'antfu/consistent-list-newline': 'off',
			'style/max-statements-per-line': 'off',
			'style/brace-style': 'off',
			'style/quote-props': 'off',
			'style/no-multi-spaces': 'off',
			'style/eol-last': 'off',
			'regexp/no-dupe-characters-character-class': 'off',
			'regexp/no-dupe-disjunctions': 'off',
			'regexp/no-super-linear-backtracking': 'off',
			'regexp/no-unused-capturing-group': 'off',
			'regexp/no-useless-escape': 'off',
			'regexp/prefer-character-class': 'off',
			'regexp/prefer-d': 'off',
			'regexp/prefer-plus-quantifier': 'off',
			'regexp/strict': 'off',
			'regexp/use-ignore-case': 'off',
			'no-unused-vars': ['error', { argsIgnorePattern: '^_', caughtErrors: 'none' }],
			'unused-imports/no-unused-vars': ['error', { argsIgnorePattern: '^_', caughtErrors: 'none' }],
		},
	},
	{
		name: 'pcb-anatomy/tests',
		files: ['tests/**/*.mjs'],
		rules: {
			// 测试用 Node 内置 node:test，且用 new Function 加载无模块的 ES5 规则库
			'test/no-import-node-test': 'off',
			'no-new-func': 'off',
		},
	},
);
