import { fileURLToPath } from 'node:url';
import { defineConfig } from '@playwright/test';

// 工作包 D 自有界面测试：只启动 Vite，/api 全部用拦截的固定 DTO 响应，
// 不依赖后端实现；使用独立端口避免与其他开发服务冲突。
export default defineConfig({
  testDir: fileURLToPath(new URL('.', import.meta.url)),
  testMatch: '**/*.spec.ts',
  timeout: 30_000,
  reporter: [['list']],
  // 产物放到仓库外，避免 Vite 监听仓库目录时因测试产物触发整页 reload。
  outputDir: fileURLToPath(new URL('../../../.pw-ui-results', import.meta.url)),
  use: {
    baseURL: 'http://127.0.0.1:5273',
    trace: 'retain-on-failure',
    // 默认使用 Playwright 自带 Chromium；可用 UI_TEST_BROWSER_CHANNEL=chrome 走系统 Chrome。
    ...(process.env.UI_TEST_BROWSER_CHANNEL ? { channel: process.env.UI_TEST_BROWSER_CHANNEL } : {}),
  },
  webServer: {
    command: 'npm run dev:web -- --port 5273 --strictPort',
    cwd: fileURLToPath(new URL('../..', import.meta.url)),
    url: 'http://127.0.0.1:5273',
    reuseExistingServer: false,
    timeout: 30_000,
  },
});
