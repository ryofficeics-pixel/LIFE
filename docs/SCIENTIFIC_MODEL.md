# Scientific model

Model version: `0.2.1`. Implemented in `crates/life-core`; every number lives in `params.rs`. Not validated against field data.

## Claim level

A simplified, mechanistic, individual-based teaching model. Structures follow standard ecology; **parameter values are provisional assumptions**, first chosen for plausible magnitude, then tuned until the 21 species usually persist on the default map. No parameter is a measured value from a cited dataset.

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
| terrain | one of eight natural biomes, or field, plantation, town, port | |
| e | elevation, as the rank of the cell among all cells | 0 to 1 |
| f | soil fertility, also a rank, fixed | 0 to 1 |
| W | soil water | 0 to 100 mm |
| T | temperature | °C |
| G | plant dry matter: grass on land, water plants and plankton in lake and sea | kg |
| C | carrion | MJ |

Because `e` is a rank, a line at 0.30 always puts 30% of the map below it, whatever the seed.

### World generation

1. Three fields of value noise: height (largest shapes a quarter of the map, 5 octaves), fertility (a ninth, 4) and wetness (a seventh, 4).
2. An island: with `x`, `y` the distance from the centre (1 at the edge), `d = (x⁴ + y⁴)^¼`, height falls by `2.5 · max(0, (d − 0.5) / 0.5)²`.
3. Each field becomes ranks.
4. Biomes, first match wins. `w` is wetness.
5. Water connected to the map edge becomes sea. Walkable cells with `e < 0.38` within 2 cells of the sea become beach.

| Biome | Rule | Grass, share of `K_max` | Hunting success | Walkable |
|---|---|---|---|---|
| Sea | `e < 0.30`, connected to the edge | 0.8 | × 1 | water only |
| Lake | `e < 0.30` inland, or `w > 0.97` | 1.2 | × 1 | water only |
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

Cells with `K = 0` hold no grass. `G` stays within 0 and `K`. Lake and sea cells count as wet (`W` = 100). Built cells: field 1.5 × (hunting × 1), plantation 0.3 (× 0.7), town and port 0.

## Animals

Each animal is an individual: species, cell, energy `E` (MJ), age (days), cooldown. Reproduction is single-parent. Body mass is fixed; juveniles do not grow. For vole, frog and herring one individual stands for a colony, group or shoal.

The traits of all 21 species are one table in `species.rs`, which is the authoritative list of values: mass, energy maximum, plant intake, speed, sight, maturity, cooldown, litter, crowding, maximum age, background death, catch chance, habitat, prey, hunting attempts, small-food supply, scavenging, metabolic factor, breeding seasons and the behaviour flags.

| Species | Lives in | Eats | Behaviour |
|---|---|---|---|
| Rabbit | land | plants | flees |
| Deer | land | plants | herd |
| Wolf | land | rabbit, deer, boar, beaver, carrion | pack |
| Vole | grass, marsh, forest, field | plants | flees |
| Beaver | lake, marsh | plants | |
| Wild boar | grass, forest, marsh, field, plantation | plants, roots and insects, carrion | herd |
| Fox | land | vole, rabbit, mallard, frog, insects, carrion | |
| Lynx | forest, hills, plantation | rabbit, fox, vole | ambush |
| Bear | forest, hills, marsh, grass, mountain | plants, insects, carrion | sleeps in winter |
| Otter | lake, marsh, beach | carp, frog, small prey | |
| Seal | sea, beach | herring, other fish | breeds in autumn |
| Mallard | lake, marsh | plants, insects | flock |
| Heron | marsh, beach, lake | frog, vole, carp | ambush |
| Stork | grass, marsh, field | frog, vole, insects | gone in autumn and winter |
| Owl | forest, plantation, grass | vole, frog | |
| Eagle | hills, mountain, grass | rabbit, fox, mallard, carrion | |
| Gull | beach, sea, field, town, port, marsh | herring, insects, carrion | flock |
| Frog | marsh, lake | insects | sleeps in winter |
| Pike | lake | carp, frog, mallard | ambush |
| Carp | lake | water plants | shoal |
| Herring | sea | plankton | shoal |

