import { expect, test } from '@playwright/test';
import { mapFixtures } from '../../src/data/fixtures/mapFixtures.js';
import { TEMPERATURE_BANDS } from '../../src/weather/temperatureMetrics.js';

const ROOT_PATH = ['100000'];
const GUANGDONG_PATH = ['100000', '440000'];
const GUANGZHOU_PATH = ['100000', '440000', '440100'];
const BEIJING_PATH = ['100000', '110000'];

async function openFixtureApp(page, routeMapRequest = (route) => route.fulfill({ status: 404 })) {
  await page.route('**/maps/local-only/*.json', routeMapRequest);
  await page.goto('/?fixtures=1');
  await expect(page.locator('#app')).toHaveAttribute('data-app-ready', 'true');
}

function getState(page) {
  return page.evaluate(() => window.__temperatureMapDebug.getState());
}

async function expectCommittedPath(page, path) {
  await expect.poll(async () => (await getState(page)).committedPath).toEqual(path);
}

function regionRow(page, adcode) {
  return page.locator('.region-row').filter({
    has: page.locator(`[data-region-select="${adcode}"]`)
  });
}

async function drillInto(page, adcode, expectedPath) {
  const row = regionRow(page, adcode);
  await expect(row.locator(`[data-region-drill="${adcode}"]`)).toHaveCount(0);
  await row.locator(`[data-region-select="${adcode}"]`).click();
  await expect(page.locator('#detail-title')).toHaveText(await row.locator('strong').innerText());
  await expect.poll(async () => (await getState(page)).selectedAdcode).toBe(adcode);
  await page.locator(`.region-detail [data-region-drill="${adcode}"]`).click();
  await expectCommittedPath(page, expectedPath);
}

async function startCruise(page) {
  await page.getByRole('button', { name: '自动巡游' }).click();
  await expect.poll(async () => (await getState(page)).cruiseEnabled).toBe(true);
}

async function findCanvasInteractionPoint(page) {
  return page.locator('canvas').evaluate((canvas) => {
    const rect = canvas.getBoundingClientRect();
    for (let y = rect.top + 24; y < rect.bottom - 48; y += 24) {
      for (let x = rect.left + 24; x < rect.right - 56; x += 24) {
        if (document.elementFromPoint(x, y) === canvas
          && document.elementFromPoint(x + 32, y + 20) === canvas) {
          return { x, y };
        }
      }
    }
    return null;
  });
}

async function analyzeCanvasScreenshot(page, screenshot) {
  const expectedWarmColors = TEMPERATURE_BANDS.slice(-3).map(({ color }) => [
    Number.parseInt(color.slice(1, 3), 16),
    Number.parseInt(color.slice(3, 5), 16),
    Number.parseInt(color.slice(5, 7), 16)
  ]);
  const dataUrl = `data:image/png;base64,${screenshot.toString('base64')}`;

  return page.evaluate(async ({ url, expectedColors }) => {
    const image = new Image();
    image.src = url;
    await image.decode();
    const sampleCanvas = document.createElement('canvas');
    sampleCanvas.width = image.naturalWidth;
    sampleCanvas.height = image.naturalHeight;
    const context = sampleCanvas.getContext('2d');
    context.drawImage(image, 0, 0);
    const pixels = context.getImageData(0, 0, sampleCanvas.width, sampleCanvas.height).data;
    const background = [pixels[0], pixels[1], pixels[2]];
    const uniqueColors = new Set();
    let nonBackgroundPixels = 0;
    let temperatureFamilyPixels = 0;

    const distance = (left, right) => Math.hypot(
      left[0] - right[0],
      left[1] - right[1],
      left[2] - right[2]
    );

    for (let index = 0; index < pixels.length; index += 4) {
      if (pixels[index + 3] === 0) continue;
      const color = [pixels[index], pixels[index + 1], pixels[index + 2]];
      uniqueColors.add(color.join(','));
      if (distance(color, background) >= 40) nonBackgroundPixels += 1;
      if (expectedColors.some((expected) => distance(color, expected) <= 85)) {
        temperatureFamilyPixels += 1;
      }
    }

    return {
      background,
      totalPixels: sampleCanvas.width * sampleCanvas.height,
      uniqueRgbCount: uniqueColors.size,
      nonBackgroundPixels,
      temperatureFamilyPixels
    };
  }, { url: dataUrl, expectedColors: expectedWarmColors });
}

async function captureIsolatedCanvasMetrics(page) {
  const dashboard = page.locator('.dashboard-layer');
  const focusedAction = await page.evaluate(() => document.activeElement?.dataset.action ?? null);
  await dashboard.evaluate((layer) => {
    layer.style.visibility = 'hidden';
  });
  try {
    await page.evaluate(() => new Promise((resolve) => {
      requestAnimationFrame(() => requestAnimationFrame(resolve));
    }));
    return analyzeCanvasScreenshot(page, await page.locator('canvas').screenshot());
  } finally {
    await dashboard.evaluate((layer) => {
      layer.style.visibility = '';
    });
    if (focusedAction) await page.locator(`[data-action="${focusedAction}"]`).focus();
  }
}

