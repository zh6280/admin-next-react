// ============================================================================
// 共享构建/服务/预览配置（工作区级）
//
// 背景：Vite+ 的 `vp dev/build/preview/pack` 永远作用于「某个具体 app」，
//       加载的是该 app 自己的 vite.config.ts —— 根 vite.config.ts 的
//       server/build/preview 块不在这条解析链上，写在根里不会生效。
//       （见 node_modules/vite-plus/docs/guide/monorepo.md → App Commands）
//
// 因此这些 Vite 层配置必须落到各 app。为避免在各 app 之间重复维护，
// 这里抽成一份工厂函数，由各 app 的 vite.config.ts import 复用。
//       （见 monorepo.md → Composing Configuration Files）
//
// 注意导入来源：
//   - loadEnv / UserConfig 从 'vite-plus' 导入：vite-plus 的入口做了 `export * from 'vite'`，
//     已把 Vite 的 loadEnv / UserConfig 一并再导出，直接从 'vite-plus' 取即可获得类型，
//     无需再单独依赖 'vite'。
//   - defineConfig / lazyPlugins 也由本包统一 re-export，各 app 只从
//     @admin-next-react/build-config 导入，不直接依赖 'vite-plus'。
// ============================================================================
import { fileURLToPath } from 'node:url';

import { defineConfig, lazyPlugins, loadEnv, mergeConfig, type UserConfig } from 'vite-plus';

import { toRelativeSubdir } from './output-dir.ts';

// 统一出口：各 app 只依赖 @admin-next-react/build-config，不再直接 import 'vite-plus'。
// 这样既避免了 app 通过根 node_modules 间接解析 vite-plus 的幽灵依赖，
// 也让 Vite+ 相关 API 的升级影响面收敛到本包。

// 仓库根目录：本文件位于 <root>/tooling/build/，上溯两级即根。
// 不能用 process.cwd()，因为 `vp -C apps/website/admin-react build` 会把
// cwd 切到 app 目录，导致读不到放在仓库根的 .env* 文件。
const repoRoot = fileURLToPath(new URL('../..', import.meta.url));

// 构建期环境变量命名空间。项目为 admin-next-react，统一使用 ADMIN_NEXT_REACT_ 前缀，
// 避免与宿主环境的通用 APP_* 变量碰撞。
const BUILD_ENV_NAMESPACE = 'ADMIN_NEXT_REACT_';
// 唯一 React app 的 legacy 名称段：ADMIN_NEXT_REACT_BASE → APP_REACT_BASE。
const APP_ENV_KEY = 'REACT';
// 旧版构建期前缀：只兼容 APP_*。VITE_* 会被 Vite 注入客户端，
// 若作为构建变量回退会与 envPrefix: ['VITE_'] 的边界冲突（AN-30）。
const LEGACY_BUILD_ENV_NAMESPACES = ['APP_'];

// 只对原始值做字符串化：避免对象被 String() 成 '[object Object]'，
// 也避免类型感知 lint 的 no-base-to-string 告警。
function normalizeString(value: unknown): string | undefined {
  if (typeof value === 'string') return value.trim();
  if (typeof value === 'number' || typeof value === 'boolean' || typeof value === 'bigint') {
    return String(value).trim();
  }
  return undefined;
}

// 将可选环境变量安全转为数字：缺失、空串或非法值（NaN/Infinity）时回退到默认值。
// 必需端口使用 requirePort，不做静默回退，避免错误配置被默认值掩盖。
function toNumber(value: unknown, fallback: number): number {
  const normalizedValue = normalizeString(value);
  if (normalizedValue === undefined || normalizedValue === '') return fallback;

  const parsed = Number(normalizedValue);
  return Number.isFinite(parsed) ? parsed : fallback;
}

function toNonNegativeInteger(value: unknown, fallback: number): number {
  const normalizedValue = normalizeString(value);
  if (normalizedValue === undefined || normalizedValue === '') return fallback;

  const parsed = Number(normalizedValue);
  return Number.isSafeInteger(parsed) && parsed >= 0 ? parsed : fallback;
}

function toBoolean(value: unknown, truthyValues = ['true']): boolean {
  const normalizedValue = normalizeString(value);
  if (normalizedValue === undefined) return false;

  return truthyValues.includes(normalizedValue.toLowerCase());
}

