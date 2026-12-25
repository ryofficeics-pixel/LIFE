# Data schema

Database `life`, version 1. `schemaVersion` 1.

## Store `worlds` (key `id`)

```ts
{ id: string; name: string; seed: string; size: number;
  createdAt: string; updatedAt: string; day: number;
  modelVersion: string; schemaVersion: 1; generation: number }
```

## Store `saves` (key `[worldId, generation]`)

```ts
{ worldId: string; generation: number; savedAt: string;
  state: string;            // engine snapshot, never parsed in JS
  metrics: MetricRow[];     // daily for the last 720 days, older days as 30-day sums, see below
  events: EventRow[];       // newest 1,000
  checksum: string }        // SHA-256 hex of state, metrics and events
```

### Older metrics

Rows older than 720 days are merged in blocks of 30: births, deaths and rain are summed, the other fields are those of the last day. Every row carries `span`, the number of days it covers: 1 for a daily row, 30 for a merged one.

## Engine snapshot (inside `state`)

`modelVersion`, `config`, `day`, `rng` (five streams), `cells` (terrain codes, soil water, plants, carrion), `disasters`, `settlements`, `nextSettlement`, `animals`, `nextId`, `climate` overrides, `watch` (event detector memory), `commandLog`.

Elevation and fertility are not stored. They follow from the seed, so loading rebuilds them.

## localStorage

Key `life.ui`: speed, last world id, reduced motion. Nothing else.

## Write protocol

1. Get the snapshot; compute the checksum before opening a transaction.
2. In one `readwrite` transaction: add generation `n+1`, set `worlds.generation = n+1`, delete every other generation except the base.
3. If anything fails, the transaction aborts and generation `n` remains.

Two generations are kept: the new one and its base, the save that the running state came from. Normally the base is `n`. After a recovery the base is the intact save, so a damaged save never pushes out a good one.

## Load and recovery

Read the current generation, verify checksum, pass `state` to the engine. On failure try the previous generation and tell the user which day was restored. If both fail, say so and keep the records; never delete automatically.

Two tabs: the save transaction checks that `generation` still equals the value the tab loaded; otherwise it refuses and asks the user to reload.

## Export file (`*.life.json`)

```json
{
  "format": "life-world",
  "schemaVersion": 2,
  "modelVersion": "0.2.1",
  "name": "string",
  "exportedAt": "ISO 8601",
  "state": "engine snapshot as a string",
  "metrics": [],
  "events": [],
  "checksum": "hex"
}
```

## Import validation

Reject, with a reason and no write, when: file over 20 MB; not JSON; wrong `format`; `schemaVersion` other than 2; unsupported `modelVersion`; checksum mismatch; engine validation fails (size not allowed, cell count, more than 50,000 animals, positions out of range, non-finite numbers).

Import always creates a new world id. Names are shown as text, never as HTML. The checksum detects damage, not tampering.

## Migration

Schema changes add an upgrade step and a fixture test of the old format. A model change that cannot resume old state refuses to run it and still allows export.

## Versions

Export files are `schemaVersion` 2: metric rows hold 21 species, six causes and `people`. Version 1 files and saves of model 0.1.0 cannot be opened by 0.2.0. They are never deleted or overwritten.
