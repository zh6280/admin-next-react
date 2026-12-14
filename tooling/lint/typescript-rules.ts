// ============================================================================
// TypeScript 规则分组
//
// 语法类与类型感知规则均适用于 .ts / .tsx。
// ============================================================================
import type { OxlintConfig } from 'vite-plus/lint';

type LintRules = NonNullable<OxlintConfig['rules']>;

export const typescriptSyntaxRules: LintRules = {
  // 禁止 any，破坏类型安全体系（warn 过渡，存量代码可逐步收敛）。
  'typescript/no-explicit-any': 'warn',

  // 类型导入统一使用 import type，便于类型擦除与打包优化。
  'typescript/consistent-type-imports': ['error', { prefer: 'type-imports' }],

  // 禁止可被推断的基本类型标注。
  'typescript/no-inferrable-types': 'warn',

  // 对象类型统一使用 interface（与团队风格保持一致）。
  'typescript/consistent-type-definitions': ['warn', 'interface'],

  // 禁止空接口；禁止 namespace，统一使用 ES 模块。
  'typescript/no-empty-interface': 'warn',
  'typescript/no-namespace': 'error',

  // 数组类型统一 T[]。
  'typescript/array-type': ['warn', { default: 'array' }],

  // 禁止 require()。
  'typescript/no-require-imports': 'error',

  // 类成员显式声明可访问性（public 可省略）。
  'typescript/explicit-member-accessibility': ['warn', { accessibility: 'no-public' }],

  // 相邻重载签名应放在一起。
  'typescript/adjacent-overload-signatures': 'warn',

  // 禁止 @ts-ignore / @ts-nocheck 等无说明的压制。
  'typescript/ban-ts-comment': 'warn',

  // 泛型构造器写法保持一致；类型断言写法保持一致。
  'typescript/consistent-generic-constructors': 'warn',
  'typescript/consistent-type-assertions': 'warn',

  // 禁止空对象类型 {}（容易误以为匹配任意对象）；禁止 Function 类型。
  'typescript/no-empty-object-type': 'warn',
  'typescript/no-unsafe-function-type': 'warn',

  // 纯类型导入不应产生运行时副作用。
  'typescript/no-import-type-side-effects': 'error',

  // 禁止非空断言 !；优先 for-of 遍历数组。
  'typescript/no-non-null-assertion': 'warn',
  'typescript/prefer-for-of': 'warn',
};

export const typescriptTypeAwareRules: LintRules = {
  // 枚举、类型导出与相邻规则的穷举检查。
  'typescript/switch-exhaustiveness-check': 'error',
  'typescript/no-mixed-enums': 'error',
  'typescript/consistent-type-exports': 'warn',

  // Promise 误用与类型层面的可疑写法。
  'typescript/no-misused-promises': 'error',
  'typescript/no-base-to-string': 'warn',
  'typescript/no-misused-spread': 'warn',
  'typescript/no-deprecated': 'warn',
  // 允许 `onClick={() => doSomething()}` 这类返回 void 的箭头函数简写。
  'typescript/no-confusing-void-expression': ['warn', { ignoreArrowShorthand: true }],

  // any 传播链路。
  'typescript/no-unsafe-argument': 'warn',
  'typescript/no-unsafe-assignment': 'warn',
  'typescript/no-unsafe-call': 'warn',
  'typescript/no-unsafe-member-access': 'warn',
  'typescript/no-unsafe-return': 'warn',

  // 错误与 Promise 的现代写法。
  'typescript/only-throw-error': 'error',
  'typescript/prefer-promise-reject-errors': 'warn',
  'typescript/prefer-find': 'warn',
  'typescript/prefer-includes': 'warn',
  'typescript/prefer-nullish-coalescing': 'warn',
  'typescript/require-await': 'warn',
  'typescript/return-await': ['warn', 'in-try-catch'],
  'typescript/use-unknown-in-catch-callback-variable': 'warn',
};