Every species has `metabolism` 1 except frog, pike and carp (0.2) and herring (0.3).

### Energy

```
BMR   = 0.293 · M^0.75 · metabolism                 MJ per day
cost  = 1.8 · BMR · cold + 0.05 · BMR · cells_moved
cold  = 1 + 0.02 · max(0, −T)
small = supply · min(1, G/5) · (0.4 + 0.6 · g_T)    insects and other unmodelled food
small = supply                                      for species that eat no plants but hunt
```

Plants give 10 MJ per kg. Plant intake with `a = G − G_res` is `I · a / (a + 1 kg)`, up to `a` and to `E max`. A dormant sleeper pays 0.2 · BMR; an animal away from the map pays nothing. Carrion keeps 80% per day.

### Behaviour, in priority order

1. A species that sleeps (winter) or leaves (autumn and winter) does nothing and cannot be hunted.
2. An animal that sees one of its hunters moves away.
3. Below `0.8 · E max` it is hungry. It hunts if prey is in sight, else takes carrion, else seeks plants or insects, else walks a straight line. It then eats what its cell offers.
4. Otherwise ambush hunters lie still. Others step at random; herd, flock, shoal and pack species step toward their own kind half the time.

Animals move only through their own habitat. A hunter may strike a neighbouring cell outside it (a heron from the bank).

### Predation

```
p = p_base · (1.5 − E_prey/E_max) · biome · cover · herd · pack · scarcity
cover    = 0.6 for a rabbit where G > 36 kg, else 1
herd     = 1 / (1 + 0.03 · (same-cell prey − 1)), social prey only
pack     = 1 + 0.1 · kin within 3 cells (at most 5), social hunters only
scarcity = n² / (n² + h²), n = living of the prey species, h = 0.002 · area
area     = cells, but at least 20,000 on islands of 96 per side or more
```

`scarcity` stands for prey switching: hunters pass over what is rare. The meal is `0.9 · M_prey · 7 MJ/kg` up to `E max`; the rest stays as carrion.

### Reproduction, death, return

Breeding needs maturity, no cooldown, `E ≥ 0.7 · E max`, a breeding season of the species and room. Chance 0.1 per eligible day; each young takes `0.2 · E max` and the parent keeps at least `0.3 · E max`. Crowding counts hunters in a straight line and others through their habitat.

Causes of death: starvation, predation, old age, background, disaster, people. All but predation and starvation leave carrion (predation leaves what was not eaten).

On the last day of each year, a species the world began with that has fewer than 2 animals receives 4 newcomers from outside the island at a random habitat cell.

## Disasters

Random ones use their own seeded stream. `disasterRate` 0, 1 or 2 scales the chance; a user can trigger any kind at any time.

| Kind | Days | Per year at rate 1 | Needs | Effect |
|---|---|---|---|---|
| Wildfire | 20 | 1.2 per summer day/90 | soil water < 60 | front spreads (chance 0.3) over dry plants; grass × 0.1; slow animals die 0.5, others 0.1, flyers 0 |
| Flood | 10 | 2 per rainy day/40 | rain > 15 mm | low land within 14 cells: grass × 0.5, small non-swimmers die 0.3 |
| Drought | 90 | 0.6 | summer | rain × 0.2 |
| Hard winter | 45 | 0.6 | winter | −10 °C |
| Storm | 2 | 2 | autumn, winter | flyers within 20 die 0.1, woods × 0.7, settlement stores × 0.5 |
| Epidemic | 30 | 0.3 | | one species (the commonest at the cell, else overall) dies 0.015 per day |
| Earthquake and wave | 2 | 0.05 | | beach within 25: animals die 0.5; people × 0.8, stores × 0.5 |
| Ashfall | 180 | 0.03 | | −3 °C, plant growth × 0.5 |
| Locusts | 30 | 0.4 | summer above 18 °C | a moving swarm of radius 3 eats 40% of plants per day |
| Spill | 30 | 0.2 | a port exists | water within 8: plants × 0.9, animals die 0.03 per day |

