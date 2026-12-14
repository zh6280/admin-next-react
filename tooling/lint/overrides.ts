// ============================================================================
// 文件覆盖规则（overrides）
//
// 每个 override 支持 files / excludeFiles / env / globals / jsPlugins /
// plugins / rules。其中 plugins 会与根 plugins 合并；rules 按声明顺序叠加，
// 后面的 override 覆盖前面的同名规则。files / excludeFiles 相对于工作区根匹配。
// ============================================================================
import type { OxlintConfig } from 'vite-plus/lint';

import { browserSourceFiles, nodeFiles, nodePackageFiles, testFiles } from './patterns.ts';
import { typescriptSyntaxRules, typescriptTypeAwareRules } from './typescript-rules.ts';

type LintOverrides = NonNullable<OxlintConfig['overrides']>;

// 浏览器源码（app src + 浏览器共享包）禁止导入构建工具。
// 构建期 API 只允许出现在 vite.config.ts，并通过 @admin-next-react/build-config 转发。
const appSourceImportRestrictions = {
  paths: [
    {
      name: 'vite-plus',
      message: 'App/shared browser code must not import build tooling.',
    },
    {
      name: 'vite',
      message: 'App/shared browser code must not import Vite APIs.',
    },
    {
      name: '@admin-next-react/build-config',
      message: 'Build configuration is only allowed in vite.config.ts.',
    },
  ],
  patterns: [
    {
      group: ['vite-plus/*', 'vite/*', '@admin-next-react/build-config/*'],
      message: 'App/shared browser code must not import build tooling subpaths.',
    },
  ],
};

// app 的 vite.config.ts 只允许从 @admin-next-react/build-config 主入口获取 Vite+ API。
const appConfigImportRestrictions = {
  paths: [
    {
      name: 'vite-plus',
      message: 'Import Vite+ APIs from @admin-next-react/build-config instead.',
    },
    {
      name: 'vite',
      message: 'Import Vite APIs from @admin-next-react/build-config instead.',
    },
  ],
  patterns: [
    {
      group: ['vite-plus/*', 'vite/*', '@admin-next-react/build-config/*'],
      message: 'Use the @admin-next-react/build-config main entry only.',
    },
  ],
};

