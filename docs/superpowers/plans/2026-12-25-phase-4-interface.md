# Phase 4: Interface Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** A person can watch, inspect and disturb the island on a phone or desktop, and read what happened in charts and an event log.

**Architecture:** The engine produces metric rows and events; the worker drains them with each frame; `SimClient` keeps them; four screens read the client.

**Spec:** [UX_SPEC](../../UX_SPEC.md), [DESIGN](../../../DESIGN.md), [TEST_PLAN](../../TEST_PLAN.md) T11, J1 to J3.

## Global Constraints

- antislop mode: during. No em dashes. Targets 44 px. WCAG AA. Colour never the only cue.
- Owner change on 2026-12-25: map sides three times larger (96, 192, 288) and eight biomes. Animals are drawn with a shape per species.
- The worker posts a frame only after the previous one was drawn.

## Review Focus

- A name or seed with HTML or emoji: shown as text.
- Tapping sea with the Add tool: a message says why nothing happened.
- All animals dead: charts, inspector and counts still work.
- Screen rotated or resized while running: map stays sharp and centred.
- Tab hidden for an hour while running: no burst of thousands of days on return.

### Task 1: Metrics and events

**Files:** `crates/life-core/src/{metrics.rs,events.rs}`, `crates/life-core/tests/observe.rs`

- `Engine::drain_metrics() -> Vec<MetricRow>`, `Engine::drain_events() -> Vec<EventRow>`; a new world starts with a row for day 0; detector state is in the snapshot.
- [ ] T11: extinction, drought, season and surge fire once; a user addition is an intervention, never a surge; resume does not repeat an event.

### Task 2: Frames, commands, inspection through the worker

- `Frame { day, running, land: Land | null, grass, animalCells, animalSpecies, animalIds, climate }`; `Land { version, size, terrain, elevation }` sent only when terrain changed.
- Requests `command`, `inspect { cell }`, `drawn`.

### Task 3: Map

- `render/hex.ts` geometry (round trip for all cells), `render/camera.ts` pan and zoom clamps, `render/painter.ts` drawing, `render/MapView.tsx` input.

### Task 4: Screens

- World, Data, Events, Settings; charts in SVG with table view; Playwright J1 to J3 at both sizes.
