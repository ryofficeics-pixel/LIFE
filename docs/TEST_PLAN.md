# Test plan

No tests exist yet. Each row becomes a test in its phase, written before the code.

## Levels

| Level | Tool | Covers |
|---|---|---|
| Engine unit | cargo test | Equations, clamps, generation, validation |
| Engine scenario | cargo test | Multi-day ecological behaviour |
| WASM | wasm-bindgen-test | Bindings, native vs WASM hash |
| Web unit | Vitest, fake-indexeddb | Storage, import, protocol |
| End to end | Playwright | Journeys, offline, mobile and desktop |

## Required scenarios

| ID | Scenario | Phase |
|---|---|---|
| T01 | Same seed gives the same world; another seed differs | 1 |
| T02 | 1,000 days twice: equal snapshot | 1 |
| T03 | Save, load, continue equals uninterrupted | 1 |
| T04 | Native and WASM snapshot hashes match | 1 |
| T05 | Grass alone approaches K; dry world loses grass | 2 |
| T06 | Temperature response at 4, 15, 30, 36 °C | 2 |
| T07 | Herbivores without grass die out | 3 |
| T08 | Wolves without prey die out | 3 |
| T09 | No energy created across feeding, predation, birth | 3 |
| T10 | Nobody stands on water or rock, including after painting | 3 |
| T11 | Events fire once per occurrence | 4 |
| T12 | Aborted transaction keeps the previous save | 5 |
| T13 | Corrupt latest save falls back | 5 |
| T14 | Quota error shows "Not saved" | 5 |
| T15 | Malformed imports rejected (truncated, wrong format, bad checksum, NaN, oversize) | 5 |
| T16 | Stale tab cannot overwrite a newer save | 5 |
| T17 | Journeys J1 to J5 at 360×800 and 1280×800 | 4 to 6 |
| T18 | Offline reload | 6 |
| T19 | Keyboard-only journey J1 | 6 |

## Performance

Before optimising, record tick time at 500, 2,000 and 10,000 animals (native bench and browser on a phone) with device and date.

## Browsers

Chromium in CI. Firefox and WebKit added in Phase 6. Real Android phone checked by the owner or recorded as not checked.

## Reporting

Paste actual command output. A skipped or unrun test is listed as such.
