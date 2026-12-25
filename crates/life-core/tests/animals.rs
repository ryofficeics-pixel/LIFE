use life_core::{Animal, Config, Engine, Grid, Params, Species, Terrain};
use serde_json::{Value, json};
use std::collections::HashMap;

fn config(seed: &str, rabbits: u32, deer: u32, wolves: u32) -> Config {
    Config {
        seed: seed.into(),
        size: 32,
        animals: vec![rabbits, deer, wolves],
        disaster_rate: 0.0,
        ..Config::default()
    }
}

fn count(engine: &Engine, species: Species) -> usize {
    engine
        .animals()
        .iter()
        .filter(|a| a.species == species)
        .count()
}

/// Rewrites the animal list of a world without touching anything else.
fn with_animals(engine: &Engine, animals: Value) -> Result<Engine, String> {
    let mut state: Value = serde_json::from_str(&engine.save()).unwrap();
    state["animals"] = animals;
    state["nextId"] = json!(1000);
    Engine::load(&state.to_string())
}

fn animal(id: u32, species: Species, cell: usize, energy: f64) -> Value {
    json!({ "id": id, "species": species, "cell": cell, "energy": energy, "age": 700, "cooldown": 300 })
}

/// An empty 32x32 world of grassland only.
fn meadow() -> Engine {
    let engine = Engine::new(config("meadow", 0, 0, 0)).unwrap();
    let mut state: Value = serde_json::from_str(&engine.save()).unwrap();
    state["cells"]["terrain"] = json!("0".repeat(32 * 32));
    Engine::load(&state.to_string()).unwrap()
}

const CENTER: usize = 16 * 32 + 16;

#[test]
fn starts_with_configured_counts_on_land() {
    let engine = Engine::new(config("meadow", 50, 20, 5)).unwrap();
    assert_eq!(count(&engine, Species::Rabbit), 50);
    assert_eq!(count(&engine, Species::Deer), 20);
    assert_eq!(count(&engine, Species::Wolf), 5);
    for a in engine.animals() {
        assert!(engine.world().terrain[a.cell as usize].passable());
    }
}

#[test]
fn herbivores_without_grass_starve() {
    let params = Params {
        grass_capacity: 0.0,
        ..Params::default()
    };
    let mut engine = Engine::with_params(config("meadow", 100, 40, 0), params).unwrap();
    let mut starved = 0;
    for _ in 0..90 {
        engine.step();
        starved += engine.today().deaths[0][0] + engine.today().deaths[1][0];
    }
    assert!(engine.animals().is_empty());
    assert!(starved > 120, "{starved}");
}

#[test]
fn wolves_without_prey_starve() {
    let mut engine = Engine::new(config("meadow", 0, 0, 10)).unwrap();
    // Small prey slows starvation but cannot feed a wolf.
    let mut starved = 0;
    for _ in 0..720 {
        engine.step();
        starved += engine.today().deaths[Species::Wolf as usize][0];
    }
    // Background death takes the odd one first.
    assert!(starved >= 8, "{starved}");
}

#[test]
fn energy_is_only_moved_or_lost() {
    let mut engine = Engine::new(config("meadow", 150, 30, 6)).unwrap();
    let total = |e: &Engine| e.animals().iter().map(|a| a.energy).sum::<f64>();
    let (mut births, mut kills) = (0, 0);
    for day in 0..720 {
        let before = total(&engine);
        engine.step();
        let stats = engine.today();
        let flow = &stats.energy;
        assert!(flow.grazed >= 0.0 && flow.hunted >= 0.0 && flow.spent >= 0.0);
        let gained = flow.grazed + flow.hunted + flow.foraged + flow.arrived;
        let expected = before + gained - flow.spent - flow.lost_at_death;
        assert!((total(&engine) - expected).abs() < 1e-6, "day {day}");
        let meat = engine.params().edible_share * engine.params().meat_energy;
        let prey_energy = [0, 1]
            .map(|s| f64::from(stats.deaths[s][1]) * engine.params().animals[s].mass * meat)
            .iter()
            .sum::<f64>();
        assert!(flow.hunted <= prey_energy + 1e-9, "day {day}");
        births += stats.births.iter().sum::<u32>();
        kills += stats.deaths[0][1] + stats.deaths[1][1];
    }
    assert!(
        births > 0 && kills > 0,
        "scenario must cover birth and predation"
    );
}

