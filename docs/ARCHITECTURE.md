# Architecture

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
crates/life-core/src/      engine, rng, hex, world, climate, grass, animals, command, metrics, events, inspect, params
crates/life-wasm/src/      thin bindings, no model logic
crates/life-core/examples/ survey (many seeds, sensitivity), bench
web/src/sim/               worker, protocol, client, clock, history
web/src/render/            canvas: hex geometry, camera, palette, painter
web/src/storage/           IndexedDB, checksum, export, import
web/src/app/               session (joins engine and storage), preferences
web/src/screens/           World with its tools and inspector, Data, Events, Settings, new world
web/src/ui/                dialog, choice, chart, text
web/e2e/                   Playwright
```

## Engine API (life-wasm)

| Call | Purpose |
|---|---|
| `create(config_json)` | New world |
| `load(state_json)` | Parse and validate a snapshot |
| `save() -> String` | Full snapshot |
| `step(n)` | Advance n days |
| `command(json)` | Apply spawn, paint or climate change between two days, or refuse it |
| `terrain()`, `elevation()`, `grass()`, `animalCells()`, `animalSpecies()`, `animalIds()` | Typed arrays for drawing |
| `inspect(cell)` | The cell and the animals on it |
| `drainMetrics()`, `drainEvents()` | New rows since last call |

Errors return `Result`; a panic ends the worker, which the client restarts from the last save.

## Worker protocol

Requests carry an `id`; replies echo it. The worker owns the clock: it runs ticks for the chosen speed and waits until the page has drawn a frame before it posts the next, so a slow renderer drops frames and never queues them. Terrain and elevation travel only when they change.

The simulation itself is single-threaded. The worker only keeps it off the interface thread, which is cheap now and costly to retrofit.

## Determinism

- `rand_pcg` with separate streams for world generation, weather and animals; generator state is part of the snapshot.
- Pinned crate versions; a generator upgrade bumps `modelVersion`.
- `Vec` with stable order; no `HashMap` iteration.
- `libm` for `sin`, `ln`; `M^0.75` computed once per species as `sqrt(M * sqrt(M))`.
- The rank of elevation, fertility and wetness is rebuilt from the seed on load; only terrain, soil water and grass are stored.
- `serde_json` with `float_roundtrip`; non-finite floats are rejected on load.
- The snapshot stays an opaque string in JavaScript: parsing it there would lose `u64` precision.
- A command is stored with the day it applied, so seed + config + command log replays a run.

## Rendering

Native Canvas 2D. Two levels of detail:

- Far: one texture of the whole map with hillshade and a few large trees and peaks, repainted at most every 200 ms.
- Near, below 4,500 visible cells: each hexagon with its own glyph, visible cells only.

Animals are pre-drawn once per species and zoom, then copied. Profiling showed that outlining thousands of shapes per frame cost most of the time. They glide between days; ids match them across frames.

## Data flow for saving

Worker returns snapshot → main thread computes SHA-256 (`crypto.subtle`) → one IndexedDB transaction writes the new generation and updates the world record. See [DATA_SCHEMA](DATA_SCHEMA.md).

## State in React

Component state, plus two plain stores read with `useSyncExternalStore`: the engine client and the session. No state library.

## Errors

| Failure | Behaviour |
|---|---|
| WASM fails to load | Message with reload button |
| Worker crash | Restart from last save, report it |
| Storage quota | Keep old save, show "Not saved", offer export and cleanup |
| IndexedDB unavailable | Run in memory, say saving is off, allow export |