// server.host 支持 boolean | string：
//   'true' → true（监听所有地址）、'false'/空 → false（仅 localhost）、
//   其余按字符串处理（如显式指定 '0.0.0.0' 或某个网卡 IP）。
function toHost(value: string | undefined): boolean | string {
  // 变量缺失（loadEnv 对未设置的键返回 undefined）时回退到 false（仅 localhost），
  // 避免 String(undefined) → 'undefined' 被当成字面量主机名。
  if (value === undefined) return false;
  const normalizedValue = value.trim();
  if (normalizedValue === '' || normalizedValue.toLowerCase() === 'false') return false;
  if (normalizedValue.toLowerCase() === 'true') return true;
  return normalizedValue;
}

// 规范化部署基础路径 base（对应 Vite 的 base 选项）。
//   - base 是必需配置；空串直接抛错，不再接受 fallback。
//   - 不允许 query string / hash：它们会被拼进 public 资源 URL，导致无法正确解析。
//   - 完整 URL（含 '://'，如 CDN 地址）补齐尾斜杠后返回：客户端会用
//     `${import.meta.env.BASE_URL}file` 拼接 public 资源，缺少尾斜杠会产生错误 URL。
//   - 以 './' 开头的相对路径补齐尾斜杠（'./' 本身保持不变）。
//   - 其余按「站点子路径」处理，补齐首尾斜杠（Vite 要求 base 以 '/' 开头和结尾，
//     否则会打印警告并自行修正）。
function toBase(value: string): string {
  const normalizedValue = value.trim();
  if (normalizedValue === '') {
    throw new Error('base must be a non-empty string.');
  }
  if (normalizedValue.includes('?') || normalizedValue.includes('#')) {
    throw new Error('base must not contain a query string or hash.');
  }
  if (normalizedValue.includes('://')) {
    return normalizedValue.endsWith('/') ? normalizedValue : `${normalizedValue}/`;
  }
  if (normalizedValue.startsWith('./')) {
    return normalizedValue === './' || normalizedValue.endsWith('/')
      ? normalizedValue
      : `${normalizedValue}/`;
  }
  const withLeading = normalizedValue.startsWith('/') ? normalizedValue : `/${normalizedValue}`;
  return withLeading.endsWith('/') ? withLeading : `${withLeading}/`;
}

// 规范化 build.sourcemap（Vite 接受 boolean | 'inline' | 'hidden'）。
//   - 显式设了 ADMIN_NEXT_REACT_BUILD_SOURCEMAP：只接受 'hidden' | 'inline' | 'true' | 'false'；
//     其他非空值直接抛错，避免拼写错误被静默回退到 mode 默认。
//   - 未设（或空串/空白）时按 mode 分档：
//       'production'  → false     （不生成 .map，产物绝对轻量，也不外泄源码）
//       'staging'     → 'hidden'  （生成独立 .map，但不在 JS 中写 sourceMappingURL，避免源码随 bundle 下发）
//       'development' → true      （生成完整外链 .map，便于调试）
//       其余自定义 mode           → true（按开发档处理）
//   - 若线上仍需还原堆栈（如接 Sentry），把 ADMIN_NEXT_REACT_BUILD_SOURCEMAP 显式设为 'hidden' 覆盖此默认即可。
function toSourcemap(value: string | undefined, mode: string): boolean | 'inline' | 'hidden' {
  const normalizedValue = (value ?? '').toLowerCase().trim();

  if (normalizedValue === '') {
    // 按 mode 分档：production 不出 map；staging 生成 hidden map；development / 其余出完整外链 map
    if (mode === 'production') return false;
    if (mode === 'staging') return 'hidden';
    return true;
  }

  if (normalizedValue === 'hidden' || normalizedValue === 'inline') return normalizedValue;
  if (normalizedValue === 'true') return true;
  if (normalizedValue === 'false') return false;

  throw new Error(
    'ADMIN_NEXT_REACT_BUILD_SOURCEMAP must be one of hidden, inline, true, false; ' +
      `got ${JSON.stringify(value)}.`,
  );
}

const imgResourcesTypeList = ['.svg', '.png', '.jpg', '.jpeg', '.webp', '.avif', '.gif', '.ico'];

