import type { UserConfig } from 'vite-plus';
import { describe, expect, it, vi } from 'vite-plus/test';

import {
  mergeConfig,
  resolveSharedConfig,
  toBase,
  toBoolean,
  toHost,
  toNumber,
  toNonNegativeInteger,
  toRelativeSubdir,
  toSourcemap,
} from './index.ts';

describe('toNumber', () => {
  it('falls back when the value is missing, null, or empty', () => {
    expect(toNumber(undefined, 8888)).toBe(8888);
    expect(toNumber(null, 8888)).toBe(8888);
    expect(toNumber('', 8888)).toBe(8888);
    expect(toNumber('   ', 8888)).toBe(8888);
  });

  it('falls back for non-finite values', () => {
    expect(toNumber('abc', 8888)).toBe(8888);
    expect(toNumber(Number.NaN, 8888)).toBe(8888);
    expect(toNumber(Number.POSITIVE_INFINITY, 8888)).toBe(8888);
  });

  it('keeps explicit numeric values, including zero', () => {
    expect(toNumber('0', 8888)).toBe(0);
    expect(toNumber(0, 8888)).toBe(0);
    expect(toNumber('6280', 8888)).toBe(6280);
  });

  it('ignores non-primitive values instead of stringifying them', () => {
    expect(toNumber({}, 8888)).toBe(8888);
  });
});

describe('toNonNegativeInteger', () => {
  it('accepts non-negative safe integers and falls back otherwise', () => {
    expect(toNonNegativeInteger('0', 4096)).toBe(0);
    expect(toNonNegativeInteger('1024', 4096)).toBe(1024);
    expect(toNonNegativeInteger('-1', 4096)).toBe(4096);
    expect(toNonNegativeInteger('1.5', 4096)).toBe(4096);
    expect(toNonNegativeInteger('Infinity', 4096)).toBe(4096);
  });
});
describe('toBoolean', () => {
  it('only treats configured truthy values as true', () => {
    expect(toBoolean('true')).toBe(true);
    expect(toBoolean(' TRUE ')).toBe(true);
    expect(toBoolean('false')).toBe(false);
    expect(toBoolean(void 0)).toBe(false);
  });

  it('supports custom truthy values', () => {
    expect(toBoolean('yes', ['yes'])).toBe(true);
    expect(toBoolean('true', ['yes'])).toBe(false);
  });

  it('returns false for non-primitive values instead of stringifying them', () => {
    expect(toBoolean({})).toBe(false);
  });
});

describe('toHost', () => {
  it('falls back to localhost-only for missing or false values', () => {
    expect(toHost(void 0)).toBe(false);
    expect(toHost('')).toBe(false);
    expect(toHost('false')).toBe(false);
  });

  it('listens on all interfaces for true', () => {
    expect(toHost('true')).toBe(true);
  });

  it('returns explicit hostnames unchanged after trimming', () => {
    expect(toHost('0.0.0.0')).toBe('0.0.0.0');
    expect(toHost(' 127.0.0.1 ')).toBe('127.0.0.1');
  });
});

describe('toBase', () => {
  it('rejects an empty value', () => {
    expect(() => toBase('')).toThrow(/non-empty/);
    expect(() => toBase('   ')).toThrow(/non-empty/);
  });

  it('rejects query strings and hashes', () => {
    expect(() => toBase('https://cdn.example.com/react?version=1')).toThrow(/query|hash/);
    expect(() => toBase('/react#section')).toThrow(/query|hash/);
  });

  it('normalizes sub-paths with leading and trailing slashes', () => {
    expect(toBase('react')).toBe('/react/');
    expect(toBase('/react')).toBe('/react/');
    expect(toBase('/react/')).toBe('/react/');
  });

  it('keeps relative paths and normalizes CDN URLs with a trailing slash', () => {
    expect(toBase('./')).toBe('./');
    expect(toBase('./sub')).toBe('./sub/');
    expect(toBase('./sub/')).toBe('./sub/');
    expect(toBase('https://cdn.example.com/react/')).toBe('https://cdn.example.com/react/');
    expect(toBase('https://cdn.example.com/react')).toBe('https://cdn.example.com/react/');
  });
});

describe('toSourcemap', () => {
  it('uses mode defaults when unset', () => {
    expect(toSourcemap(undefined, 'production')).toBe(false);
    expect(toSourcemap(undefined, 'staging')).toBe('hidden');
    expect(toSourcemap(undefined, 'development')).toBe(true);
    expect(toSourcemap(undefined, 'custom')).toBe(true);
  });

  it('accepts explicit values case-insensitively', () => {
    expect(toSourcemap('hidden', 'production')).toBe('hidden');
    expect(toSourcemap(' INLINE ', 'production')).toBe('inline');
    expect(toSourcemap('true', 'production')).toBe(true);
    expect(toSourcemap('false', 'development')).toBe(false);
  });

  it('treats empty values as unset', () => {
    expect(toSourcemap('', 'production')).toBe(false);
    expect(toSourcemap('   ', 'staging')).toBe('hidden');
  });

  it('rejects unknown values instead of silently falling back', () => {
    expect(() => toSourcemap('unknown', 'production')).toThrow(/BUILD_SOURCEMAP/);
    expect(() => toSourcemap('hiden', 'staging')).toThrow(/BUILD_SOURCEMAP/);
  });
});

