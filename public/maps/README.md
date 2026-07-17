# Map data publication boundary

Unverified developer files live in `.local/maps/local-only` and are served only by the Vite development
server. They must never be committed or copied into a production artifact.

Future production files belong in `public/maps/published` only after they are recorded in the national
data inventory with their source, license, coordinate reference system, review status, and checksum.
Their reviewed entries must then be added to `src/data/publishedMapManifest.js`.

The synthetic shapes in `src/data/fixtures/mapFixtures.js` are test geometry, not compliant maps of China.
