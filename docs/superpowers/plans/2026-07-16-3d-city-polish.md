# 3D City Polish Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Polish the existing 3D city showcase with stronger visual depth, heat legend, cruise status, and tighter mobile layout.

**Architecture:** Keep the existing split between Three.js scene code, DOM dashboard rendering, and CSS. Add tests first for user-visible polish, then implement minimal scene and dashboard changes to satisfy them.

**Tech Stack:** Vite, Three.js, native JavaScript, CSS, Vitest, Playwright.

## Global Constraints

- Keep local mock data only.
- Do not add backend, login, upload, real maps, deployment, or imported 3D models.
- Keep full-screen 3D as the first-screen experience.
- Preserve keyboard-accessible controls and 44px touch targets.
- Respect reduced motion.
- Verify with `npm run test`.

---

### Task 1: Browser Tests For Polish

**Files:**
- Modify: `tests/e2e/city-heatmap.spec.js`

**Steps:**

- [ ] Add a test for the heat legend labels.
- [ ] Add a test for cruise next-district status.
- [ ] Add a test for scene diagnostics after selecting a district.
- [ ] Add a mobile layout test for tighter detail panel height.
- [ ] Run `npm run test:e2e` and confirm the new tests fail for missing polish features.

### Task 2: Implement Scene And Dashboard Polish

**Files:**
- Modify: `src/scene/cityModel.js`
- Modify: `src/scene/CityScene.js`
- Modify: `src/main.js`
- Modify: `src/ui/dashboard.js`
- Modify: `src/styles.css`

**Steps:**

- [ ] Add a selected-district halo in the 3D scene.
- [ ] Add scene fog and debug diagnostics.
- [ ] Pass the next cruise district name from `main.js` to the dashboard.
- [ ] Render the heat legend and cruise status.
- [ ] Tighten mobile detail panel styling.
- [ ] Run `npm run test` and confirm all tests pass.

### Task 3: Commit And Review

**Files:**
- Modify: source and test files above.

**Steps:**

- [ ] Commit the docs.
- [ ] Commit implementation and tests.
- [ ] Run final `npm run test`.
- [ ] Request review if the feature scope remains substantial.

## Self-Review

- The plan covers every accepted optimization item.
- The scope stays within visual polish and does not introduce unrelated platform features.
- The test plan checks visible behavior instead of implementation-only details where possible.
