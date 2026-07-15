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
  await page.getByRole('button', { name: /创新园区/ }).click();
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

test('clicking a rendered building selects its district', async ({ page }) => {
  await page.goto('/');
  const point = await page.evaluate(() => window.__citySceneDebug.getDistrictScreenPoint('innovation'));

  await page.locator('canvas').click({ position: point });
  await expect(page.locator('.detail-panel')).toContainText('创新园区');
});

test('mobile viewport has no horizontal overflow and touch targets are at least 44px tall', async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== 'mobile', 'Mobile-specific viewport assertions');
  await page.goto('/');

  const viewport = await page.evaluate(() => ({ scrollWidth: document.documentElement.scrollWidth, width: window.innerWidth }));
  expect(viewport.scrollWidth).toBeLessThanOrEqual(viewport.width);

  const visibleControlHeights = await page.locator('button').evaluateAll((buttons) =>
    buttons
      .map((button) => button.getBoundingClientRect())
      .filter((rect) => rect.width > 0 && rect.height > 0 && rect.bottom > 0 && rect.top < window.innerHeight)
      .map((rect) => rect.height)
  );
  expect(visibleControlHeights).not.toHaveLength(0);
  expect(visibleControlHeights.every((height) => height >= 44)).toBe(true);
});

test.describe('reduced motion', () => {
  test('keeps flow-line opacities stable', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto('/');
    await expect(page.locator('canvas')).toBeVisible();
    expect(await page.evaluate(() => window.matchMedia('(prefers-reduced-motion: reduce)').matches)).toBe(true);

    const before = await page.evaluate(() => ({
      reducedMotion: window.__citySceneDebug.reducedMotion,
      opacities: window.__citySceneDebug.getFlowOpacities()
    }));
    expect(before.reducedMotion).toBe(true);
    expect(before.opacities).not.toHaveLength(0);
    await page.waitForTimeout(300);
    const after = await page.evaluate(() => window.__citySceneDebug.getFlowOpacities());
    expect(after).toEqual(before.opacities);
  });
});
