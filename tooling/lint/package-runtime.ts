import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

type PackageRuntime = 'browser' | 'node';

interface PackageManifest {
  adminNextReact?: {
    runtime?: PackageRuntime;
  };
}

const repoRoot = fileURLToPath(new URL('../..', import.meta.url));
const packagesRoot = path.join(repoRoot, 'packages');

function isPackageManifest(value: unknown): value is PackageManifest {
  return value !== null && typeof value === 'object';
}

function packageSourceFilesByRuntime(runtime: PackageRuntime): string[] {
  if (!fs.existsSync(packagesRoot)) return [];

  return fs
    .readdirSync(packagesRoot, { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .filter((entry) => {
      const manifestPath = path.join(packagesRoot, entry.name, 'package.json');
      if (!fs.existsSync(manifestPath)) return false;

      const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8')) as unknown;
      if (!isPackageManifest(manifest)) {
        throw new Error(`${manifestPath} must contain a JSON object.`);
      }
      const packageRuntime = manifest.adminNextReact?.runtime;
      if (packageRuntime !== 'browser' && packageRuntime !== 'node') {
        throw new Error(
          `${manifestPath} must declare adminNextReact.runtime as "browser" or "node".`,
        );
      }
      return packageRuntime === runtime;
    })
    .map((entry) => `packages/${entry.name}/src/**/*.{js,jsx,ts,tsx}`);
}

// 共享包的运行环境由 package.json 的 adminNextReact.runtime 声明，
// 不再通过包名猜测，避免新增 browser 包时静默漏掉环境规则。
export const browserPackageSourceFiles = packageSourceFilesByRuntime('browser');
export const nodePackageSourceFiles = packageSourceFilesByRuntime('node');
