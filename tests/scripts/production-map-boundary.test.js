import { afterEach, describe, expect, it } from 'vitest';
import { mkdtemp, mkdir, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { assertProductionMapBoundary } from '../../scripts/production-map-boundary.mjs';
import { createMapManifest } from '../../src/map/mapManifest.js';

const temporaryDirectories = [];

afterEach(async () => {
  await Promise.all(temporaryDirectories.splice(0).map((directory) => rm(directory, {
    recursive: true,
    force: true
  })));
});

describe('production map boundary', () => {
  it('accepts an artifact without local-only maps or references', async () => {
    const outputDirectory = await createOutputDirectory();
    await writeFile(path.join(outputDirectory, 'index.html'), '<main>published maps only</main>');

    await expect(assertProductionMapBoundary(outputDirectory)).resolves.toBeUndefined();
  });

  it('rejects a copied dist/maps/local-only directory', async () => {
    const outputDirectory = await createOutputDirectory();
    await mkdir(path.join(outputDirectory, 'maps', 'local-only'), { recursive: true });

    await expect(assertProductionMapBoundary(outputDirectory)).rejects.toThrow(
      'Forbidden local-only map directory'
    );
  });

  it('rejects the literal local-only in every text artifact', async () => {
    const outputDirectory = await createOutputDirectory();
    await mkdir(path.join(outputDirectory, 'assets'), { recursive: true });
    await writeFile(path.join(outputDirectory, 'assets', 'notice.txt'), 'developer local-only provenance');

    await expect(assertProductionMapBoundary(outputDirectory)).rejects.toThrow(
      'Forbidden local-only literal'
    );
  });

  it.each([
    ['is not publishable', { publishable: false }, /not publishable/i],
    ['does not use published mode', { mode: 'fixture' }, /published mode/i],
    ['does not use a published map path', { path: '/maps/local-only/100000.json' }, /published map path/i],
    ['contains placeholder provenance', { checksum: 'synthetic:100000' }, /placeholder provenance.*checksum/i]
  ])('rejects a production build when a published manifest scope %s', async (_description, overrides, message) => {
    const outputDirectory = await createOutputDirectory();
    const manifest = createMapManifest([publishedScopeEntry(overrides)]);

    await expect(assertProductionMapBoundary(outputDirectory, { manifest })).rejects.toThrow(message);
  });
});

async function createOutputDirectory() {
  const directory = await mkdtemp(path.join(os.tmpdir(), 'map-boundary-'));
  temporaryDirectories.push(directory);
  return directory;
}

function publishedScopeEntry(overrides = {}) {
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
    checksum: 'sha256:reviewed',
    publishable: true,
    mode: 'published',
    ...overrides
  };
}
