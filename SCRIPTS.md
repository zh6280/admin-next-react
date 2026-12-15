# 脚本说明

本文介绍根目录 `package.json` 中的脚本及其用途。项目使用 pnpm workspace 和本地安装的 Vite+ CLI；命令示例统一使用 `pnpm exec vp`，无需全局安装 `vp`。

## 日常开发

| 命令                                   | 作用                                                             |
| -------------------------------------- | ---------------------------------------------------------------- |
| `pnpm exec vp run dev:app`           | 先运行 `ready` 门禁；全部检查通过后启动 React app 的开发服务器。 |
| `pnpm exec vp run build:app`         | 先运行 `ready` 门禁；通过后生成 production 构建产物。            |
| `pnpm exec vp run build:app:dev`     | 先运行 `ready` 门禁；通过后以 development 模式构建。             |
| `pnpm exec vp run build:app:staging` | 先运行 `ready` 门禁；通过后以 staging 模式构建。                 |

这些入口通过根目录 `--filter "./apps/website/admin-react"` 只作用于当前 React app。`--fail-if-no-match` 会在找不到匹配 app 时让命令失败，避免任务被静默跳过。

## 完整门禁

### `ready`

```bash
pnpm exec vp run ready
```

`ready` 是串联门禁的工作流入口，不负责实现具体检查，也不生成构建产物。各检查按顺序运行，任一步失败都会停止后续步骤：

1. `deps:check:peers`：使用冻结 lockfile 执行严格 peer 依赖安装检查。
2. `lint:config`：校验 Oxlint/Oxfmt 配置与当前 schema 是否匹配。
3. `vp check`：运行格式检查和 lint。
4. `check:packages`：校验共享包结构与检查入口，并执行 `packages/*` 下的包检查。
5. `check:tooling`：检查 TypeScript solution 引用，运行全仓类型检查，然后执行 tooling 测试。

所有开发服务器及构建入口都会先运行 `ready`。因此这些命令提供一致的检查门槛；只想单独运行某项检查时，可使用下面对应的命令。

## 单项检查

| 命令                              | 作用                                                                         |
| --------------------------------- | ---------------------------------------------------------------------------- |
| `pnpm exec vp fmt`                  | 按 Oxfmt 配置自动格式化文件并写回。                                          |
| `pnpm exec vp check`                | 运行格式检查和 lint；lint 只报告问题，不自动修复。                           |
| `pnpm exec vp run lint:config`      | 校验 lint/formatter 配置中的规则名、级别和选项。                             |
| `pnpm exec vp run check:packages` | 校验 `packages/*` 的结构和检查入口，然后执行各包的 `check`。                 |
| `pnpm exec vp run check:tooling`  | 执行 TypeScript solution 检查和 tooling 测试。                               |
| `pnpm exec vp run typecheck`      | 先校验 tsconfig project references，再运行 `tsc -b tsconfig.solution.json`。 |
| `pnpm exec vp test --run tooling` | 单独运行 tooling 下的测试。                                                  |

### 类型检查关系

`check:tooling` 会先运行 `typecheck`，再运行 tooling 测试；因此 `ready` 通过 `check:tooling` 覆盖类型检查和 tooling 测试。

根 `tsconfig.solution.json` 汇总 app、根配置与 tooling 的 TypeScript 工程。新增 TypeScript 工程时，应按项目约定登记到 solution references。

## 依赖管理

| 命令                                         | 作用                                                                                                             |
| -------------------------------------------- | ---------------------------------------------------------------------------------------------------------------- |
| `pnpm exec vp run deps:check`                | 查看 workspace 中可更新的依赖，不主动执行升级。                                                                  |
| `pnpm exec vp run deps:check:peers`          | 通过 `pnpm install --frozen-lockfile --strict-peer-dependencies` 检查 lockfile 一致性和 peer dependency 兼容性。 |
| `pnpm exec vp run deps:add -- <package>`     | 为 React app 添加运行时依赖，并使用默认 catalog 管理版本。                                                       |
| `pnpm exec vp run deps:add:dev -- <package>` | 为 React app 添加开发依赖，并使用默认 catalog 管理版本。                                                         |
| `pnpm exec vp run deps:up`                   | 更新 workspace 依赖，遵循当前版本范围。                                                                          |
| `pnpm exec vp run deps:up:major`             | 交互式检查并允许升级到最新版本，可能包含 major 版本变更。                                                        |

添加依赖示例：

```bash
pnpm exec vp run deps:add -- axios
pnpm exec vp run deps:add:dev -- some-tool
```

添加依赖后，请检查 `package.json`、`pnpm-workspace.yaml` 和 `pnpm-lock.yaml` 的变更，并运行 `ready`。依赖版本由 workspace catalog 集中管理，通常不要手动在 app 的 `package.json` 中填写具体版本号。

## `vp` 命令说明

- `vp check`、`vp test` 是 Vite+ 内置命令。
- `vp run <name>` 用来执行根 `package.json` 中的脚本或 workspace 任务。
- `--filter` 用来限定要运行的 workspace 项目。

例如，`vp check` 直接调用 Vite+ 检查功能；`vp run check:tooling` 则运行本项目定义的 `check:tooling` 脚本。
