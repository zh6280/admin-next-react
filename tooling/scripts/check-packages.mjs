#!/usr/bin/env node
// ============================================================================
// check:packages
//
// packages/* 以 TS 源码直接消费（package.json exports 指向 src），不单独构建，
// 但仍然需要经过与 app 相同的静态检查。本脚本负责：
//   1. 找出 packages/* 下所有 workspace 包；
//   2. 校验每个包的检查入口：
//      - package.json 的 "check" 脚本必须包含真实检查命令
//        （vp check / vp lint / vp fmt --check / tsc）；
//      - 没有脚本时，允许在 vite.config.* 中定义 Vite Task "check"；
//   3. 没有包时正常退出，有包时由根脚本继续执行
//      vp run --filter "./packages/*" check。
//
// 退出码：
//   0 = 所有包都有可用的检查入口（或当前没有 packages）
//   1 = 存在缺少或无效检查入口的包
// ============================================================================

import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const repoRoot = fileURLToPath(new URL('../..', import.meta.url));
const packagesDir = path.join(repoRoot, 'packages');
const requireFromRepo = createRequire(path.join(repoRoot, 'package.json'));

// 优先使用仓库本地安装的 vite-plus。
// 项目不要求全局 vp；直接 spawn('vp') 在只有本地安装的机器上会找不到命令，
// 从而把「包内已定义 Vite Task check」误判为「缺少检查入口」。
function resolveLocalVp() {
  try {
    const vitePlusPackagePath = requireFromRepo.resolve('vite-plus/package.json');
    const vitePlusPackage = JSON.parse(fs.readFileSync(vitePlusPackagePath, 'utf8'));
    const binRelative =
      typeof vitePlusPackage.bin === 'string' ? vitePlusPackage.bin : vitePlusPackage.bin?.vp;

    if (typeof binRelative !== 'string') return null;

    return {
      command: process.execPath,
      args: [path.resolve(path.dirname(vitePlusPackagePath), binRelative)],
      shell: false,
    };
  } catch {
    return null;
  }
}

// 本地解析失败时再回退到 PATH 上的全局 vp；仍然找不到则返回 undefined，
// 由调用方给出明确错误，而不是静默报告「package 缺少 check」。
function resolveVpCommand() {
  const localVp = resolveLocalVp();
  if (localVp) return localVp;

  const globalVp = {
    command: 'vp',
    args: [],
    shell: process.platform === 'win32',
  };
  const probe = spawnSync(globalVp.command, ['--version'], {
    stdio: 'ignore',
    shell: globalVp.shell,
  });

  return probe.error || probe.status !== 0 ? undefined : globalVp;
}

const vpCommand = resolveVpCommand();

const CHECK_COMMAND_PATTERNS = [
  /^vp\s+check(?:\s|$)/,
  /^vp\s+lint(?:\s|$)/,
  /^vp\s+fmt\s+--check(?:\s|$)/,
  /^tsc(?:\s|$)/,
];
const VITE_CONFIG_FILES = [
  'vite.config.ts',
  'vite.config.mts',
  'vite.config.cts',
  'vite.config.js',
  'vite.config.mjs',
  'vite.config.cjs',
];

function readPackagesDir() {
  try {
    return fs.readdirSync(packagesDir, { withFileTypes: true });
  } catch (error) {
    if (error?.code === 'ENOENT') return [];
    throw new Error(
      `Cannot read ${packagesDir}: ${error instanceof Error ? error.message : String(error)}`,
      { cause: error },
    );
  }
}

function listPackageDirs() {
  const entries = readPackagesDir();

  return entries
    .filter((entry) => entry.isDirectory())
    .map((entry) => path.join(packagesDir, entry.name))
    .filter((dir) => fs.existsSync(path.join(dir, 'package.json')));
}

function findViteConfig(packageDir) {
  return VITE_CONFIG_FILES.map((name) => path.join(packageDir, name)).find((file) =>
    fs.existsSync(file),
  );
}

function readPackageJson(packageJsonPath) {
  try {
    return JSON.parse(fs.readFileSync(packageJsonPath, 'utf8'));
  } catch (error) {
    console.error(
      `Cannot read ${path.relative(repoRoot, packageJsonPath)}: ${
        error instanceof Error ? error.message : String(error)
      }`,
    );
    return null;
  }
}

function validateSourceMappedPackage(packageDir, packageJson) {
  const srcDir = path.join(packageDir, 'src');
  if (!fs.existsSync(srcDir) || !fs.statSync(srcDir).isDirectory()) {
    invalidChecks.push({
      dir: path.relative(repoRoot, packageDir),
      command: 'source-mapped packages must contain a src directory',
    });
  }

  const exportsField = packageJson.exports;
  if (exportsField === undefined || exportsField === null) {
    invalidChecks.push({
      dir: path.relative(repoRoot, packageDir),
      command: 'source-mapped packages must define exports pointing to src',
    });
    return;
  }

  const exportedTargets = JSON.stringify(exportsField);
  if (!exportedTargets.includes('./src')) {
    invalidChecks.push({
      dir: path.relative(repoRoot, packageDir),
      command: 'package exports must reference ./src',
    });
  }
}

