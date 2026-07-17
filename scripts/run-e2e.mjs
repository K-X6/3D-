import { spawn } from 'node:child_process';
import http from 'node:http';
import net from 'node:net';
import process from 'node:process';
import { isServerReady } from './server-readiness.mjs';

const host = '127.0.0.1';
const port = await getFreePort();
const url = `http://${host}:${port}`;
const production = process.argv.includes('--production');
const playwrightArgs = process.argv.slice(2).filter((argument) => argument !== '--production');

const vite = spawn(
  process.execPath,
  [
    './node_modules/vite/bin/vite.js',
    ...(production ? ['preview'] : []),
    '--host',
    host,
    '--port',
    String(port),
    '--strictPort'
  ],
  { stdio: 'inherit', shell: false, windowsHide: true }
);

let shuttingDown = false;
let viteExit = null;

vite.on('exit', (code, signal) => {
  viteExit = { code, signal };
});

function getFreePort() {
  return new Promise((resolve, reject) => {
    const server = net.createServer();
    server.unref();
    server.on('error', reject);
    server.listen(0, host, () => {
      const address = server.address();
      server.close(() => resolve(address.port));
    });
  });
}

function waitForServer() {
  return new Promise((resolve, reject) => {
    const deadline = Date.now() + 120000;

    function check() {
      if (viteExit) {
        reject(new Error(`Vite exited before ${url} became ready (code ${viteExit.code}, signal ${viteExit.signal})`));
        return;
      }

      const request = http.get(url, (response) => {
        if (isServerReady({ statusCode: response.statusCode })) {
          response.resume();
          resolve();
          return;
        }
        response.resume();
        setTimeout(check, 250);
      });

      request.on('error', (error) => {
        if (Date.now() > deadline) {
          reject(error);
          return;
        }
        setTimeout(check, 250);
      });
    }

    check();
  });
}

function runPlaywright() {
  const args = ['./node_modules/@playwright/test/cli.js', 'test', ...playwrightArgs];
  return new Promise((resolve) => {
    const runner = spawn(process.execPath, args, {
      stdio: 'inherit',
      shell: false,
      windowsHide: true,
      env: {
        ...process.env,
        E2E_PORT: String(port),
        E2E_PRODUCTION: production ? '1' : '0'
      }
    });
    runner.on('exit', (code) => resolve(code ?? 1));
  });
}

function stopServer() {
  if (shuttingDown) {
    return Promise.resolve();
  }
  shuttingDown = true;

  if (process.platform === 'win32') {
    return new Promise((resolve) => {
      const killer = spawn('taskkill', ['/pid', String(vite.pid), '/T', '/F'], { stdio: 'ignore' });
      killer.on('exit', () => resolve());
      killer.on('error', () => resolve());
    });
  }

  vite.kill('SIGTERM');
  return Promise.resolve();
}

try {
  await waitForServer();
  const code = await runPlaywright();
  await stopServer();
  process.exit(code);
} catch (error) {
  console.error(error);
  await stopServer();
  process.exit(1);
}