#[test]
fn counts_change_only_by_births_and_deaths() {
    let mut engine = Engine::new(config("meadow", 150, 30, 6)).unwrap();
    for day in 0..400 {
        let before = Species::ALL.map(|s| count(&engine, s) as i64);
        engine.step();
        for (i, species) in Species::ALL.into_iter().enumerate() {
            let born = i64::from(engine.today().births[i]);
            let died: i64 = engine.today().deaths[i].iter().map(|&d| i64::from(d)).sum();
            assert_eq!(
                count(&engine, species) as i64,
                before[i] + born + i64::from(engine.today().arrived[i]) - died,
                "day {day}"
            );
        }
    }
}

#[test]
fn nobody_leaves_land_or_outruns_their_speed() {
    let mut engine = Engine::new(config("meadow", 150, 30, 6)).unwrap();
    let grid = Grid::new(32);
    let speeds: Vec<u32> = engine.params().animals.iter().map(|p| p.speed).collect();
    let speed = |a: &Animal| speeds[a.species as usize];
    for _ in 0..200 {
        let before: HashMap<u32, u32> = engine.animals().iter().map(|a| (a.id, a.cell)).collect();
        engine.step();
        for a in engine.animals() {
            assert!(engine.world().terrain[a.cell as usize].passable());
            assert!(
                (0.0..=engine.params().animals[a.species as usize].energy_max).contains(&a.energy)
            );
            if let Some(&from) = before.get(&a.id) {
                assert!(grid.distance(from as usize, a.cell as usize) <= speed(a));
            }
        }
    }
}

#[test]
fn a_rabbit_runs_from_a_wolf() {
    let engine = meadow();
    let grid = Grid::new(32);
    let cell = CENTER;
    let wolf = cell + 2;
    // A full wolf wanders instead of hunting.
    let animals = json!([
        animal(1, Species::Rabbit, cell, 9.0),
        animal(2, Species::Wolf, wolf, 390.0)
    ]);
    let mut engine = with_animals(&engine, animals).unwrap();
    engine.step();
    let rabbit = engine.animals().iter().find(|a| a.id == 1).unwrap();
    assert!(grid.distance(rabbit.cell as usize, wolf) >= 3);
}

#[test]
fn a_hungry_wolf_closes_in_and_kills() {
    let engine = meadow();
    let cell = CENTER;
    let mut kills = 0;
    for id in 1..=400 {
        let animals = json!([
            animal(id, Species::Deer, cell, 30.0),
            animal(id + 100, Species::Wolf, cell + 4, 50.0)
        ]);
        let mut state: Value = serde_json::from_str(&engine.save()).unwrap();
        state["animals"] = animals;
        state["nextId"] = json!(1000);
        state["rng"]["animals"]["state"] = json!(id);
        let mut trial = Engine::load(&state.to_string()).unwrap();
        trial.step();
        kills += trial.today().deaths[1][1];
        if trial.today().deaths[1][1] == 1 {
            let wolf = &trial.animals()[0];
            assert!(wolf.energy > 50.0, "a deer refills the wolf");
        }
    }
    assert!(kills > 0, "an adjacent weak deer is killed sometimes");
}

#[test]
fn a_wolf_can_catch_several_rabbits_a_day_but_not_more_than_its_attempts() {
    let engine = meadow();
    let cell = CENTER;
    let mut most = 0;
    for id in 1..=40 {
        let mut animals: Vec<Value> = (1..=20)
            .map(|n| animal(n, Species::Rabbit, cell, 1.0))
            .collect();
        animals.push(animal(500, Species::Wolf, cell, 10.0));
        let mut state: Value = serde_json::from_str(&engine.save()).unwrap();
        state["animals"] = json!(animals);
        state["nextId"] = json!(1000);
        state["rng"]["animals"]["state"] = json!(id);
        let mut trial = Engine::load(&state.to_string()).unwrap();
        trial.step();
        most = most.max(trial.today().deaths[0][1]);
    }
    assert!(
        most > 1 && most <= engine.params().animals[Species::Wolf as usize].attacks,
        "{most}"
    );
}