async function expectVisibleControlsAtLeast44(page, stateLabel) {
  const undersizedControls = await page.locator('button, input, summary').evaluateAll((controls) => {
    const viewport = {
      left: 0,
      top: 0,
      right: window.innerWidth,
      bottom: window.innerHeight
    };

    const intersect = (clip, rect, clipX, clipY) => ({
      left: clipX ? Math.max(clip.left, rect.left) : clip.left,
      top: clipY ? Math.max(clip.top, rect.top) : clip.top,
      right: clipX ? Math.min(clip.right, rect.right) : clip.right,
      bottom: clipY ? Math.min(clip.bottom, rect.bottom) : clip.bottom
    });

    return controls.flatMap((control) => {
      const rect = control.getBoundingClientRect();
      let clip = { ...viewport };
      let current = control;

      while (current instanceof HTMLElement) {
        const style = getComputedStyle(current);
        if (style.display === 'none' || style.visibility === 'hidden' || style.visibility === 'collapse') {
          return [];
        }

        if (current !== control) {
          const ancestorRect = current.getBoundingClientRect();
          const clipX = style.overflowX !== 'visible';
          const clipY = style.overflowY !== 'visible';
          clip = intersect(clip, ancestorRect, clipX, clipY);
        }
        current = current.parentElement;
      }

      const visibleRect = intersect(clip, rect, true, true);
      const visibleWidth = Math.max(0, visibleRect.right - visibleRect.left);
      const visibleHeight = Math.max(0, visibleRect.bottom - visibleRect.top);
      if (visibleWidth === 0 || visibleHeight === 0) return [];
      const isClipped = visibleWidth < rect.width - 0.5 || visibleHeight < rect.height - 0.5;
      if (isClipped) return [];
      if (visibleWidth >= 44 && visibleHeight >= 44) return [];

      return [{
        label: control.getAttribute('aria-label')
          || control.getAttribute('placeholder')
          || control.textContent.trim()
          || control.tagName.toLowerCase(),
        width: Math.round(rect.width * 10) / 10,
        height: Math.round(rect.height * 10) / 10,
        visibleWidth: Math.round(visibleWidth * 10) / 10,
        visibleHeight: Math.round(visibleHeight * 10) / 10
      }];
    });
  });

  expect(undersizedControls, `${stateLabel} 存在小于 44px 的可见控件`).toEqual([]);
}

test('clean checkout 使用合成地图并显示中国温度地图外壳', async ({ page }) => {
  let rootMapRequests = 0;
  await openFixtureApp(page, (route) => {
    if (route.request().url().endsWith('/100000.json')) rootMapRequests += 1;
    return route.fulfill({ status: 404 });
  });

  await expect(page.getByRole('heading', { name: '中国实时温度地图' })).toBeVisible();
  await expect(page.getByLabel('行政区温度地图')).toBeVisible();
  await expect(page.getByTestId('data-provenance')).toHaveText('模型估算测试数据');
  await expect(page.locator('.data-notes')).toContainText('合成测试地图');
  expect(rootMapRequests).toBe(1);
});

test('全国选择广东并显示一致的详情和选中状态', async ({ page }) => {
  await openFixtureApp(page);

  const guangdongSelect = regionRow(page, '440000').locator('[data-region-select="440000"]');
  await guangdongSelect.click();

  await expect(guangdongSelect).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('#detail-title')).toHaveText('广东省');
  await expect(page.locator('.detail-summary-value')).toHaveText('30.0°C');
  await expect(page.locator('.region-detail')).toContainText('当前温度暂无数据');
  await expect.poll(async () => (await getState(page)).selectedAdcode).toBe('440000');
});

test('选择天河后显示完整测试天气字段和来源', async ({ page }) => {
  await openFixtureApp(page);
  await page.getByRole('button', { name: '搜索地区' }).click();
  await page.getByRole('searchbox', { name: '搜索省、市或区县' }).fill('天河区');
  await page.locator('[data-search-result="440106"]').click();

  const detail = page.locator('.region-detail');
  await expect(detail).toContainText('31.2°C');
  await expect(detail).toContainText('多云');
  await expect(detail).toContainText('体感温度');
  await expect(detail).toContainText('湿度');
  await expect(detail).toContainText('风向与风力');
  await expect(detail).toContainText('模型估算测试数据');
  await expect(page.locator('.data-notes')).toContainText('测试专用，不可发布');
});

