# Scientific model

Model version: `0.1.0`. Implemented in `crates/life-core`; every number lives in `params.rs`. Not validated against field data.

## Claim level

A simplified, mechanistic, individual-based teaching model. Structures follow standard ecology; **parameter values are provisional assumptions**, first chosen for plausible magnitude, then tuned until the three species usually coexist. No parameter is a measured value from a cited dataset.

Background for the structures used:

- Logistic growth (Verhulst, 1838).
- Predator-prey coupling (Lotka 1925; Volterra 1926; Rosenzweig and MacArthur 1963).
- Saturating intake (Holling type II, 1959).
- Grazing of a logistic sward (Noy-Meir, 1975).
- Metabolic rate scaling with body mass to the power 3/4 (Kleiber, 1932).

## Space and time

- Hex grid, pointy-top, bounded (no wrap). Sides of 96, 192 (default) or 288 cells; 32 exists for tests.
- One cell is nominally 10 m × 10 m, so the default map is about 370 ha. Wolf ranges are far larger in nature: **space is compressed**, and wolves represent predation pressure.
- One tick is one day. A year is 360 days, four seasons of 90. Day 0 is the first day of spring.

## Cell state

| Symbol | Meaning | Range |
|---|---|---|
| terrain | one of eight biomes | |
| e | elevation, as the rank of the cell among all cells | 0 to 1 |
| f | soil fertility, also a rank, fixed | 0 to 1 |
| W | soil water | 0 to 100 mm |
| T | temperature | °C |
| G | grass dry matter | kg |

Because `e` is a rank, a line at 0.30 always puts 30% of the map below it, whatever the seed.

### World generation

1. Three fields of value noise: height (largest shapes a quarter of the map, 5 octaves), fertility (a ninth, 4) and wetness (a seventh, 4).
2. An island: with `x`, `y` the distance from the centre (1 at the edge), `d = (x⁴ + y⁴)^¼`, height falls by `2.5 · max(0, (d − 0.5) / 0.5)²`.
3. Each field becomes ranks.
4. Biomes, first match wins. `w` is wetness.
5. Water connected to the map edge becomes sea. Walkable cells with `e < 0.38` within 2 cells of the sea become beach.

| Biome | Rule | Grass, share of `K_max` | Hunting success | Walkable |
|---|---|---|---|---|
| Sea | `e < 0.30`, connected to the edge | 0 | | no |
| Lake | `e < 0.30` inland, or `w > 0.97` | 0 | | no |
| Mountain | `e ≥ 0.94` | 0 | | no |
| Marsh | `w > 0.92` | 0.8 | × 0.8 | yes |
| Forest | `w > 0.68` | 0.4 | × 0.5 | yes |
| Hills | `e ≥ 0.82` | 0.5 | × 0.8 | yes |
| Beach | near the sea | 0.1 | × 1 | yes |
| Grassland | the rest | 1 | × 1 | yes |

"Forest" and "Marsh" are cell types with fixed effects. Trees are not simulated. Walkable cells start at half of `K` and 60 mm of water.

## Climate

Temperature, with `t` the day and `e` elevation:

```
T = T_mean + A · sin(2π (t − lag) / 360) − L · (e − 0.5) + T_user
```

`T_mean` 13, `A` 9, `L` 12 (°C), `lag` 45 days: the warmest day is the middle of summer.

Rain is uniform over the map. Each day it rains with probability spring 0.35, summer 0.20, autumn 0.35, winter 0.30. Depth is exponential with mean 8 mm, times the user multiplier.

Soil water bucket:

```
W ← clamp(W + rain − k_et · max(T, 0) · (W / 100), 0, 100)
```

`k_et` 0.15 mm per °C per day. Marsh and cells next to a lake keep `W ≥ 60`. Sea water is salt and keeps nothing moist.

## Grass

