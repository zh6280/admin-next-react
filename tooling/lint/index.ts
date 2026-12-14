// ============================================================================
// Lint（Oxlint）—— 工作区级完整配置
//
// 配置参考：https://oxc.rs/docs/guide/usage/linter/config-file-reference.html
// 规则清单：https://oxc.rs/docs/guide/usage/linter/rules.html
// Vite+ 会把此对象原样交给内置 Oxlint，字段与 .oxlintrc.json 完全一致。
//
// 结构说明：
//   jsPlugins → 第三方 JS 插件（此处仅有 Vite+ 自带插件）
//   plugins   → Oxlint 内置 Rust 插件
//   categories→ 按类别批量开关规则（规则覆盖面的主要来源）
//   env       → 预置全局变量（按文件职责在 overrides 中细分）
//   options   → 全局 linter 行为（类型感知、类型检查、禁用指令报告等）
//   settings  → 插件级配置（React 版本、JSDoc 策略、a11y 组件映射等）
//   rules     → 对具体规则的显式覆盖（严重程度 + 规则选项）
//   overrides → 按文件类型/目录重新配置 env、plugins、rules
//
// 设计原则：
//   - categories 已经把 correctness / suspicious / perf 三类规则批量打开；
//   - rules 中显式列出的规则只用于「调整严重程度」「传递选项」或
//     「启用默认关闭类别中的团队偏好」；
//   - 与类别默认值相同的规则不再重复罗列，减少升级时的规则名维护。
// ============================================================================
import type { OxlintConfig } from 'vite-plus/lint';

import { commonIgnorePatterns, lintOnlyIgnorePatterns } from './patterns.ts';
import { overrides } from './overrides.ts';
import { baseRules } from './rules.ts';

export const lint: OxlintConfig = {
  // ========================================================================
  // 一、JS 插件（jsPlugins）
  // 由 Vite+ 提供的自定义规则；插件名可任意取，规则以 `<name>/<rule>` 引用。
  // ========================================================================
  jsPlugins: [{ name: 'vite-plus', specifier: 'vite-plus/oxlint-plugin' }],

  // ========================================================================
  // 二、内置插件（plugins）
  // Oxlint 的 ESLint 核心规则始终可用，无需也不应把 "eslint" 当作独立插件列出。
  // 框架相关插件在 overrides 中按文件类型追加；override 的 plugins 会与
  // 根 plugins 合并，而非替换。
  // ========================================================================
  plugins: ['oxc', 'typescript', 'unicorn', 'import', 'jsdoc', 'promise', 'node'],

  // ========================================================================
  // 三、忽略文件（ignorePatterns）
  // 与 fmt 共用 commonIgnorePatterns，并额外跳过类型声明文件。
  // ========================================================================
  ignorePatterns: [...commonIgnorePatterns, ...lintOnlyIgnorePatterns],

  // ========================================================================
  // 四、规则分类（categories）
  // 未配置时的默认行为：仅 correctness 为 error，其余全部关闭。
  // 这里保持「correctness 阻断、suspicious/perf 提示、其余关闭」的策略：
  //   - correctness 是明确的错误，应当阻断合入；
  //   - suspicious 可能存在误报，用 warn 提示但不阻断；
  //   - perf 给出性能更优写法，用 warn 提示；
  //   - pedantic/style/restriction/nursery 主观性强或噪声大，保持关闭，
  //     仅对团队明确认可的规则在 rules/overrides 中单独开启。
  // ========================================================================
  categories: {
    correctness: 'error',
    suspicious: 'warn',
    perf: 'warn',
    pedantic: 'off',
    style: 'off',
    restriction: 'off',
    nursery: 'off',
  },

  // ========================================================================
  // 五、运行环境（env）
  // 根配置只声明 ECMAScript 全局变量；browser / node / vitest
  // 按文件职责在 overrides 中启用，避免源码误用错误运行环境的 API。
  // ========================================================================
  env: {
    // ECMAScript 内置全局变量；随工具链升级自动跟进。
    builtin: true,
  },

  // 无自定义全局常量；如后续引入构建期注入的全局变量，在这里按
  // 'readonly' | 'writable' 声明。

  // ========================================================================
  // 六、Linter 全局选项（options）
  // 注意：options 仅在根配置中生效，overrides/extends 中不支持。
  // ========================================================================
  options: {
    // 启用类型感知规则（type-aware linting）。
    // 依赖 tsconfig.json 与 oxlint-tsgolint（Vite+ 已随工具链提供）。
    typeAware: true,

    // 类型诊断统一由 tsc 负责（AN-31）：app build 的 `tsc -b` 与
    // `check:tooling` 调用的 `typecheck` 脚本。这里不再开启 typeCheck，避免 tsrs 与 tsc
    // 两套类型检查器给出不一致的结论。
    // typeCheck: true,

    // 对未使用的 // eslint-disable / oxlint-disable 注释进行报告，
    // 帮助清理已经失效的禁用指令。
    reportUnusedDisableDirectives: 'warn',

    // 是否尊重 eslint-disable / eslint-enable 注释：
    // true（默认）= 同时识别 eslint-* 与原生 oxlint-* 注释。
    respectEslintDisableDirectives: true,

    // 本地 vp lint / vp check 不设警告硬上限，保留 warn（建议、不阻断）与
    // error（必须修复、阻断门禁）的语义差异；如需 CI 严格模式，可在命令行
    // 追加 --deny-warnings，或按需放开以下配置项。
    // maxWarnings: 0,
    // denyWarnings: true,
  },

  // ========================================================================
  // 七、插件设置（settings）
  // 只放「插件行为」而非「规则开关」；所有字段均为可选。
  // ========================================================================
  settings: {
    // React 插件：设定版本相关规则的判定基准（例如 no-unsafe 对 UNSAFE_
    // 生命周期的判断）。这里只写 major.minor 的策略版本，不必跟随实际安装的
    // patch 版本；schema 只接受纯 semver（"19" / "19.0" / "19.3.1"），
    // 不支持 "detect"；省略该字段时使用 Oxlint 的默认版本判定。
    react: {
      version: '19.0',
      // 自定义链接组件：让 jsx-no-target-blank 等规则能识别 <Link to="...">
      linkComponents: [
        { name: 'Link', attribute: 'to' },
        { name: 'NavLink', attribute: 'to' },
      ],
    },

    // jsx-a11y 插件：声明自定义组件对应的真实 DOM 元素，
    // 使无障碍规则能够检查这些组件的 props/子节点。
    'jsx-a11y': {
      components: {
        Link: 'a',
        NavLink: 'a',
      },
      // 多态组件通过 as 指定最终元素，例如 <Box as="h3">。
      polymorphicPropName: 'as',
    },

    // JSDoc 插件：忽略私有/内部标注，并放宽解构参数的根节点检查。
    jsdoc: {
      ignorePrivate: true,
      ignoreInternal: true,
      exemptDestructuredRootsFromChecks: true,
    },

    // Vitest 插件：typecheck 模式用于 vitest 的 --typecheck 场景；
    // 普通运行保持 false，避免 describe 块内的检查被额外放宽。
    vitest: {
      typecheck: false,
    },
  },

  // ========================================================================
  // 八、规则（rules）与文件覆盖（overrides）
  // 具体规则拆到 rules.ts / typescript-rules.ts / overrides.ts，便于维护。
  // ========================================================================
  rules: baseRules,
  overrides,
};