const expectUnsafeOutputDir = (value: string) =>
  expect(() => toRelativeSubdir(value, 'dist', 'ADMIN_NEXT_REACT_OUT_DIR')).toThrow(
    /ADMIN_NEXT_REACT_OUT_DIR/,
  );

describe('toRelativeSubdir', () => {
  it('falls back when the value is unset or empty', () => {
    expect(toRelativeSubdir(undefined, 'dist', 'ADMIN_NEXT_REACT_OUT_DIR')).toBe('dist');
    expect(toRelativeSubdir('', 'dist', 'ADMIN_NEXT_REACT_OUT_DIR')).toBe('dist');
    expect(toRelativeSubdir('   ', 'dist', 'ADMIN_NEXT_REACT_OUT_DIR')).toBe('dist');
  });

  it('normalizes separators and redundant segments', () => {
    expect(toRelativeSubdir('dist/', 'dist', 'ADMIN_NEXT_REACT_OUT_DIR')).toBe('dist');
    expect(toRelativeSubdir('./dist', 'dist', 'ADMIN_NEXT_REACT_OUT_DIR')).toBe('dist');
    expect(toRelativeSubdir('build\\output', 'dist', 'ADMIN_NEXT_REACT_OUT_DIR')).toBe(
      'build/output',
    );
    expect(toRelativeSubdir('build//output/', 'dist', 'ADMIN_NEXT_REACT_OUT_DIR')).toBe(
      'build/output',
    );
  });

  it('rejects absolute paths, traversal, and source directories', () => {
    expect(() => toRelativeSubdir('/', 'dist', 'ADMIN_NEXT_REACT_OUT_DIR')).toThrow(
      /ADMIN_NEXT_REACT_OUT_DIR/,
    );
    expectUnsafeOutputDir('C:\\dist');
    expectUnsafeOutputDir('.');
    expectUnsafeOutputDir('..');
    expectUnsafeOutputDir('foo/../bar');
    expectUnsafeOutputDir('src');
    // Windows 大小写不敏感：'SRC' 仍指向 src。
    expectUnsafeOutputDir('SRC');
    expectUnsafeOutputDir('node_modules');
    expectUnsafeOutputDir('out*');
    expectUnsafeOutputDir('out[0]');
  });
});

describe('mergeConfig', () => {
  it('preserves shared nested config when an app adds its own server settings', () => {
    const shared = {
      server: {
        host: true,
        port: 8888,
        strictPort: false,
        open: true,
      },
      build: {
        target: 'esnext',
        sourcemap: false,
      },
    } satisfies UserConfig;

    const appSpecific = {
      server: {
        proxy: {
          '/api': {
            target: 'https://api.example.com',
            changeOrigin: true,
          },
        },
      },
    } satisfies UserConfig;

    const merged = mergeConfig(shared, appSpecific);

    expect(merged.server).toMatchObject({
      host: true,
      port: 8888,
      strictPort: false,
      open: true,
      proxy: {
        '/api': {
          target: 'https://api.example.com',
          changeOrigin: true,
        },
      },
    });
    expect(merged.build).toEqual({ target: 'esnext', sourcemap: false });
  });
});