test('天气可选字段缺失时显示暂无数据而不泄露程序值', async ({ page }) => {
  await openFixtureApp(page);
  await page.locator('[data-region-select="820000"]').click();

  const detail = page.locator('.region-detail');
  await expect(detail).toContainText('31°C');
  await expect(detail).toContainText('暂无数据');
  await expect(detail).not.toContainText(/undefined|null|NaN/);
});

test('搜索天河区进入广州 scope、选中天河并恢复列表焦点', async ({ page }) => {
  await openFixtureApp(page);

  await page.getByRole('button', { name: '搜索地区' }).click();
  await page.getByRole('searchbox', { name: '搜索省、市或区县' }).fill('天河区');
  await page.locator('[data-search-result="440106"]').click();

  await expectCommittedPath(page, GUANGZHOU_PATH);
  const tianheSelect = page.locator('[data-region-select="440106"]');
  await expect(tianheSelect).toBeFocused();
  await expect(tianheSelect).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('#detail-title')).toHaveText('天河区');
  await expect.poll(async () => {
    const state = await getState(page);
    return {
      scope: state.currentScope.adcode,
      selected: state.selectedAdcode,
      rendererSelected: state.renderer.selectedAdcode
    };
  }).toEqual({ scope: '440100', selected: '440106', rendererSelected: '440106' });
});

test('广东和广州逐层下钻，天河作为叶子终止', async ({ page }) => {
  await openFixtureApp(page);

  await drillInto(page, '440000', GUANGDONG_PATH);
  await expect(page.locator('[data-region-select="440000"]')).toHaveCount(0);
  await expect(page.locator('[data-region-select="440100"]')).toBeVisible();
  await expect(page.getByRole('navigation', { name: '行政区面包屑' }).getByRole('button'))
    .toHaveText(['全国', '广东']);
  await expect(regionRow(page, '440100')).toContainText('广州市');
  await drillInto(page, '440100', GUANGZHOU_PATH);

  const tianheRow = regionRow(page, '440106');
  await expect(page.locator('[data-region-select="440100"]')).toHaveCount(0);
  await expect(page.locator('[data-region-select="440106"]')).toBeVisible();
  await expect(page.locator('[data-region-drill="440106"]')).toHaveCount(0);
  await expect(tianheRow).toContainText('天河区');
  await expect(tianheRow.locator('[data-region-drill="440106"]')).toHaveCount(0);
  await tianheRow.locator('[data-region-select="440106"]').click();
  await expect(page.locator('.region-detail')).toContainText('该地区已是当前行政树的叶子节点');
  await expect(page.locator('.region-detail').getByRole('button', { name: '进入下一级' })).toHaveCount(0);
});

test('北京直达区县、海南混合层级并列展示、澳门保持叶子', async ({ page }) => {
  await openFixtureApp(page);

  await drillInto(page, '110000', BEIJING_PATH);
  await expect(regionRow(page, '110101')).toContainText('东城区');

  await page.locator('[data-breadcrumb-path="100000"]').click();
  await expectCommittedPath(page, ROOT_PATH);
  await drillInto(page, '460000', ['100000', '460000']);
  await expect(regionRow(page, '460100')).toContainText('海口市');
  await expect(regionRow(page, '460200')).toContainText('三亚市');
  await expect(regionRow(page, '469005')).toContainText('文昌市');

  await page.locator('[data-breadcrumb-path="100000"]').click();
  await expectCommittedPath(page, ROOT_PATH);
  const macaoRow = regionRow(page, '820000');
  await expect(macaoRow).toContainText('澳门特别行政区');
  await expect(macaoRow.locator('[data-region-drill="820000"]')).toHaveCount(0);
  await macaoRow.locator('[data-region-select="820000"]').click();
  await expect(page.locator('.region-detail')).toContainText('该地区已是当前行政树的叶子节点');
});

test('面包屑返回已提交范围并恢复触发入口焦点', async ({ page }) => {
  await openFixtureApp(page);
  await drillInto(page, '440000', GUANGDONG_PATH);
  await drillInto(page, '440100', GUANGZHOU_PATH);

  const breadcrumbs = page.getByRole('navigation', { name: '行政区面包屑' });
  await expect(breadcrumbs.getByRole('button')).toHaveText(['全国', '广东', '广州']);
  await expect(breadcrumbs.getByRole('button', { name: '广州' })).toHaveAttribute('aria-current', 'page');

  const guangdongBreadcrumb = page.locator('[data-breadcrumb-path="100000,440000"]');
  await guangdongBreadcrumb.click();
  await expectCommittedPath(page, GUANGDONG_PATH);
  await expect(guangdongBreadcrumb).toBeFocused();
  await expect(breadcrumbs.getByRole('button')).toHaveText(['全国', '广东']);
});

