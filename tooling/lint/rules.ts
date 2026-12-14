// ============================================================================
// 通用 lint 规则（ESLint 核心 / unicorn / import / promise / node / jsdoc）
//
// 显式规则只覆盖三类场景：
//   1. 调整 categories 的严重程度；
//   2. 为规则传递选项；
//   3. 启用默认关闭类别中的团队偏好规则。
// 与类别默认值相同的规则不再重复列出。
// TypeScript 专属规则见 typescript-rules.ts。
// ============================================================================
import type { OxlintConfig } from 'vite-plus/lint';

type LintRules = NonNullable<OxlintConfig['rules']>;

export const baseRules: LintRules = {
  // ----------------------------------------------------------------------
  // 8.1 Vite+ 专用规则
  // ----------------------------------------------------------------------
  // 防止从 oxlint / @oxlint/plugins 等旧入口导入，统一使用 vite-plus 入口。
  'vite-plus/prefer-vite-plus-imports': 'error',

  // ----------------------------------------------------------------------
  // 8.2 通用基础规则（ESLint 核心）
  // ----------------------------------------------------------------------

  // 禁止遗留调试输出；允许 console.warn / console.error 这类有意的告警。
  'no-console': ['warn', { allow: ['warn', 'error'] }],

  // 禁止 alert / confirm / prompt 等阻塞式原生弹窗。
  'no-alert': 'warn',

  // 未使用变量检查：使用核心规则（Oxlint 没有独立的 typescript/no-unused-vars）。
  // args: after-used 只检查最后一个已使用参数之后的参数；
  // caughtErrors: all 检查所有 catch 参数；
  // 下划线前缀统一视为有意忽略。
  'no-unused-vars': [
    'error',
    {
      args: 'after-used',
      caughtErrors: 'all',
      ignoreRestSiblings: true,
      argsIgnorePattern: '^_',
      varsIgnorePattern: '^_',
      caughtErrorsIgnorePattern: '^_',
    },
  ],

  // 禁止变量声明覆盖外层作用域同名变量。
  'no-shadow': 'error',

  // 禁止 var，统一 const / let。
  'no-var': 'error',

  // 优先 const；destructuring: 'all' 要求解构绑定的所有变量都未重新赋值。
  'prefer-const': ['error', { destructuring: 'all' }],

  // 禁止隐式 eval / new Function，避免代码注入与性能问题。
  'no-implied-eval': 'error',
  'no-new-func': 'error',

  // 禁止 __proto__，应使用 Object.getPrototypeOf / Object.setPrototypeOf。
  'no-proto': 'error',

  // 禁止自身比较（x === x）。
  'no-self-compare': 'error',

  // 空函数：warn 提示，不阻断（接口占位、mock 等场景常见）。
  'no-empty-function': 'warn',

  // 禁止多余的布尔转换。
  'no-extra-boolean-cast': 'warn',

  // 禁止 switch case 穿透。
  'no-fallthrough': 'error',

  // 要求 === / !==。
  eqeqeq: ['error', 'always'],

  // 禁止 throw 字面量，应 throw new Error(...)。
  'no-throw-literal': 'error',

  // switch 必须有 default；default 必须是最后一个分支。
  'default-case': 'warn',
  'default-case-last': 'warn',

  // for-in 必须配合 hasOwnProperty 之类的自有属性检查。
  'guard-for-in': 'error',

  // 禁止无意义的 try/catch（catch 中直接 rethrow 同一错误）。
  'no-useless-catch': 'warn',

  // 禁止构造函数显式返回值。
  'no-constructor-return': 'error',

  // 禁止无意义转义。
  'no-useless-escape': 'warn',

  // 逗号表达式、赋值表达式返回值、链式赋值：容易隐藏副作用。
  'no-sequences': 'error',
  'no-return-assign': 'error',
  'no-multi-assign': 'error',

  // 禁止直接调用 Object.prototype 上的方法（hasOwnProperty 等）。
  'no-prototype-builtins': 'warn',

  // 禁止 new Object()，应使用对象字面量。
  'no-object-constructor': 'warn',

  // 可简化的 return / else / 三元 / 字符串拼接等写法。
  'no-else-return': 'warn',
  'no-useless-return': 'warn',
  'no-useless-computed-key': 'warn',
  'no-useless-rename': 'warn',

  // 空代码块：允许空的 catch（明确忽略错误时常见）。
  'no-empty': ['warn', { allowEmptyCatch: true }],

  // 禁止无意义的独立块、仅用于副作用的 new、八进制字面量。
  'no-lone-blocks': 'warn',
  'no-new-wrappers': 'error',

  // 禁止 TODO / FIXME / XXX 等警告注释（warn 提示，便于集中清理）。
  'no-warning-comments': [
    'warn',
    { terms: ['todo', 'fixme', 'xxx'], location: 'start', decoration: ['*'] },
  ],

  // 循环内定义函数（no-loop-func）容易捕获错误的循环变量。
  'no-loop-func': 'error',

  // 禁止删除不可删除的变量、label 相关误用。
  'no-label-var': 'error',
  'no-labels': 'error',

  // 禁止扩展原生原型、多余的 bind、javascript: URL。
  'no-extend-native': 'error',
  'no-extra-bind': 'error',
  'no-script-url': 'error',

  // Symbol 必须带描述，便于调试。
  'symbol-description': 'warn',

  // 优先使用模板字符串、对象展开、对象简写、指数运算符、rest/spread。
  'prefer-template': 'warn',
  'prefer-object-spread': 'warn',
  'object-shorthand': 'warn',
  'prefer-exponentiation-operator': 'warn',
  'prefer-rest-params': 'error',
  'prefer-spread': 'error',

  // 优先使用正则字面量；parseInt 必须显式传 radix。
  'prefer-regex-literals': 'warn',
  radix: 'error',

  // ----------------------------------------------------------------------
  // 8.3 Unicorn 最佳实践（unicorn 插件）
  // 默认已启用的类别规则不再重复列出。
  // ----------------------------------------------------------------------

  // 使用 Number.isNaN / Number.isFinite 替代全局版本。
  'unicorn/prefer-number-properties': ['error', { checkInfinity: true }],

  // 禁止展开/长度检查中的无用回退。
  'unicorn/no-useless-length-check': 'warn',
  'unicorn/no-useless-spread': 'warn',

  // 禁止匿名默认导出；禁止直接读写 document.cookie。
  'unicorn/no-anonymous-default-export': 'error',
  'unicorn/no-document-cookie': 'error',

  // 禁止把负长度传给 slice、直接 process.exit。
  'unicorn/no-length-as-slice-end': 'error',
  'unicorn/no-process-exit': 'warn',

  // 优先现代 Math API。
  'unicorn/prefer-modern-math-apis': 'warn',

  // Node 内置模块统一 node: 协议；统一使用 ESM。
  'unicorn/prefer-node-protocol': 'error',
  'unicorn/prefer-module': 'error',

  // 禁止滥用 eslint-disable；正则转义大小写保持一致。
  'unicorn/no-abusive-eslint-disable': 'warn',
  'unicorn/escape-case': 'warn',

  // ---- 额外启用的 Unicorn 规则 ----

  // 优先 arr.at(-1)、includes、Object.fromEntries 等现代 API。
  'unicorn/prefer-at': 'warn',
  'unicorn/prefer-includes': 'warn',
  'unicorn/prefer-object-from-entries': 'warn',

  // 优先可选 catch 绑定、默认参数、structuredClone。
  'unicorn/prefer-optional-catch-binding': 'warn',
  'unicorn/prefer-default-parameters': 'warn',
  'unicorn/prefer-structured-clone': 'warn',

  // 错误必须使用 Error 实例，且必须带消息。
  'unicorn/throw-new-error': 'error',
  'unicorn/error-message': 'warn',

  // 嵌套三元、多余 undefined / typeof undefined 检查。
  'unicorn/no-nested-ternary': 'warn',
  'unicorn/no-useless-undefined': 'warn',
  'unicorn/no-typeof-undefined': 'warn',

  // 优先 some / replaceAll / slice / spread。
  'unicorn/prefer-array-some': 'warn',
  'unicorn/prefer-string-replace-all': 'warn',
  'unicorn/prefer-string-slice': 'warn',
  'unicorn/prefer-spread': 'warn',

  // console 参数中的多余空格。
  'unicorn/no-console-spaces': 'warn',

  // 团队已有 forEach / reduce 使用习惯；restriction 类默认关闭，无需显式关闭。

  // ----------------------------------------------------------------------
  // 8.4 ESM 导入/导出（import 插件）
  // ----------------------------------------------------------------------

  // 禁止循环依赖。默认不限制遍历深度，确保任意长度的循环依赖都能被发现；
  // 若大型仓库上出现性能问题，再按需设置 maxDepth（类型导入默认不参与检测）。
  'import/no-cycle': 'error',
  // 禁止导入与本地变量/具名导出同名的默认导出成员。
  'import/no-named-as-default': 'error',
  'import/no-named-as-default-member': 'error',
  // 同一模块只允许一条 import。
  'import/no-duplicates': 'error',
  // 禁止空命名导入块、自导入。
  'import/no-empty-named-blocks': 'error',
  'import/no-self-import': 'error',
  // 禁止 AMD / CommonJS / webpack loader 语法 / 动态 require。
  'import/no-amd': 'error',
  'import/no-commonjs': 'error',
  'import/no-webpack-loader-syntax': 'error',
  'import/no-dynamic-require': 'error',
  // export 语句尽量放在文件末尾。
  'import/exports-last': 'warn',
  // import 语句放在文件顶部，并与后续代码空一行。
  'import/first': 'warn',
  'import/newline-after-import': 'warn',
  // 禁止导出可变绑定（导出后仍可被重新赋值）。
  'import/no-mutable-exports': 'error',
  // 禁止 `import defaultAlias from` 的冗余默认导入写法。
  'import/no-named-default': 'warn',
  // 类型导入风格：全部为类型时使用顶层 import type。
  'import/consistent-type-specifier-style': ['warn', 'prefer-top-level-if-only-type-imports'],

  // 副作用导入：允许样式与静态资源，其余未绑定导入给出警告。
  'import/no-unassigned-import': [
    'warn',
    {
      allow: [
        '**/*.css',
        '**/*.scss',
        '**/*.sass',
        '**/*.less',
        '**/*.svg',
        '**/*.png',
        '**/*.jpg',
        '**/*.jpeg',
        '**/*.gif',
        '**/*.webp',
        '**/*.avif',
        '**/*.ico',
        '**/*.woff',
        '**/*.woff2',
        '**/*.ttf',
        '**/*.eot',
        '**/*.mp4',
        '**/*.webm',
        '**/*.mp3',
        '**/*.wav',
        '**/*.pdf',
        '**/*.txt',
      ],
    },
  ],

  // ----------------------------------------------------------------------
  // 8.5 Promise 异步处理（promise 插件）
  // 统一 async/await；catch-or-return 与手动 new Promise 保持默认关闭。
  // ----------------------------------------------------------------------

  // Promise 构造函数参数命名与参数合法性。
  'promise/param-names': 'error',
  // 禁止多次 resolve/reject；finally 中禁止 return。
  'promise/no-multiple-resolved': 'error',
  'promise/no-return-wrap': 'error',
  'promise/no-return-in-finally': 'warn',
  // 禁止在 Promise 回调中再嵌套 Promise / 创建新 Promise。
  'promise/no-nesting': 'warn',
  // 优先 await 而非 then/回调。
  'promise/prefer-await-to-then': 'warn',
  'promise/prefer-await-to-callbacks': 'warn',
  'promise/prefer-catch': 'warn',

  // ----------------------------------------------------------------------
  // 8.6 Node.js 规则（node 插件）
  // ----------------------------------------------------------------------

  // 禁止 new require()，禁止用字符串拼接 __dirname。
  'node/no-new-require': 'error',
  'node/no-path-concat': 'error',
  // 禁止重新赋值 module.exports / exports。
  'node/no-exports-assign': 'error',
  // 回调风格 API 必须处理错误参数。
  'node/handle-callback-err': ['error', '^(err|error)$'],
  // 禁止全局作用域 require、混用 require 与 import。
  'node/global-require': 'warn',
  'node/no-mixed-requires': 'warn',
  // 应用层应使用 import.meta.env；Node 内置模块在 browser override 中禁止。

  // ----------------------------------------------------------------------
  // 8.7 JSDoc 注释规范（jsdoc 插件）
  //
  // 本项目使用 TypeScript，类型信息以类型签名为准：
  // - 保留标签合法性/属性名/语义检查；
  // - 类型类规则保持默认关闭，避免与 TS 类型重复；
  // - 对已存在的 JSDoc 要求补全描述。
  // ----------------------------------------------------------------------

  // @property 名称必须与实际属性一致；标签名必须有效。
  'jsdoc/check-property-names': 'warn',
  'jsdoc/check-tag-names': ['warn', { definedTags: ['typeParam'] }],
  // 禁止在 JSDoc 中写无效默认值语法。
  'jsdoc/no-defaults': 'warn',
  // @implements 必须用于类，并与实际实现一致。
  'jsdoc/implements-on-classes': 'warn',
  // @param 名称必须与函数参数一致。
  'jsdoc/require-param-name': 'warn',
  // 如果写了 @param / @returns，则必须有描述。
  'jsdoc/require-param-description': 'warn',
  'jsdoc/require-returns-description': 'warn',
  // 禁止空标签与空注释块。
  'jsdoc/empty-tags': 'warn',
  'jsdoc/no-blank-blocks': 'warn',
  // 类型由 TypeScript 提供，关闭重复的类型要求与「必须写 @param/@returns」。
  // 这些规则属于 pedantic，默认关闭，无需再次显式关闭。
};
