import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { localPrototypeMapManifest } from '../src/data/localPrototypeMapManifest.js';
import { publishedMapManifest } from '../src/data/publishedMapManifest.js';
import { getPublishedMapRelativePath } from '../src/map/mapManifest.js';
import { auditMapPackage } from '../src/map/mapPackageAudit.js';

export async function auditMapDirectory({ manifest, mapDirectory, requireComplete = false }) {
  const checksums = new Map();
  const report = await auditMapPackage({
    manifest,
    loadGeoJson: async (scope) => {
      const filePath = resolveMapFilePath(mapDirectory, scope, requireComplete);
      try {
        const contents = await readFile(filePath);
        checksums.set(scope.scopeAdcode, `sha256:${createHash('sha256').update(contents).digest('hex')}`);
        return JSON.parse(contents.toString('utf8'));
      } catch (error) {
        if (error?.code === 'ENOENT') return null;
        return { type: 'invalid-json', features: null };
      }
    },
    calculateChecksum: (scope) => checksums.get(scope.scopeAdcode) ?? null
  });

  if (!requireComplete || report.checkedScopes > 0) return report;

  return Object.freeze({
    ok: false,
    issues: Object.freeze([
      ...report.issues,
      { scopeAdcode: 'published', code: 'missing-published-scopes' }
    ]),
    checkedScopes: report.checkedScopes
  });
}

export async function runMapPackageAudit({ strict = false, rootDirectory = process.cwd() } = {}) {
  const manifest = strict ? publishedMapManifest : localPrototypeMapManifest;
  const mapDirectory = path.join(
    rootDirectory,
    ...(strict ? ['public', 'maps', 'published'] : ['.local', 'maps', 'local-only'])
  );
  const report = await auditMapDirectory({
    manifest,
    mapDirectory,
    requireComplete: strict
  });

  return { mapDirectory, report, target: strict ? 'published' : 'prototype' };
}

export function resolveMapFilePath(mapDirectory, scope, requireComplete = false) {
  const relativePath = requireComplete
    ? getPublishedMapRelativePath(scope).replace(/^published\//, '')
    : path.basename(scope.path);
  const filePath = path.resolve(mapDirectory, relativePath);
  const relativeToDirectory = path.relative(path.resolve(mapDirectory), filePath);
  if (
    relativeToDirectory === '..'
    || relativeToDirectory.startsWith(`..${path.sep}`)
    || path.isAbsolute(relativeToDirectory)
  ) {
    throw new Error(`Map scope ${scope.scopeAdcode} resolves outside the audit directory`);
  }
  return filePath;
}

async function main() {
  const strict = process.argv.includes('--require-complete');
  const { mapDirectory, report, target } = await runMapPackageAudit({ strict });

  console.log(`Auditing ${target} map package in ${mapDirectory}`);
  console.log(`Checked ${report.checkedScopes} map scopes.`);
  for (const issue of report.issues) {
    console.log(`${issue.scopeAdcode}: ${issue.code}${issue.message ? ` - ${issue.message}` : ''}`);
  }
  console.log(report.ok ? 'Map package audit passed.' : `Map package audit found ${report.issues.length} issue(s).`);

  if (strict && !report.ok) process.exitCode = 1;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  await main();
}
