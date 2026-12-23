import { expect, test, type Page } from '@playwright/test';
import {
  G1_SINGLE,
  G2_SINGLE,
  G3_SINGLE,
  G4_SINGLE,
  installMockApi,
  MIXED_SEQUENCE,
  PERF_ADVICE,
  PERF_TEXT,
  ROUTES_BOTH_FAILED,
  ROUTES_FALLBACK,
  ROUTES_NORMAL,
  UNKNOWN_TEXT,
} from './fixtures.js';

function resultPanel(page: Page) {
  return page.getByRole('region', { name: '本次结果' });
}

function metricsPanel(page: Page) {
  return page.getByRole('region', { name: '指标（重置以来，模拟）' });
}

function recordsPanel(page: Page) {
  return page.getByRole('region', { name: '提交记录' });
}

function submitButton(page: Page) {
  return page.locator('.button-primary');
}

async function submitText(page: Page, text: string) {
  await page.getByLabel('反馈内容').fill(text);
  await submitButton(page).click();
}

test('初始状态：标识常驻、指标无数据、记录空态、默认主路径正常', async ({ page }) => {
  await installMockApi(page);
  await page.goto('/');
  await expect(page.getByRole('heading', { level: 1, name: '客户反馈分类 demo' })).toBeVisible();
  await expect(page.getByText('本地 demo / 模拟')).toBeVisible();
  await expect(page.getByRole('radio', { name: '主路径正常' })).toBeChecked();
  await expect(metricsPanel(page).getByText('无数据')).toHaveCount(3);
  await expect(metricsPanel(page)).toContainText('0 / 0');
  await expect(recordsPanel(page)).toContainText('暂无记录');
  await expect(resultPanel(page)).toContainText('选择路由状态并输入反馈后提交');
  await expect(resultPanel(page)).toHaveAttribute('aria-live', 'polite');
  await expect(page.getByRole('region', { name: '口径声明' })).toContainText('教学代理');
});

test('G1：加载态可见，成功展示类别、建议、轨迹、TTFT 与质量', async ({ page }) => {
  const mock = await installMockApi(page);
  mock.queue.push(G1_SINGLE);
  mock.submitDelayMs = 400;
  await page.goto('/');
  await page.getByLabel('反馈内容').fill(PERF_TEXT);
  await submitButton(page).click();

  await expect(resultPanel(page)).toContainText('本地模拟处理中…');
  await expect(submitButton(page)).toBeDisabled();
  await expect(submitButton(page)).toHaveAttribute('aria-busy', 'true');
  await expect(page.locator('.skeleton').first()).toBeVisible();

  await expect(resultPanel(page)).toContainText('性能');
  await expect(resultPanel(page)).toContainText(PERF_ADVICE);
  await expect(resultPanel(page)).toContainText('主路径 成功 30ms');
  await expect(resultPanel(page)).toContainText('30ms');
  await expect(resultPanel(page)).toContainText('通过');
  await expect(submitButton(page)).toBeEnabled();
  await expect(page.getByLabel('反馈内容')).toHaveValue(PERF_TEXT);
  await expect(metricsPanel(page)).toContainText('有效提交 1 次');
  await expect(metricsPanel(page)).toContainText('1 / 1 = 100%');
  await expect(metricsPanel(page)).toContainText('30ms / 30ms = 100%');
  await expect(recordsPanel(page)).toContainText('#1');
  await expect(recordsPanel(page)).toContainText(PERF_TEXT);
  await expect(page.getByText('本地 demo / 模拟')).toBeVisible();
  expect(mock.submissions).toEqual([{ text: PERF_TEXT, routes: ROUTES_NORMAL }]);
});

test('G2：方向键切换路由，回退轨迹、原因与 50ms TTFT，goodput 30/50', async ({ page }) => {
  const mock = await installMockApi(page);
  mock.queue.push(G2_SINGLE);
  await page.goto('/');
  const primaryNormal = page.getByRole('radio', { name: '主路径正常' });
  await primaryNormal.focus();
  await primaryNormal.press('ArrowRight');
  await expect(page.getByRole('radio', { name: '主路径过载（自动回退）' })).toBeChecked();

  await submitText(page, PERF_TEXT);
  await expect(resultPanel(page)).toContainText('性能');
  await expect(resultPanel(page)).toContainText('主路径 过载 20ms → 回退 成功 30ms');
  await expect(resultPanel(page)).toContainText('回退原因：主路径过载');
  await expect(resultPanel(page)).toContainText('50ms');
  await expect(resultPanel(page)).toContainText('通过');
  await expect(metricsPanel(page)).toContainText('有效提交 1 次');
  await expect(metricsPanel(page)).toContainText('30ms / 50ms = 60%');
  expect(mock.submissions).toEqual([{ text: PERF_TEXT, routes: ROUTES_FALLBACK }]);

  await recordsPanel(page).locator('summary').first().click();
  await expect(recordsPanel(page).locator('.attempt-list li')).toHaveCount(2);
  await expect(recordsPanel(page)).toContainText('回退 · 成功 · 模拟计算 30ms');
});

