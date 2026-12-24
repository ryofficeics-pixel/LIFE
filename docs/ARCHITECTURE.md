# Architecture

Planned design. No code yet.

## Overview

```
React UI (main thread)
  ├─ Canvas renderer  ← typed-array frame
  ├─ storage (idb)    ← state string, metrics, events
  └─ commands / messages
        ⇅ postMessage
Web Worker ── life-wasm (wasm-bindgen) ── life-core (pure Rust)
```

## Layout

```
Cargo.toml                 workspace
crates/life-core/src/      rng, world, climate, grass, animals, metrics, events, snapshot
crates/life-wasm/src/      thin bindings, no model logic
web/src/sim/               worker, protocol, client
web/src/render/            canvas
web/src/storage/           IndexedDB, export, import
web/src/screens/           World, Data, Events, Settings
web/e2e/                   Playwright
```

## Engine API (life-wasm)

| Call | Purpose |
|---|---|
| `create(config_json)` | New world |
| `load(state_json)` | Parse and validate a snapshot |
| `save() -> String` | Full snapshot |
| `step(n)` | Advance n days |
| `command(json)` | Queue spawn, paint or climate change |
| `frame()` | Terrain, grass and animal positions as typed arrays |
| `inspect(cell or id)` | Details |
| `drain_metrics()`, `drain_events()` | New rows since last call |

Errors return `Result`; a panic ends the worker, which the client restarts from the last save.

## Worker protocol

Requests carry an `id`; replies echo it. The worker owns the clock: it runs ticks for the chosen speed and posts at most one frame per animation frame, so a slow renderer drops frames and never queues them.

The simulation itself is single-threaded. The worker only keeps it off the interface thread, which is cheap now and costly to retrofit.

## Determinism

- `rand_pcg` with separate streams for world generation, weather and animals; generator state is part of the snapshot.
- Pinned crate versions; a generator upgrade bumps `modelVersion`.
- `Vec` with stable order; no `HashMap` iteration.
- `libm` for `sin`, `ln`; `M^0.75` computed once per species as `sqrt(M * sqrt(M))`.
- `serde_json` with `float_roundtrip`; non-finite floats are rejected on load.
- The snapshot stays an opaque string in JavaScript: parsing it there would lose `u64` precision.
- A command is stored with the day it applied, so seed + config + command log replays a run.

## Rendering

Native Canvas 2D. Terrain on an offscreen canvas, redrawn on change; grass shading per cell; animals as simple shapes above. Pan and zoom are a transform. Culling and caching only after profiling.

## Data flow for saving

Worker returns snapshot → main thread computes SHA-256 (`crypto.subtle`) → one IndexedDB transaction writes the new generation and updates the world record. See [DATA_SCHEMA](DATA_SCHEMA.md).

## State in React

Component state and one context for the simulation client. No state library.

## Errors

| Failure | Behaviour |
|---|---|
| WASM fails to load | Message with reload button |
| Worker crash | Restart from last save, report it |
| Storage quota | Keep old save, show "Not saved", offer export and cleanup |
| IndexedDB unavailable | Run in memory, say saving is off, allow export |
