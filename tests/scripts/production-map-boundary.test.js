import { afterEach, describe, expect, it } from 'vitest';
import { mkdtemp, mkdir, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { assertProductionMapBoundary } from '../../scripts/production-map-boundary.mjs';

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
});

async function createOutputDirectory() {
  const directory = await mkdtemp(path.join(os.tmpdir(), 'map-boundary-'));
  temporaryDirectories.push(directory);
  return directory;
}