#[test]
fn grazing_takes_grass_from_the_cell() {
    let engine = Engine::new(config("meadow", 0, 0, 0)).unwrap();
    let rich = (0..32 * 32)
        .filter(|&c| engine.world().terrain[c].passable())
        .max_by(|&a, &b| engine.world().grass[a].total_cmp(&engine.world().grass[b]))
        .unwrap();
    let mut empty = with_animals(&engine, json!([])).unwrap();
    let mut grazed = with_animals(&engine, json!([animal(1, Species::Deer, rich, 100.0)])).unwrap();
    empty.step();
    grazed.step();
    let left = f64::from(empty.world().grass[rich]);
    let eaten = left - f64::from(grazed.world().grass[rich]);
    let p = grazed.params();
    let available = left - p.animals[1].residual;
    let ration = p.animals[1].intake * available / (available + p.grass_half);
    assert!(
        (eaten - ration).abs() < 1e-5,
        "expected {ration}, got {eaten}"
    );
    assert!((grazed.today().energy.grazed - ration * p.grass_energy).abs() < 1e-9);
}

#[test]
fn rejects_impossible_animals() {
    let engine = Engine::new(config("meadow", 0, 0, 0)).unwrap();
    let land = engine
        .world()
        .terrain
        .iter()
        .position(|t| t.passable())
        .unwrap();
    let water = engine
        .world()
        .terrain
        .iter()
        .position(|&t| t == Terrain::Sea)
        .unwrap();
    let rejected = |animals: Value| with_animals(&engine, animals).is_err();
    assert!(!rejected(json!([animal(1, Species::Rabbit, land, 5.0)])));
    assert!(rejected(json!([animal(1, Species::Rabbit, water, 5.0)])));
    assert!(rejected(json!([animal(1, Species::Rabbit, 32 * 32, 5.0)])));
    assert!(rejected(json!([animal(1, Species::Rabbit, land, 11.0)])));
    assert!(rejected(json!([animal(1, Species::Rabbit, land, -1.0)])));
    assert!(rejected(json!([animal(1000, Species::Rabbit, land, 5.0)])));
    let twin = animal(1, Species::Rabbit, land, 5.0);
    assert!(rejected(json!([twin, twin])));
}

/// Births in one spring day among `count` well-fed adults on one cell, over 200 random streams.
fn births(species: Species, energy: f64, count: u32) -> u32 {
    let mut state: Value = serde_json::from_str(&meadow().save()).unwrap();
    state["animals"] = (1..=count)
        .map(|id| {
            let mut a = animal(id, species, CENTER, energy);
            a["cooldown"] = json!(0);
            a
        })
        .collect();
    state["nextId"] = json!(1000);
    (1..=200)
        .map(|stream| {
            state["rng"]["animals"]["state"] = json!(stream);
            let mut trial = Engine::load(&state.to_string()).unwrap();
            trial.step();
            trial.today().births[species as usize]
        })
        .sum()
}

#[test]
fn crowded_animals_do_not_breed() {
    // Five above the limit, so that a death earlier the same day cannot make room.
    for (species, p) in Species::ALL
        .into_iter()
        .zip(Params::default().animals)
        .take(3)
    {
        let limit = p.crowd.1;
        assert!(
            births(species, p.energy_max * 0.99, limit) > 0,
            "{species:?}"
        );
        assert_eq!(
            births(species, p.energy_max * 0.99, limit + 5),
            0,
            "{species:?}"
        );
    }
}

#[test]
fn deer_and_rabbits_do_better_without_wolves() {
    let mean = |wolves| {
        let mut engine = Engine::new(Config {
            animals: vec![4000, 300, wolves],
            disaster_rate: 0.0,
            ..Config::default()
        })
        .unwrap();
        for _ in 0..720 {
            engine.step();
        }
        let rows = engine.drain_metrics();
        [0, 1].map(|s| rows[360..].iter().map(|r| r.counts[s]).sum::<u32>() / 361)
    };
    let (with, without) = (mean(12), mean(0));
    assert!(without[0] > with[0], "rabbits {with:?} {without:?}");
    assert!(without[1] > with[1], "deer {with:?} {without:?}");
}
