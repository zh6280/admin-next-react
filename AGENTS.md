# admin-next-react 项目约定

本仓库是 Vite+ 驱动的开源后台管理模板 monorepo，专注 React 19 技术栈，不计划集成 Vue 或其他框架版本。已使用 Vite+ 1.10.0。**不要自动对本仓库运行 `vp migrate` 或 `vp create`**。

## 运行时基线

本项目运行时环境最大限度地支持 ESNext：所有与运行时或 CLI 环境相关的配置（Node 版本、tsconfig 的 `target`/`lib`、构建 target、脚本语法等）都优先选择 ESNext，除非目标环境明确不支持。

## 结构与职责

- `apps/website/admin-react`：React 19 管理端，当前唯一 app。
- 项目仅面向 React：不再为其他框架预留 catalog、lint override、构建分组或环境变量；新增能力按 React 生态选型。
- `packages/*`：共享包，以 TS 源码直接消费、不单独构建；每个包必须提供可用的 `check` 脚本或 Vite Task `check`，根 `ready` 会校验并执行。
- `tooling/build`：共享 Vite 配置工厂，以及 `defineConfig` / `lazyPlugins` 的统一出口。
- `tooling/tsconfig`：共享 TypeScript 预设（`@admin-next-react/tsconfig` 的 `base` / `web` / `node`），app 与包统一继承。
- `tooling/lint`：根 Oxlint 配置模块（patterns / rules / typescript-rules / overrides），由根 `vite.config.ts` 引用。
- 根 `vite.config.ts`：只放 fmt（lint 在 `tooling/lint`）；不要在这里写 server/build/preview。

## 命令

本项目使用项目级本地 CLI（根 `devDependencies` 的 `vite-plus`），只需使用 `pnpm exec vp`；全局 `vp` 非必需。

- 安装：`pnpm install`
- 开发：`pnpm exec vp run dev:app`（先串行执行 `ready` 门禁）
- 检查：`pnpm exec vp check`
- 共享包检查：`pnpm exec vp run check:packages`（校验包内检查入口并执行）
- Tooling 检查：`pnpm exec vp run check:tooling`（typecheck + 测试）
- `typecheck` 使用根 `tsconfig.solution.json` 的 project references 汇总 app、根配置与 tooling；新增 TypeScript 项目时必须登记到 solution references。
- React 构建：`build:app` / `build:app:dev` / `build:app:staging`（每个构建命令先串行执行 `ready` 门禁）
- 配置校验：`pnpm exec vp run lint:config`（规则名、严重级别、rule options、linter options 与 settings）
- 测试：`pnpm exec vp test --run tooling`（构建配置 + lint schema 校验器）

`vp dev` / `vp test` 是内置工具；`vp run dev` / `vp run test` 只跑 package scripts。当前 app/package 没有 test script，不要恢复 `ready` 里的 `vp run -r test`。

## 约束

