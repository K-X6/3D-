import { expect, test } from '@playwright/test';
import { inflateSync } from 'node:zlib';

function countSampledRgbaColors(png) {
  let offset = 8;
  let width;
  let height;
  let bytesPerPixel;
  const compressedChunks = [];

  while (offset < png.length) {
    const length = png.readUInt32BE(offset);
    const type = png.subarray(offset + 4, offset + 8).toString('ascii');
    const data = png.subarray(offset + 8, offset + 8 + length);
    if (type === 'IHDR') {
      width = data.readUInt32BE(0);
      height = data.readUInt32BE(4);
      expect(data[8]).toBe(8);
      expect([2, 6]).toContain(data[9]);
      bytesPerPixel = data[9] === 6 ? 4 : 3;
    } else if (type === 'IDAT') {
      compressedChunks.push(data);
    }
    offset += length + 12;
  }

  const stride = width * bytesPerPixel;
  const inflated = inflateSync(Buffer.concat(compressedChunks));
  const image = new Uint8Array(stride * height);
  let previousRow = new Uint8Array(stride);
  let inputOffset = 0;

  for (let y = 0; y < height; y += 1) {
    const filter = inflated[inputOffset];
    inputOffset += 1;
    const row = new Uint8Array(stride);
    for (let x = 0; x < stride; x += 1) {
      const value = inflated[inputOffset + x];
      const left = x >= bytesPerPixel ? row[x - bytesPerPixel] : 0;
      const above = previousRow[x];
      const upperLeft = x >= bytesPerPixel ? previousRow[x - bytesPerPixel] : 0;
      const paeth = (() => {
        const prediction = left + above - upperLeft;
        const leftDistance = Math.abs(prediction - left);
        const aboveDistance = Math.abs(prediction - above);
        const upperLeftDistance = Math.abs(prediction - upperLeft);
        return leftDistance <= aboveDistance && leftDistance <= upperLeftDistance
          ? left
          : aboveDistance <= upperLeftDistance
            ? above
            : upperLeft;
      })();
      const predictors = [0, left, above, Math.floor((left + above) / 2), paeth];
      row[x] = (value + predictors[filter]) & 0xff;
    }
    image.set(row, y * stride);
    previousRow = row;
    inputOffset += stride;
  }

  const colors = new Set();
  for (let y = 0; y < 32; y += 1) {
    for (let x = 0; x < 48; x += 1) {
      const pixelX = Math.floor((x / 47) * (width - 1));
      const pixelY = Math.floor((y / 31) * (height - 1));
      const pixel = (pixelY * width + pixelX) * bytesPerPixel;
      colors.add(`${image[pixel]},${image[pixel + 1]},${image[pixel + 2]}`);
    }
  }

  return { width, height, distinctColors: colors.size };
}

test('页面显示 3D 城市仪表盘并支持时间切换', async ({ page }) => {
  await page.goto('/');
  await expect(page.locator('#app')).toHaveAttribute('data-app-ready', 'true');
  await expect(page.getByRole('heading', { name: '3D 城市热力可视化' })).toBeVisible();
  await expect(page.getByRole('button', { name: '傍晚' })).toBeVisible();
  await expect(page.locator('canvas')).toBeVisible();

  const layout = await page.evaluate(() => ({
    scrollWidth: document.documentElement.scrollWidth,
    width: window.innerWidth,
    visibleButtonHeights: [...document.querySelectorAll('button')]
      .map((button) => {
        const rect = button.getBoundingClientRect();
        return {
          height: rect.height,
          visible: rect.width > 0 && rect.height > 0 && rect.bottom > 0 && rect.top < window.innerHeight
        };
      })
      .filter((item) => item.visible)
      .map((item) => item.height)
  }));
  expect(layout.scrollWidth).toBeLessThanOrEqual(layout.width);
  expect(layout.visibleButtonHeights).not.toHaveLength(0);
  expect(layout.visibleButtonHeights.every((height) => height >= 44)).toBe(true);

  const before = await page.locator('.detail-panel').innerText();
  await page.getByRole('button', { name: '傍晚' }).click();
  const after = await page.locator('.detail-panel').innerText();
  expect(after).not.toBe(before);
});

test('可以通过控件选择城区并重置视角', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: /创新园区/ }).first().click();
  await expect(page.locator('.detail-panel')).toContainText('创新园区');
  await page.getByRole('button', { name: '重置视角' }).click();
  await expect(page.locator('canvas')).toBeVisible();
});

test('3D canvas renders varied pixels and saves visual evidence', async ({ page }, testInfo) => {
  await page.goto('/');
  await page.waitForTimeout(600);
  const canvas = page.locator('canvas');
  await page.screenshot({ path: `test-results/screenshots/${testInfo.project.name}.png`, fullPage: true });
  const renderedPixelInfo = countSampledRgbaColors(await canvas.screenshot());
  expect(renderedPixelInfo.width).toBeGreaterThan(100);
  expect(renderedPixelInfo.height).toBeGreaterThan(100);
  expect(renderedPixelInfo.distinctColors).toBeGreaterThan(16);
});

test('点击 3D 建筑可以选择对应城区', async ({ page }) => {
  await page.goto('/');
  const point = await page.evaluate(() => window.__citySceneDebug.getDistrictScreenPoint('central'));

  await page.locator('canvas').click({ position: point });
  await expect(page.locator('.detail-panel')).toContainText('中央商务区');
});