export const overrides: LintOverrides = [
  // ----------------------------------------------------------------------
  // 9.1 浏览器应用、浏览器共享包和 Node 共享包源码
  // app + browser runtime 共享包只暴露浏览器全局；禁止 Node 内置模块和构建工具导入。
  // ----------------------------------------------------------------------
  {
    files: browserSourceFiles,
    env: {
      browser: true,
    },
    rules: {
      'import/no-nodejs-modules': 'error',
      'node/no-process-env': 'warn',
      'no-restricted-imports': ['error', appSourceImportRestrictions],
    },
  },

  // Node 共享包源码使用 Node 环境；运行时由 package.json 显式声明。
  {
    files: nodePackageFiles,
    env: { node: true },
    excludeFiles: ['**/*.{test,spec,bench}.{js,jsx,ts,tsx}', '**/__tests__/**/*.{js,jsx,ts,tsx}'],
  },

  // ----------------------------------------------------------------------
  // 9.2 TypeScript 语法规则
  // ----------------------------------------------------------------------
  // 适用于 .ts / .tsx，不包含类型感知规则。
  // ----------------------------------------------------------------------
  {
    files: ['**/*.{ts,tsx}'],
    rules: {
      ...typescriptSyntaxRules,
    },
  },

  // ----------------------------------------------------------------------
  // 9.3 React / JSX 组件文件
  // ----------------------------------------------------------------------
  {
    files: ['**/*.{jsx,tsx}'],
    env: {
      browser: true,
    },
    plugins: ['react', 'react-perf', 'jsx-a11y'],
    rules: {
      // ---- Hooks 与 Fast Refresh ----
      'react/rules-of-hooks': 'error',
      // 去重：关闭 oxc 原生 hooks 检查，保留官方移植版规则。
      'react/hooks': 'off',
      'react/exhaustive-effect-dependencies': 'off',
      'react/exhaustive-deps': 'warn',
      'react/only-export-components': [
        'warn',
        { allowConstantExport: true, allowCompoundComponents: true },
      ],

      // ---- 列表、key 与渲染正确性 ----
      'react/jsx-key': [
        'error',
        {
          checkFragmentShorthand: true,
          checkKeyMustBeforeSpread: true,
          warnOnDuplicates: true,
        },
      ],
      'react/no-children-prop': 'warn',
      'react/no-unstable-nested-components': 'error',
      'react/jsx-no-script-url': 'error',

      // ---- 现代 React 组件写法 ----
      // 自动 JSX runtime 无需 import React。
      'react/react-in-jsx-scope': 'off',

      // ---- JSX 风格 ----
      'react/jsx-curly-brace-presence': ['warn', { props: 'never', children: 'never' }],
      'react/jsx-boolean-value': ['warn', 'never'],
      'react/jsx-fragments': ['warn', 'syntax'],
      // 仅要求自定义组件自闭合；原生 HTML 元素保留显式闭合标签的写法。
      'react/self-closing-comp': ['warn', { component: true, html: false }],

      // ---- JSX 无障碍（jsx-a11y）----
      // correctness 类默认 error；下列规则按项目现状降为 warn，避免一次性阻断。
      'jsx-a11y/alt-text': 'warn',
      'jsx-a11y/anchor-has-content': 'warn',
      'jsx-a11y/aria-props': 'warn',
      'jsx-a11y/click-events-have-key-events': 'warn',
      'jsx-a11y/control-has-associated-label': 'warn',
      'jsx-a11y/html-has-lang': 'warn',
      'jsx-a11y/iframe-has-title': 'warn',
      'jsx-a11y/img-redundant-alt': 'warn',
      'jsx-a11y/media-has-caption': 'warn',
      'jsx-a11y/mouse-events-have-key-events': 'warn',
      'jsx-a11y/no-access-key': 'warn',
      'jsx-a11y/no-autofocus': 'warn',
      'jsx-a11y/no-noninteractive-element-interactions': 'warn',
      'jsx-a11y/no-redundant-roles': 'warn',
      'jsx-a11y/no-static-element-interactions': 'warn',
      'jsx-a11y/prefer-tag-over-role': 'warn',

      // ---- 组件写法与安全 ----
      'react/no-danger': 'error',
      'react/no-unknown-property': 'warn',
      'react/display-name': 'warn',
      'react/hook-use-state': 'warn',
      'react/jsx-pascal-case': 'warn',
      'react/jsx-no-useless-fragment': 'warn',
      'react/jsx-no-target-blank': [
        'error',
        { allowReferrer: false, enforceDynamicLinks: 'always' },
      ],
      'react/button-has-type': 'error',
    },
  },

  // ----------------------------------------------------------------------
  // 9.4 TypeScript 类型感知规则
  // 只适用于 .ts / .tsx。
  // ----------------------------------------------------------------------
  {
    files: ['**/*.{ts,tsx}'],
    rules: {
      ...typescriptTypeAwareRules,
    },
  },

  // ----------------------------------------------------------------------
  // 9.5 测试文件（Vitest）
  // 启用 vitest 环境与插件；测试代码允许更宽松的写法。
  // ----------------------------------------------------------------------
  {
    files: testFiles,
    env: {
      vitest: true,
    },
    plugins: ['vitest'],
    rules: {
      // 测试中允许 console、any、空函数、未处理的 Promise 与 Node API。
      'no-console': 'off',
      'typescript/no-explicit-any': 'off',
      'no-empty-function': 'off',
      'typescript/no-floating-promises': 'off',
      'import/no-nodejs-modules': 'off',
      'node/no-process-env': 'off',
      // 测试允许导入 vite-plus/test 等测试工具。
      'no-restricted-imports': 'off',

      // 聚焦测试与跳过测试必须有意识处理。
      'vitest/no-disabled-tests': 'warn',
      // 每个用例至少一个断言；禁止空测试。
      'vitest/expect-expect': 'warn',
      // 条件测试、todo 提示。
      'vitest/no-conditional-tests': 'warn',
      'vitest/warn-todo': 'warn',
      // 标题与 hook 必须合法且不重复。
      'vitest/no-identical-title': 'error',
      'vitest/no-duplicate-hooks': 'error',
      // hook 放在 describe 顶部。
      'vitest/prefer-hooks-on-top': 'warn',
    },
  },

  // ----------------------------------------------------------------------
  // 9.6 Node.js 工具链配置与脚本
  // 提供 Node 全局变量，并放宽配置/脚本文件的规则。
  // ----------------------------------------------------------------------
  {
    files: nodeFiles,
    env: {
      node: true,
    },
    rules: {
      // 配置文件通常使用 console 输出、CJS 兼容写法与 process.exit。
      'no-console': 'off',
      'import/no-commonjs': 'off',
      'typescript/no-require-imports': 'off',
      'unicorn/no-process-exit': 'off',
      // 配置注释常用 @see/@typeParam 等标注，避免标签名误报。
      'jsdoc/check-tag-names': 'off',
    },
  },

  // ----------------------------------------------------------------------
  // 9.7 CommonJS 文件
  // ----------------------------------------------------------------------
  {
    files: ['**/*.{cjs,cts}'],
    rules: {
      'import/no-commonjs': 'off',
      'typescript/no-require-imports': 'off',
      'unicorn/prefer-module': 'off',
    },
  },

  // ----------------------------------------------------------------------
  // 9.8 app 构建配置导入边界
  // app 的 vite.config.ts 只能从 @admin-next-react/build-config 获取 Vite+ API；
  // 禁止直接 import vite-plus / vite 及其子路径。
  // ----------------------------------------------------------------------
  {
    files: ['apps/**/vite.config.{js,ts,mjs,mts,cjs,cts}'],
    rules: {
      'no-restricted-imports': ['error', appConfigImportRestrictions],
    },
  },
];
