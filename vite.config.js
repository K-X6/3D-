import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { defineConfig } from 'vite';

const LOCAL_MAP_REQUEST = /^\/maps\/local-only\/(\d{6})\.json(?:\?.*)?$/;

export default defineConfig(({ command }) => ({
  plugins: [serveLocalMapsInDevelopment()],
  resolve: {
    alias: {
      '@map-runtime': path.resolve(
        command === 'build'
          ? 'src/data/mapRuntime.production.js'
          : 'src/data/mapRuntime.development.js'
      )
    }
  }
}));

function serveLocalMapsInDevelopment() {
  const localMapDirectory = path.resolve('.local', 'maps', 'local-only');

  return {
    name: 'serve-local-maps-in-development',
    apply: 'serve',
    configureServer(server) {
      server.middlewares.use(async (request, response, next) => {
        const match = request.url?.match(LOCAL_MAP_REQUEST);
        if (!match) return next();

        try {
          const contents = await readFile(path.join(localMapDirectory, `${match[1]}.json`));
          response.statusCode = 200;
          response.setHeader('Content-Type', 'application/json; charset=utf-8');
          response.end(contents);
        } catch (error) {
          if (error?.code !== 'ENOENT') return next(error);
          response.statusCode = 404;
          response.end('Local development map not found');
        }
      });
    }
  };
}
