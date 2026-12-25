# Phase 7: more wildlife, disasters, settlements

Owner request, 2026-12-25: at least 15 more animals including birds and fish, disasters, natural behaviour, human settlements that grow and build ports and plantations.

## Approaches

| Approach | Trade-off | Choice |
|---|---|---|
| Species as one data table read by shared behaviour code | Small; behaviours limited to traits | Chosen |
| One module per species | Freer behaviour, much more code | Rejected |
| Group agents on a rescaled map | Better for herds and towns, rewrites the engine and UI | Rejected |

Settlements reuse the terrain array (field, plantation, town, port), so drawing, saving and habitat rules work unchanged. Water cells reuse the plant array for water plants and plankton.

## Tasks, each test first

1. `species.rs`: 21 species with habitat, diet, season, hibernation, migration, social traits.
2. `animals.rs`: hunting by diet, fleeing own predators, insects, carrion, herding.
3. `disasters.rs`: ten kinds, random or triggered.
4. `settlements.rs`: found, farm, plant, build, grow, port, decline.
5. Model 0.2.0, golden file, survey.
6. Interface: species, disaster and settle tools, charts, events, import checks.
7. Documents, then all checks.