// 没有 package.json check 脚本时，用 Vite Task 的 dry-run 判断是否存在 check task。
// --dry-run 不执行任务本身，只验证任务图。
// 返回 found + 诊断信息：任务不存在是预期分支，但 vp 自身执行失败（原生绑定、
// 配置加载错误等）应把 stderr 暴露出来，避免被当成「没有 check」。
function probeViteCheckTask(packageDir) {
  if (!findViteConfig(packageDir)) return { found: false, detail: '' };

  if (!vpCommand) {
    throw new Error(
      'Cannot locate the vp CLI. Run "pnpm install" so the local vite-plus package is available.',
    );
  }

  const result = spawnSync(vpCommand.command, [...vpCommand.args, 'run', '--dry-run', 'check'], {
    cwd: packageDir,
    stdio: ['ignore', 'ignore', 'pipe'],
    encoding: 'utf8',
    shell: vpCommand.shell,
  });

  if (result.error) {
    throw new Error(`Failed to run ${vpCommand.command}: ${result.error.message}`);
  }

  const stderr = (result.stderr ?? '').trim();
  const detail = stderr.split('\n').find((line) => line.trim() !== '') ?? '';

  return { found: result.status === 0, detail };
}

// 防止 "check": "echo ok" 这类空检查绕过 ready。
// 共享包以 TypeScript 源码消费，因此 check 必须包含 tsc；可再组合
// vp check / vp lint / vp fmt --check，但拒绝 shell 控制语法与修复模式。
function isAllowedCheckCommand(command) {
  if (/[|;<>]/.test(command) || /[\r\n]/.test(command)) return false;

  const segments = command
    .split('&&')
    .map((segment) => segment.trim())
    .filter(Boolean);

  if (segments.length === 0) return false;

  const hasTypeScriptCheck = segments.some((segment) => /^tsc(?:\s|$)/.test(segment));
  if (!hasTypeScriptCheck) return false;

  return segments.every((segment) => {
    if (segment.includes('&')) return false;
    if (/\s--(?:help|version|showConfig|init)(?:\s|$)/.test(segment)) return false;
    if (/^tsc\s+-v(?:\s|$)/.test(segment)) return false;

    const isTscCommand = /^tsc(?:\s|$)/.test(segment);
    if (isTscCommand && /\s(?:--clean|--watch|-w)(?:\s|$)/.test(segment)) return false;

    if (/^vp\s+fmt(?:\s|$)/.test(segment)) {
      return /^vp\s+fmt\s+--check(?:\s|$)/.test(segment) && !/\s--write(?:\s|$)/.test(segment);
    }

    const isMutatingCheck =
      /^vp\s+(?:check|lint)(?:\s|$)/.test(segment) &&
      /\s--fix(?:-dangerously)?(?:\s|$)/.test(segment);
    if (isMutatingCheck) return false;

    return CHECK_COMMAND_PATTERNS.some((pattern) => pattern.test(segment));
  });
}

const packages = listPackageDirs();
const missingChecks = [];
const invalidChecks = [];
const viteTaskChecks = [];
const vpErrors = [];

for (const packageDir of packages) {
  const packageJsonPath = path.join(packageDir, 'package.json');
  const packageJson = readPackageJson(packageJsonPath);

  if (!packageJson || typeof packageJson !== 'object') {
    if (packageJson !== undefined) {
      console.error(`Invalid ${path.relative(repoRoot, packageJsonPath)}: expected a JSON object.`);
    }
    process.exitCode = 1;
    continue;
  }

  const packageRuntime = packageJson.adminNextReact?.runtime;
  if (packageRuntime !== 'browser' && packageRuntime !== 'node') {
    invalidChecks.push({
      dir: path.relative(repoRoot, packageDir),
      command: 'adminNextReact.runtime must be "browser" or "node"',
    });
  }
  validateSourceMappedPackage(packageDir, packageJson);

  const checkCommand = packageJson.scripts?.check;

  if (typeof checkCommand === 'string' && checkCommand.trim() !== '') {
    if (!isAllowedCheckCommand(checkCommand)) {
      invalidChecks.push({
        dir: path.relative(repoRoot, packageDir),
        command: checkCommand,
      });
    }
    continue;
  }

  let probe;
  try {
    probe = probeViteCheckTask(packageDir);
  } catch (error) {
    vpErrors.push({
      dir: path.relative(repoRoot, packageDir),
      message: error instanceof Error ? error.message : String(error),
    });
    continue;
  }

  if (probe.found) {
    viteTaskChecks.push(path.relative(repoRoot, packageDir));
    continue;
  }

  missingChecks.push({
    dir: path.relative(repoRoot, packageDir),
    detail: probe.detail,
  });
}

if (vpErrors.length > 0) {
  console.error('Failed to run the vp CLI while validating package check entries:');
  for (const { dir, message } of vpErrors) {
    console.error(`  - ${dir}: ${message}`);
  }
  process.exitCode = 1;
}

if (missingChecks.length > 0) {
  console.error('Source-mapped packages must expose a "check" script or a Vite Task "check":');
  for (const { dir, detail } of missingChecks) {
    console.error(`  - ${dir}`);
    if (detail) console.error(`    ${detail}`);
  }
  console.error('Add a script such as "check": "vp check" so `vp run ready` validates it.');
  process.exitCode = 1;
}

if (invalidChecks.length > 0) {
  console.error(
    'Package "check" scripts must contain tsc plus real check commands ' +
      '(vp check / vp lint / vp fmt --check / tsc, with optional non-mutating arguments):',
  );
  for (const { dir, command } of invalidChecks) {
    console.error(`  - ${dir}: ${command}`);
  }
  process.exitCode = 1;
}

if (process.exitCode !== 1) {
  if (packages.length === 0) {
    console.log('No workspace packages found; skipping package checks.');
  } else {
    console.log(
      `Found ${packages.length} package(s): ` +
        `${packages.length - viteTaskChecks.length} with check scripts, ` +
        `${viteTaskChecks.length} with Vite Task checks.`,
    );
  }
}
