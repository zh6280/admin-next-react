import path from 'node:path';

import { loadEnv } from 'vite-plus';

import { browserPackageSourceFiles, nodePackageSourceFiles } from './package-runtime.ts';

const protectedRootDirs = new Set(['src', 'public', 'node_modules', '.git', '.vscode']);

function toRelativeSubdir(value: string, fallback: string, envName: string): string {
  const normalized = value.trim().replaceAll('\\', '/');
  if (normalized === '') return fallback;
  const segments = normalized.split('/').filter((segment) => segment !== '' && segment !== '.');
  const firstSegment = segments.at(0) ?? '';
  const isAbsolute = normalized.startsWith('/') || /^[A-Za-z]:/.test(normalized);
  const hasGlobCharacter = segments.some((segment) => /[*?[\]{}!]/.test(segment));
  if (
    isAbsolute ||
    segments.length === 0 ||
    segments.includes('..') ||
    hasGlobCharacter ||
    protectedRootDirs.has(firstSegment.toLowerCase())
  ) {
    throw new Error(
      `${envName} must be a relative subdirectory inside the app, got ${JSON.stringify(value)}.`,
    );
  }
  return segments.join('/');
}

const repoRoot = path.resolve(import.meta.dirname, '../..');

function readConfiguredOutputDirs() {
  const outputDirs = new Set<string>();
  const envNames = ['ADMIN_NEXT_REACT_OUT_DIR', 'APP_OUT_DIR'];

  for (const mode of ['development', 'staging', 'production']) {
    const env = loadEnv(mode, repoRoot, ['ADMIN_NEXT_REACT_', 'APP_']);
    for (const envName of envNames) {
      const value = env[envName]?.trim();
      if (value) {
        outputDirs.add(toRelativeSubdir(value, 'dist', envName));
      }
    }
  }

  return [...outputDirs].map((value) => `**/${value.replaceAll('\\', '/')}/**`);
}

const outputIgnorePatterns = readConfiguredOutputDirs();

// 通用忽略目录 / 文件。
// 按「依赖 → 产物 → 报告 → 缓存 → 生成文件」分组，新增工具目录时只改这里。
export const commonIgnorePatterns = [
  // 依赖目录
  '**/node_modules/**',

  // 构建产物（Vite 默认输出 dist）。
  // 自定义 ADMIN_NEXT_REACT_OUT_DIR 时在这里追加对应产物目录；不要笼统忽略
  // apps/**/build/**，否则会把 src/build 这类源码目录一起跳过。
  '**/dist/**',
  '**/dist-ssr/**',
  '**/output/**',
  '**/.output/**',
  ...outputIgnorePatterns,

  // 测试 / 覆盖率 / 浏览器测试报告
  '**/coverage/**',
  '**/.nyc_output/**',
  '**/playwright-report/**',
  '**/test-results/**',
  '**/cypress/videos/**',
  '**/cypress/screenshots/**',
  '**/__screenshots__/**',

  // 静态资源目录（模板、图标、字体等）
  '**/public/**',
  '**/static/**',

  // Storybook 产物
  '**/storybook-static/**',
  '**/.storybook-static/**',

  // 缓存与编辑器目录
  '**/.cache/**',
  '**/.turbo/**',
  '**/.temp/**',
  '**/.vite/**',
  '**/.vscode/**',
  '**/.idea/**',
  '**/.claude/**',

  // 快照、压缩产物、生成代码
  '**/__snapshots__/**',
  '**/*.min.js',
  '**/*.min.css',
  '**/*.generated.*',
  '**/*.tsbuildinfo',

  // 锁文件与变更日志
  '**/pnpm-lock.yaml',
  '**/package-lock.json',
  '**/yarn.lock',
  '**/bun.lockb',
  '**/CHANGELOG.md',
];

// 类型声明文件没有运行时代码，lint 阶段跳过；fmt 仍可覆盖手写声明。
export const lintOnlyIgnorePatterns = ['**/*.d.ts'];

// app 源码：浏览器环境；禁止 Node 内置模块，直接使用 process.env 只给警告。
export const appSourceFiles = ['apps/**/src/**/*.{js,jsx,ts,tsx}'];

// 浏览器侧源码总表：app + browser runtime 共享包 + Storybook stories。
export const browserSourceFiles = [
  ...appSourceFiles,
  ...browserPackageSourceFiles,
  '**/*.stories.{js,jsx,ts,tsx}',
];

// Node 侧共享包源码按 Node 环境处理。
export const nodePackageFiles = nodePackageSourceFiles;

// 测试与测试初始化文件：统一启用 Vitest 环境并放宽测试专用规则。
export const testFiles = [
  '**/*.{test,spec}.{js,jsx,ts,tsx,mjs,cjs}',
  '**/*.bench.{js,jsx,ts,tsx,mjs,cjs}',
  '**/__tests__/**/*.{js,jsx,ts,tsx}',
  '**/vitest.setup.{js,ts,mjs,mts}',
  '**/test/setup.{js,ts,mjs,mts}',
  '**/setupTests.{js,ts,jsx,tsx}',
];

// Node 侧配置与脚本：构建、代码生成、工具链配置统一按 Node 环境处理。
export const nodeFiles = [
  '**/*.config.{js,ts,mjs,mts,cjs,cts}',
  'tooling/**/*.{js,ts,mjs,mts,cjs,cts}',
  'scripts/**/*.{js,ts,mjs,mts,cjs,cts}',
  'packages/**/scripts/**/*.{js,ts,mjs,mts,cjs,cts}',
];
