import { expect, test } from '@playwright/test';

async function resetServer() {
  const response = await fetch('http://127.0.0.1:3001/api/reset', { method: 'POST' });
  expect(response.ok).toBeTruthy();
}

test.beforeEach(async () => resetServer());

test('真实前后端：混合聚合 G1-G4 与记录倒序', async ({ page }) => {
  await page.goto('/');
  await page.getByLabel('反馈内容').fill('导出报表太慢');
  await page.getByRole('button', { name: '提交', exact: true }).click();
  await expect(page.getByRole('region', { name: '本次结果' })).toContainText('性能');

  await page.getByRole('radio', { name: '主路径过载（自动回退）' }).check();
  await page.getByRole('button', { name: '提交', exact: true }).click();
  await expect(page.getByRole('region', { name: '本次结果' })).toContainText('50ms');

  await page.getByRole('radio', { name: '主路径过载且回退失败' }).check();
  await page.getByRole('button', { name: '提交', exact: true }).click();
  await expect(page.getByRole('region', { name: '本次结果' })).toContainText('本次未得到分类结果');

  await page.getByRole('radio', { name: '主路径正常' }).check();
  await page.getByLabel('反馈内容').fill('编号 ALPHA-001');
  await page.getByRole('button', { name: '提交', exact: true }).click();
  await expect(page.getByRole('region', { name: '本次结果' })).toContainText('其他');

  const metrics = page.getByRole('region', { name: '指标（重置以来，模拟）' });
  await expect(metrics).toContainText('有效提交 4 次');
  await expect(metrics).toContainText('成功 3 次');
  await expect(metrics).toContainText('失败 1 次');
  await expect(metrics).toContainText('3 / 4 = 75%');
  await expect(metrics).toContainText('2 / 2 = 100%');
  await expect(metrics).toContainText('未评估 2 条');
  await expect(metrics).toContainText('60ms / 160ms = 37.5%');

  const rows = page.getByRole('region', { name: '提交记录' }).locator('.record');
  await expect(rows).toHaveCount(4);
  await expect(rows.nth(0)).toContainText('#4');
  await expect(rows.nth(3)).toContainText('#1');
});

test('真实前后端：重置清空记录指标并保留输入和路由', async ({ page }) => {
  await page.goto('/');
  await page.getByLabel('反馈内容').fill('导出报表太慢');
  await page.getByRole('radio', { name: '主路径过载（自动回退）' }).check();
  await page.getByRole('button', { name: '提交', exact: true }).click();
  await expect(page.getByRole('region', { name: '提交记录' })).toContainText('#1');

  await page.getByRole('button', { name: '重置记录与指标' }).click();
  await page.getByRole('button', { name: '确认重置' }).click();

  await expect(page.getByRole('region', { name: '提交记录' })).toContainText('暂无记录');
  const metrics = page.getByRole('region', { name: '指标（重置以来，模拟）' });
  await expect(metrics.getByText('无数据')).toHaveCount(3);
  await expect(page.getByLabel('反馈内容')).toHaveValue('导出报表太慢');
  await expect(page.getByRole('radio', { name: '主路径过载（自动回退）' })).toBeChecked();
});

test('真实前后端：G5 空串和空格拒绝且不改变服务端快照', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: '提交', exact: true }).click();
  await expect(page.getByRole('alert')).toHaveText('请输入反馈内容');
  await page.getByLabel('反馈内容').fill('   ');
  await page.getByRole('button', { name: '提交', exact: true }).click();
  await expect(page.getByRole('alert')).toHaveText('请输入反馈内容');

  const response = await fetch('http://127.0.0.1:3001/api/demo-state');
  const state = await response.json();
  expect(state.records).toHaveLength(0);
  expect(state.metrics.validSubmissions).toBe(0);
});

test('竞态复现：提交期间重置不应让已提交快照后续刷新反向恢复记录', async ({ page }) => {
  await page.goto('/');
  await page.getByLabel('反馈内容').fill('导出报表太慢');

  await page.evaluate(() => {
    const original = window.fetch;
    let delayed = false;
    window.fetch = (input: RequestInfo | URL, init?: RequestInit) => {
      const url = typeof input === 'string' ? input : input.toString();
      if (!delayed && url === '/api/feedback' && init?.method === 'POST') {
        delayed = true;
        return new Promise<Response>((resolve, reject) => {
          original(input, init).then(resolve).catch(reject);
        }).then(async (response) => {
          await new Promise((resolve) => setTimeout(resolve, 250));
          return response;
        });
      }
      return original(input, init);
    };
  });

  await page.getByRole('button', { name: '提交', exact: true }).click();
  await expect(page.getByRole('button', { name: '重置记录与指标' })).toBeEnabled();
  await page.getByRole('button', { name: '重置记录与指标' }).click();
  await page.getByRole('button', { name: '确认重置' }).click();
  await expect(page.getByRole('region', { name: '提交记录' })).toContainText('暂无记录');

  await expect(page.getByRole('region', { name: '提交记录' })).toContainText('暂无记录', { timeout: 3000 });
  const state = await (await fetch('http://127.0.0.1:3001/api/demo-state')).json();
  expect(state.records).toHaveLength(0);
});
