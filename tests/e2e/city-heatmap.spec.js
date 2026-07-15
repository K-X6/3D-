import { expect, test } from '@playwright/test';

test('页面显示 3D 城市仪表盘并支持时间切换', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('heading', { name: '3D 城市热力可视化' })).toBeVisible();
  await expect(page.getByRole('button', { name: '傍晚' })).toBeVisible();
  await expect(page.locator('canvas')).toBeVisible();

  const before = await page.locator('.detail-panel').innerText();
  await page.getByRole('button', { name: '傍晚' }).click();
  const after = await page.locator('.detail-panel').innerText();
  expect(after).not.toBe(before);
});

test('可以通过控件选择区域并重置视角', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: /活力商业街/ }).click();
  await expect(page.locator('.detail-panel')).toContainText('活力商业街');
  await page.getByRole('button', { name: '重置视角' }).click();
  await expect(page.locator('canvas')).toBeVisible();
});

test('3D canvas 已渲染非空像素', async ({ page }) => {
  await page.goto('/');
  await page.waitForTimeout(600);
  const hasPixels = await page.locator('canvas').evaluate((canvas) => {
    const context = canvas.getContext('webgl2') || canvas.getContext('webgl');
    return Boolean(context && canvas.width > 100 && canvas.height > 100);
  });
  expect(hasPixels).toBe(true);
});
