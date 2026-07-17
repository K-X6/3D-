import { readFile, readdir, stat } from 'node:fs/promises';
import path from 'node:path';

const TEXT_ARTIFACT_EXTENSIONS = new Set(['.css', '.html', '.js', '.json', '.map']);
const FORBIDDEN_REFERENCE = '/maps/local-only/';

export async function assertProductionMapBoundary(outputDirectory) {
  const root = path.resolve(outputDirectory);
  const outputStats = await stat(root).catch((error) => {
    if (error?.code === 'ENOENT') return null;
    throw error;
  });
  if (!outputStats?.isDirectory()) {
    throw new Error(`Production output directory does not exist: ${root}`);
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
    if (!TEXT_ARTIFACT_EXTENSIONS.has(path.extname(filePath))) continue;
    if ((await readFile(filePath, 'utf8')).includes(FORBIDDEN_REFERENCE)) {
      referencedBy.push(path.relative(root, filePath));
    }
  }
  if (referencedBy.length) {
    throw new Error(`Forbidden local-only map reference in production output: ${referencedBy.join(', ')}`);
  }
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
