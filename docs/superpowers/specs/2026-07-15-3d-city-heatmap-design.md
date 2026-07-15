# 3D City Heatmap Design

Date: 2026-07-15

## Goal

Build a browser-based 3D city heatmap dashboard for demonstration and learning. The page should feel like a polished spatial data visualization prototype: a user opens it, sees a full-screen 3D city, rotates and zooms the scene, clicks buildings or districts, and understands which parts of the city are most active.

The first version uses built-in mock data, so the user does not need to prepare CSV, JSON, maps, or APIs.

## Audience

The page is for a beginner user who wants to see a compelling 3D visualization in the browser without needing to understand data engineering. The interface should make the core idea obvious: height, color, and animated flow represent city activity.

## Recommended Approach

Use a lightweight Vite app with Three.js.

Reasons:

- Three.js is well suited to custom 3D city scenes and interactive camera controls.
- Vite keeps the local development setup simple and fast.
- Mock data can be stored in local modules and replaced later with real data.
- The page can run as a browser app without a backend.

## Visual Direction

The design should be immersive and technical, with a dark city-map backdrop and clear data colors.

- Full-viewport 3D canvas as the primary experience.
- Cool blue and cyan base materials for roads, grid lines, and lower activity zones.
- Amber and red highlights for higher heat values.
- Subtle bloom-like glow or emissive materials where useful, without making the data unreadable.
- Compact dashboard typography, using a precise technical feel.
- UI panels should stay restrained and scan-friendly, not decorative.

## Core Experience

### 3D City Scene

The scene contains a generated city grid:

- Roads laid out as a simple rectangular street network.
- Building blocks placed in districts along the roads.
- Building height based on the selected time period's activity value.
- Building color based on heat level:
  - low: blue/cyan
  - medium: teal/yellow
  - high: orange/red
- A ground grid or base plane gives spatial orientation.

The user can:

- Drag to orbit the city.
- Scroll or pinch to zoom.
- Click or tap a building to select it.
- Reset the camera from a visible control.

### Animated Flow Lines

Roads include animated light trails that imply traffic or people moving through the city.

- Lines should be subtle enough that buildings remain readable.
- Flow direction can be precomputed from mock data.
- Animation respects reduced-motion preferences by lowering or disabling continuous motion.

### Information Panel

A right-side panel shows details for the selected building or district:

- District name.
- Current heat score.
- Simulated people flow.
- Simulated energy usage.
- Trend compared with the previous time period.

When nothing is selected, the panel shows city-wide summary metrics and the current hottest district.

### Time Control

A bottom time slider lets the user switch between three to five time periods, for example:

- Morning
- Noon
- Evening
- Night

Changing time updates building heights, colors, summary metrics, and selected-building details.

### Accessibility and Fallback Data

Because 3D spatial visualizations are not fully accessible on their own, the page also includes a concise data summary outside the canvas:

- A screen-reader-friendly city summary.
- A compact top-district list in the side panel.
- Keyboard-accessible controls for time period, reset view, and selecting next/previous district.
- Visible focus states for all controls.

The 3D view is the main visual experience, but the page must not depend only on color or mouse interaction.

## Components

### App Shell

Owns the page layout:

- Full-screen canvas layer.
- Top-left title and key metrics.
- Right-side details panel.
- Bottom time controls.
- Small reset/help controls.

### City Scene

Owns Three.js setup:

- Renderer, camera, lights, scene, resize handling.
- Orbit controls.
- Raycasting for click and tap selection.
- Animation loop.
- Reduced-motion behavior.

### City Model Generator

Converts mock city data into scene objects:

- District definitions.
- Building geometry.
- Road geometry.
- Heat materials.
- Flow line objects.

### Data Store

Provides static mock data:

- District names.
- Building positions and dimensions.
- Time-series heat values.
- Flow and energy metrics.

The data shape should be simple and easy to replace later.

### Dashboard UI

Renders non-3D controls and data:

- Summary metrics.
- Selected district panel.
- Time slider or segmented time selector.
- Accessible district list.

## Data Flow

1. The app loads mock city data.
2. The current time period determines heat values.
3. The city model generator maps data to building height, color, and labels.
4. User selection updates app state.
5. UI panels render details from the same selected district and time period.
6. Time changes update both the Three.js scene and the dashboard UI.

## Error and Empty States

The first version has no network dependency, so failures should be rare.

- If WebGL is unavailable, show a clear fallback message and the city summary list.
- If data is missing or malformed during development, show a simple empty state instead of a blank canvas.
- The animation loop should clean up resources when the app unmounts.

## Responsive Behavior

Desktop:

- Full 3D scene.
- Right-side panel visible.
- Bottom timeline visible.

Mobile:

- Full 3D scene remains interactive with touch controls.
- Details panel becomes a bottom sheet or compact overlay.
- Controls remain at least 44px tall.
- Avoid horizontal scrolling.

## Testing and Verification

Implementation should be verified with:

- Build or type-check command for the chosen stack.
- Local browser run.
- Playwright screenshot checks on desktop and mobile.
- Canvas nonblank check to confirm the 3D scene rendered.
- Interaction check for orbit, zoom, building selection, reset view, and time changes.
- Reduced-motion check to ensure continuous animation can be reduced.

## Acceptance Criteria

- A local browser page runs successfully.
- The first screen is the 3D city visualization, not a marketing landing page.
- The city contains roads, buildings, heat colors, and animated flow lines.
- The user can orbit, zoom, and select buildings or districts.
- The right-side or mobile panel updates when a building is selected.
- The time control changes the visible heat pattern.
- The page includes accessible controls and a text/data fallback summary.
- The layout works at desktop and mobile widths without overlapping text or broken controls.

## Out of Scope for Version 1

- Real map tiles or GIS data.
- Backend APIs.
- User-uploaded files.
- Authentication.
- Saved dashboards.
- Production deployment.
- Photorealistic buildings or imported 3D models.