## Settlements

Rule-based, at most 4, founded by the user (20 people) or by a crowded town.

- Food: field surplus above 30% of capacity (10% per day, 14 MJ/kg), gathering (8 MJ per person, up to 80 people), plantations (5 MJ per cell), game and, for a port town, herring and carp. Each person needs 10 MJ a day. Hunger removes people; growth of 0.2% a day needs 45 days of stores.
- Wood from forest and plantations. Every 5 days a settlement may clear one cell for a house, field or plantation, grassland first.
- Stages: camp; village (30 people, 30 days of food); town (120 people, 20 fields); port town (250 people, 40 wood, a beach within 40 cells). Capacity 40, 150, 500, 1,500.
- A town above 80% of capacity sends 20 settlers 30 or more cells away. Below 5 people a settlement is abandoned and its land returns to grass.
- People hunt when stores fall below 180 days and drive off wolves near houses.

## Tick order

1. Climate, soil water, plants, carrion decay.
2. Disasters.
3. Settlements.
4. Animals on ground that changed move to the nearest fit cell.
5. Animals in an order shuffled by the seeded generator: age, pay cost, move, feed or hunt, reproduce, die. Newborns act from the next tick.
6. Newcomers (last day of a year), events, metrics.

User commands apply between two days.

## Metrics and events

Counts, births and deaths by species and cause; grass on open land; animal biomass; people; living groups; Shannon index over animal species (3.04 for 21 equal ones). Events: season, extinction, surge, crash (both need a starting count of 10), soil drought (below 20 mm for 14 days), disaster start and end, arrival, settlement founded, advanced, abandoned, and user interventions.

## Default start

192 × 192 cells: 4,000 rabbits, 300 deer, 12 wolves, 1,500 voles, 40 beavers, 120 boar, 40 foxes, 8 lynx, 8 bears, 10 otters, 8 seals, 120 mallards, 12 herons, 30 storks, 30 owls, 6 eagles, 40 gulls, 800 frogs, 16 pike, 200 carp, 2,000 herring. Disaster rate 1. Smaller maps scale by area.

## Survey results

`cargo run --release -p life-core --example survey -- 40 5` (seeds 0 to 39, disasters on): all 21 species alive after 5 years in 40 of 40. Newcomers count as survival. Median mean counts: rabbit 3,468, deer 239, wolf 38, vole 4,990.

Small island (96, a quarter of the default animals), mean of years 6 to 10: the average of seeds 0 to 3 has at least 100 rabbits, 10 deer and 5 wolves (tested). Single islands differ widely, and a few keep only a handful of rabbits. No sensitivity table exists for 0.2.

### Small food of hunters

Species that hunt and eat no plants get a fixed daily supply of unmodelled prey (MJ): wolf 7.6, lynx 6.3, otter 3.1, seal 17, eagle 2.5, fox 2.3, heron 0.85, owl 0.4, pike 0.3. For wolves it is just below their resting cost, so a wolf with nothing to hunt starves over about a year.

## Assumptions and limitations

- Behaviour is a short list of rules, far simpler than real animals. No sexes, genetics, evolution or learning beyond prey switching.
- One plant type; no nutrient cycle, trees or decomposers. Insects are a supply number, not a population.
- No rivers, so no salmon run; no tides; uniform rain.
- Settlements are a game-like rule set, not a model of human history.
- Compressed space; predator numbers are not realistic densities.
- Sensitive to parameters. A single run is one stochastic outcome.

## Validation status

| Level | Check | State |
|---|---|---|
| Verification | Unit tests per equation; energy bookkeeping (no energy created) | Done |
| Qualitative | AC-03, AC-04; drought lowers grass; removing wolves raises rabbits | Done in tests, see [TEST_PLAN](TEST_PLAN.md) |
| Sensitivity | Parameters ±20% | Not rerun for 0.2.0 |
| Validation against data | Not planned for v1, so no accuracy claim | |
