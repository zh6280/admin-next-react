# admin-next-react

Vite+ 驱动的开源后台管理模板 monorepo，专注 React 19 技术栈。项目只维护 React 版本，不计划集成 Vue 或其他框架；工程化基建围绕 React 垂直、可持续演进。

> 当前处于基础设施搭建阶段：共享包和 React app 的业务架构仍在逐步完善；格式、lint 和类型检查由根级门禁覆盖。

## 技术栈范围

- 只维护 React 19 版本，不集成 Vue（或其他框架）版本，也不为其预留 catalog、lint override、构建分组或环境变量。
- 新增能力按 React 生态选型；共享包优先保持纯 TS、与具体框架解耦，便于在 React 体系内复用。

## 目录结构

| 路径                       | 说明                                                                  |
| -------------------------- | --------------------------------------------------------------------- |
| `apps/website/admin-react` | React 19 管理端（当前唯一 app）                                       |
| `packages/*`               | 共享包占位（源码映射，不单独构建；每个包需提供 `check` 脚本）         |
| `tooling/build`            | 共享 Vite 构建配置与 Vite+ API 统一出口                               |
| `tooling/tsconfig`         | 共享 TypeScript 预设（base / web / node），app 与包统一继承           |
| `tooling/lint`             | 根 Oxlint 配置模块（patterns / rules / typescript-rules / overrides） |
| `tooling/scripts`          | 工具链校验脚本（lint/fmt schema、packages check 脚本校验）            |

## 环境要求

| 工具       | 版本        | 说明                                                                    |
| ---------- | ----------- | ----------------------------------------------------------------------- |
| Node.js    | `>=26.15.0` | [`.nvmrc`](./.nvmrc) 与 `engines.node`                                  |
| pnpm       | `12.29.0`   | 顶层 `packageManager` + `devEngines.packageManager`（保留自动下载兜底） |
| TypeScript | `~7.0.2`    | 根 devDependencies（全局基线），版本由 catalog 锁定                     |
| Vite+ `vp` | `1.10.0`    | 根 catalog 精确锁定；全局安装可选                                       |

本项目使用项目级本地 CLI（根 `devDependencies` 的 `vite-plus`），全局安装 `vp` 非必需；如需跨项目直接使用 `vp`，可执行：

- macOS / Linux：`curl -fsSL https://vite.plus | bash`
- Windows（PowerShell）：`irm https://vite.plus/ps1 | iex`

下文命令统一使用 `pnpm exec vp`；若全局 `vp` 可用，可省略 `pnpm exec` 前缀。

## 快速开始

```bash
pnpm install
pnpm exec vp run dev:react
```

| App         | dev 端口 | preview 端口 | base      |
| ----------- | -------- | ------------ | --------- |
| admin-react | 8888     | 6280         | `/react/` |

端口与 base 由根 `.env` 中的 `ADMIN_NEXT_REACT_*` 决定（`.env` 是唯一来源；当前项目只有一个 React app，命名空间固定）。开发服务器和 preview 分别使用 `ADMIN_NEXT_REACT_DEV_HOST`、`ADMIN_NEXT_REACT_PREVIEW_HOST`；preview 默认仅监听本机。

## 常用命令

