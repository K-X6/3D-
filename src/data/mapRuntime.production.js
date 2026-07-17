import { publishedMapManifest } from './publishedMapManifest.js';

export const mapRuntime = Object.freeze({
  fixtures: {},
  manifest: publishedMapManifest,
  allowFixtureFallback: false,
  requirePublishedScopes: true,
  startupFailureMessage: '正式地图数据包尚未发布，应用已停止加载未核验地图。请在数据包发布后重试当前操作。'
});