describe('resolveSharedConfig', () => {
  const sharedEnv = {
    ADMIN_NEXT_REACT_BASE: '/react/',
    ADMIN_NEXT_REACT_DEV_PORT: '8888',
    ADMIN_NEXT_REACT_PREVIEW_PORT: '6280',
  };

  const resolve = (mode: string, env: Record<string, string | undefined> = sharedEnv) =>
    resolveSharedConfig(env, '/repo', mode);

  const sourcemapFor = (mode: string, env: Record<string, string | undefined> = sharedEnv) =>
    resolve(mode, env).build?.sourcemap;

  it('builds the shared config from injected env', () => {
    const config = resolve('production');

    expect(config.envDir).toBe('/repo');
    expect(config.envPrefix).toEqual(['VITE_']);
    expect(config.base).toBe('/react/');
    expect(config.server?.port).toBe(8888);
    expect(config.preview?.port).toBe(6280);
    expect(config.preview?.host).toBe(false);
    expect(config.preview?.strictPort).toBe(false);
    expect(config.build?.target).toBe('esnext');
  });

  it('uses preview-specific host settings', () => {
    const config = resolve('production', {
      ...sharedEnv,
      ADMIN_NEXT_REACT_DEV_HOST: 'true',
      ADMIN_NEXT_REACT_PREVIEW_HOST: 'false',
    });

    expect(config.server?.host).toBe(true);
    expect(config.preview?.host).toBe(false);
  });
  it('ignores unrelated per-app namespace keys', () => {
    const config = resolve('production', {
      ...sharedEnv,
      ADMIN_NEXT_REACT_ADMIN_REACT_BASE: '/admin-react/',
      ADMIN_NEXT_REACT_ADMIN_REACT_DEV_PORT: '9000',
    });

    expect(config.base).toBe('/react/');
    expect(config.server?.port).toBe(8888);
  });

  it('normalizes the base value', () => {
    const config = resolve('production', { ...sharedEnv, ADMIN_NEXT_REACT_BASE: 'react' });

    expect(config.base).toBe('/react/');
  });

  it('throws when required env is missing', () => {
    expect(() => resolve('production', {})).toThrow(/ADMIN_NEXT_REACT_BASE/);
  });

  it('does not read legacy VITE_ build variables (AN-30)', () => {
    expect(() => resolve('production', { VITE_REACT_BASE: '/legacy/' })).toThrow(
      /ADMIN_NEXT_REACT_BASE/,
    );
  });

  it('rejects invalid ports', () => {
    expect(() =>
      resolve('production', { ...sharedEnv, ADMIN_NEXT_REACT_DEV_PORT: '70000' }),
    ).toThrow(/integer port/);

    expect(() =>
      resolve('production', { ...sharedEnv, ADMIN_NEXT_REACT_PREVIEW_PORT: '8888.5' }),
    ).toThrow(/integer port/);
  });

  it('rejects unsafe output directories', () => {
    expect(() =>
      resolve('production', { ...sharedEnv, ADMIN_NEXT_REACT_OUT_DIR: '../dist' }),
    ).toThrow(/ADMIN_NEXT_REACT_OUT_DIR/);
    expect(() =>
      resolve('production', { ...sharedEnv, ADMIN_NEXT_REACT_OUT_DIR: 'dist*' }),
    ).toThrow(/ADMIN_NEXT_REACT_OUT_DIR/);
  });

  it('uses mode-specific sourcemap defaults', () => {
    expect(sourcemapFor('production')).toBe(false);
    expect(sourcemapFor('staging')).toBe('hidden');
    expect(sourcemapFor('development')).toBe(true);
    expect(sourcemapFor('custom')).toBe(true);
  });

  it('allows ADMIN_NEXT_REACT_BUILD_SOURCEMAP to override the mode default', () => {
    expect(
      sourcemapFor('production', { ...sharedEnv, ADMIN_NEXT_REACT_BUILD_SOURCEMAP: 'hidden' }),
    ).toBe('hidden');
    expect(
      sourcemapFor('staging', { ...sharedEnv, ADMIN_NEXT_REACT_BUILD_SOURCEMAP: ' INLINE ' }),
    ).toBe('inline');
    expect(
      sourcemapFor('development', { ...sharedEnv, ADMIN_NEXT_REACT_BUILD_SOURCEMAP: 'false' }),
    ).toBe(false);
  });

  it('throws when ADMIN_NEXT_REACT_BUILD_SOURCEMAP is invalid', () => {
    expect(() =>
      resolve('production', { ...sharedEnv, ADMIN_NEXT_REACT_BUILD_SOURCEMAP: 'hiden' }),
    ).toThrow(/ADMIN_NEXT_REACT_BUILD_SOURCEMAP/);
  });

  it('falls back to legacy env names with a deprecation warning', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});

    try {
      const config = resolve('production', {
        APP_REACT_BASE: '/legacy/',
        APP_REACT_DEV_PORT: '9999',
        APP_REACT_PREVIEW_PORT: '9998',
      });

      expect(config.base).toBe('/legacy/');
      expect(config.server?.port).toBe(9999);
      expect(config.preview?.port).toBe(9998);
      expect(warn).toHaveBeenCalledWith(expect.stringContaining('APP_REACT_BASE'));
      expect(warn).toHaveBeenCalledWith(expect.stringContaining('ADMIN_NEXT_REACT_BASE'));
    } finally {
      warn.mockRestore();
    }
  });

  it('warns when a legacy env name is ignored because the new name exists', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});

    try {
      const config = resolve('production', {
        ...sharedEnv,
        APP_REACT_BASE: '/legacy/',
      });

      expect(config.base).toBe('/react/');
      expect(warn).toHaveBeenCalledWith(expect.stringContaining('APP_REACT_BASE is ignored'));
    } finally {
      warn.mockRestore();
    }
  });
});