| 命令                                   | 说明                                                                                                    |
| -------------------------------------- | ------------------------------------------------------------------------------------------------------- |
| `pnpm exec vp run dev:react`           | 启动 React app                                                                                          |
| `pnpm exec vp check`                   | fmt + lint（typecheck 由 `typecheck` / `check:tooling` 负责）                                           |
| `pnpm exec vp run check:packages`      | 校验 packages/* 的检查入口并执行                                                                        |
| `pnpm exec vp run typecheck`           | 类型检查（tsconfig.solution.json 引用的所有项目）                                                       |
| `pnpm exec vp run build:react`         | 构建 React（production）                                                                                |
| `pnpm exec vp run build:react:dev`     | 构建 React（development，`.env.development`）                                                           |
| `pnpm exec vp run build:react:staging` | 构建 React（staging，`.env.staging`）                                                                   |
| `pnpm exec vp run lint:config`         | 校验 Oxlint/Oxfmt 配置与 schema（含 options/settings）                                                  |
| `pnpm exec vp test --run tooling`      | 运行 tooling 下的构建配置与 schema 校验器测试                                                           |
| `pnpm exec vp run ready`               | 完整门禁：严格依赖、fmt/lint、配置、packages、workspace 类型检查、tooling 测试和 React production build |

> `ready` 设计为完整门禁：依次执行严格 peer 依赖安装、`check`、`lint:config`、`check:packages`、`check:tooling` 和 React production build；任何步骤失败都会阻断流程。`check` 覆盖格式与 lint，`check:tooling` 覆盖 solution references 校验、workspace 类型检查和 tooling 测试。

补充检查入口：

- `check:tooling`：执行根 `tsconfig.solution.json` 汇总的 `typecheck`，并运行 `vp test --run tooling`。
- `deps:check:peers`：`pnpm install --frozen-lockfile --strict-peer-dependencies`，新增 Vite 插件后做一次严格 peer 校验。

## 构建模式

- `vp run ready`：production 模式，构建 React。
- `vp run build:react`：构建 React（production）。根任务会先执行完整 workspace 类型检查。
- `vp run build:react:dev`：构建 React（development，读取 `.env.development`）。根任务会先执行完整 workspace 类型检查。
- `vp run build:react:staging`：构建 React（staging，读取 `.env.staging`）。根任务会先执行完整 workspace 类型检查。
- 构建与 `ready` 使用 `--fail-if-no-match`，没有匹配的 app 时直接失败，不会静默跳过。
- sourcemap 默认按 mode 分档：production 不生成、staging `hidden`、development 全量；可用 `ADMIN_NEXT_REACT_BUILD_SOURCEMAP`（`hidden` / `inline` / `true` / `false`）覆盖。
- `packages/*` 以 TS 源码直接消费，不单独构建；每个包必须声明 `check` 脚本或 Vite Task `check`，并在 `package.json` 的 `adminNextReact.runtime` 声明 `browser` 或 `node`，由 lint 应用对应的运行环境约束。当前 `check:packages` 只负责扫描 `packages/*`，不负责 `apps/**` 或 `tooling/*`。
- `typecheck` 覆盖所有 TypeScript project references：app、根配置与 tooling；新增 app 或 tooling TypeScript 项目时，将其加入根 `tsconfig.solution.json` 的 references。`check:tooling` 在此基础上运行 `vp test --run tooling`，`ready` 会一并校验；自定义输出目录（`ADMIN_NEXT_REACT_OUT_DIR`）由 lint/fmt 自动读取并复用构建侧路径校验，非法路径或 glob 元字符会直接失败。

## 配置与约定

- Vite+ 与 Vite 的版本由根 [pnpm-workspace.yaml](./pnpm-workspace.yaml) 的 catalog 锁定；Vitest、Oxlint、Oxfmt 随 `vite-plus` 捆绑，不单独在 catalog 中声明。新增直接依赖优先使用 `deps:add:*` 脚本。
- `vite` 在 catalog 中等价于 `@voidzero-dev/vite-plus-core`（当前 8.x）：新增 Vite 插件时确认其 peer 范围覆盖 `^8`，并用 `vp why vite` 核对解析结果；`deps:check:peers` 会用严格模式再验证一次。
- `vp run lint:config` 会按当前 Oxlint schema 校验规则名、严重级别、rule options、linter options 与 settings；升级 Vite+ 后先跑它，避免规则/选项被静默忽略。
- 根 [vite.config.ts](./vite.config.ts) 只放 `fmt`，并引用 [tooling/lint](./tooling/lint/) 的模块化 lint 配置；`server` / `build` / `preview` 由 [tooling/build](./tooling/build/index.ts) 的 `createSharedConfig(mode)` 提供给各 app。
- app 的 `vite.config.ts` 保留 `vite` 直接开发依赖，因为 `@vitejs/plugin-react` 需要它作为 peer；app 同时保留 `vite-plus`，因为 app 的 `dev` / `build` / `preview` scripts 直接执行本地 `vp` CLI。Vite+ API 仍由 `@admin-next-react/build-config` 统一提供，app 配置不直接导入 `vite-plus`。
- app 的 `vite.config.ts` 只从 `@admin-next-react/build-config` 主入口导入 `defineConfig` / `lazyPlugins` / `createSharedConfig` / `mergeConfig`，不直接 import `vite-plus` / `vite`；app 源码禁止导入这三种构建工具。该边界由 Oxlint `no-restricted-imports` 强制。
- app 私有配置（proxy、alias 等）用 `mergeConfig` 合并增量，不要直接覆盖 `server` / `build`，否则会丢失共享字段。
- app 端口与 base 不在 app 代码里维护默认值：根 `.env` 的 `ADMIN_NEXT_REACT_*` 是唯一来源，缺失或非法时开发/构建直接报错。
- 项目当前只维护一个 React app，`createSharedConfig` 不再接收 `name`；构建期变量固定读取 `ADMIN_NEXT_REACT_*`。新增 app 时再显式设计命名空间，不要复用隐式特例。
- TypeScript 配置统一继承 [tooling/tsconfig](./tooling/tsconfig)（`@admin-next-react/tsconfig`）的 `base` / `web` / `node` 预设；app 只保留 jsx、paths、include 等差异项。项目采用目录级 TypeScript solution 约定：每个独立工程使用目录下的 `tsconfig.json` 作为 solution 项目入口；`tsconfig.app.json`、`tsconfig.node.json` 等是被该入口引用的子项目，不直接加入根 `tsconfig.solution.json`。新增独立 TypeScript 工程时必须提供并登记自己的 `tsconfig.json`。
- 根 `.env*` 为全仓库共享：`VITE_*` 会进入客户端产物（禁止存放密钥）；构建期/开发服务器配置统一使用 `ADMIN_NEXT_REACT_*`，不会进入客户端。本地覆盖使用 `.env.local`（已被忽略）。旧版 `APP_*` 构建变量仍会兼容读取；`VITE_*` 不再作为构建变量读取，避免构建配置进入客户端产物。`VITE_REQUEST_SERVER_URL` 当前作为公开 API 地址示例提供，尚未接入 API client，不应写入 token 或其他敏感信息。
- `packages/*` 是源码映射的共享包，不单独构建；每个共享包必须提供 `check` 脚本或 Vite Task `check`，并声明 `adminNextReact.runtime` 为 `browser` 或 `node`。`check:packages` 只扫描 `packages/*`；`apps/**` 和 `tooling/*` 分别由 app build、`typecheck`、`check:tooling` 覆盖。共享包还必须有 `src` 目录，并在 `exports` 中指向 `./src`。
- 项目使用 Oxlint + Oxfmt，不引入 ESLint；React / JSX 由 `react` / `react-perf` / `jsx-a11y` 插件覆盖。

app 级增量配置的推荐写法：

```ts
// apps/website/admin-react/vite.config.ts
export default defineConfig(({ mode }) =>
  mergeConfig(createSharedConfig(mode), {
    plugins: lazyPlugins(() => [react()]),
    server: {
      proxy: {
        '/api': { target: 'https://dev-api.example.com', changeOrigin: true },
      },
    },
  }),
);
```

## 静态资源

- `src/assets` 下的资源用 `import` 引入，Vite 会自动处理 base 与文件 hash。
- `public/` 下的资源不会经过模块处理：
  - TSX / TS 中使用 `import.meta.env.BASE_URL` 拼接；
  - `index.html` 中使用 `%BASE_URL%`。
- `base` 为完整 URL 或 `./sub` 相对路径时会自动补齐尾斜杠；不允许包含 query string / hash，因此 `BASE_URL` 可以直接拼接文件名。
- 不要硬编码以 `/` 开头的 public 资源路径，否则在 `/react/` 或 CDN base 下会 404。

## 依赖归属

- 根 `devDependencies`：只放服务根配置/根脚本的工具，例如 `vite-plus`、`typescript`、`@types/node`、`@types/react`、`@types/react-dom`、`@admin-next-react/tsconfig`。所有 `@types/*` 统一由根工作区托管，app/package 不得单独声明。
- **TypeScript 是全局基线，只在根声明**；app/package 的脚本中直接使用 `tsc`，由 pnpm 把根 `.bin` 加入 PATH 解析。
- app / package 的 `devDependencies`：该包自己的框架插件等专属工具；`@types/*` 不在 app/package 中重复声明。
- 运行时依赖：只声明在真正 import 它的包中，pnpm 的隔离链接会阻止幽灵依赖。
- 同一版本由 catalog 统一；pnpm 只在根 `node_modules/.pnpm` 保留一份实体，各包的 `node_modules` 只是符号链接。
- **例外**：若某个包确实需要固定不同的 TS 主版本，才在该包单独声明 `typescript`，作为显式版本例外；普通使用不要重复声明。

## 已知状态

- React：构建通过。
- 完整 `ready` 已验证通过：严格 peer 安装、格式与 lint、配置 schema、packages 检查、solution references、workspace 类型检查、tooling 测试和 React production build 均通过。
- 当前 `vp check` 无 error，仅保留一条 `react-perf(jsx-no-new-function-as-prop)` 非阻断 warning。
- 单元测试体系暂缓；当前保留 `tooling/build` 的纯函数测试与 `tooling/scripts` 的 schema 校验器测试，并通过 `check:tooling` 纳入 `ready`。
- CI、git hooks、共享包与 app 业务架构仍在后续计划中。

## 浏览器支持

构建目标为 `esnext`，仅面向现代 evergreen 浏览器（Chrome / Edge / Firefox / Safari 近期版本），不包含 IE 兼容与旧浏览器 polyfill。如需兼容旧浏览器，请降低 `build.target`，并引入 browserslist、`@vitejs/plugin-legacy` / autoprefixer。

## License

[MIT](./LICENSE)
