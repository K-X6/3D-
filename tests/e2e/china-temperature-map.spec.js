import { expect, test } from '@playwright/test';
import { mapFixtures } from '../../src/data/fixtures/mapFixtures.js';

const ROOT_PATH = ['100000'];
const GUANGDONG_PATH = ['100000', '440000'];
const GUANGZHOU_PATH = ['100000', '440000', '440100'];
const BEIJING_PATH = ['100000', '110000'];

async function openFixtureApp(page, routeMapRequest = (route) => route.fulfill({ status: 404 })) {
  await page.route('**/maps/local-only/*.json', routeMapRequest);
  await page.goto('/');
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
  await page.locator(`[data-region-drill="${adcode}"]`).last().click();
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
  await expect(page.locator('.region-detail')).toContainText('30.0°C');
  await expect.poll(async () => (await getState(page)).selectedAdcode).toBe('440000');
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
  await expect(regionRow(page, '440100')).toContainText('广州市');
  await drillInto(page, '440100', GUANGZHOU_PATH);

  const tianheRow = regionRow(page, '440106');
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
  let releaseGuangdong;
  await page.route('**/maps/local-only/*.json', (route) => route.fulfill({ status: 404 }));
  await page.route('**/maps/local-only/440000.json', (route) => new Promise((resolve) => {
    releaseGuangdong = async () => {
      await route.fulfill({ status: 404 }).catch(() => {});
      resolve();
    };
  }));
  await page.goto('/');
  await expect(page.locator('#app')).toHaveAttribute('data-app-ready', 'true');

  await page.locator('[data-region-drill="440000"]').click();
  await expect.poll(async () => (await getState(page)).pendingPath).toEqual(GUANGDONG_PATH);
  await page.locator('[data-region-drill="110000"]').click();
  await expectCommittedPath(page, BEIJING_PATH);

  await releaseGuangdong();
  await page.waitForTimeout(100);
  await expectCommittedPath(page, BEIJING_PATH);
  await expect.poll(async () => (await getState(page)).currentScope.adcode).toBe('110000');
  await expect(regionRow(page, '110101')).toContainText('东城区');
});

test('本地父地图进入缺失子地图后切换为合成地图来源', async ({ page }) => {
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

  await expect(page.locator('.data-notes')).toContainText('本地地图文件');
  await expect.poll(async () => (await getState(page)).currentScope.provenance.mode).toBe('local-only');
  await drillInto(page, '440000', GUANGDONG_PATH);
  await expect(page.locator('.data-notes')).toContainText('合成测试地图');
  await expect.poll(async () => (await getState(page)).currentScope.provenance.mode).toBe('fixture');
});

test('DOM 地区列表支持键盘选择和键盘下钻', async ({ page }) => {
  await openFixtureApp(page);

  const selectGuangdong = page.locator('[data-region-select="440000"]');
  await selectGuangdong.focus();
  await selectGuangdong.press('Space');
  await expect(selectGuangdong).toBeFocused();
  await expect(selectGuangdong).toHaveAttribute('aria-pressed', 'true');

  const drillGuangdong = regionRow(page, '440000').locator('[data-region-drill="440000"]');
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

test('canvas 截图包含超过 16 种 RGB 颜色', async ({ page }) => {
  await openFixtureApp(page);

  const screenshot = await page.locator('canvas').screenshot();
  const dataUrl = `data:image/png;base64,${screenshot.toString('base64')}`;
  const uniqueRgbCount = await page.evaluate(async (url) => {
    const image = new Image();
    image.src = url;
    await image.decode();
    const sampleCanvas = document.createElement('canvas');
    sampleCanvas.width = image.naturalWidth;
    sampleCanvas.height = image.naturalHeight;
    const context = sampleCanvas.getContext('2d');
    context.drawImage(image, 0, 0);
    const pixels = context.getImageData(0, 0, sampleCanvas.width, sampleCanvas.height).data;
    const colors = new Set();
    for (let index = 0; index < pixels.length; index += 4 * 16) {
      if (pixels[index + 3] === 0) continue;
      colors.add(`${pixels[index]},${pixels[index + 1]},${pixels[index + 2]}`);
      if (colors.size > 16) break;
    }
    return colors.size;
  }, dataUrl);

  expect(uniqueRgbCount).toBeGreaterThan(16);
});

test('所有可见普通控件的点击区域至少为 44px', async ({ page }) => {
  await openFixtureApp(page);
  await page.getByRole('button', { name: '搜索地区' }).click();

  const undersizedControls = await page.locator('button, input, summary').evaluateAll((controls) => controls
    .filter((control) => {
      const style = getComputedStyle(control);
      const rect = control.getBoundingClientRect();
      return style.display !== 'none' && style.visibility !== 'hidden' && rect.width > 0 && rect.height > 0;
    })
    .map((control) => {
      const rect = control.getBoundingClientRect();
      return {
        label: control.getAttribute('aria-label') || control.textContent.trim(),
        width: rect.width,
        height: rect.height
      };
    })
    .filter(({ width, height }) => width < 44 || height < 44));

  expect(undersizedControls).toEqual([]);
});

test('375、768 和 1440 视口均无横向溢出', async ({ page }) => {
  await page.route('**/maps/local-only/*.json', (route) => route.fulfill({ status: 404 }));

  for (const viewport of [
    { width: 375, height: 812 },
    { width: 768, height: 1024 },
    { width: 1440, height: 920 }
  ]) {
    await page.setViewportSize(viewport);
    await page.goto('/');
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
  }
});

test('移动端详情折叠状态在巡游重渲染后保持', async ({ page }) => {
  await page.setViewportSize({ width: 393, height: 852 });
  await openFixtureApp(page);

  const details = page.locator('.detail-panel');
  await details.locator(':scope > summary').click();
  await expect(details).not.toHaveAttribute('open', '');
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
  await page.getByRole('button', { name: '重试当前操作' }).click();
  await expect.poll(() => requestCount).toBe(2);
  await expect(page.getByRole('alert')).toContainText('中国温度地图启动失败');
  await page.waitForTimeout(100);
  expect(pageErrors).toEqual([]);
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
