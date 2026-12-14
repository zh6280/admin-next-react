import react from '@vitejs/plugin-react';

import {
  createSharedConfig,
  defineConfig,
  lazyPlugins,
  mergeConfig,
} from '@admin-next-react/build-config';

// app 级增量配置用 mergeConfig 合并，避免直接写 server / build 时覆盖共享字段。
// 例如接口代理：
// server: { proxy: { '/api': { target: 'https://dev-api.example.com', changeOrigin: true } } }
export default defineConfig(({ mode }) =>
  mergeConfig(createSharedConfig(mode), {
    plugins: lazyPlugins(() => [react()]),
  }),
);
