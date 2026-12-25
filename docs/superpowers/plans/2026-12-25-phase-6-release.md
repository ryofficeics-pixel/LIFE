# Phase 6: Offline, speed, accessibility and deployment

> Written for inline execution in the same session as phases 1 to 5.

**Goal:** the app opens and runs offline, draws fast enough, can be used by keyboard, and can be published.

**Spec:** [ROADMAP](../../ROADMAP.md) phase 6, T17 to T19 in [TEST_PLAN](../../TEST_PLAN.md), NFR-02 to NFR-07 and AC-08 in [PRD](../../PRD.md).

## Constraints

- An update never reloads a running world by itself.
- No network requests besides loading the app.
- A deployment nobody opened is not reported as working.

## Review focus

- A world with days not yet saved when the update button is pressed: save first, stay on the page if that fails.
- Offline reload right after the first visit, including the `.wasm` file.
- Every control reachable with Tab.

## Tasks

- [x] **1. Offline.** `vite-plugin-pwa` with `registerType: 'prompt'`, precache of html, js, css, wasm and icons. Placeholder hexagon icon. `Update` notice in `App.tsx` calls `leaveWorld` before `updateServiceWorker(true)`. Test: `e2e/offline.spec.ts` (T18).
- [x] **2. Keyboard.** Test: `e2e/keyboard.spec.ts` (T19).
- [x] **3. Journeys.** J1 to J5 at 360 × 800 and 1280 × 800 (T17), panels stay inside the screen.
- [x] **4. Accessibility scan.** axe-core on every screen, panel and dialog; targets at least 44 px.
- [x] **5. Speed.** Measure, profile, then fix only what the profile shows: pre-drawn animals, no repaint of a texture that is not visible.
- [x] **6. Storage safety.** Ask for persistent storage after the first world.
- [x] **7. Deployment.** `web/vercel.json` and `scripts/vercel-build.sh`.
- [x] **8. Audits and documents.**
- [ ] **9. AC-08.** Open the deployed address by hand, online and offline. Deployed and passing the automated tests; the check by hand is left to the owner.
