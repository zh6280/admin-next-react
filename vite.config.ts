// ============================================================================
// 工作区根配置
//
// 本配置基于 vite-plus@1.10.0（内置 Oxlint / Oxfmt）编写。
// 规则与字段会随工具链版本演进；升级 vite-plus 后，建议用其内置的
// configuration_schema.json 核对规则名与配置字段，避免未知项被静默忽略。
//
// 维护策略：
//   1. 根配置只保留 fmt；lint 已拆分到 tooling/lint（patterns / rules /
//      typescript-rules / overrides），新增规则时优先修改对应模块；
//   2. fmt 与 lint 共用 tooling/lint/patterns.ts 中的忽略清单，避免规则漂移；
//   3. 升级 vite-plus 后若规则被重命名或移除，运行 `vp run lint:config` 校验。
//
// 这里仅保留工作区级工具链配置（fmt）。
// server / build / preview 等 Vite 层配置不放在这里 —— `vp dev/build/preview`
// 永远作用于某个具体 app，加载的是该 app 自己的 vite.config.ts，根配置的这些块
// 不会生效。它们已抽到 tooling/build/index.ts（createSharedConfig），由各 app 的 config import 复用。
// 见 node_modules/vite-plus/docs/guide/monorepo.md → App Commands 文档说明。
// ============================================================================
import { defineConfig } from 'vite-plus';

import { lint } from './tooling/lint/index.ts';
import { commonIgnorePatterns } from './tooling/lint/patterns.ts';

export default defineConfig({
  // ==========================================================================
  // 格式化（Oxfmt）
  //
  // `vp fmt` 和 `vp check` 使用此工作区级 Oxfmt 配置；文件级规则通过 overrides 设置。
  // 配置参考：https://oxc.rs/docs/guide/usage/formatter/config-file-reference.html
  // ==========================================================================
  fmt: {
    // ========================================================================
    // 一、基础布局
    // ========================================================================

    // 单行最大宽度；Markdown 在 overrides 中单独放宽到 120。
    printWidth: 100,
    // 缩进宽度（空格数）。
    tabWidth: 2,
    // 使用空格而非制表符缩进。
    useTabs: false,
    // 统一使用 LF 换行，避免跨平台换行差异。
    endOfLine: 'lf',
    // 确保文件以换行符结尾。
    insertFinalNewline: true,
    // 对象换行策略：preserve 保留作者手写的单行/多行选择。
    objectWrap: 'preserve',
    // 表达式换行时，运算符放在行尾（Prettier 默认风格）。
    experimentalOperatorPosition: 'end',

    // ========================================================================
    // 二、引号与分号
    // ========================================================================

    // 语句末尾添加分号。
    semi: true,
    // JavaScript、TypeScript、CSS 等代码使用单引号。
    singleQuote: true,
    // JSX 属性使用双引号。
    jsxSingleQuote: false,
    // 对象属性仅在语法需要时加引号。
    quoteProps: 'as-needed',

    // ========================================================================
    // 三、括号、逗号与属性布局
    // ========================================================================

    // 对象字面量的花括号内保留空格。
    bracketSpacing: true,
    // 多行 JSX 的闭合尖括号另起一行。
    bracketSameLine: false,
    // 在支持的位置使用尾随逗号。
    trailingComma: 'all',
    // 箭头函数参数始终保留括号。
    arrowParens: 'always',
    // 不强制每个 JSX/HTML 属性独占一行。
    singleAttributePerLine: false,

    // ========================================================================
    // 四、嵌入语言与框架
    // ========================================================================

    // 自动格式化嵌入内容（CSS-in-JS、Markdown 代码块等）。
    embeddedLanguageFormatting: 'auto',
    // HTML/JSX 空白敏感性：css 表示按 CSS 显示规则处理空白。
    htmlWhitespaceSensitivity: 'css',

    // ========================================================================
    // 五、文本与注释
    // ========================================================================

    // Markdown/YAML 正文保留原有换行。
    proseWrap: 'preserve',
    // JSDoc 注释格式化关闭，避免改动现有中文注释与标签排版。
    jsdoc: false,

    // ========================================================================
    // 六、排序
    // ========================================================================

    // 不自动排序 import，保留手工分组。
    sortImports: false,
    // package.json 键使用 Oxfmt 默认排序，保持模板工程清单结构一致。
    sortPackageJson: true,
    // 项目未使用 Tailwind CSS，关闭类名排序。
    sortTailwindcss: false,

    // ========================================================================
    // 七、文件类型关联
    // ========================================================================

    // 当前没有需要按自定义扩展名映射语言的文件。

    // ========================================================================
    // 八、忽略文件
    // ========================================================================

    // 与 lint 共用 patterns.ts 中的 commonIgnorePatterns，gitignore 风格，以本文件所在目录为根。
    ignorePatterns: [...commonIgnorePatterns],

    // ========================================================================
    // 九、文件级覆盖（overrides）
    //
    // 每个 override 支持 files、excludeFiles 和 options；
    // options 可写顶层任意格式化选项。匹配路径相对于工作区根目录。
    // ========================================================================
    overrides: [
      {
        // Markdown 文档使用更宽行宽，并保留段落换行。
        files: ['**/*.md', '**/*.mdx'],
        options: {
          printWidth: 120,
          proseWrap: 'preserve',
        },
      },
      {
        // JSON 系文件统一使用两空格缩进。
        files: ['**/*.json', '**/*.jsonc', '**/*.json5'],
        options: {
          tabWidth: 2,
        },
      },
      {
        // YAML 文件统一使用两空格缩进和双引号。
        files: ['**/*.yml', '**/*.yaml'],
        options: {
          tabWidth: 2,
          singleQuote: false,
        },
      },
      {
        // SCSS 文件统一使用两空格缩进。
        files: ['**/*.scss'],
        options: {
          tabWidth: 2,
        },
      },
    ],
  },

  // Lint 配置：tooling/lint/index.ts（patterns / rules / typescript-rules / overrides）。
  lint,
});
