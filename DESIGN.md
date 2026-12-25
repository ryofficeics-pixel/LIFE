# Design direction

Proposed by the implementer from the owner's reference screenshots. The owner can override it.

## Design read

A living map that you observe and disturb. The world is the focal point; controls are quiet instruments around it, closer to a field notebook than a business dashboard.

Dials: ENERGY 2 / RHYTHM 2 / MOTION 1.

## Identity motif

The hexagonal cell: map tiles, selected-cell outline and species swatches in legends.

## Colour

One dark theme, because the map sits on deep water and reads as an island.

| Token | Value | Use |
|---|---|---|
| `--water-deep` | `#102a33` | App background |
| `--slate` | `#18373f` | Panels |
| `--paper` | `#edf2e9` | Primary text |
| `--mist` | `#a9bdb8` | Secondary text |
| `--amber` | `#f2b441` | Single accent: selection, primary action, focus ring |

Terrain and species colours are data encodings, separate from the UI palette. Shape names the kind of animal (circle: small; triangle: large plant eater; diamond: hunting mammal; wings: bird; fish), so colour is never the only cue for kind; the lists and inspector name the species. Code: `web/src/render/palette.ts`. Computed text and accent contrast on both backgrounds: 6.4:1 or higher (2026-12-24).

| Data colour | Value | Shape or place |
|---|---|---|
| Species (21) | `palette.ts` | shape by kind, size by body |
| Births | `#2ba3bd` | solid line |
| Deaths | `#d9743f` | dashed line |

Biomes keep their natural hue: green land, sand beach, grey peaks with snow, blue water. Deep sea fades into the app background so the island has no frame. Grassland turns from straw to green with its grass.

## Type

`system-ui`, so the app works offline with no font download. Tabular figures for metrics.

## Layout

Map fills the screen. Radius 6px on panels and buttons, hex shapes reserved for the motif. No gradients, glow or glass effects.

## Motion

Organisms move between ticks only. No decorative animation. Interpolation off under `prefers-reduced-motion`.

## Art

All tiles and organisms are original, drawn in code. Reference screenshots of other games set mood only; no asset, layout or card UI is copied from them.