test('G3：双失败显示明确错误，不出现类别与建议，TTFT 不适用、质量未评估', async ({ page }) => {
  const mock = await installMockApi(page);
  mock.queue.push(G3_SINGLE);
  await page.goto('/');
  await page.getByRole('radio', { name: '主路径过载且回退失败' }).check();
  await submitText(page, PERF_TEXT);

  await expect(resultPanel(page)).toContainText('本次未得到分类结果');
  await expect(resultPanel(page)).toContainText('主路径 过载 20ms → 回退 失败 30ms');
  await expect(resultPanel(page)).toContainText('将路由状态切回正常后可重试');
  await expect(resultPanel(page)).not.toContainText('类别');
  await expect(resultPanel(page)).not.toContainText('处理建议');
  await expect(resultPanel(page)).toContainText('不适用');
  await expect(resultPanel(page)).toContainText('未评估');
  await expect(metricsPanel(page)).toContainText('有效提交 1 次');
  await expect(metricsPanel(page)).toContainText('失败 1 次');
  await expect(metricsPanel(page)).toContainText('0 / 1 = 0%');
  await expect(metricsPanel(page)).toContainText('0ms / 50ms = 0%');
  expect(mock.submissions).toEqual([{ text: PERF_TEXT, routes: ROUTES_BOTH_FAILED }]);

  await recordsPanel(page).locator('summary').first().click();
  await expect(recordsPanel(page).locator('.attempt-list li')).toHaveCount(2);
  await expect(recordsPanel(page)).toContainText('失败');
});

test('G4：未知输入显示「其他」，质量未评估且不计入分母', async ({ page }) => {
  const mock = await installMockApi(page);
  mock.queue.push(G4_SINGLE);
  await page.goto('/');
  await submitText(page, UNKNOWN_TEXT);
  await expect(resultPanel(page)).toContainText('其他');
  await expect(resultPanel(page)).toContainText('未评估');
  await expect(metricsPanel(page)).toContainText('成功 1 次');
  await expect(metricsPanel(page)).toContainText('0 / 0 = 无数据');
  await expect(metricsPanel(page)).toContainText('未评估 1 条');
  await expect(metricsPanel(page)).toContainText('0ms / 30ms = 0%');
});

test('G5：空串与仅空格不发请求，字段级提示并聚焦输入框', async ({ page }) => {
  const mock = await installMockApi(page);
  await page.goto('/');
  await submitButton(page).click();
  await expect(page.getByRole('alert')).toHaveText('请输入反馈内容');
  await expect(page.getByLabel('反馈内容')).toBeFocused();
  await expect(page.getByLabel('反馈内容')).toHaveAttribute('aria-invalid', 'true');

  await page.getByLabel('反馈内容').fill('   ');
  await submitButton(page).click();
  await expect(page.getByRole('alert')).toHaveText('请输入反馈内容');
  expect(mock.submissions).toHaveLength(0);
  await expect(recordsPanel(page)).toContainText('暂无记录');
  await expect(metricsPanel(page).getByText('无数据')).toHaveCount(3);
});

test('服务端 400：展示与前端一致的校验文案', async ({ page }) => {
  const mock = await installMockApi(page);
  mock.failNextSubmit = 'http400';
  await page.goto('/');
  await submitText(page, PERF_TEXT);
  await expect(page.getByRole('alert')).toHaveText('请输入反馈内容');
  await expect(page.getByLabel('反馈内容')).toBeFocused();
  await expect(recordsPanel(page)).toContainText('暂无记录');
});

test('传输失败：与业务失败区分，保留输入与指标，恢复后可重试', async ({ page }) => {
  const mock = await installMockApi(page);
  mock.failNextSubmit = 'abort';
  await page.goto('/');
  await submitText(page, PERF_TEXT);
  await expect(resultPanel(page)).toContainText('本地服务未响应，无法提交');
  await expect(resultPanel(page)).toContainText('npm run dev');
  await expect(resultPanel(page)).not.toContainText('本次未得到分类结果');
  await expect(page.getByLabel('反馈内容')).toHaveValue(PERF_TEXT);
  await expect(recordsPanel(page)).toContainText('暂无记录');
  await expect(metricsPanel(page).getByText('无数据')).toHaveCount(3);

  mock.queue.push(G1_SINGLE);
  await submitButton(page).click();
  await expect(resultPanel(page)).toContainText('性能');
  await expect(metricsPanel(page)).toContainText('1 / 1 = 100%');
});

test('HTTP 500 同样按传输失败处理', async ({ page }) => {
  const mock = await installMockApi(page);
  mock.failNextSubmit = 'http500';
  await page.goto('/');
  await submitText(page, PERF_TEXT);
  await expect(resultPanel(page)).toContainText('本地服务未响应，无法提交');
  await expect(metricsPanel(page).getByText('无数据')).toHaveCount(3);
});