test('巡游切换最热最冷，选择、搜索、返回和相机交互均暂停', async ({ page }) => {
  test.slow();
  await openFixtureApp(page);

  await startCruise(page);
  await expect.poll(async () => (await getState(page)).selectedAdcode).toBe('460000');
  await expect.poll(async () => (await getState(page)).selectedAdcode, { timeout: 4500 }).toBe('110000');

  await page.locator('[data-region-select="440000"]').click();
  await expect.poll(async () => (await getState(page)).cruiseEnabled).toBe(false);

  await page.getByRole('button', { name: '搜索地区' }).click();
  await startCruise(page);
  await page.getByRole('searchbox', { name: '搜索省、市或区县' }).fill('天河区');
  await expect.poll(async () => (await getState(page)).cruiseEnabled).toBe(false);
  await page.getByRole('searchbox', { name: '搜索省、市或区县' }).press('Escape');

  await drillInto(page, '440000', GUANGDONG_PATH);
  await startCruise(page);
  await page.getByRole('button', { name: '返回上级' }).click();
  await expectCommittedPath(page, ROOT_PATH);
  await expect.poll(async () => (await getState(page)).cruiseEnabled).toBe(false);

  await startCruise(page);
  const interactionPoint = await findCanvasInteractionPoint(page);
  expect(interactionPoint).not.toBeNull();
  await page.mouse.move(interactionPoint.x, interactionPoint.y);
  await page.mouse.down();
  await page.mouse.move(interactionPoint.x + 32, interactionPoint.y + 20, { steps: 3 });
  await page.mouse.up();
  await expect.poll(async () => (await getState(page)).cruiseEnabled).toBe(false);
});

test('延迟广东响应不能覆盖随后提交的北京导航', async ({ page }) => {
  await page.addInitScript(() => {
    const nativeFetch = window.fetch.bind(window);
    window.__lateGuangdongFetch = { requested: false, resolved: false };
    window.fetch = (input, init = {}) => {
      const url = typeof input === 'string' ? input : input.url;
      if (!url.endsWith('/maps/local-only/440000.json')) {
        return nativeFetch(input, init);
      }

      window.__lateGuangdongFetch.requested = true;
      const initWithoutSignal = { ...init };
      delete initWithoutSignal.signal;
      return new Promise((resolve, reject) => {
        window.__releaseGuangdongFetch = async () => {
          try {
            const response = await nativeFetch(input, initWithoutSignal);
            window.__lateGuangdongFetch.resolved = true;
            resolve(response);
          } catch (error) {
            reject(error);
          }
        };
      });
    };
  });
  await page.route('**/maps/local-only/*.json', (route) => route.fulfill({ status: 404 }));
  await page.goto('/?fixtures=1');
  await expect(page.locator('#app')).toHaveAttribute('data-app-ready', 'true');

  await page.locator('[data-region-select="440000"]').click();
  await page.locator('.region-detail [data-region-drill="440000"]').click();
  await expect.poll(async () => (await getState(page)).pendingPath).toEqual(GUANGDONG_PATH);
  await expect.poll(() => page.evaluate(() => window.__lateGuangdongFetch.requested)).toBe(true);
  await page.locator('[data-region-select="110000"]').click();
  await page.locator('.region-detail [data-region-drill="110000"]').click();
  await expectCommittedPath(page, BEIJING_PATH);
  await expect.poll(async () => (await getState(page)).currentScope.adcode).toBe('110000');
  await expect(regionRow(page, '110101')).toContainText('东城区');

  await page.evaluate(() => window.__releaseGuangdongFetch());
  await expect.poll(() => page.evaluate(() => window.__lateGuangdongFetch.resolved)).toBe(true);
  await expectCommittedPath(page, BEIJING_PATH);
  await expect.poll(async () => (await getState(page)).currentScope.adcode).toBe('110000');
  await expect(regionRow(page, '110101')).toContainText('东城区');
  await expect(regionRow(page, '440100')).toHaveCount(0);
});

test('fixture manifest keeps fixture provenance for fetched and fallback maps', async ({ page }) => {
  await openFixtureApp(page, (route) => {
    if (route.request().url().endsWith('/100000.json')) {
      return route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify(mapFixtures['100000'])
      });
    }
    return route.fulfill({ status: 404 });
  });

  await expect(page.locator('.data-notes')).toContainText('合成测试地图');
  await expect.poll(async () => (await getState(page)).currentScope.provenance.mode).toBe('fixture');
  await drillInto(page, '440000', GUANGDONG_PATH);
  await expect(page.locator('.data-notes')).toContainText('合成测试地图');
  await expect.poll(async () => (await getState(page)).currentScope.provenance.mode).toBe('fixture');
});

