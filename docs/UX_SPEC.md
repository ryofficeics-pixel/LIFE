# UX specification

Direction: [DESIGN.md](../DESIGN.md). Mobile first, from 360 px.

## Navigation

Four destinations with text labels: World, Data, Events, Settings. Bottom bar below 800 px, left rail above.

## World

```
┌──────────────────────────┐
│ Name       Saved at day 9│
│ Day 9 · Spring · 8 °C    │
│ Rabbits   Deer   Wolves  │
│                          │
│         hex map          │
│                          │
│ Inspect Add Paint Climate│
│ Disaster Settle          │
│ Play  Step  1 5 20 Max   │
│ World Data Events Settings│
└──────────────────────────┘
```

- Drag to pan; pinch, wheel or the `+` and `−` buttons to zoom; tap to use the chosen tool, which is Inspect at first.
- Keyboard: arrows move the selected cell, `+` and `-` zoom, space plays or pauses, Enter uses the tool on the selected cell, Escape closes the panel.
- Inspector: bottom sheet on phones, side panel on desktop.
- Disaster: choose one of ten, tap where it starts. Settle: tap open land. Add: choose species and count, tap a cell. Paint: ten terrains, brush of 1, 7, 19 or 37 cells. Climate: temperature offset (−10 to +10 °C), rainfall (0 to 200%).
- A canvas is opaque to screen readers, so the inspector and a text summary of counts carry the same information.

## Data

Line charts: one per species, grass biomass, births and deaths, diversity. Species get separate charts because rabbits outnumber wolves by hundreds. Range: season, year, all. Each chart has a table view and legend with shape plus colour.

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

One of: Saving, Saved at day N, Unsaved changes, Not saved (reason and action), Saving is off. The day tells more than a clock time, because it says how much would be lost. Status changes are announced politely to screen readers.

A hidden tab pauses the world and continues when it is shown again.

When a new app version is ready, a notice offers "Save and update". It never reloads on its own.

Autosave: every 30 seconds while running, on pause, after an intervention, and when the tab is hidden.
