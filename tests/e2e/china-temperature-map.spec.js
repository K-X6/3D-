import { expect, test } from '@playwright/test';

test('显示中国温度地图应用外壳', async ({ page }) => {
  await page.goto('/');
  await expect(page.locator('#app')).toHaveAttribute('data-app-ready', 'true');
  await expect(page.getByRole('heading', { name: '中国实时温度地图' })).toBeVisible();
  await expect(page.getByLabel('行政区温度地图')).toBeVisible();
  await expect(page.getByTestId('data-provenance')).toHaveText('模型估算测试数据');
});

test('导航重绘、成功和失败后恢复键盘焦点', async ({ page }) => {
  await page.goto('/');
  await expect(page.locator('#app')).toHaveAttribute('data-app-ready', 'true');

  const guangdongRow = page.locator('.region-row').filter({ hasText: '广东省' });
  await guangdongRow.getByRole('button', { name: '进入' }).focus();
  await guangdongRow.getByRole('button', { name: '进入' }).press('Enter');
  await expect.poll(() => page.evaluate(() => window.__temperatureMapDebug.getState().committedPath)).toEqual([
    '100000',
    '440000'
  ]);
  await expect(page.locator('[data-breadcrumb-path="100000,440000"]')).toBeFocused();

  const backButton = page.getByRole('button', { name: '返回上级' });
  await backButton.focus();
  await backButton.press('Enter');
  await expect.poll(() => page.evaluate(() => window.__temperatureMapDebug.getState().committedPath)).toEqual(['100000']);
  await expect(backButton).toBeFocused();

  await page.route('**/maps/local-only/440000.json', (route) => route.fulfill({ status: 500, body: 'failed' }));
  const failingDrill = page.locator('.region-row').filter({ hasText: '广东省' }).getByRole('button', { name: '进入' });
  await failingDrill.focus();
  await failingDrill.press('Enter');
  await expect(page.getByRole('alert')).toContainText('地图加载失败');
  await expect(failingDrill).toBeFocused();

  await page.unroute('**/maps/local-only/440000.json');
  await failingDrill.press('Enter');
  await expect.poll(() => page.evaluate(() => window.__temperatureMapDebug.getState().committedPath)).toEqual([
    '100000',
    '440000'
  ]);
  const rootBreadcrumb = page.locator('[data-breadcrumb-path="100000"]');
  await rootBreadcrumb.focus();
  await rootBreadcrumb.press('Enter');
  await expect.poll(() => page.evaluate(() => window.__temperatureMapDebug.getState().committedPath)).toEqual(['100000']);
  await expect(rootBreadcrumb).toBeFocused();
});

test('移动端详情折叠状态在巡游重渲染后保持', async ({ page }) => {
  await page.setViewportSize({ width: 393, height: 852 });
  await page.goto('/');
  await expect(page.locator('#app')).toHaveAttribute('data-app-ready', 'true');

  const details = page.locator('.detail-panel');
  await details.locator(':scope > summary').click();
  await expect(details).not.toHaveAttribute('open', '');
  await page.getByRole('button', { name: '自动巡游' }).click();
  await expect.poll(() => page.evaluate(() => window.__temperatureMapDebug.getState().cruiseEnabled)).toBe(true);
  await expect(details).not.toHaveAttribute('open', '');
});

test('aria-live 节点跨 dashboard 重渲染保持稳定且唯一', async ({ page }) => {
  await page.goto('/');
  await expect(page.locator('#app')).toHaveAttribute('data-app-ready', 'true');

  const liveRegion = page.locator('[aria-live="polite"]');
  await expect(liveRegion).toHaveCount(1);
  const liveRegionHandle = await liveRegion.elementHandle();
  await page.getByRole('button', { name: '重置地图视角' }).click();
  await expect(liveRegion).toHaveText('地图视角已重置。');
  expect(await page.evaluate(
    (node) => node?.isConnected && node === document.querySelector('[aria-live="polite"]'),
    liveRegionHandle
  )).toBe(true);
  await expect(liveRegion).toHaveCount(1);
});

test('startup 重试再次失败只更新错误而不产生未处理 rejection', async ({ page }) => {
  const pageErrors = [];
  let requestCount = 0;
  page.on('pageerror', (error) => pageErrors.push(error.message));
  await page.route('**/maps/local-only/100000.json', (route) => {
    requestCount += 1;
    return route.fulfill({ status: 500, body: 'failed' });
  });

  await page.goto('/');
  await expect(page.getByRole('alert')).toContainText('中国温度地图启动失败');
  await expect(page.locator('#app')).not.toHaveAttribute('data-app-ready', 'true');
  await page.getByRole('button', { name: '重试当前操作' }).click();
  await expect.poll(() => requestCount).toBe(2);
  await expect(page.getByRole('alert')).toContainText('中国温度地图启动失败');
  await page.waitForTimeout(100);
  expect(pageErrors).toEqual([]);
});

test('568x320 横屏保持 overlay 分离和连续地图操作区', async ({ page }) => {
  await page.setViewportSize({ width: 568, height: 320 });
  await page.goto('/');
  await expect(page.locator('#app')).toHaveAttribute('data-app-ready', 'true');

  const layout = await page.evaluate(() => {
    const rect = (selector) => document.querySelector(selector)?.getBoundingClientRect().toJSON();
    return {
      width: window.innerWidth,
      scrollWidth: document.documentElement.scrollWidth,
      topbar: rect('.topbar'),
      breadcrumbs: rect('.breadcrumbs'),
      legend: rect('.temperature-legend'),
      details: rect('.detail-panel'),
      canvas: rect('canvas')
    };
  });
  const overlaps = (left, right) =>
    left.left < right.right && left.right > right.left && left.top < right.bottom && left.bottom > right.top;

  expect(layout.scrollWidth).toBeLessThanOrEqual(layout.width);
  expect(overlaps(layout.topbar, layout.breadcrumbs)).toBe(false);
  expect(overlaps(layout.topbar, layout.legend)).toBe(false);
  expect(overlaps(layout.breadcrumbs, layout.legend)).toBe(false);
  expect(overlaps(layout.breadcrumbs, layout.details)).toBe(false);
  expect(overlaps(layout.legend, layout.details)).toBe(false);
  expect(layout.details.top - layout.topbar.bottom).toBeGreaterThanOrEqual(100);
  expect(layout.canvas.width).toBe(568);
  expect(layout.canvas.height).toBe(320);
});
