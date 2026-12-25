# Open-source references

Audited 2026-12-24 from shallow clones.

**Method and depth:** README, license, manifests, file tree and targeted source searches; registry metadata (`npm view`, `cargo info`); a compatibility spike for the adopted stack. This was not a line-by-line code review, and upstream test suites were not run. "Last commit" is the only maintenance signal checked.

## Classification

| Repository (commit) | Last commit | License | Class | Value to LIFE | Integration cost |
|---|---|---|---|---|---|
| obra/superpowers (522986d, v7.1.0) | 2026-12-11 | MIT | **MUST USE** | Plan, TDD, debugging, verification workflows | Plugin declaration; runs a SessionStart shell hook |
| DietrichGebert/ponytail (c018488, v5.4.0) | 2026-12-14 | MIT | **MUST USE** | Minimal-code discipline | Plugin declaration; runs Node hooks, keeps a local task ledger by default, webhook off unless configured |
| miqdadbadjuber/anti-slop (1ca0be1) | 2026-12-24 | MIT | **MUST USE** | UI, copy, accessibility and comment gate | Six skill folders copied; large context if all load |
| wasm-bindgen/wasm-bindgen (8b1d0ff, 0.2.131) | 2026-12-24 | MIT or Apache-2.0 | **MUST USE** | Rust to JS bindings | One crate; CLI version must match |
| wasm-bindgen/wasm-pack (2071114, 0.15.2) | 2026-12-16 | MIT or Apache-2.0 | **MUST USE** | Build WASM and TS types | Dev tool; downloads Binaryen |
| vitest-dev/vitest (6dcac14, 5.1.2) | 2026-12-23 | MIT | **MUST USE** | Web unit tests | Dev dependency |
| microsoft/playwright (d1e04e6, 1.66.1) | 2026-12-24 | Apache-2.0 | **MUST USE** | End to end, offline, viewports | Dev dependency, browser download in CI |
| jakearchibald/idb (654c746, 8.0.4) | 2026-10-06 | ISC | **ADOPT SELECTIVELY** | Promise IndexedDB; use `openDB` and transactions | No dependencies |
| vite-pwa/vite-plugin-pwa (e23e1a5, 2.0.0) | 2026-12-12 | MIT | **ADOPT SELECTIVELY** (Phase 6) | Service worker and manifest | Workbox chain; `glob` overridden to 15.0.11 because of 4 moderate audit findings |
| ShamelesAbyss/Symbiote (1491fd1) | 2026-12-11 | MIT | **REFERENCE ONLY** | Versioned snapshots, recovery generations, exact seeded-resume test, `float_roundtrip` | Terminal app, particle model |
| Macrolol/kindling (309de68) | 2026-11-15 | MIT | **REFERENCE ONLY** | Headless deterministic core split, multi-seed runner, save fixtures per version | Civilisation domain, macroquad UI |
| serroba/walrus (b3db277) | 2026-03-09 | MIT in `Cargo.toml`, no LICENSE file | **REFERENCE ONLY** | Struct-of-arrays agents, regression baseline test | Society domain; do not copy code while the license file is missing |
| igorski/zCanvas (6f0ae72, 6.0.5) | 2026-08-13 | MIT | **REJECT** | Sprite layer | Native Canvas covers the need |
| jonobr1/two.js (ed3d1f2, 0.8.26) | 2026-12-08 | MIT | **REJECT** | Retained-mode 2D scene | Scene graph overhead for thousands of small items |

## Integrated now

- Superpowers: `.claude/settings.json`. Active in the audit session and in the session that built phases 1 to 6.
- Ponytail: `.claude/settings.json`. The owner confirmed this source after `miqdadbadjuber/ponytail` returned 404. It did not load in the session that built phases 1 to 6; its rules in CLAUDE.md were followed by hand.
- Anti-slop: `.claude/skills/antislop*` with MIT license copies. `antislop-pixel` left out: it reproduces reference designs, and LIFE uses original art. Upstream Python helpers in `antislop-human` were copied, not executed.
- The packages below.

No code was copied from any reference-only repository. Ideas taken from them are reflected in [ARCHITECTURE](ARCHITECTURE.md), [DATA_SCHEMA](DATA_SCHEMA.md) and [TEST_PLAN](TEST_PLAN.md).

## Pinned versions

| Package | Version | License |
|---|---|---|
| wasm-bindgen | 0.2.131 | MIT or Apache-2.0 |
| serde / serde_json | 1.0.230 / 1.0.157 | MIT or Apache-2.0 |
| rand_pcg / rand_core | 0.10.3 / 0.10.1 | MIT or Apache-2.0 |
| libm | 0.2.16 | MIT |
| react, react-dom | 19.3.1 | MIT |
| typescript | 7.1.2 | Apache-2.0 |
| vite / @vitejs/plugin-react | 8.4.6 / 6.4.0 | MIT |
| vitest / fake-indexeddb | 5.1.2 / 6.2.9 | MIT / Apache-2.0 |
| @playwright/test | 1.66.1 | Apache-2.0 |
| idb | 8.0.4 | ISC |
| vite-plugin-pwa | 2.0.0 | MIT |

## Compatibility spike (throwaway, not committed)

| Check | Result |
|---|---|
| Native test with serialised PCG state | Pass |
| `wasm-pack build --target web` | WASM produced; `wasm-opt` download failed |
| Native and WASM generator output, same seed | Equal (2743600285) |
| `tsc` 7.1.2 | Pass |
| Vitest 5 with fake-indexeddb and idb | 1 passed |
| Vite 8 build with React and PWA plugin | Pass |
| Playwright Chromium, offline reload | Pass |

## Security

- `cargo audit`, 23 crates: no findings, 2026-12-25.
- `npm audit`: 0 findings, 2026-12-25, with the `glob` override in `web/package.json`. Drop the override once `workbox-build` updates by itself.
- No third-party installer (`npx antislop-ai`) was executed.

## Rejected options outside the list

Physics or game engines, ECS crates, state libraries, chart libraries, schema validators: not needed yet. See [DECISIONS](DECISIONS.md).