test('用户模式缺少子地图时保留全国地图而不显示合成矩形', async ({ page }) => {
  let childRequestCount = 0;
  await page.route('**/maps/local-only/*.json', (route) => {
    if (route.request().url().endsWith('/100000.json')) {
      return route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify(mapFixtures['100000'])
      });
    }
    childRequestCount += 1;
    if (childRequestCount === 1) return route.fulfill({ status: 500, body: 'failed' });
    return route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify(mapFixtures['440000'])
    });
  });
  await page.goto('/');
  await expect(page.locator('#app')).toHaveAttribute('data-app-ready', 'true');
  await page.locator('[data-region-select="440000"]').click();
  const rootState = await getState(page);
  const rootCanvasMetrics = await captureIsolatedCanvasMetrics(page);
  await page.locator('.region-detail [data-region-drill="440000"]').click();

  await expect(page.getByRole('alert')).toContainText('广东省地图加载失败');
  await expectCommittedPath(page, ROOT_PATH);
  const failedState = await getState(page);
  expect(failedState.currentScope.adcode).toBe('100000');
  expect(failedState.renderer).toEqual(rootState.renderer);
  expect(failedState.cameraHistory).toHaveLength(rootState.cameraHistory.length);
  expect(failedState.renderer.regionCount).toBeGreaterThan(1);
  await expect(page.locator('.data-notes')).not.toContainText('合成测试地图');

  const retry = page.getByRole('button', { name: '重试当前操作' });
  await expect(retry).toBeFocused();
  const failedCanvasMetrics = await captureIsolatedCanvasMetrics(page);
  expect(failedCanvasMetrics.nonBackgroundPixels, JSON.stringify(failedCanvasMetrics)).toBeGreaterThan(500);
  expect(failedCanvasMetrics.nonBackgroundPixels).toBeGreaterThan(rootCanvasMetrics.nonBackgroundPixels * 0.9);
  expect(failedCanvasMetrics.temperatureFamilyPixels)
    .toBeGreaterThan(rootCanvasMetrics.temperatureFamilyPixels * 0.9);
  await retry.press('Enter');

  await expectCommittedPath(page, GUANGDONG_PATH);
  await expect.poll(() => childRequestCount).toBe(2);
  const recoveredState = await getState(page);
  expect(recoveredState.currentScope.adcode).toBe('440000');
  expect(recoveredState.cameraHistory).toHaveLength(rootState.cameraHistory.length + 1);
});

test('DOM 地区列表支持键盘选择和键盘下钻', async ({ page }) => {
  await openFixtureApp(page);

  const selectGuangdong = page.locator('[data-region-select="440000"]');
  await selectGuangdong.focus();
  await selectGuangdong.press('Space');
  await expect(selectGuangdong).toBeFocused();
  await expect(selectGuangdong).toHaveAttribute('aria-pressed', 'true');

  await expect(regionRow(page, '440000').locator('[data-region-drill="440000"]')).toHaveCount(0);
  const drillGuangdong = page.locator('.region-detail [data-region-drill="440000"]');
  await drillGuangdong.focus();
  await drillGuangdong.press('Enter');
  await expectCommittedPath(page, GUANGDONG_PATH);
  await expect(page.locator('[data-breadcrumb-path="100000,440000"]')).toBeFocused();
  await expect(regionRow(page, '440100')).toContainText('广州市');
});

test('搜索、面包屑和列表焦点正确且 aria-live 节点稳定', async ({ page }) => {
  await openFixtureApp(page);

  const liveRegion = page.locator('[aria-live="polite"]');
  await expect(liveRegion).toHaveCount(1);
  const liveRegionHandle = await liveRegion.elementHandle();

  await page.getByRole('button', { name: '搜索地区' }).click();
  const searchbox = page.getByRole('searchbox', { name: '搜索省、市或区县' });
  await expect(searchbox).toBeFocused();
  await searchbox.fill('天河区');
  await expect(liveRegion).toHaveText('找到 1 个地区。');
  await searchbox.press('Escape');
  await expect(searchbox).toHaveCount(0);
  await expect(page.getByRole('region', { name: '地区搜索' })).toHaveCount(0);
  await expect(page.getByRole('button', { name: '搜索地区' })).toBeFocused();
  await expect(liveRegion).toHaveText('地区搜索已关闭。');

  await page.getByRole('button', { name: '搜索地区' }).click();
  await page.getByRole('searchbox', { name: '搜索省、市或区县' }).fill('天河区');
  await page.locator('[data-search-result="440106"]').click();
  await expectCommittedPath(page, GUANGZHOU_PATH);
  await expect(page.locator('[data-region-select="440106"]')).toBeFocused();
  await expect(liveRegion).toHaveText('已定位天河区。');

  const rootBreadcrumb = page.locator('[data-breadcrumb-path="100000"]');
  await rootBreadcrumb.click();
  await expectCommittedPath(page, ROOT_PATH);
  await expect(rootBreadcrumb).toBeFocused();
  await expect(liveRegion).toHaveText('全国地图加载完成。');

  const guangdongSelect = page.locator('[data-region-select="440000"]');
  await guangdongSelect.focus();
  await guangdongSelect.press('Enter');
  await expect(guangdongSelect).toBeFocused();
  await expect(liveRegion).toHaveText('已选择广东省。');
  expect(await page.evaluate(
    (node) => node?.isConnected && node === document.querySelector('[aria-live="polite"]'),
    liveRegionHandle
  )).toBe(true);
  await expect(liveRegion).toHaveCount(1);
});