test('混合聚合 G1–G4：3/4=75%、2/2=100%、60/160ms=37.5%，记录倒序', async ({ page }) => {
  const mock = await installMockApi(page);
  mock.queue.push(...MIXED_SEQUENCE);
  await page.goto('/');

  await submitText(page, PERF_TEXT);
  await expect(resultPanel(page)).toContainText('性能');
  await page.getByRole('radio', { name: '主路径过载（自动回退）' }).check();
  await submitText(page, PERF_TEXT);
  await expect(resultPanel(page)).toContainText('50ms');
  await page.getByRole('radio', { name: '主路径过载且回退失败' }).check();
  await submitText(page, PERF_TEXT);
  await expect(resultPanel(page)).toContainText('本次未得到分类结果');
  await page.getByRole('radio', { name: '主路径正常' }).check();
  await submitText(page, UNKNOWN_TEXT);
  await expect(resultPanel(page)).toContainText('其他');

  await expect(metricsPanel(page)).toContainText('有效提交 4 次');
  await expect(metricsPanel(page)).toContainText('成功 3 次');
  await expect(metricsPanel(page)).toContainText('失败 1 次');
  await expect(metricsPanel(page)).toContainText('3 / 4 = 75%');
  await expect(metricsPanel(page)).toContainText('2 / 2 = 100%');
  await expect(metricsPanel(page)).toContainText('未评估 2 条');
  await expect(metricsPanel(page)).toContainText('60ms / 160ms = 37.5%');

  const rows = recordsPanel(page).locator('.record');
  await expect(rows).toHaveCount(4);
  await expect(rows.nth(0)).toContainText('#4');
  await expect(rows.nth(0)).toContainText(UNKNOWN_TEXT);
  await expect(rows.nth(3)).toContainText('#1');
  await rows.nth(1).locator('summary').click();
  await expect(rows.nth(1).locator('.attempt-list li')).toHaveCount(2);
  expect(mock.submissions.map((submission) => submission.routes)).toEqual([
    ROUTES_NORMAL,
    ROUTES_FALLBACK,
    ROUTES_BOTH_FAILED,
    ROUTES_NORMAL,
  ]);
});

test('重置：两步确认、Esc 取消、成功后清空并播报，输入与路由保留', async ({ page }) => {
  const mock = await installMockApi(page);
  mock.queue.push(G1_SINGLE);
  await page.goto('/');
  await page.getByRole('radio', { name: '主路径过载（自动回退）' }).check();
  await submitText(page, PERF_TEXT);
  await expect(recordsPanel(page)).toContainText('#1');

  const reset = page.getByRole('button', { name: '重置记录与指标' });
  await reset.click();
  const confirm = page.getByRole('button', { name: '确认重置' });
  await expect(confirm).toBeVisible();
  await confirm.press('Escape');
  await expect(page.getByRole('button', { name: '重置记录与指标' })).toBeVisible();
  await expect(recordsPanel(page)).toContainText('#1');

  await page.getByRole('button', { name: '重置记录与指标' }).click();
  await page.getByRole('button', { name: '确认重置' }).click();
  await expect(recordsPanel(page)).toContainText('暂无记录');
  await expect(metricsPanel(page).getByText('无数据')).toHaveCount(3);
  await expect(resultPanel(page)).toContainText('选择路由状态并输入反馈后提交');
  await expect(page.locator('.visually-hidden')).toHaveText('已重置，记录与指标已清空');
  await expect(page.getByLabel('反馈内容')).toHaveValue(PERF_TEXT);
  await expect(page.getByRole('radio', { name: '主路径过载（自动回退）' })).toBeChecked();
  await expect(page.getByRole('button', { name: '重置记录与指标' })).toBeFocused();
});

test('重置确认 5 秒无操作自动恢复', async ({ page }) => {
  await installMockApi(page);
  await page.clock.install();
  await page.goto('/');
  await page.getByRole('button', { name: '重置记录与指标' }).click();
  await expect(page.getByRole('button', { name: '确认重置' })).toBeVisible();
  await page.clock.fastForward(5100);
  await expect(page.getByRole('button', { name: '重置记录与指标' })).toBeVisible();
});

test('重置失败：提示未生效，记录与指标保持原样', async ({ page }) => {
  const mock = await installMockApi(page);
  mock.queue.push(G1_SINGLE);
  await page.goto('/');
  await submitText(page, PERF_TEXT);
  await expect(recordsPanel(page)).toContainText('#1');

  mock.failNextReset = true;
  await page.getByRole('button', { name: '重置记录与指标' }).click();
  await page.getByRole('button', { name: '确认重置' }).click();
  await expect(page.getByRole('alert')).toContainText('重置未生效');
  await expect(recordsPanel(page)).toContainText('#1');
  await expect(metricsPanel(page)).toContainText('1 / 1 = 100%');
});

test('键盘：Enter 提交，Shift+Enter 换行不发请求', async ({ page }) => {
  const mock = await installMockApi(page);
  mock.queue.push(G1_SINGLE);
  await page.goto('/');
  const textarea = page.getByLabel('反馈内容');
  await textarea.fill(PERF_TEXT);
  await textarea.press('Shift+Enter');
  expect(mock.submissions).toHaveLength(0);
  await expect(textarea).toHaveValue(`${PERF_TEXT}\n`);
  await textarea.press('Enter');
  await expect(resultPanel(page)).toContainText('性能');
  expect(mock.submissions).toHaveLength(1);
});
