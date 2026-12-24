# UX specification

Direction: [DESIGN.md](../DESIGN.md). Mobile first, from 360 px.

## Navigation

Four destinations with text labels: World, Data, Events, Settings. Bottom bar below 800 px, left rail above.

## World

```
┌──────────────────────────┐
│ Name · Day 214 · Summer  │
│ Saved 2 min ago          │
│                          │
│         hex map          │
│                          │
│ Inspect Add Paint Climate│
│ Pause  Step  Speed  Save │
│ World Data Events Settings│
└──────────────────────────┘
```

- Drag to pan, pinch or wheel to zoom, tap to inspect.
- Keyboard: arrows move the selected cell, `+` and `-` zoom, space plays or pauses, Enter inspects, Escape closes.
- Inspector: bottom sheet on phones, side panel on desktop.
- Add: choose species and count, tap a cell. Paint: soil, water, rock. Climate: temperature offset (−10 to +10 °C), rainfall (0 to 200%).
- A canvas is opaque to screen readers, so the inspector and a text summary of counts carry the same information.

## Data

Line charts: populations, grass biomass, births and deaths, diversity. Range: season, year, all. Each chart has a table view and legend with shape plus colour.

## Events

Newest first: day, type, one-sentence description. Filter by type.

## Settings

World list (open, rename, delete with confirmation), new world form (name, seed, size, starting populations, climate), export, import, reduced motion, storage use, "About the model" with the limitations.

## Controls

Reset returns the current world to day 0 from its seed and config, after confirmation. Targets are at least 44×44 px.

## States

| Screen | Empty | Loading | Error |
|---|---|---|---|
| World | "No world yet" with Create world | "Generating world" | Engine failed, Reload |
| Data | "Run at least one day to see charts" | Spinner with label | Message and retry |
| Events | "No events yet" | Same | Same |
| World list | "No saved worlds" | Same | Storage unavailable |

## Save status

One of: Saving, Saved (time), Unsaved changes, Not saved (reason and action). Status changes are announced politely to screen readers.

Autosave: every 30 seconds while running, on pause, after an intervention, and when the tab is hidden.
