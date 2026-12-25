# Progress

Last updated: 2026-12-25

## State

Phases 0 to 6 built. Phase 7 (21 species, disasters, settlements; model 0.2.0) built on 2026-12-25. Live address: https://life-web-nine.vercel.app (hosted copy not yet checked for Phase 7).

| Phase | Scope | Status |
|---|---|---|
| 0 to 5 | Audit, engine, map, animals, tools, persistence | Done |
| 6 | Speed, accessibility, offline, deployment | Done; AC-08 still needs a check by hand |
| 7 | 18 more species, ten disasters, settlements | Done; [plan](docs/superpowers/plans/2026-12-25-phase-7-wildlife-disasters-settlements.md) |

## Test results, 2026-12-25

| Check | Result |
|---|---|
| `cargo fmt --check`, `cargo clippy -D warnings` | Clean |
| `cargo test --workspace --release` | 67 passed |
| `npm run typecheck` | Clean |
| `npm test` | 62 passed |
| `npm run e2e` (Chromium, 360 × 800 and 1280 × 800) | 24 passed |
| axe-core on World, four tool panels, New world, Data, Events, Settings at 360 px | 0 findings, no sideways scroll |
| `npm audit` | 0 findings; `cargo audit` not rerun |
| Survey, 40 seeds, 5 years, default map | All 21 species alive in 40 |
| Bench | 0.6 ms per day at 500 animals, 1.1 at 2,000, 10 at 10,000 |

Anti-slop gate (scoped, UI and copy): R-02 no em dash added; R-03 and R-25 by the 360 px axe run; R-26 and R-35 every new control covered by e2e or the scan; R-27 unchanged states; R-31 reasons: shape marks the kind of animal, counts scroll sideways to keep the map large, six tools in two rows on phones.

Ponytail plugin did not load in this session; its minimal-code rules were followed from CLAUDE.md.

## Known limits

- The 96 map is too small for 21 species: many hunters stay near the newcomer number.
- Lynx, otter, seal and heron last mainly through yearly newcomers.
- No sensitivity table for 0.2.0.
- Worlds saved with 0.1.0 cannot be opened (kept, not deleted).

Survey and speed: [SCIENTIFIC_MODEL](docs/SCIENTIFIC_MODEL.md) and [TEST_PLAN](docs/TEST_PLAN.md).

## Open items for the owner

| Item | Effect |
|---|---|
| Open the live address by hand, online and offline | Last step of AC-08 |
| Try it on a real phone | Speed was measured only in a container without a GPU |
| Choose an icon | The hexagon is a placeholder |

## Not checked

- Firefox, Safari, a real phone, a screen reader.
- Survival beyond five years, and on the 96 and 288 maps.

## Known limits

- Wolves die out in about 15% of default worlds within five years. See [SCIENTIFIC_MODEL](docs/SCIENTIFIC_MODEL.md).
- `wasm-opt` is off because its download fails in the cloud container.

## Standards

Superpowers and Anti-Slop were active. The Ponytail plugin did not load; its rules in CLAUDE.md were followed by hand. The final review was done by the author, not by a second reviewer.
