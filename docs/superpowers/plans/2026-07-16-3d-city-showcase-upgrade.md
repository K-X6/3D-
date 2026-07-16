# 3D City Showcase Upgrade Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Upgrade the existing 3D city heatmap into a more polished smart-city showcase with auto cruise, clickable labels, and a stronger dashboard layout.

**Architecture:** Keep the current Vite + Three.js + DOM dashboard split. Add cruise state in `src/main.js`, camera focus support in `src/scene/CityScene.js`, presentation controls in `src/ui/dashboard.js`, and responsive visual polish in `src/styles.css`.

**Tech Stack:** Vite, Three.js, native JavaScript, CSS, Vitest, Playwright.

## Global Constraints

- Keep using local mock data only.
- Do not add a backend, login, upload, deployment, GIS tiles, or imported 3D models.
- Keep the 3D scene as the primary first-screen experience.
- Preserve keyboard-accessible controls and visible focus styles.
- Keep mobile controls at least 44px high.
- Verify with `npm run test`.

---

### Task 1: Add Showcase State And Camera Cruise

**Files:**
- Modify: `src/main.js`
- Modify: `src/scene/CityScene.js`

**Steps:**

- [ ] Add `autoCruise` state in `src/main.js`.
- [ ] Add a timer that selects the next district while cruise is enabled.
- [ ] Add `focusDistrict(districtId)` to `CityScene`.
- [ ] Add smooth camera interpolation in the animation loop.
- [ ] Pause cruise when OrbitControls emits a user interaction.
- [ ] Expose debug helpers for Playwright.
- [ ] Run `npm run test:unit` and `npm run build`.
- [ ] Commit with `feat: add city showcase cruise`.

### Task 2: Add Labels And Big-Screen Dashboard Controls

**Files:**
- Modify: `src/ui/dashboard.js`
- Modify: `src/main.js`
- Modify: `src/styles.css`

**Steps:**

- [ ] Render a left-side city overview panel.
- [ ] Render a cruise toggle button.
- [ ] Render clickable district labels over the 3D scene.
- [ ] Update label positions from `CityScene.getDistrictScreenPoint`.
- [ ] Keep dashboard controls keyboard accessible.
- [ ] Run `npm run test:unit` and `npm run build`.
- [ ] Commit with `feat: add showcase dashboard controls`.

### Task 3: Verify Browser Behavior

**Files:**
- Modify: `tests/e2e/city-heatmap.spec.js`
- Modify: `README.md`

**Steps:**

- [ ] Add Playwright coverage for cruise toggle.
- [ ] Add Playwright coverage for district labels.
- [ ] Add layout checks for desktop and mobile.
- [ ] Update README with the upgraded controls.
- [ ] Run `npm run test`.
- [ ] Commit with `test: verify city showcase upgrade`.

## Self-Review

- The plan covers automatic cruise, labels, dashboard layout, responsive behavior, reduced-motion behavior, tests, and docs.
- No backend, deployment, real map, or unrelated feature is included.
- The implementation stays inside the existing app structure.