// 构建期需要从产物中剔除的 console 方法名。
//   - console.warn / console.error 是线上告警与错误上报入口，必须保留；
//   - 其余 console.* 视为调试输出，用数组 includes 的排除匹配实现，将来新增的调试方法会自动纳入；
//   - Console 是构造器而不是日志方法，不属于「保留的日志级别」，单独排除，避免被当成纯函数调用；
//   - Rolldown 的 treeshake.manualPureFunctions 只接受字符串数组，必须在配置求值时算好，
//     不能传入函数（传函数会报 TS2322）。
const consoleDebugFunctions = Object.keys(console)
  .filter((key) => key !== 'Console' && !['warn', 'error'].includes(key))
  .map((key) => `console.${key}`);

// 生成同一配置项在旧命名空间下的变量名，用于兼容读取并输出弃用警告。
// 旧项目前缀是 ADMIN_NEXT_：
//   全局项 ADMIN_NEXT_REACT_OUT_DIR → APP_OUT_DIR
//   app 项  ADMIN_NEXT_REACT_BASE    → APP_REACT_BASE
// 因此 legacy 后缀由调用方提供：全局项只传变量后缀，app 项额外带 APP_ENV_KEY 段。
function legacyEnvNames(suffix: string): string[] {
  return LEGACY_BUILD_ENV_NAMESPACES.map((prefix) => `${prefix}${suffix}`);
}

// 读取环境变量：优先新命名空间；缺失时回退到旧命名空间并输出弃用警告。
// 这样旧 .env.local / CI 覆盖不会静默失效。
function readEnv(
  env: Record<string, string | undefined>,
  name: string,
  legacyNames: string[] = [],
): string | undefined {
  const value = env[name]?.trim();
  const legacyEntries = legacyNames
    .map((legacyName) => [legacyName, env[legacyName]?.trim()] as const)
    .filter(([, legacyValue]) => legacyValue !== undefined && legacyValue !== '');

  for (const [legacyName, legacyValue] of legacyEntries) {
    if (value !== undefined && value !== '') {
      // 新变量存在时仍然提醒旧变量已被忽略，避免 .env.local 覆盖静默失效。
      console.warn(`[admin-next-react] ${legacyName} is ignored; use ${name} instead.`);
      continue;
    }

    console.warn(`[admin-next-react] ${legacyName} is deprecated; use ${name} instead.`);
    return legacyValue;
  }

  return value;
}

// 读取必需的环境变量：缺失或空串直接抛错。
// 端口与 base 等 app 级配置以根 .env 为唯一来源，避免代码里再维护一套默认值。
function requireEnv(
  env: Record<string, string | undefined>,
  name: string,
  legacyNames: string[] = [],
): string {
  const value = readEnv(env, name, legacyNames);
  if (value === undefined || value === '') {
    throw new Error(
      `Missing required environment variable ${name}. Add it to the workspace .env file.`,
    );
  }
  return value;
}

// 读取必需的端口环境变量：必须是 0–65535 的整数。
// 端口 0 允许 Vite 自行选择可用端口；非整数、负数或越界值直接抛错。
function requirePort(
  env: Record<string, string | undefined>,
  name: string,
  legacyNames: string[] = [],
): number {
  const value = requireEnv(env, name, legacyNames);
  const parsed = Number(value);
  if (!Number.isInteger(parsed) || parsed < 0 || parsed > 65535) {
    throw new Error(
      `Environment variable ${name} must be an integer port between 0 and 65535, got ${JSON.stringify(value)}.`,
    );
  }
  return parsed;
}

