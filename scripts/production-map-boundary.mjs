import { readFile, readdir, stat } from 'node:fs/promises';
import path from 'node:path';
import { assertPublishedMapManifest } from '../src/map/mapManifest.js';

const FORBIDDEN_LITERAL = 'local-only';

export async function assertProductionMapBoundary(outputDirectory, { manifest } = {}) {
  const root = path.resolve(outputDirectory);
  const outputStats = await stat(root).catch((error) => {
    if (error?.code === 'ENOENT') return null;
    throw error;
  });
  if (!outputStats?.isDirectory()) {
    throw new Error(`Production output directory does not exist: ${root}`);
  }

  if (manifest) {
    assertPublishedMapManifest(manifest);
  }

  const localOnlyDirectory = path.join(root, 'maps', 'local-only');
  const localOnlyStats = await stat(localOnlyDirectory).catch((error) => {
    if (error?.code === 'ENOENT') return null;
    throw error;
  });
  if (localOnlyStats) {
    throw new Error(`Forbidden local-only map directory in production output: ${localOnlyDirectory}`);
  }

  const referencedBy = [];
  for (const filePath of await listFiles(root)) {
    if (await containsForbiddenLiteral(filePath)) {
      referencedBy.push(path.relative(root, filePath));
    }
  }
  if (referencedBy.length) {
    throw new Error(`Forbidden local-only literal in production output: ${referencedBy.join(', ')}`);
  }
}

async function containsForbiddenLiteral(filePath) {
  const contents = await readFile(filePath);
  return !contents.includes(0) && contents.toString('utf8').includes(FORBIDDEN_LITERAL);
}

async function listFiles(directory) {
  const files = [];
  for (const entry of await readdir(directory, { withFileTypes: true })) {
    const entryPath = path.join(directory, entry.name);
    if (entry.isDirectory()) files.push(...await listFiles(entryPath));
    if (entry.isFile()) files.push(entryPath);
  }
  return files;
}
