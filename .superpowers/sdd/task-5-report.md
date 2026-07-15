# Task 5 Report: Playwright End-to-End Validation

## Status

DONE

## Implemented

- Added `playwright.config.js` with the required Vite web server, desktop, and Pixel 5 projects.
- Added `tests/e2e/city-heatmap.spec.js` with dashboard/time switching, region selection/reset, and WebGL canvas checks.
- Updated `test:unit` to target the Vitest suite explicitly so Playwright specs are not collected by Vitest during `npm run test`.

## Browser Installation

`npx.cmd playwright install chromium` completed successfully after an elevated retry was required to create the Playwright browser cache at `C:\\Users\\11191\\AppData\\Local\\ms-playwright`.

## Validation

- `npm.cmd run test:e2e`: passed, running all 6 desktop and mobile Playwright checks.
- `npm.cmd run test`: passed.
  - Vitest: 5 tests passed.
  - Vite build: passed.
  - Playwright: 6 checks passed across desktop and mobile.
- `git diff --check`: passed with no whitespace errors.

## Self-Review

No actionable issues found. The changes match the task brief and only touch Task 5-owned files. The browser emitted GPU performance messages into a transient `debug.log`; it was removed and did not affect test results.

## Commit

`85e9466 test: add browser verification`

## Review Fix Evidence

- Replaced the canvas dimension-only assertion with sampled pixel inspection of a Playwright canvas screenshot; both canvas dimensions and more than 16 distinct sampled RGBA values are now required.
- Added full-page evidence screenshots at `test-results/screenshots/desktop.png` and `test-results/screenshots/mobile.png` (the directory is gitignored).
- Added Pixel 5 assertions for no horizontal document overflow and a 44px minimum height for every viewport-visible button.
- Added a Playwright reduced-motion context test, including verification that the browser media query is active in the reduced-motion context.
- `npm.cmd run test:e2e` passed all 10 Playwright checks across desktop and mobile, and created both screenshot artifacts.
- `npm.cmd run test` passed: 5 Vitest checks, production build, and all 10 Playwright checks.

## Re-review Fix Evidence

- Added the read-only `window.__citySceneDebug` hook with the scene's reduced-motion state and a flow-opacity snapshot reader.
- Updated the reduced-motion Playwright test to emulate reduced motion before loading the app, verify the app received that state, sample all flow-line opacities, wait 300 ms, and assert that the values remain unchanged.
- The focused reduced-motion test passed for desktop and mobile: 2 checks passed.
- Final verification: `npm.cmd run test:e2e` passed with 9 checks and 1 expected desktop skip; `npm.cmd run test` passed with 5 Vitest checks, a production build, and the same Playwright result.

## Final Re-review Fix Evidence

- Added `CityScene#getDistrictScreenPoint(districtId)`, a read-only projection of a building mesh center into canvas-relative coordinates, and exposed it through the existing `window.__citySceneDebug` test hook.
- Added a Playwright regression test that gets the `innovation` building's projected point, clicks the rendered canvas at that point, and verifies the detail panel changes to `创新园区`.
- Red phase: the focused test failed on both projects because `getDistrictScreenPoint` did not exist.
- Green phase and final verification: `npm.cmd run test:e2e` passed (11 checks, 1 expected desktop-only skip); `npm.cmd run test` passed with 5 Vitest checks, a production build, and the same Playwright result.
