# Product requirements

## Purpose

Let a curious person or student build a small ecosystem, disturb it and see the consequences, with a model whose assumptions are written down.

## Users

| User | Need |
|---|---|
| Explorer (phone) | Start quickly, poke the world, see reactions |
| Student or teacher | Repeat an experiment from a seed, export data |
| Developer (owner) | Extend the model without rewriting the UI |

## Scope

### In (v1)

Procedural 2D hex island; eight biomes (grassland, forest, marsh, beach, hills, mountain, lake, sea); soil fertility, moisture, temperature; grass, rabbits, deer, wolves; seasons; user interventions; four screens; multiple saved worlds; JSON export and import; offline PWA.

### Out (v1)

Individual trees, birds, decomposers, disease, evolution or genetics, sexes, flowing rivers, multiplayer, accounts, cloud sync, backend, runtime AI, 3D.

## User journeys

| ID | Journey |
|---|---|
| J1 | Open app → create world (name, seed, size) → press play → watch populations |
| J2 | Pause → pick a tool → add 10 wolves at a cell → play → see rabbit and deer curves change |
| J3 | Lower rainfall → run a season → see grass and herbivores decline in Data and Events |
| J4 | Close the app → reopen → world resumes from the last autosave |
| J5 | Export a world → import on another device → same state and same future |
| J6 | Two worlds with the same seed, one with an intervention → compare exported metrics |

## Functional requirements

| ID | Requirement |
|---|---|
| FR-01 | Create a world from name, seed and size (96, 192 or 288 cells square) |
| FR-02 | Play, pause, single step, speed (1, 5, 20, max days per second), reset to day 0 |
| FR-03 | Pan and zoom by touch, mouse and keyboard |
| FR-04 | Inspect a cell (terrain, fertility, moisture, temperature, grass) and an organism (species, age, energy) |
| FR-05 | Add organisms; paint any biome; set temperature offset and rainfall multiplier |
| FR-06 | Charts of population, births, deaths by cause, grass biomass, diversity |
| FR-07 | Event log: season change, extinction, population surge or crash, drought, user intervention |
| FR-08 | Manual save and autosave with visible status |
| FR-09 | List, open, rename, delete worlds; delete asks for confirmation |
| FR-10 | Export and import JSON with validation |
| FR-11 | Recover from a corrupt latest save using the previous one |
| FR-12 | Configure initial populations and climate before creating a world |

## Non-functional requirements

Numbers are targets. Measurements are in [TEST_PLAN](TEST_PLAN.md); no real phone was measured.

| ID | Requirement |
|---|---|
| NFR-01 | Deterministic for equal model version, config, seed and command log |
| NFR-02 | 192×192 world with 4,000 animals: tick under 10 ms on a mid-range Android phone |
| NFR-03 | Map stays at 30 frames per second or more while the simulation runs |
| NFR-04 | Usable from 360 px width; current Chrome, Firefox, Safari |
| NFR-05 | Works offline after first load |
| NFR-06 | WCAG 2.1 AA for controls and text |
| NFR-07 | No network requests except loading the app |
| NFR-08 | Engine testable natively without a browser |

## Acceptance criteria

| ID | Criterion |
|---|---|
| AC-01 | Two runs of 1,000 days with equal inputs give byte-equal state |
| AC-02 | Save, reload, run 100 days equals an uninterrupted run |
| AC-03 | Grass without grazers approaches carrying capacity |
| AC-04 | Herbivores without grass all die; wolves without prey all die |
| AC-05 | An interrupted or failed save leaves the previous save loadable |
| AC-06 | A malformed import is rejected with a message and changes nothing |
| AC-07 | J1 to J5 pass in Playwright on a mobile and a desktop viewport |
| AC-08 | Deployed URL loads, works offline, and was checked by hand |

### Status, 2026-12-25

AC-01 to AC-07 pass in automated tests. AC-08: the live address passes the same tests, offline included; the check by hand is open.

## Risks

| Risk | Mitigation |
|---|---|
| Populations collapse or explode under default parameters | Headless multi-seed runs and tuning in Phase 3; report survival rates honestly |
| Users read results as science | Limitations in README and in the Settings screen |
| Float differences break determinism | `libm`, no platform math, native and WASM comparison test |
| Phone too slow | Web Worker, benchmark in Phase 3 before optimising |
| Browser evicts storage | Request persistent storage, prompt export |
| Model changes break old saves | `schemaVersion`, `modelVersion`, migrations or a clear refusal |