test('自动巡航会切换城区并且可以暂停', async ({ page }) => {
  await page.goto('/');
  const cruiseButton = page.locator('[data-action="cruise"]:visible').first();
  await cruiseButton.click();

  await expect.poll(() => page.evaluate(() => window.__citySceneDebug.isAutoCruiseEnabled())).toBe(true);
  const firstDistrict = await page.evaluate(() => window.__citySceneDebug.getSelectedDistrictId());
  await page.waitForTimeout(3400);
  const secondDistrict = await page.evaluate(() => window.__citySceneDebug.getSelectedDistrictId());
  expect(secondDistrict).not.toBe(firstDistrict);

  await page.locator('[data-action="cruise"]:visible').first().click();
  await expect.poll(() => page.evaluate(() => window.__citySceneDebug.isAutoCruiseEnabled())).toBe(false);
});

test('重置视角会暂停自动巡航', async ({ page }) => {
  await page.goto('/');
  await page.locator('[data-action="cruise"]:visible').first().click();
  await expect.poll(() => page.evaluate(() => window.__citySceneDebug.isAutoCruiseEnabled())).toBe(true);

  await page.locator('[data-action="reset"]').click();
  await expect.poll(() => page.evaluate(() => window.__citySceneDebug.isAutoCruiseEnabled())).toBe(false);

  const selectedAfterReset = await page.evaluate(() => window.__citySceneDebug.getSelectedDistrictId());
  await page.waitForTimeout(3400);
  await expect.poll(() => page.evaluate(() => window.__citySceneDebug.getSelectedDistrictId())).toBe(selectedAfterReset);
});

test('详情区巡航按钮会把焦点留在可见控件上', async ({ page }) => {
  await page.goto('/');
  await page.locator('[data-action="cruise"][data-cruise-placement="detail"]').click();

  const focusedCruiseControl = await page.evaluate(() => {
    const active = document.activeElement;
    const rect = active.getBoundingClientRect();
    return {
      action: active.dataset.action,
      placement: active.dataset.cruisePlacement,
      visible: rect.width > 0 && rect.height > 0 && rect.bottom > 0 && rect.top < window.innerHeight
    };
  });

  expect(focusedCruiseControl).toEqual({
    action: 'cruise',
    placement: 'detail',
    visible: true
  });
});

test('桌面端城区标签可以直接选择城区', async ({ page, isMobile }) => {
  test.skip(isMobile, '手机端隐藏城区标签，避免遮挡 3D 画面');

  await page.goto('/');
  await page.locator('[data-label-district="innovation"]').click();
  await expect(page.locator('.detail-panel')).toContainText('创新园区');
  await expect.poll(() => page.evaluate(() => window.__citySceneDebug.getSelectedDistrictId())).toBe('innovation');
});

test('热力图例说明颜色含义', async ({ page }) => {
  await page.goto('/');
  const legend = page.getByLabel('热力图例');

  const entries = await legend.locator('.legend-swatch').evaluateAll((swatches) =>
    swatches.map((swatch) => ({
      label: swatch.parentElement?.textContent?.trim(),
      color: getComputedStyle(swatch).backgroundColor
    }))
  );

  expect(entries).toEqual([
    { label: '低热力', color: 'rgb(54, 163, 255)' },
    { label: '中热力', color: 'rgb(56, 214, 183)' },
    { label: '较高热力', color: 'rgb(245, 158, 11)' },
    { label: '高热力', color: 'rgb(255, 90, 61)' }
  ]);
});

test('自动巡航显示下一个城区提示', async ({ page }) => {
  await page.goto('/');
  await page.locator('[data-action="cruise"]:visible').first().click();

  await expect(page.locator('.cruise-next')).toContainText('下一个');
  await expect(page.locator('.cruise-next')).toContainText(/中央商务区|滨河生活区|交通枢纽|创新园区|活力商业街|城市公园/);
});

test('选择城区后 3D 场景显示额外强调层', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: /创新园区/ }).first().click();

  const diagnostics = await page.evaluate(() => window.__citySceneDebug.getSceneDiagnostics());
  expect(diagnostics).toMatchObject({
    hasFog: true,
    selectedDistrictId: 'innovation',
    selectedHaloVisible: true
  });
  expect(diagnostics.selectedHaloScale).toBeGreaterThan(1);
});

test('手机端详情面板保留更多 3D 画面', async ({ page, isMobile }) => {
  test.skip(!isMobile, '该测试只验证手机端面板高度');

  await page.goto('/');
  const panelRatio = await page.locator('.detail-panel').evaluate((panel) => {
    const rect = panel.getBoundingClientRect();
    return rect.height / window.innerHeight;
  });

  expect(panelRatio).toBeLessThanOrEqual(0.4);
});

test.describe('reduced motion', () => {
  test('keeps flow-line opacities stable', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto('/');
    await expect(page.locator('canvas')).toBeVisible();
    expect(await page.evaluate(() => window.matchMedia('(prefers-reduced-motion: reduce)').matches)).toBe(true);
    expect(await page.evaluate(() => window.__citySceneDebug.isAutoCruiseEnabled())).toBe(false);

    const before = await page.evaluate(() => ({
      reducedMotion: window.__citySceneDebug.reducedMotion,
      opacities: window.__citySceneDebug.getFlowOpacities()
    }));
    expect(before.reducedMotion).toBe(true);
    expect(before.opacities).not.toHaveLength(0);
    await page.waitForTimeout(300);
    const after = await page.evaluate(() => window.__citySceneDebug.getFlowOpacities());
    expect(after).toEqual(before.opacities);

    await page.getByRole('button', { name: '夜晚' }).click();
    await expect(page.locator('.detail-panel')).toBeVisible();
  });
});