test('搜索结果支持 Escape，切换按钮关闭后恢复焦点且不返回全国根节点', async ({ page }) => {
  await openFixtureApp(page);

  const searchToggle = page.getByRole('button', { name: '搜索地区' });
  await searchToggle.click();
  await page.getByRole('searchbox', { name: '搜索省、市或区县' }).fill('天河区');
  const result = page.locator('[data-search-result="440106"]');
  await result.focus();
  await result.press('Escape');
  await expect(page.getByRole('region', { name: '地区搜索' })).toHaveCount(0);
  await expect(searchToggle).toBeFocused();

  await searchToggle.click();
  await searchToggle.click();
  await expect(page.getByRole('region', { name: '地区搜索' })).toHaveCount(0);
  await expect(searchToggle).toBeFocused();

  await searchToggle.click();
  await page.getByRole('searchbox', { name: '搜索省、市或区县' }).fill('全国');
  await expect(page.locator('[data-search-result="100000"]')).toHaveCount(0);
  await expect(page.locator('.search-empty')).toHaveText('未找到匹配地区');
});

test('中文输入法组合输入期间保持原输入框并在组合结束后搜索', async ({ page }) => {
  await openFixtureApp(page);
  await page.getByRole('button', { name: '搜索地区' }).click();

  const searchbox = page.getByRole('searchbox', { name: '搜索省、市或区县' });
  const originalInput = await searchbox.elementHandle();
  await originalInput.evaluate((input) => {
    input.dispatchEvent(new CompositionEvent('compositionstart', { bubbles: true }));
    input.value = 'tianhe';
    input.dispatchEvent(new InputEvent('input', {
      bubbles: true,
      data: 'tianhe',
      inputType: 'insertCompositionText',
      isComposing: true
    }));
  });

  expect(await originalInput.evaluate((input) => input.isConnected)).toBe(true);
  await expect(searchbox).toBeFocused();

  await originalInput.evaluate((input) => {
    input.value = '天河区';
    input.dispatchEvent(new CompositionEvent('compositionend', { bubbles: true, data: '天河区' }));
  });
  await expect(page.locator('[data-search-result="440106"]')).toBeVisible();
});

test('搜索导航失败后将焦点移到重试按钮', async ({ page }) => {
  await openFixtureApp(page, (route) => {
    if (route.request().url().endsWith('/440100.json')) {
      return route.fulfill({ status: 500, body: 'failed' });
    }
    return route.fulfill({ status: 404 });
  });

  await page.getByRole('button', { name: '搜索地区' }).click();
  await page.getByRole('searchbox', { name: '搜索省、市或区县' }).fill('天河区');
  await page.locator('[data-search-result="440106"]').click();

  await expect(page.getByRole('alert')).toContainText('广州市地图加载失败');
  await expect(page.getByRole('button', { name: '重试当前操作' })).toBeFocused();
});

test('巡游自动切换后保持巡游按钮焦点并可用空格暂停', async ({ page }) => {
  test.slow();
  await openFixtureApp(page);

  const cruiseButton = page.locator('[data-action="cruise"]');
  await cruiseButton.click();
  await expect(cruiseButton).toBeFocused();
  await expect.poll(async () => (await getState(page)).selectedAdcode).toBe('460000');
  await expect.poll(async () => (await getState(page)).selectedAdcode, { timeout: 4500 }).toBe('110000');
  await expect(cruiseButton).toBeFocused();

  await cruiseButton.press('Space');
  await expect.poll(async () => (await getState(page)).cruiseEnabled).toBe(false);
});

test('隔离 canvas 截图包含地图像素和预期温度色族', async ({ page }) => {
  await openFixtureApp(page);

  const metrics = await captureIsolatedCanvasMetrics(page);
  const minimumMapPixels = Math.max(500, Math.floor(metrics.totalPixels * 0.001));
  const minimumTemperaturePixels = Math.max(100, Math.floor(metrics.totalPixels * 0.0002));

  expect(metrics.uniqueRgbCount, JSON.stringify(metrics)).toBeGreaterThan(16);
  expect(metrics.nonBackgroundPixels, JSON.stringify(metrics)).toBeGreaterThan(minimumMapPixels);
  expect(metrics.temperatureFamilyPixels, JSON.stringify(metrics)).toBeGreaterThan(minimumTemperaturePixels);
});

