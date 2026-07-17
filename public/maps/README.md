# Local map data

Files in `local-only` must never be committed. Synthetic maps keep tests and builds deterministic.

Future real map files must be recorded in the national data inventory with their source, license,
coordinate reference system, review status, and checksum.

The synthetic shapes in `src/data/fixtures/mapFixtures.js` are test geometry, not compliant maps of China.
