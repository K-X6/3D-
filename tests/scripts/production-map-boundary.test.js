import { afterEach, describe, expect, it } from 'vitest';
import { createHash } from 'node:crypto';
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

  it('rejects a published manifest entry whose GeoJSON file is missing', async () => {
    const outputDirectory = await createOutputDirectory();
    const manifest = createMapManifest([publishedScopeEntry({ checksum: checksumFor('{}') })]);

    await expect(assertProductionMapBoundary(outputDirectory, { manifest })).rejects.toThrow('missing map file');
  });

  it('rejects a published manifest entry with a path traversal segment', async () => {
    const outputDirectory = await createOutputDirectory();
    const manifest = createMapManifest([publishedScopeEntry({
      path: '/maps/published/../../assets/100000.json',
      checksum: checksumFor('{}')
    })]);

    await expect(assertProductionMapBoundary(outputDirectory, { manifest })).rejects.toThrow(
      'non-normalized published map path'
    );
  });

  it('rejects a published manifest entry with an encoded path traversal segment', async () => {
    const outputDirectory = await createOutputDirectory();
    const manifest = createMapManifest([publishedScopeEntry({
      path: '/maps/published/%2e%2e/assets/100000.json',
      checksum: checksumFor('{}')
    })]);

    await expect(assertProductionMapBoundary(outputDirectory, { manifest })).rejects.toThrow(
      'non-normalized published map path'
    );
  });

  it('rejects a published GeoJSON file with a mismatched checksum', async () => {
    const outputDirectory = await createOutputDirectory();
    await writePublishedMap(outputDirectory, validMap(['440000']));
    const manifest = createMapManifest([publishedScopeEntry({ checksum: checksumFor('different contents') })]);

    await expect(assertProductionMapBoundary(outputDirectory, { manifest })).rejects.toThrow('checksum does not match');
  });

  it('rejects a published GeoJSON file with invalid coverage', async () => {
    const outputDirectory = await createOutputDirectory();
    const contents = await writePublishedMap(outputDirectory, validMap(['110000']));
    const manifest = createMapManifest([publishedScopeEntry({ checksum: checksumFor(contents) })]);

    await expect(assertProductionMapBoundary(outputDirectory, { manifest })).rejects.toThrow('missing child 440000');
  });

  it('rejects a published GeoJSON file with invalid geometry', async () => {
    const outputDirectory = await createOutputDirectory();
    const contents = await writePublishedMap(outputDirectory, {
      type: 'FeatureCollection',
      features: [{
        type: 'Feature',
        properties: { adcode: '440000' },
        geometry: { type: 'Polygon', coordinates: [[[0, 0], [1, 0], [1, 1]]] }
      }]
    });
    const manifest = createMapManifest([publishedScopeEntry({ checksum: checksumFor(contents) })]);

    await expect(assertProductionMapBoundary(outputDirectory, { manifest })).rejects.toThrow(
      'linear rings must contain at least four positions'
    );
  });

  it('accepts a complete published map package with a matching checksum', async () => {
    const outputDirectory = await createOutputDirectory();
    const contents = await writePublishedMap(outputDirectory, validMap(['440000']));
    const manifest = createMapManifest([publishedScopeEntry({ checksum: checksumFor(contents) })]);

    await expect(assertProductionMapBoundary(outputDirectory, { manifest })).resolves.toBeUndefined();
  });

  it('accepts a nested published map package with a matching checksum', async () => {
    const outputDirectory = await createOutputDirectory();
    const contents = await writePublishedMap(outputDirectory, validMap(['440000']), 'guangdong/440000.json');
    const manifest = createMapManifest([publishedScopeEntry({
      path: '/maps/published/guangdong/440000.json',
      checksum: checksumFor(contents)
    })]);

    await expect(assertProductionMapBoundary(outputDirectory, { manifest })).resolves.toBeUndefined();
  });

  it('accepts a published package directory that only starts with dots', async () => {
    const outputDirectory = await createOutputDirectory();
    const contents = await writePublishedMap(outputDirectory, validMap(['440000']), '..archive/100000.json');
    const manifest = createMapManifest([publishedScopeEntry({
      path: '/maps/published/..archive/100000.json',
      checksum: checksumFor(contents)
    })]);

    await expect(assertProductionMapBoundary(outputDirectory, { manifest })).resolves.toBeUndefined();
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

async function writePublishedMap(outputDirectory, geoJson, relativePath = '100000.json') {
  const directory = path.join(outputDirectory, 'maps', 'published', path.dirname(relativePath));
  const contents = JSON.stringify(geoJson);
  await mkdir(directory, { recursive: true });
  await writeFile(path.join(outputDirectory, 'maps', 'published', relativePath), contents);
  return contents;
}

function checksumFor(contents) {
  return `sha256:${createHash('sha256').update(contents).digest('hex')}`;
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