- 新增依赖使用 catalog 脚本（`deps:add:*`），不要手改版本；Vite+ 相关版本只改根 catalog。
- app 的 `vite.config.ts` 只从 `@admin-next-react/build-config` 导入 Vite+ API，不要直接 import `vite-plus`。
- app 私有构建配置（proxy、alias 等）用 `@admin-next-react/build-config` 导出的 `mergeConfig` 合并增量，不要直接覆盖 `server` / `build`。
- app 源码禁止导入 `vite-plus` / `vite` / `@admin-next-react/build-config`；该边界由 lint 的 `no-restricted-imports` 强制。
- 静态资源：`src/assets` 用 import；`public/` 用 `import.meta.env.BASE_URL`（TSX）或 `%BASE_URL%`（index.html），不要硬编码根路径。
- tsconfig 统一继承 `@admin-next-react/tsconfig` 的 `base` / `web` / `node` 预设，不要在 app 里重复抄公共 `compilerOptions`。
- 后续新增 app 必须复用 `@admin-next-react/tsconfig` 与 `@admin-next-react/build-config`，禁止另起一套配置体系。
- 根 `.env*` 共享：`VITE_*` 会进入客户端产物，禁止密钥；构建期/开发服务器配置统一用 `ADMIN_NEXT_REACT_*`，不会进入客户端。本地覆盖用 `.env.local`。旧版 `APP_*` 构建变量仍兼容读取；`VITE_*` 不再作为构建变量读取（避免构建配置进入客户端）。新变量存在时旧变量会被忽略并告警。
- `packages/*` 以源码映射方式消费，不单独构建；每个包必须提供可用的检查入口（`check` 脚本必须包含 `tsc`，并可组合 `vp check` / `vp lint` / `vp fmt --check`，或使用 Vite Task `check`），`ready` / `check:packages` 会校验入口并执行，禁止让共享包绕过静态检查。每个共享包还必须在 `package.json` 的 `adminNextReact.runtime` 中声明 `browser` 或 `node`，以套用对应 lint 环境规则。`tooling/build` 与 `tooling/lint` 由 `check:tooling` 纳入同一门禁。
- sourcemap 默认按 mode 分档（production `false` / staging `hidden` / development `true`）；需要覆盖时使用 `ADMIN_NEXT_REACT_BUILD_SOURCEMAP`。
- 依赖归属：根 devDeps 只放根配置/根脚本使用的工具；所有 `@types/*` 统一由根工作区托管，app/package 不得单独声明；app/package 只声明自身框架插件或源码直接使用的依赖。TypeScript 是全局基线，只声明在根，包脚本中的 `tsc` 由根 `.bin` 解析；只有某个包确实需要不同的 TS 主版本时，才在该包内单独声明。
- 使用 Oxlint + Oxfmt，不引入 ESLint；React / JSX 由 `react` / `react-perf` / `jsx-a11y` 插件覆盖。
- 项目垂直 React 19：其他前端框架只允许在「不支持」的范围声明中出现，不得为其新增依赖、catalog、lint override、formatter 选项、构建分组、示例代码或占位文件。
- 不要为了让门禁变绿而关闭规则、删测试或降低断言。

## 当前问题状态（AN-xx）

| 编号                  | 状态       | 说明                                                                          |
| --------------------- | ---------- | ----------------------------------------------------------------------------- |
| AN-01 / AN-05         | 部分恢复   | `ready` 已纳入 tooling 测试；完整测试体系后续再接                             |
| AN-02 / AN-03 / AN-15 | 已关闭     | 项目仅维护 React，其他框架类型检查项不再适用                                  |
| AN-04 / AN-12         | 忽略       | 样板代码问题，暂不处理                                                        |
| AN-06 / AN-07         | 后续       | CI / git hooks，单独处理                                                      |
| AN-08 / AN-09         | 进行中     | 共享包与 app 架构逐步完善                                                     |
| AN-10                 | 已完成     | app 不再直接 import `vite-plus`                                               |
| AN-11                 | 已完成     | `tooling/build` 空值修复 + 纯函数测试                                         |
| AN-13                 | 按设计保留 | 环境/安全默认值保持现状                                                       |
| AN-14                 | 已完成     | README / AGENTS / LICENSE                                                     |
| AN-16                 | 已完成     | 根 tsconfig 已补 skipLibCheck；独立 tsc 检查通过                              |
| AN-17                 | 已修复     | React app 样例代码已整理格式并通过专项 fmt 检查；全仓检查仍有既有文件待整理。 |
| AN-18                 | 已验证关闭 | 手动验证通过，console 清理无需修改                                            |
| AN-19                 | 已修复     | 优先解析本地 vp；保留 stderr 诊断                                             |
| AN-20                 | 已修复     | 新增 check:tooling 并接入 ready                                               |
| AN-21                 | 保留       | lint 配置预留占位，不改动                                                     |
| AN-22                 | 已修复     | `vite` 别名满足 peer ^8；新增严格校验脚本                                     |
| AN-23                 | 保留       | Node 26 / TS 7 基线为决策项，保留                                             |
| AN-24                 | 已修复     | README 版本号与忽略规则已修正                                                 |

### 架构评审新增（AN-25～AN-72）

同一 AN 编号体系，供修复时直接引用。

