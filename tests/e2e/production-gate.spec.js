import { expect, test } from '@playwright/test';

test.skip(process.env.E2E_PRODUCTION !== '1', 'Requires the production preview server.');

test('生产产物拒绝 fixture 开关并在正式地图缺失时失败关闭', async ({ page }) => {
  const mapRequests = [];
  page.on('request', (request) => {
    if (request.url().includes('/maps/')) mapRequests.push(request.url());
  });
  await page.route('**/maps/**', (route) => route.fulfill({ status: 404 }));

  await page.goto('/?fixtures=1');

  await expect(page.getByRole('alert')).toContainText('正式地图数据包尚未发布');
  await expect(page.getByRole('button', { name: '重试当前操作' })).toBeVisible();
  await expect(page.locator('#app')).not.toHaveAttribute('data-app-ready', 'true');
  await expect(page.locator('.data-notes')).not.toContainText(/合成测试地图|本地地图文件/);
  const state = await page.evaluate(() => window.__temperatureMapDebug.getState());
  expect(state.currentScope).toBeNull();
  expect(mapRequests.filter((url) => url.includes('/maps/local-only/'))).toEqual([]);
});
