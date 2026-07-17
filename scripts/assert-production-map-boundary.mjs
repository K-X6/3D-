import path from 'node:path';
import { assertProductionMapBoundary } from './production-map-boundary.mjs';
import { publishedMapManifest } from '../src/data/publishedMapManifest.js';

const outputDirectory = path.resolve(process.argv[2] ?? 'dist');

try {
  await assertProductionMapBoundary(outputDirectory, { manifest: publishedMapManifest });
  console.log(`Production map boundary verified: ${outputDirectory}`);
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
