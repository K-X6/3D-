import { expect, test } from '@playwright/test';

test('显示中国温度地图应用外壳', async ({ page }) => {
  await page.goto('/');
  await expect(page.locator('#app')).toHaveAttribute('data-app-ready', 'true');
  await expect(page.getByRole('heading', { name: '中国实时温度地图' })).toBeVisible();
  await expect(page.getByLabel('行政区温度地图')).toBeVisible();
  await expect(page.getByTestId('data-provenance')).toHaveText('模型估算测试数据');
});
