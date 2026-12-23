# 客户反馈分类 Demo（本地模拟）

「AI Native 的思维方式：FDE 实践」分享用本地演示项目。输入一条虚构客户反馈，查看类别、处理建议，以及统一可靠性处理层给出的模拟路由回退、首输出耗时、质量评估与模拟 goodput。

> 所有数据与指标均为本地 demo / 模拟，不接入真实客户数据、真实模型或生产系统。

## 技术栈

| 部分 | 选型 |
| --- | --- |
| 前端 | React + TypeScript + Vite |
| 本地服务 | Node.js + TypeScript + Fastify（内存状态） |
| 测试 | Vitest + Playwright |
| 运行 | npm，本地双进程，不使用 Docker |

## 目录结构

```text
src/
  core/      公共处理层契约与核心逻辑
  server/    Fastify HTTP 适配与本地内存状态
  ui/        React 演示界面
fixtures/    虚构样例与固定夹具
tests/
  server/    服务与核心逻辑测试（Vitest）
  e2e/       浏览器端到端测试（Playwright）
```

## 常用命令

| 命令 | 说明 |
| --- | --- |
| `npm install` | 安装依赖 |
| `npm run dev` | 同时启动本地服务（3001）与前端（5173） |
| `npm run dev:server` | 仅启动 Fastify 本地服务 |
| `npm run dev:web` | 仅启动 Vite 前端 |
| `npm run typecheck` | TypeScript 类型检查 |
| `npm run build` | 构建前端到 `dist/` |
| `npm test` | 运行 Vitest 测试 |
| `npm run test:e2e` | 运行 Playwright 测试（需先执行 `npx playwright install chromium`） |

本地默认地址：前端 http://127.0.0.1:5173 ，服务健康检查 http://127.0.0.1:3001/api/health 。前端开发服务器将 `/api` 代理到本地服务。

## 当前状态

当前为项目基线：单 npm 包工具链、前后端空壳与公共处理层类型契约。分类规则、路由回退、指标聚合与完整界面由后续工作在 `multica/pand-22-feedback-demo` 分支实现。