// 纯配置解析：只依赖传入的 env / envDir / mode，不读文件系统。
// 项目只有一个 React app，构建期变量固定读取 ADMIN_NEXT_REACT_*，
// 不再按 app 名称推导命名空间（AN-29）。
// 拆出纯函数是为了让测试可以注入 env，验证优先级、校验与默认值。
function resolveSharedConfig(
  env: Record<string, string | undefined>,
  envDir: string,
  mode: string,
): UserConfig {
  // 全局项：旧变量名 = APP_ + 去掉项目前缀后的后缀。
  const readSharedEnv = (name: string) =>
    readEnv(env, name, legacyEnvNames(name.slice(BUILD_ENV_NAMESPACE.length)));

  // app 项：旧变量名 = APP_ + APP_ENV_KEY + '_' + 变量后缀。
  const legacyAppEnvNames = (name: string) =>
    legacyEnvNames(`${APP_ENV_KEY}_${name.slice(BUILD_ENV_NAMESPACE.length)}`);
  const requireAppEnv = (name: string) => requireEnv(env, name, legacyAppEnvNames(name));
  const requireAppPort = (name: string) => requirePort(env, name, legacyAppEnvNames(name));

  // base 是必需项；缺失时 requireAppEnv 会直接报错，避免静默回退到错误的部署路径。
  const baseValue = requireAppEnv(`${BUILD_ENV_NAMESPACE}BASE`);

  // 输出目录先做安全校验：只允许 app 内的相对子目录，非法值直接抛错，
  // 避免 cleanDir 在构建前清空源码或仓库。
  const outDir = toRelativeSubdir(
    readSharedEnv(`${BUILD_ENV_NAMESPACE}OUT_DIR`),
    'dist',
    `${BUILD_ENV_NAMESPACE}OUT_DIR`,
  );
  // 未归类静态资源的目录；CSS / 图片在 assetFileNames 中单独分类。
  const assetsDir = toRelativeSubdir(
    readSharedEnv(`${BUILD_ENV_NAMESPACE}ASSETS_DIR`),
    'assets',
    `${BUILD_ENV_NAMESPACE}ASSETS_DIR`,
  );

  return {
    // 让 Vite 的自动 env 加载也定位到 envDir（app 侧传仓库根，读根 .env*）
    envDir,

    // 只向客户端暴露 VITE_ 前缀；ADMIN_NEXT_REACT_ 构建期配置不会进入 import.meta.env。
    envPrefix: ['VITE_'],

    // 部署基础路径 base，值必须存在于根 .env（ADMIN_NEXT_REACT_BASE）。
    base: toBase(baseValue),

    // 开发服务器配置选项
    server: {
      host: toHost(readSharedEnv(`${BUILD_ENV_NAMESPACE}DEV_HOST`)),
      // 端口必须存在于根 .env（ADMIN_NEXT_REACT_DEV_PORT）。
      port: requireAppPort(`${BUILD_ENV_NAMESPACE}DEV_PORT`),
      strictPort: toBoolean(readSharedEnv(`${BUILD_ENV_NAMESPACE}DEV_STRICT_PORT`)),
      open: toBoolean(readSharedEnv(`${BUILD_ENV_NAMESPACE}DEV_OPEN`)),
    },

    // 打包构建配置
    build: {
      // 浏览器支持策略：仅面向现代 evergreen 浏览器（最新 / 近期 Chrome、Edge、Firefox、Safari），不支持 IE。
      // target='esnext'：JS 与 CSS 均按最新基线输出，不做语法降级、不注入 polyfill、不加 autoprefixer 前缀；
      // 全仓也刻意不配 browserslist / @vitejs/plugin-legacy。如需兼容旧浏览器：降低 target 并引入
      // browserslist + @vitejs/plugin-legacy / autoprefixer（另见 README 的“浏览器支持”）。
      target: 'esnext',
      // 指定输出路径；只接受 app 内的相对子目录（见 toRelativeSubdir），
      // 非法值直接抛错，避免下方 output.cleanDir 清空源码。
      outDir,
      // 未归类静态资源的存放目录（相对于 build.outDir）；
      // CSS / 图片由下方 assetFileNames 固定输出到 css/、imgs/。
      assetsDir,
      // 小于此阈值的导入或引用资源将内联为 base64 编码，以避免额外的 http 请求。
      // 环境变量缺失时回退到 Vite 默认值 4096
      assetsInlineLimit: toNonNegativeInteger(
        readSharedEnv(`${BUILD_ENV_NAMESPACE}ASSETS_IN_LINE_LIMIT`),
        4096,
      ),
      // sourcemap 默认按 mode 分档：production 不生成 / staging hidden / development 全量。
      // 可用 ADMIN_NEXT_REACT_BUILD_SOURCEMAP 覆盖（hidden | inline | true | false）。
      sourcemap: toSourcemap(readSharedEnv(`${BUILD_ENV_NAMESPACE}BUILD_SOURCEMAP`), mode),
      // 构建前清理受 toRelativeSubdir 约束的应用内输出目录。
      emptyOutDir: true,
      rolldownOptions: {
        output: {
          // 配置构建压缩规则
          minify: {
            compress: {
              // 移除所有调试语句
              dropDebugger: true,
              // 只移除调试输出，保留 console.warn / console.error：
              // 产物里的告警与错误是线上排障、错误上报的入口，不应被静态删除。
              // Rolldown 的 dropConsole 是「删除全部 console.*」的粗粒度开关，这里改用
              // treeshake.manualPureFunctions 精确控制要删除的函数名列表。
              treeshake: {
                manualPureFunctions: consoleDebugFunctions,
              },
            },
            codegen: {
              // 打包压缩时是否去除空白和注释。默认开启
              removeWhitespace: true,
            },
          },

          // 配置入口文件
          entryFileNames: () => 'js/entry-[name]-[hash].js',
          // 配置代码打包拆分格式
          chunkFileNames: () => 'js/[name]-[hash].js',
          // 对静态资源自定义分类输出目录
          assetFileNames: (assinfo) => {
            for (const item of assinfo.names) {
              // 扩展名大小写不敏感：.CSS / .SVG 同样需要归类。
              const lowerName = item?.toLowerCase();
              if (lowerName?.endsWith('.css')) {
                // 将所有css文件归类
                return 'css/[name]-[hash][extname]';
              } else if (imgResourcesTypeList.some((imgItem) => lowerName?.endsWith(imgItem))) {
                // 所有图片资源归类
                return 'imgs/[name]-[hash][extname]';
              }
            }
            // 剩余无法识别的资源，统一归入 assetsDir（可由 ADMIN_NEXT_REACT_ASSETS_DIR 覆盖）。
            return `${assetsDir}/[name]-[hash][extname]`;
          },

          // 将第三方依赖包单独构建出来，并按「框架运行时 / 其余依赖」拆成多个块：
          //   - React 运行时（react / react-dom / scheduler）变化频率低，单独成块，
          //     升级业务依赖时不会连带让框架块的缓存失效；
          //   - 其余第三方依赖统一进 vendor。
          // 正则使用 [\\/] 兼容 Windows 路径分隔符（Rolldown 官方建议）。
          codeSplitting: {
            groups: [
              {
                name: 'react',
                test: /node_modules[\\/](react|react-dom|scheduler)[\\/]/,
                priority: 20,
              },
              {
                name: 'vendor',
                test: /node_modules[\\/]/,
                priority: 10,
              },
            ],
          },
        },
      },
    },

    preview: {
      host: toHost(readSharedEnv(`${BUILD_ENV_NAMESPACE}PREVIEW_HOST`)),
      // 端口必须存在于根 .env（ADMIN_NEXT_REACT_PREVIEW_PORT）。
      port: requireAppPort(`${BUILD_ENV_NAMESPACE}PREVIEW_PORT`),
      strictPort: toBoolean(readSharedEnv(`${BUILD_ENV_NAMESPACE}PREVIEW_STRICT_PORT`)),
      open: toBoolean(readSharedEnv(`${BUILD_ENV_NAMESPACE}PREVIEW_OPEN`)),
    },
  } satisfies UserConfig;
}

