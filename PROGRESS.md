# Progress

Last updated: 2026-12-25

## State

Phases 0 to 6 are built and merged into the default branch. Live on Vercel: https://life-web-smoky.vercel.app. Commit `191cfdb`, 2026-12-25.

| Phase | Scope | Status |
|---|---|---|
| 0 | Audit, PRD, model, architecture, docs, reference audit | Done |
| 1 | Toolchain, seeded world, one-day tick, CI | Done |
| 2 | Terrain, climate, grass, map | Done; map up to 288 cells per side and eight biomes on the owner's request |
| 3 | Animals, tuning, survey, benchmark | Done |
| 4 | Inspector, interventions, metrics, charts, events | Done |
| 5 | Persistence, import, export, recovery | Done |
| 6 | Speed, accessibility, offline, deployment | Done; AC-08 still needs a check by hand |

## Test results, 2026-12-25

| Check | Result |
|---|---|
| `cargo fmt --check`, `cargo clippy -D warnings` | Clean |
| `cargo test --workspace --release` | 54 passed |
| `npm run typecheck` | Clean |
| `npm test` | 60 passed |
| `npm run e2e` (Chromium, 360 × 800 and 1280 × 800) | 22 passed |
| axe-core, by hand | 0 findings |
| The same 22 end-to-end tests against https://life-web-smoky.vercel.app, offline reload included | 22 passed |
| Update notice across two builds, by hand | Saves, reloads, new version runs |
| `cargo audit`, `npm audit` | 0 findings |

Survey and speed: [SCIENTIFIC_MODEL](docs/SCIENTIFIC_MODEL.md) and [TEST_PLAN](docs/TEST_PLAN.md).

## Open items for the owner

| Item | Effect |
|---|---|
| Open the live address by hand, online and offline | Last step of AC-08 |
| Try it on a real phone | Speed was measured only in a container without a GPU |
| Name the license (MIT suggested; the repository is public) | It has none |
| Choose an icon | The hexagon is a placeholder |

## Not checked

- Firefox, Safari, a real phone, a screen reader.
- Survival beyond five years, and on the 96 and 288 maps.

## Known limits

- Wolves die out in about 15% of default worlds within five years. See [SCIENTIFIC_MODEL](docs/SCIENTIFIC_MODEL.md).
- `wasm-opt` is off because its download fails in the cloud container.

## Standards

Superpowers and Anti-Slop were active. The Ponytail plugin did not load; its rules in CLAUDE.md were followed by hand. The final review was done by the author, not by a second reviewer.
