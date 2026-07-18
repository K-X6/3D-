import { createHash } from 'node:crypto';
import { once } from 'node:events';
import { mkdtemp, mkdir, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { afterEach, describe, expect, it } from 'vitest';
import { createMapManifest } from '../../src/map/mapManifest.js';
import { auditMapDirectory, resolveMapFilePath } from '../../scripts/audit-map-package.mjs';

const projectRoot = fileURLToPath(new URL('../../', import.meta.url));
const auditScript = fileURLToPath(new URL('../../scripts/audit-map-package.mjs', import.meta.url));
const temporaryDirectories = [];

afterEach(async () => {
  await Promise.all(temporaryDirectories.splice(0).map((directory) => rm(directory, {
    recursive: true,
    force: true
  })));
});

describe('audit map package CLI', () => {
  it('exits successfully for the incomplete prototype in normal mode', async () => {
    const result = await runAudit();

    expect(result.exitCode).toBe(0);
  });

  it('exits nonzero for the current missing published package in strict mode', async () => {
    const result = await runAudit('--require-complete');

    expect(result.exitCode).not.toBe(0);
  });

  it('accepts a complete published map package from a temporary directory', async () => {
    const mapDirectory = await createTemporaryDirectory();
    const geoJson = validMap(['440000']);
    const contents = JSON.stringify(geoJson);
    await mkdir(mapDirectory, { recursive: true });
    await writeFile(path.join(mapDirectory, '100000.json'), contents);
    const manifest = createMapManifest([publishedScope({
      checksum: `sha256:${createHash('sha256').update(contents).digest('hex')}`
    })]);

    await expect(auditMapDirectory({
      manifest,
      mapDirectory,
      requireComplete: true
    })).resolves.toMatchObject({ ok: true, checkedScopes: 1, issues: [] });
  });

  it('reads nested published map package paths without flattening them', async () => {
    const mapDirectory = await createTemporaryDirectory();
    const geoJson = validMap(['440000']);
    const contents = JSON.stringify(geoJson);
    await mkdir(path.join(mapDirectory, 'guangdong'), { recursive: true });
    await writeFile(path.join(mapDirectory, 'guangdong', '440000.json'), contents);
    await writeFile(path.join(mapDirectory, '440000.json'), JSON.stringify(validMap(['110000'])));
    const manifest = createMapManifest([publishedScope({
      path: '/maps/published/guangdong/440000.json',
      checksum: `sha256:${createHash('sha256').update(contents).digest('hex')}`
    })]);

    await expect(auditMapDirectory({
      manifest,
      mapDirectory,
      requireComplete: true
    })).resolves.toMatchObject({ ok: true, checkedScopes: 1, issues: [] });
  });

  it('allows published package directories that only start with dots', async () => {
    const mapDirectory = await createTemporaryDirectory();
    const geoJson = validMap(['440000']);
    const contents = JSON.stringify(geoJson);
    await mkdir(path.join(mapDirectory, '..archive'), { recursive: true });
    await writeFile(path.join(mapDirectory, '..archive', '100000.json'), contents);
    const manifest = createMapManifest([publishedScope({
      path: '/maps/published/..archive/100000.json',
      checksum: `sha256:${createHash('sha256').update(contents).digest('hex')}`
    })]);

    await expect(auditMapDirectory({
      manifest,
      mapDirectory,
      requireComplete: true
    })).resolves.toMatchObject({ ok: true, checkedScopes: 1, issues: [] });
  });

  it('rejects a complete published map package when the checksum does not match', async () => {
    const mapDirectory = await createTemporaryDirectory();
    const geoJson = validMap(['440000']);
    const contents = JSON.stringify(geoJson);
    await mkdir(mapDirectory, { recursive: true });
    await writeFile(path.join(mapDirectory, '100000.json'), contents);
    const manifest = createMapManifest([publishedScope({
      checksum: `sha256:${createHash('sha256').update('different contents').digest('hex')}`
    })]);

    await expect(auditMapDirectory({
      manifest,
      mapDirectory,
      requireComplete: true
    })).resolves.toMatchObject({
      ok: false,
      issues: [expect.objectContaining({ code: 'checksum-mismatch', scopeAdcode: '100000' })]
    });
  });

  it('rejects non-normalized published paths before resolving files', () => {
    expect(() => resolveMapFilePath(
      'C:\\maps\\published',
      publishedScope({ path: '/maps/published/../../assets/100000.json' }),
      true
    )).toThrow(/non-normalized published map path/i);
  });

  it('rejects encoded traversal before resolving files', () => {
    expect(() => resolveMapFilePath(
      'C:\\maps\\published',
      publishedScope({ path: '/maps/published/%2e%2e/assets/100000.json' }),
      true
    )).toThrow(/non-normalized published map path/i);
  });
});

async function runAudit(...args) {
  const child = spawn(process.execPath, [auditScript, ...args], {
    cwd: projectRoot,
    stdio: 'ignore',
    windowsHide: true
  });

  const [exitCode] = await once(child, 'close');
  return { exitCode };
}

async function createTemporaryDirectory() {
  const directory = await mkdtemp(path.join(os.tmpdir(), 'map-package-audit-'));
  temporaryDirectories.push(directory);
  return directory;
}

function publishedScope(overrides = {}) {
  return {
    scopeAdcode: '100000',
    parentAdcode: null,
    level: 'country',
    path: '/maps/published/100000.json',
    expectedChildAdcodes: ['440000'],
    coverage: 'exact',
    version: '2026-07-18',
    crs: 'EPSG:4326',
    source: 'national-boundary-authority',
    license: 'CC-BY-4.0',
    checksum: 'sha256:placeholder',
    publishable: true,
    mode: 'published',
    ...overrides
  };
}

function validMap(adcodes) {
  return {
    type: 'FeatureCollection',
    features: adcodes.map((adcode, index) => ({
      type: 'Feature',
      properties: { adcode },
      geometry: {
        type: 'Polygon',
        coordinates: [[
          [index, 0],
          [index + 0.5, 0],
          [index + 0.5, 0.5],
          [index, 0.5],
          [index, 0]
        ]]
      }
    }))
  };
}