// app 侧入口：读取根 .env 后交给纯函数解析。
// 各 app 在其 vite.config.ts 中调用：
//   mergeConfig(createSharedConfig(mode), {
//     plugins: lazyPlugins(() => [react()]),
//     // app 私有配置（proxy / alias 等）放在这里，mergeConfig 会保留共享的嵌套字段
//   })
function createSharedConfig(mode: string): UserConfig {
  // 读取 VITE_（客户端）、ADMIN_NEXT_REACT_（新构建期）与 APP_（旧构建期，兼容告警）三组前缀。
  // 返回的 envPrefix 仍只暴露 VITE_，因此 ADMIN_NEXT_REACT_ / APP_ 变量不会进入客户端产物。
  const env = loadEnv(mode, repoRoot, ['VITE_', 'APP_', BUILD_ENV_NAMESPACE]);
  return resolveSharedConfig(env, repoRoot, mode);
}

// app 侧统一从这里获取 Vite+ 配置能力；纯函数导出用于单元测试与复用。
export {
  createSharedConfig,
  defineConfig,
  lazyPlugins,
  mergeConfig,
  resolveSharedConfig,
  toBase,
  toBoolean,
  toHost,
  toNumber,
  toRelativeSubdir,
  toNonNegativeInteger,
  toSourcemap,
};