test('renderer diagnostics expose bounded immutable rendering metrics', async ({ page }) => {
  await openFixtureApp(page);

  const diagnostics = (await getState(page)).renderer;
  expect(diagnostics.baseRegionDepth).toBe(0.18);
  expect(diagnostics.selectedOffset).toBeLessThanOrEqual(0.22);
  expect(Object.values(diagnostics).some((value) => Array.isArray(value))).toBe(false);
});

test('selection precedes each administrative drill down to the Tianhe leaf', async ({ page }) => {
  test.slow();
  await openFixtureApp(page);

  await page.locator('[data-region-select="440000"]').click();
  await expect(page.locator('#detail-title')).toHaveText('广东省');
  await expectCommittedPath(page, ROOT_PATH);

  await page.locator('[data-region-drill="440000"]').click();
  await expectCommittedPath(page, GUANGDONG_PATH);
  await expect(page.locator('[data-region-select="440100"]')).toBeVisible();

  await page.locator('[data-region-select="440100"]').click();
  await expect(page.locator('#detail-title')).toHaveText('广州市');
  await page.locator('[data-region-drill="440100"]').click();
  await expectCommittedPath(page, GUANGZHOU_PATH);

  await page.locator('[data-region-select="440106"]').click();
  await expect(page.locator('#detail-title')).toHaveText('天河区');
  await expect(page.locator('[data-region-drill="440106"]')).toHaveCount(0);
  await expect(page.locator('.region-detail')).toContainText('31.2°C');
});

test('所有可见普通控件的点击区域至少为 44px', async ({ page }) => {
  await openFixtureApp(page);
  await expectVisibleControlsAtLeast44(page, '首屏');

  await page.getByRole('button', { name: '搜索地区' }).click();
  await page.getByRole('searchbox', { name: '搜索省、市或区县' }).fill('天河区');
  await expect(page.locator('[data-search-result="440106"]')).toBeVisible();
  await expectVisibleControlsAtLeast44(page, '搜索结果');

  await page.locator('[data-search-result="440106"]').click();
  await expectCommittedPath(page, GUANGZHOU_PATH);
  await expectVisibleControlsAtLeast44(page, '广州区县层级');

  await page.unroute('**/maps/local-only/*.json');
  await page.route('**/maps/local-only/*.json', (route) => route.fulfill({ status: 500, body: 'failed' }));
  await page.goto('/');
  await expect(page.getByRole('alert')).toContainText('中国温度地图启动失败');
  await expectVisibleControlsAtLeast44(page, '启动错误');
});

test('375、768 和 1440 视口均无横向溢出', async ({ page }) => {
  await page.route('**/maps/local-only/*.json', (route) => route.fulfill({ status: 404 }));

  for (const viewport of [
    { width: 375, height: 812 },
    { width: 393, height: 852 },
    { width: 768, height: 1024 },
    { width: 1440, height: 920 }
  ]) {
    await page.setViewportSize(viewport);
    await page.goto('/?fixtures=1');
    await expect(page.locator('#app')).toHaveAttribute('data-app-ready', 'true');
    const dimensions = await page.evaluate(() => ({
      viewportWidth: window.innerWidth,
      bodyWidth: document.body.scrollWidth,
      documentWidth: document.documentElement.scrollWidth,
      appWidth: document.querySelector('#app').scrollWidth
    }));
    expect(dimensions, `${viewport.width}px viewport`).toEqual({
      viewportWidth: viewport.width,
      bodyWidth: viewport.width,
      documentWidth: viewport.width,
      appWidth: viewport.width
    });

    const layout = await page.evaluate(() => ({
      viewportWidth: window.innerWidth,
      documentWidth: document.documentElement.scrollWidth,
      canvas: document.querySelector('canvas').getBoundingClientRect().toJSON(),
      weatherOverflow: [...document.querySelectorAll('.weather-grid dt, .weather-grid dd')]
        .some((node) => node.scrollWidth > node.clientWidth)
    }));
    expect(layout.documentWidth).toBe(layout.viewportWidth);
    expect(layout.canvas.width).toBe(layout.viewportWidth);
    expect(layout.weatherOverflow).toBe(false);
    await expectVisibleControlsAtLeast44(page, `${viewport.width}px 分层地图天气详情`);

    const metrics = await captureIsolatedCanvasMetrics(page);
    expect(metrics.nonBackgroundPixels, JSON.stringify(metrics)).toBeGreaterThan(500);
  }
});