```
g_T = 0 below 5 °C, rising to 1 at 15 °C, 1 up to 25 °C, falling to 0 at 35 °C
g_W = min(1, W / 50)
K   = K_max · biome share · f
dG  = r · g_T · g_W · max(G, G_seed) · (1 − G/K)  −  s · (1 − g_T·g_W) · G
```

| Parameter | Value |
|---|---|
| `K_max` | 60 kg per cell |
| `r` | 0.08 per day |
| `G_seed` (regrowth from roots and seed) | 0.5 kg |
| `s` (senescence under stress) | 0.005 per day |

Cells with `K = 0` hold no grass. `G` stays within 0 and `K`.

## Animals

Each animal is an individual: species, cell, energy `E` (MJ), age (days), reproduction cooldown. Reproduction is single-parent (females only are implied). Body mass is fixed; juveniles do not grow.

| | Rabbit | Deer | Wolf |
|---|---|---|---|
| Mass M (kg) | 2 | 80 | 40 |
| BMR (MJ/d, from formula) | 0.49 | 7.8 | 4.7 |
| E max (MJ) | 10 | 300 | 400 |
| Max intake `I` (kg grass/d) | 0.2 | 3 | hunts |
| Residual `G_res` (kg out of reach) | 0.5 | 0.2 | |
| Speed (cells/d) | 2 | 4 | 10 |
| Sight (cells) | 3 | 5 | 10 |
| Maturity (d) | 120 | 540 | 540 |
| Cooldown (d) | 40 | 300 | 270 |
| Litter | 1 to 4 | 1 | 2 to 4 |
| Crowding: no breeding with this many of the species within this reach | 22 within 3 | 4 within 8 | 3 within 15 |
| Max age (d) | 1080 | 4320 | 2880 |
| Background death (per d) | 0.004 | 0.0002 | 0.0003 |
| Base chance to be caught | 0.6 | 0.07 | |

### Energy

```
BMR  = 0.293 · M^0.75                      MJ per day
cost = 1.8 · BMR · cold + 0.05 · BMR · cells_moved
cold = 1 + 0.02 · max(0, −T)
```

Grass gives 10 MJ per kg dry matter (metabolisable, assumed).

Daily intake from a cell saturates with the grass `a = G − G_res` within reach, up to `a` and to `E max`:

```
intake = I · a / (a + 1 kg)
```

### Behaviour, in priority order

1. Rabbits and deer that see a wolf move away from the nearest one.
2. An animal below `0.8 · E max` is hungry. Grazers search cells nearest first and stop at the first that yields 70% of `I`, or take the best in sight. Wolves hunt.
3. A hungry animal with nothing in sight walks a straight line in a random direction, up to its speed.
4. Otherwise it steps to a random walkable neighbour or stays.

A hungry grazer eats on its cell even after fleeing. Paths go around water and mountains; the distance to a wolf is measured in a straight line.

### Predation

A hungry wolf makes up to 4 attempts a day while it has walking distance left and stays hungry. It walks to the nearest prey and attacks a random grazer of that cell from the same or an adjacent cell.

```
p = p_base · (1.5 − E_prey / E_max_prey) · biome · cover
```

`cover` is 0.6 for a rabbit in a cell with `G > 36` kg, else 1. Probability at or above 1 always succeeds. A failed attempt leaves the prey where it is.

Energy gained: `0.9 · M_prey · 7 MJ/kg`, capped at `E max`. The rest of the carcass is lost.

### Reproduction

Allowed when mature, cooldown is 0, `E ≥ 0.7 · E max`, the season is not winter and the surroundings are not crowded. Probability per eligible day 0.1. Each offspring starts with `0.2 · E max`, taken from the parent. The litter is limited so the parent keeps at least `0.3 · E max`.

Crowding stands for territory, stress and competition for shelter. Without it the grazers overshot, ate the island bare and crashed, and wolves followed in most runs.

### Death

Starvation (`E ≤ 0`), predation, old age, background. Each death records one cause.

