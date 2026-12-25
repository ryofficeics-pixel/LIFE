# Phase 3: Animals Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Rabbits, deer and wolves live, eat, hunt, breed and die by the documented rules, with default parameters chosen from measured multi-seed runs.

**Architecture:** `animals.rs` holds one day of behaviour over `Vec<Animal>` in stable order; `command.rs` applies user changes; `examples/survey.rs` runs many seeds headless.

**Spec:** [SCIENTIFIC_MODEL](../../SCIENTIFIC_MODEL.md) Animals to Default start; [TEST_PLAN](../../TEST_PLAN.md) T07 to T10.

## Global Constraints

- Animals act in an order shuffled by the animal stream. Newborns act from the next tick.
- Every death records exactly one cause: starvation, predation, old age, background.
- At most 50,000 animals. Births and additions stop at the cap.
- Optimise only after the benchmark.

## Model details the draft left open (documented with this phase)

- Sight for food and prey follows walkable paths, so nobody is lured by grass across a lake. Wolves are seen in a straight line.
- A herbivore stays where it can eat its full ration; otherwise it walks to the nearest cell with the best ration.
- A fleeing herbivore still grazes where it stops, if hungry.
- Painting water or rock moves animals to the nearest soil. A paint that would leave no soil is refused.

## Review Focus

- Snapshot with an animal on water, a duplicate id, or energy above the maximum: rejected.
- Adding animals on water or outside the map: refused with a message.
- Painting under a crowd: everyone moves to soil, nobody disappears.
- World with one species, or none: runs without error.
- Population explosion with predators removed: stays under the cap and responsive.

### Task 1: Behaviour, energy, birth, death

**Files:** `crates/life-core/src/{animals.rs,params.rs,engine.rs}`, `crates/life-core/tests/animals.rs`

**Produces:** `Species { Rabbit, Deer, Wolf }`, `Animal { id, species, cell, energy, age, cooldown }`, `DayStats { births: [u32; 3], deaths: [[u32; 4]; 3], energy: EnergyFlow }`, `Engine::with_params(Config, Params)`, `Engine::animals()`, `Engine::today() -> &DayStats`

- [ ] T07, T08, T09, T10, plus movement limits, flight, single cause per death. See them fail, implement, pass, commit.

### Task 2: Commands

**Files:** `crates/life-core/src/command.rs`, `crates/life-core/tests/commands.rs`

- `Command::Spawn { species, count, cell }`, `Paint { cell, radius, terrain }`, `Climate { temp_offset, rain_mult }`; `Engine::apply(Command) -> Result<(), String>`; log entries `{ day, command }`
- [ ] Test: replaying config + log reaches the same snapshot; a refused command changes nothing.

### Task 3: Tuning and benchmark

**Files:** `crates/life-core/examples/{survey.rs,bench.rs}`

- Survey: 20 seeds, 5 years, 64x64; prints per species the share of seeds alive and the median count. Sensitivity: each parameter at 80% and 120%.
- Target: all three species alive after 5 years in at least 80% of seeds. Report whatever is reached.
