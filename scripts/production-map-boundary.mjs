import { createHash } from 'node:crypto';
import { readFile, readdir, stat } from 'node:fs/promises';
import path from 'node:path';
import { publishedMapManifest } from '../src/data/publishedMapManifest.js';
import { assertPublishedMapManifest, getPublishedMapRelativePath } from '../src/map/mapManifest.js';
import { assertScopeMatchesManifest, MapValidationError } from '../src/map/mapRepository.js';

const FORBIDDEN_LITERAL = 'local-only';

export async function assertProductionMapBoundary(outputDirectory, { manifest = publishedMapManifest } = {}) {
  const root = path.resolve(outputDirectory);
  const outputStats = await stat(root).catch((error) => {
    if (error?.code === 'ENOENT') return null;
    throw error;
  });
  if (!outputStats?.isDirectory()) {
    throw new Error(`Production output directory does not exist: ${root}`);
  }

  assertPublishedMapManifest(manifest);
  await assertPublishedMapFiles(root, manifest);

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

async function assertPublishedMapFiles(root, manifest) {
  for (const scope of manifest.listScopes()) {
    const filePath = resolvePublishedMapPath(root, scope);
    let contents;
    try {
      contents = await readFile(filePath);
    } catch (error) {
      if (error?.code === 'ENOENT') {
        throw new Error(`Production map scope ${scope.scopeAdcode} is missing map file: ${filePath}`);
      }
      throw error;
    }

    let geoJson;
    try {
      geoJson = JSON.parse(contents.toString('utf8'));
    } catch (error) {
      throw new Error(`Production map scope ${scope.scopeAdcode} contains invalid JSON: ${error.message}`);
    }

    try {
      assertScopeMatchesManifest(geoJson, scope);
    } catch (error) {
      const message = error instanceof MapValidationError ? error.message : String(error);
      throw new Error(`Production map scope ${scope.scopeAdcode} failed geometry or coverage validation: ${message}`);
    }

    const actualChecksum = `sha256:${createHash('sha256').update(contents).digest('hex')}`;
    if (scope.checksum !== actualChecksum) {
      throw new Error(`Production map scope ${scope.scopeAdcode} checksum does not match ${filePath}`);
    }
  }
}

function resolvePublishedMapPath(root, scope) {
  const filePath = path.resolve(root, 'maps', getPublishedMapRelativePath(scope));
  const relativePath = path.relative(root, filePath);
  if (relativePath.startsWith('..') || path.isAbsolute(relativePath)) {
    throw new Error(`Production map scope ${scope.scopeAdcode} resolves outside the production output`);
  }
  return filePath;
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
