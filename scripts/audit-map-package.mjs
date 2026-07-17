import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { localPrototypeMapManifest } from '../src/data/localPrototypeMapManifest.js';
import { auditMapPackage } from '../src/map/mapPackageAudit.js';

const strict = process.argv.includes('--require-complete');
const report = await auditMapPackage({
  manifest: localPrototypeMapManifest,
  loadGeoJson: async (scope) => {
    const filePath = path.join(process.cwd(), 'public', scope.path.replace(/^\//, ''));
    try {
      return JSON.parse(await readFile(filePath, 'utf8'));
    } catch (error) {
      if (error?.code === 'ENOENT') return null;
      return { type: 'invalid-json', features: null };
    }
  }
});

console.log(`已检查 ${report.checkedScopes} 个地图范围。`);
for (const issue of report.issues) {
  console.log(`${issue.scopeAdcode}: ${issue.code}${issue.message ? ` - ${issue.message}` : ''}`);
}
console.log(report.ok ? '地图数据包审计通过。' : `地图数据包存在 ${report.issues.length} 个问题。`);

if (strict && !report.ok) process.exitCode = 1;
