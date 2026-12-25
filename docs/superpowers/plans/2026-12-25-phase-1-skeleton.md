# Phase 1: Skeleton Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** A seeded world exists in Rust, steps one day at a time, and shows its day counter in a React shell through a worker.

**Architecture:** `life-core` is pure Rust; `life-wasm` only converts types; a Web Worker owns the engine and the clock; React talks to it through `SimClient`.

**Tech Stack:** Versions in [OPEN_SOURCE_REFERENCES](../../OPEN_SOURCE_REFERENCES.md).

**Spec:** [ARCHITECTURE](../../ARCHITECTURE.md), [SCIENTIFIC_MODEL](../../SCIENTIFIC_MODEL.md), [TEST_PLAN](../../TEST_PLAN.md) T01 to T04.

## Global Constraints

- Engine has no DOM, JS or clock. Randomness only from three stored `Pcg32` streams. Transcendentals through `libm`.
- Execution is inline without approval gates (decision D17).
- A command takes effect immediately between ticks and is logged with the current day. This equals "queued, applied at the start of the next tick" and lets the paused map show the result.

## Review Focus

- Empty seed, very long seed, non-ASCII seed: any string gives a valid world.
- Size other than 32, 64, 96: rejected with a message.
- Truncated or edited snapshot: `load` returns an error, never panics.
- Snapshot from another `modelVersion`: rejected with a message naming both versions.
- `step` on a world where every animal is dead: still advances.

### Task 1: Engine skeleton

**Files:** `Cargo.toml`, `crates/life-core/{Cargo.toml,src/lib.rs,src/rng.rs,src/config.rs,src/world.rs,src/engine.rs}`, `crates/life-core/tests/determinism.rs`

**Produces:**
- `Config { seed: String, size: u16, rabbits: u32, deer: u32, wolves: u32, temp_offset: f64, rain_mult: f64 }`, camelCase JSON, `validate() -> Result<(), String>`
- `Rng::new(seed: &str, stream: u64)`, `f64() -> [0,1)`, `below(n: u32) -> u32`
- `Engine::new(Config) -> Result<Engine, String>`, `step(&mut self)`, `day() -> u32`, `save() -> String`, `load(&str) -> Result<Engine, String>`
- `MODEL_VERSION: &str`

- [ ] Tests: `same_seed_same_world`, `other_seed_differs`, `thousand_days_twice_equal`, `resume_equals_uninterrupted`, `rejects_bad_size`, `rejects_truncated_snapshot`, `rejects_other_model_version`, `any_string_is_a_seed`. Run `cargo test -p life-core`, see them fail, implement, see them pass, commit.

### Task 2: WASM binding and T04

**Files:** `crates/life-wasm/*`, `web/src/sim/wasm.test.ts`, `crates/life-core/tests/golden.rs`, `crates/life-core/tests/golden.json`

- Golden file holds a config, a day count and the FNV-1a 64 hash of the snapshot. The native test and a Vitest test that loads the built `.wasm` both compare with it. `LIFE_BLESS=1 cargo test` rewrites it. This replaces `wasm-bindgen-test`: same proof, one dependency fewer.

- [ ] Native golden test, then Vitest golden test, both seen failing first. Commit.

### Task 3: Worker, client, React shell, CI

**Files:** `web/{package.json,tsconfig.json,vite.config.ts,index.html}`, `web/src/{main.tsx,App.tsx}`, `web/src/sim/{protocol.ts,worker.ts,clock.ts,client.ts}`, `web/e2e/smoke.spec.ts`, `.github/workflows/ci.yml`

- `clock.ts` is pure and tested: `daysDue(elapsedMs: number, daysPerSecond: number, carry: number) -> { days: number; carry: number }`, never more than one second of backlog.
- [ ] Vitest for `daysDue`; Playwright smoke test: create world, press Step, day goes 0 to 1. Commit.