## Tick order

1. Climate and soil water.
2. Grass.
3. Animals in an order shuffled by the seeded generator: age, pay cost, move, feed or hunt, reproduce, die. Newborns act from the next tick.
4. Metrics and events.

User commands apply between two days. Added animals are adults at 70% of `E max`. Animals on cells painted as water or mountain move to the nearest walkable cell.

## Metrics

- Counts, births and deaths by species and cause.
- Grass biomass (sum of G); animal biomass (count × M).
- Living groups: how many of grass, rabbit, deer, wolf are present (0 to 4).
- Shannon index `H = −Σ p_i ln p_i` over animal species counts. It ignores grass, and with three species it is a weak diversity measure.

## Events

Season change. Extinction: a species count reaches 0. Surge: at least 1.5 times the lowest count of the past 30 days. Crash: at most half of the highest. Both need a starting count of 10 or more. Drought: mean soil water below 20 mm for 14 days in a row. A user intervention is also an event and does not count as a surge.

## Default start

192 × 192 cells, 4,000 rabbits, 300 deer, 12 wolves on random walkable cells.

## Survey results

Run with `cargo run --release -p life-core --example survey -- 40 5 default 200`.

| Seeds | Years | All three alive | Rabbits | Deer | Wolves | Median of the mean count |
|---|---|---|---|---|---|---|
| 200 to 239, not used for tuning | 5 | 85% | 100% | 100% | 85% | 7,592 / 286 / 12.8 |

Wolves are few, so chance ends them in about one run of seven. Runs beyond five years and the other two map sizes were not surveyed.

### Without wolves

Ten seeds, three years, mean count of the last two years: deer rise from 175 to 318 with wolves to 421 to 566 without, and rabbits from 3,817 to 8,973 with wolves to 8,200 to 13,056 without. Both rose in all ten seeds.

### Sensitivity

Share of 20 seeds (0 to 19) with all three species alive after 5 years, one parameter changed at a time. Baseline 90%. With 20 seeds, differences below about 20 points can be chance.

| Parameter | −20% | +20% |
|---|---|---|
| temp mean | 30% | 95% |
| rain depth | 85% | 85% |
| evapotranspiration | 85% | 85% |
| grass capacity | 70% | 100% |
| grass growth | 90% | 100% |
| grass senescence | 100% | 80% |
| grass half | 90% | 85% |
| grass energy | 80% | 100% |
| activity | 100% | 50% |
| breeding chance | 100% | 100% |
| birth energy | 80% | 90% |
| cover factor | 85% | 80% |
| meat energy | 80% | 95% |
| rabbit catch chance | 85% | 75% |
| deer catch chance | 80% | 80% |
| rabbit crowd | 85% | 80% |
| deer crowd | 85% | 70% |
| wolf crowd | 80% | 80% |
| wolf energy max | 85% | 90% |

Rabbits and deer survived in every one of these runs. Wolves are the fragile part: they fail when the mean temperature drops (30%), when daily activity costs more (50%) and when the island carries less grass (70%).

## Assumptions and limitations

- One plant type; no nutrient cycle, trees or decomposers.
- No sexes, genetics, evolution, disease, packs or herds. Crowding is a crude stand-in for territory.
- Fixed adult mass for all ages.
- Uniform weather; water does not flow.
- Perfect perception within sight range.
- Compressed space; predator numbers are not realistic densities.
- Sensitive to parameters. A single run is one stochastic outcome; compare several seeds.

## Validation status

| Level | Check | State |
|---|---|---|
| Verification | Unit tests per equation; energy bookkeeping (no energy created) | Done |
| Qualitative | AC-03, AC-04; drought lowers grass; removing wolves raises rabbits | Done in tests, see [TEST_PLAN](TEST_PLAN.md) |
| Sensitivity | 19 parameters ±20% over 20 seeds | Done, table above |
| Validation against data | Not planned for v1, so no accuracy claim | |
