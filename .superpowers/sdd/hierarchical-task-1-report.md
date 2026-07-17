# Hierarchical Task 1 Report

## Status

DONE

## Commit

`e0f44e8 feat: validate hierarchical map manifests`

## Changed Files

- `src/map/mapManifest.js`
- `src/data/fixtures/mapManifestFixture.js`
- `src/data/localPrototypeMapManifest.js`
- `src/map/mapRepository.js`
- `tests/map/mapManifest.test.js`
- `tests/map/mapRepository.test.js`

## Tests

- `npx.cmd vitest run tests/map/mapManifest.test.js` (red): failed as required because `../../src/map/mapManifest.js` did not exist.
- `npx.cmd vitest run tests/map/mapManifest.test.js` (green): passed, 1 file and 6 tests.
- `npx.cmd vitest run tests/map/mapRepository.test.js` (red): failed because provenance metadata and manifest coverage validation were not yet implemented.
- `npx.cmd vitest run tests/map/mapManifest.test.js tests/map/mapRepository.test.js`: passed, 2 files and 21 tests.
- `npx.cmd vitest run`: passed, 8 files and 74 tests.

## Self-Review

- Confirmed `createMapManifest()` normalizes adcodes, freezes returned entries and child-code arrays, and enforces duplicate, coverage, license, and checksum requirements.
- Confirmed the fixture manifest contains exactly the seven specified scopes, with root `subset` coverage and all other scopes `exact`.
- Confirmed `localPrototypeMapManifest` only replaces provenance metadata and leaves path, hierarchy, and coverage unchanged.
- Confirmed repository loading requires a manifest, requests only the scope entry path, permits fixture fallback only for a 404 with explicit opt-in, and validates duplicate, missing, and unexpected children.
- Confirmed provenance includes `version`, `crs`, `license`, and `publishable`.
- Ran `git diff --check` and staged-diff whitespace validation successfully. No files under `public/maps/local-only/` were added or changed.

## Concerns

- `src/main.js` still constructs `createMapRepository({ fixtures: mapFixtures })` without a manifest. It is outside this task's listed file scope and will need a subsequent integration task to pass `localPrototypeMapManifest` (or a verified publishable manifest) before browser map loading can succeed under the new required-manifest contract.

## Review Fix

### Changes

- Validated that manifest entries are objects, child adcodes are arrays, `parentAdcode` is either `null` or an adcode, and `publishable` is boolean.
- Required trimmed non-empty `source`, `version`, `crs`, `license`, and `checksum` for publishable entries, with focused rejection coverage for each field.
- Split duplicate-child and unexpected-child repository tests so exact-coverage rejection is independently exercised.

### Commit

- `fix: harden map manifest validation`

### Tests

- `npx.cmd vitest run tests/map/mapManifest.test.js tests/map/mapRepository.test.js`: passed, 2 files and 28 tests.