test('移动端详情折叠状态在巡游重渲染后保持', async ({ page }) => {
  await page.setViewportSize({ width: 393, height: 852 });
  await openFixtureApp(page);

  const details = page.locator('.detail-panel');
  await details.locator(':scope > summary').click();
  await expect(details).not.toHaveAttribute('open', '');
  await expect.poll(async () => (await getState(page)).detailsOpen).toBe(false);
  const canvasCenterHit = await page.locator('canvas').evaluate((canvas) => {
    const rect = canvas.getBoundingClientRect();
    const hit = document.elementFromPoint(rect.left + rect.width / 2, rect.top + rect.height / 2);
    return { tagName: hit?.tagName, className: hit?.className };
  });
  expect(canvasCenterHit).toEqual({ tagName: 'CANVAS', className: '' });
  await page.getByRole('button', { name: '自动巡游' }).click();
  await expect.poll(async () => (await getState(page)).cruiseEnabled).toBe(true);
  await expect(details).not.toHaveAttribute('open', '');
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
  await expect(page.locator('.data-notes')).toContainText('地图尚未加载');
  await page.getByRole('button', { name: '重试当前操作' }).click();
  await expect.poll(() => requestCount).toBe(2);
  await expect(page.getByRole('alert')).toContainText('中国温度地图启动失败');
  await expect(page.getByRole('button', { name: '重试当前操作' })).toBeFocused();
  await page.evaluate(() => new Promise((resolve) => {
    requestAnimationFrame(() => requestAnimationFrame(resolve));
  }));
  expect(pageErrors).toEqual([]);
});

test('首次地图加载被搜索导航替换后仍进入就绪状态', async ({ page }) => {
  await page.addInitScript(() => {
    const nativeFetch = window.fetch.bind(window);
    window.__rootMapRequest = { requested: false };
    window.fetch = (input, init = {}) => {
      const url = typeof input === 'string' ? input : input.url;
      if (!url.endsWith('/maps/local-only/100000.json')) {
        return nativeFetch(input, init);
      }

      window.__rootMapRequest.requested = true;
      return new Promise(() => {});
    };
  });
  await page.route('**/maps/local-only/*.json', (route) => route.fulfill({ status: 404 }));

  await page.goto('/?fixtures=1');
  await expect.poll(() => page.evaluate(() => window.__rootMapRequest.requested)).toBe(true);
  await expect(page.locator('#app')).not.toHaveAttribute('data-app-ready', 'true');

  await page.getByRole('button', { name: '搜索地区' }).click();
  await page.getByRole('searchbox', { name: '搜索省、市或区县' }).fill('天河区');
  await page.locator('[data-search-result="440106"]').click();

  await expectCommittedPath(page, GUANGZHOU_PATH);
  await expect(page.locator('#app')).toHaveAttribute('data-app-ready', 'true');
  await expect(page.locator('[data-region-select="440106"]')).toBeFocused();
});

test('子地图加载期间禁用巡游且不会保留旧层级巡游队列', async ({ page }) => {
  await page.addInitScript(() => {
    const nativeFetch = window.fetch.bind(window);
    window.__guangdongMapRequest = { requested: false };
    window.fetch = (input, init = {}) => {
      const url = typeof input === 'string' ? input : input.url;
      if (!url.endsWith('/maps/local-only/440000.json')) {
        return nativeFetch(input, init);
      }

      window.__guangdongMapRequest.requested = true;
      const initWithoutSignal = { ...init };
      delete initWithoutSignal.signal;
      return new Promise((resolve, reject) => {
        window.__releaseGuangdongMap = async () => {
          try {
            resolve(await nativeFetch(input, initWithoutSignal));
          } catch (error) {
            reject(error);
          }
        };
      });
    };
  });
  await openFixtureApp(page);

  await page.locator('[data-region-select="440000"]').click();
  await page.locator('.region-detail [data-region-drill="440000"]').click();
  await expect.poll(async () => (await getState(page)).pendingPath).toEqual(GUANGDONG_PATH);
  await expect.poll(() => page.evaluate(() => window.__guangdongMapRequest.requested)).toBe(true);

  const loadingMetrics = await captureIsolatedCanvasMetrics(page);
  expect(loadingMetrics.nonBackgroundPixels, JSON.stringify(loadingMetrics)).toBeGreaterThan(500);
  await expectCommittedPath(page, ROOT_PATH);
  await expect(page.getByRole('status')).toContainText('广东省');

  const cruiseButton = page.getByRole('button', { name: '自动巡游' });
  await expect(cruiseButton).toBeDisabled();
  await expect.poll(async () => (await getState(page)).cruiseEnabled).toBe(false);

  await page.evaluate(() => window.__releaseGuangdongMap());
  await expectCommittedPath(page, GUANGDONG_PATH);
  await expect.poll(async () => (await getState(page)).cruiseEnabled).toBe(false);
});

test('568x320 横屏保持 overlay 分离和连续地图操作区', async ({ page }) => {
  await page.setViewportSize({ width: 568, height: 320 });
  await openFixtureApp(page);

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
