# Scientific model

Model version: `0.1.0-draft`. Not implemented yet, not validated.

## Claim level

A simplified, mechanistic, individual-based teaching model. Structures follow standard ecology; **parameter values are provisional assumptions** chosen for plausible magnitude, and will be tuned for stable behaviour. No parameter is a measured value from a cited dataset.

Background for the structures used:

- Logistic growth (Verhulst, 1838).
- Predator-prey coupling (Lotka 1925; Volterra 1926; Rosenzweig and MacArthur 1963).
- Grazing of a logistic sward (Noy-Meir, 1975).
- Metabolic rate scaling with body mass to the power 3/4 (Kleiber, 1932).

## Space and time

- Hex grid, pointy-top, bounded (no wrap). Default 64×64.
- One cell is nominally 10 m × 10 m, so the default map is about 41 ha. Wolf ranges are far larger in nature: **space is compressed**, and wolves represent predation pressure.
- One tick is one day. A year is 360 days, four seasons of 90.

## Cell state

| Symbol | Meaning | Range |
|---|---|---|
| terrain | soil, water, rock | |
| e | elevation | 0 to 1 |
| f | soil fertility (static in v1) | 0 to 1 |
| W | soil water | 0 to 100 mm |
| T | temperature | °C |
| G | grass dry matter | kg |

Generation: seeded value noise for e and f; water where e is below sea level; rock where e is above the rock line; grass starts at half capacity.

## Climate

Temperature, with `t` the day and `e` elevation:

```
T = T_mean + A · sin(2πt / 360) − L · (e − 0.5) + T_user
```

`T_mean` 12, `A` 10, `L` 6 (all °C).

Rain is uniform over the map. Each day it rains with probability `p_season` (spring 0.35, summer 0.20, autumn 0.35, winter 0.30). Depth is exponential with mean 8 mm, times the user multiplier.

Soil water bucket:

```
W ← clamp(W + rain − k_et · max(T, 0) · (W / 100), 0, 100)
```

`k_et` 0.15 mm per °C per day. Cells next to water keep `W ≥ 60`.

## Grass

```
g_T = 0 below 5 °C, rising to 1 at 15 °C, 1 up to 25 °C, falling to 0 at 35 °C
g_W = min(1, (W/100) / 0.5)
K   = K_max · f
dG  = r · g_T · g_W · max(G, G_seed) · (1 − G/K)  −  s · (1 − g_T·g_W) · G
```

| Parameter | Value |
|---|---|
| `K_max` | 10 kg per cell |
| `r` | 0.08 per day |
| `G_seed` (regrowth from roots and seed) | 0.2 kg |
| `s` (senescence under stress) | 0.01 per day |
| `G_res` (cannot be grazed) | 1 kg |

Water, rock and cells with `f = 0` hold no grass. `G` never goes below 0.

## Animals

Each animal is an individual: species, cell, energy `E` (MJ), age (days), reproduction cooldown. Reproduction is single-parent (females only are implied). Body mass is fixed; juveniles do not grow.

### Energy

```
BMR  = 0.293 · M^0.75                      MJ per day
cost = 2 · BMR · cold + 0.05 · BMR · cells_moved
cold = 1 + 0.02 · max(0, −T)
```

| | Rabbit | Deer | Wolf |
|---|---|---|---|
| Mass M (kg) | 2 | 80 | 40 |
| BMR (MJ/d, from formula) | 0.49 | 7.8 | 4.7 |
| E max (MJ) | 10 | 300 | 100 |
| Max intake | 0.2 kg grass/d | 3 kg grass/d | 1 kill/d |
| Speed (cells/d) | 2 | 4 | 6 |
| Sight (cells) | 3 | 5 | 10 |
| Maturity (d) | 90 | 540 | 660 |
| Cooldown (d) | 40 | 360 | 360 |
| Litter | 1 to 4 | 1 | 2 to 4 |
| Max age (d) | 1080 | 4320 | 2880 |
| Background death (per d) | 0.002 | 0.0002 | 0.0003 |

Grass gives 10 MJ per kg dry matter (metabolisable, assumed). Intake stops at `E max`, at `G_res`, or at max intake.

### Behaviour, in priority order

1. Herbivores that see a wolf move away from the nearest one.
2. If `E < 0.8 · E max`: herbivores move to the best visible grass and eat; wolves move toward the nearest prey and attack.
3. Otherwise wander to a random passable neighbour or stay.

Water and rock are impassable.

### Predation

A wolf attacks at most one prey per day, in its own or an adjacent cell.

```
p = p_base · (1.5 − E_prey / E_max_prey) · cover
```

`p_base`: rabbit 0.5, deer 0.2. `cover` is 0.5 for a rabbit in a cell with `G > 6` kg, else 1. `p` is clamped to 0 to 1.

Energy gained: `0.8 · M_prey · 5 MJ/kg`, capped at `E max`. The rest of the carcass is lost.

### Reproduction

Allowed when mature, cooldown is 0, `E ≥ 0.7 · E max` and the season is not winter. Probability per eligible day 0.1. Each offspring starts with `0.2 · E max`, taken from the parent. Litter is limited so the parent keeps at least `0.3 · E max`.

### Death

Starvation (`E ≤ 0`), predation, old age, background. Each death records one cause.

## Tick order

1. Apply queued user commands.
2. Climate and soil water.
3. Grass.
4. Animals in an order shuffled by the seeded generator: age, pay cost, move, feed or hunt, reproduce, die. Newborns act from the next tick.
5. Metrics and events.

## Metrics

- Counts, births and deaths by species and cause.
- Grass biomass (sum of G); animal biomass (count × M).
- Living groups: how many of grass, rabbit, deer, wolf are present (0 to 4).
- Shannon index `H = −Σ p_i ln p_i` over animal species counts. It ignores grass, and with three species it is a weak diversity measure.

## Events

Extinction: a species count reaches 0. Surge or crash: count changes by 50% or more within 30 days (from at least 10). Drought: mean soil water below 20 mm for 14 days.

## Default start

200 rabbits, 30 deer, 3 wolves on random soil cells. Whether this persists is unknown until Phase 3 experiments.

## Assumptions and limitations

- One plant type; no nutrient cycle, trees or decomposers.
- No sexes, genetics, evolution, disease, territory, packs or herds.
- Fixed adult mass for all ages.
- Uniform weather; water does not flow.
- Perfect perception within sight range.
- Compressed space; predator numbers are not realistic densities.
- Sensitive to parameters. A single run is one stochastic outcome; compare several seeds.

## Validation plan

| Level | Check |
|---|---|
| Verification | Unit tests per equation; energy bookkeeping (no energy created) |
| Qualitative | AC-03, AC-04; drought lowers grass; removing wolves raises herbivores |
| Sensitivity | Vary each parameter ±20% over 20 seeds; record survival at 5 years |
| Validation against data | Not planned for v1, so no accuracy claim |