| 编号  | 优先级 | 状态       | 说明                                                                                                                                                                                                                               |
| ----- | ------ | ---------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| AN-25 | P0     | 待验证     | `ready` 全链路验证；格式检查还被 CSS/tooling 文件阻断，tooling 测试有既有失败。                                                                                                                                                    |
| AN-26 | P0     | 保留       | 预留目录；文档与 lint glob 保持规划态。                                                                                                                                                                                            |
| AN-27 | P1     | 已补充说明 | `tsconfig.solution.json` 汇总 app、根配置与 tooling 的项目引用；各子项目由自身 tsconfig 管理。                                                                                                                                     |
| AN-28 | P1     | 已补充说明 | 项目级本地 Vite+ CLI（根 devDependencies 的 `vite-plus`），不使用全局 `vp`；Node / pnpm 版本以 nvm 安装的 Node.js 为准；`pnpm-workspace.yaml` 不配置 `runtimeOnFail` / `pmOnFail`，`devEngines.onFail=download` 保留自动下载兜底。 |
| AN-29 | P1     | 已修复     | 取消 `createSharedConfig` 的 `name` 参数，固定 `ADMIN_NEXT_REACT_`。                                                                                                                                                               |
| AN-30 | P1     | 已修复     | legacy 仅保留 `APP_*`；`VITE_*` 不再作为构建变量读取。                                                                                                                                                                             |
| AN-31 | P1     | 已修复     | lint 关闭 `typeCheck`；`typecheck` 使用根 solution project references 覆盖 app、根配置与 tooling。                                                                                                                                 |
| AN-32 | P2     | 按设计保留 | 以 `rolldownOptions.output.minify` 为准。                                                                                                                                                                                          |
| AN-33 | P2     | 按设计保留 | preview 与 dev 端口独立。                                                                                                                                                                                                          |
| AN-34 | P2     | 已修复     | staging 改为 `hidden`，避免源码随 bundle 下发；需要内联时用 `ADMIN_NEXT_REACT_BUILD_SOURCEMAP=inline` 覆盖。                                                                                                                       |
| AN-35 | P2     | 已验证关闭 | 手动验证通过。                                                                                                                                                                                                                     |
| AN-36 | P2     | 已调整     | 依赖添加脚本按当前单 app 简化为 `deps:add` / `deps:add:dev`；统一使用默认 catalog。                                                                                                                                                |
| AN-37 | P2     | 已修复     | app 显式声明 `vite-plus`，脚本不再依赖根 `.bin`。                                                                                                                                                                                  |
| AN-38 | P2     | 已修复     | schema 关键节点缺失时 fail-fast，并补充测试。                                                                                                                                                                                      |
| AN-39 | P2     | 已修复     | 移除 AGENTS.md 的通用 Vite+ 迁移指令。                                                                                                                                                                                             |
| AN-40 | P2     | 已修复     | 删除陈旧本地 `dist`。                                                                                                                                                                                                              |
| AN-41 | P2     | 已修复     | 清理 `.env.production` / `.env.staging` 尾部空行。                                                                                                                                                                                 |
| AN-42 | P0     | 已修复     | 修复完整 ready 链路中的检查配置并接轨 workspace 类型检查。                                                                                                                                                                         |
| AN-43 | P1     | 已修复     | 默认开发服务器仅监听本机；局域网调试通过未提交的 `.env.local` 覆盖。                                                                                                                                                               |
| AN-44 | P1     | 忽略且保留 | 开源作品保留 staging sourcemap 设计，部署策略由使用方决定。                                                                                                                                                                        |
| AN-45 | P1     | 已修复     | app build 改为执行根 `tsconfig.solution.json`，与全局 workspace 检查接轨。                                                                                                                                                         |
| AN-46 | P1     | 忽略       | CI 建设中，暂不处理。                                                                                                                                                                                                              |
| AN-47 | P2     | 忽略       | git hooks 未来建设中，暂不处理。                                                                                                                                                                                                   |
| AN-48 | P2     | 忽略       | 共享包未来建设中，暂不处理真实包验证。                                                                                                                                                                                             |
| AN-49 | P2     | 已修复     | 包检查入口增加 runtime 校验，并保留非变更检查命令约束。                                                                                                                                                                            |
| AN-50 | P2     | 忽略且保留 | 当前只有单 app，共享根环境变量按现状保留。                                                                                                                                                                                         |
| AN-51 | P2     | 已修复     | 自定义输出目录会动态加入 lint/fmt 忽略模式。                                                                                                                                                                                       |
| AN-52 | P2     | 已修复     | app 硬编码范围与新增 app 时的登记要求已写入说明文档。                                                                                                                                                                              |
| AN-53 | P3     | 已修复     | `@types/*` 统一根工作区托管，app/package 不得单独声明。                                                                                                                                                                            |
| AN-54 | P2     | 已修复     | 新增 solution 校验脚本，检查 TypeScript 项目引用一致性。                                                                                                                                                                           |
| AN-55 | P2     | 已修复     | `check:tooling` 纳入 solution references 一致性校验。                                                                                                                                                                              |
| AN-56 | P1     | 已修复     | lint 输出目录读取进程环境配置，与构建命令保持一致；mode-specific 输出目录由构建前统一注入。                                                                                                                                        |
| AN-57 | P1     | 已修复     | `.npmrc` 采用严格 peer 依赖基线。                                                                                                                                                                                                  |
| AN-58 | P2     | 已补充说明 | app 保留 `vite` 以满足 React 插件 peer；Vite+ API 仍由共享配置包统一提供。                                                                                                                                                         |
| AN-59 | P2     | 已调整     | `ready` 只执行门禁检查；所有构建模式在实际构建前串行执行 `ready`。                                                                                                                                                                 |
| AN-60 | P2     | 忽略       | `packages/*` 仍在建设中，暂不统一补充文档。                                                                                                                                                                                        |
| AN-61 | P2     | 已补充说明 | `check:packages` 只负责扫描 `packages/*`，apps/tooling 由各自门禁覆盖。                                                                                                                                                            |
| AN-62 | P2     | 已补充说明 | `tsconfig.json` 是目录级 solution 项目入口，`tsconfig.app.json` / `tsconfig.node.json` 是其子项目。                                                                                                                                |
| AN-63 | P3     | 保留       | lint 配置加载时 fail-fast 校验共享包 runtime。                                                                                                                                                                                     |
| AN-64 | P3     | 已修复     | package checker 纳入 exports、src 目录和源码入口约束。                                                                                                                                                                             |
| AN-65 | P0     | 已修复     | 修复全仓格式检查问题。                                                                                                                                                                                                             |
| AN-66 | P0     | 已修复     | 修复 `mergeConfig` 测试断言并通过 tooling 测试。                                                                                                                                                                                   |
| AN-67 | P2     | 已修复     | production build 输出目录清理警告已消失。                                                                                                                                                                                          |
| AN-68 | P2     | 已验证     | lint 与构建输出目录配置已拉通，当前无阻断问题。                                                                                                                                                                                    |
| AN-69 | P3     | 保留       | React 示例保留一条非阻断性能 warning。                                                                                                                                                                                             |
| AN-70 | P2     | 已修复     | README 与 AGENTS 已同步完整 ready 通过后的实际状态。                                                                                                                                                                               |
| AN-71 | P2     | 忽略       | `.env.local` 按局域网开发需求保留 `DEV_HOST=true`。                                                                                                                                                                                |
| AN-72 | P3     | 保留       | React 示例性能 warning 暂不处理，不影响门禁。                                                                                                                                                                                      |

修复批次（建议）：

1. AN-25（清理剩余格式与测试失败后执行完整 ready）
2. AN-27 / AN-28 / AN-31（配置基线）
3. AN-26 / AN-37（共享包与依赖边界）
4. AN-29 / AN-30 / AN-32 / AN-33 / AN-35（设计与构建）
5. AN-38 / AN-39 / AN-40 / AN-41（文档与整洁）

修复约定：提交信息或 PR 标题引用 `AN-xx`，例如 `fix(AN-27): ...`。

验证：`ready` 已完整通过（严格 peer 安装、格式与 lint、配置 schema、packages 检查、solution references、workspace 类型检查和 tooling 测试均通过）；生产构建由 `build:app` 在 `ready` 成功后执行；当前仅保留一条非阻断 `react-perf` warning。
