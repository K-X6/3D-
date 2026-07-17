import { once } from 'node:events';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const projectRoot = fileURLToPath(new URL('../../', import.meta.url));
const auditScript = fileURLToPath(new URL('../../scripts/audit-map-package.mjs', import.meta.url));

describe('audit map package CLI', () => {
  it('exits successfully for the incomplete prototype in normal mode', async () => {
    const result = await runAudit();

    expect(result.exitCode).toBe(0);
  });

  it('exits nonzero for the incomplete prototype in strict mode', async () => {
    const result = await runAudit('--require-complete');

    expect(result.exitCode).not.toBe(0);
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
