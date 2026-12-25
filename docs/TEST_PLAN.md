# Test plan

Every row below has a test. Latest results are in [PROGRESS](../PROGRESS.md).

## Levels

| Level | Tool | Covers |
|---|---|---|
| Engine unit | cargo test | Equations, clamps, generation, validation |
| Engine scenario | cargo test | Multi-day ecological behaviour |
| WASM | Vitest on the built package | Bindings; the same golden hash as the native test |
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
| | Every seed gives an island with all biomes and sea all around | 3 |
| | Crowded animals do not breed; prey does better without wolves | 3 |
| T17 | Journeys J1 to J5 at 360×800 and 1280×800 | 4 to 6 |
| T18 | Offline reload | 6 |
| T19 | Keyboard-only journey J1 | 6 |

## Performance

Cloud container, 4 cores, no GPU, 2026-12-25, default 192 × 192 map:

| Animals | Native, ms per day |
|---|---|
| 500 | 0.37 |
| 2,000 | 0.75 |
| 10,000 | 5.80 |

Headless Chromium at 360 × 800, pixel ratio 2, software drawing, about 4,300 animals:

| View | Days per second | Frames per second |
|---|---|---|
| Whole map | 5 / 20 / max (178) | 56 / 49 / 39 |
| Zoomed in | 5 / 20 / max (242) | 60 / 60 / 60 |

With the CPU slowed four times the same page drew 5 to 20 frames per second. In the profile most of that was software drawing, which a phone does on its GPU, so this neither proves nor refutes the target on a phone. **No real phone was measured.**

Repeat: `cargo run --release -p life-core --example bench`.

## Browsers

Chromium in CI, at 360 × 800 and 1280 × 800. Firefox, Safari and a real phone: not checked.

## Accessibility

axe-core (WCAG 2.1 A and AA plus best practices) found nothing on any screen, panel and dialog at both sizes, 2026-12-25. It ran by hand and is not part of CI. No screen reader was used.

## Reporting

Paste actual command output. A skipped or unrun test is listed as such.
