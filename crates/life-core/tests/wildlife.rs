use life_core::{Command, Config, Engine, Species, Terrain};

fn empty(seed: &str) -> Engine {
    Engine::new(Config {
        seed: seed.into(),
        size: 96,
        animals: Vec::new(),
        disaster_rate: 0.0,
        ..Config::default()
    })
    .unwrap()
}

fn find(engine: &Engine, terrain: Terrain) -> u32 {
    let cells = &engine.world().terrain;
    cells.iter().position(|&t| t == terrain).unwrap() as u32
}

fn run(engine: &mut Engine, days: u32) {
    (0..days).for_each(|_| engine.step());
}

#[test]
fn there_are_at_least_fifteen_new_species() {
    assert!(Species::ALL.len() >= 18);
}

#[test]
fn every_species_starts_in_its_own_habitat_and_stays_there() {
    let mut engine = Engine::new(Config {
        size: 96,
        ..Config::default()
    })
    .unwrap();
    run(&mut engine, 100);
    for a in engine.animals() {
        let terrain = engine.world().terrain[a.cell as usize];
        assert!(
            engine.can_live(a.species, terrain),
            "{:?} on {terrain:?}",
            a.species
        );
    }
}

#[test]
fn fish_cannot_be_released_on_land() {
    let mut engine = empty("fish");
    let land = find(&engine, Terrain::Grassland);
    let sea = find(&engine, Terrain::Sea);
    let spawn = |cell| Command::Spawn {
        species: Species::Herring,
        count: 5,
        cell,
    };
    assert!(engine.apply(spawn(land)).is_err());
    assert!(engine.apply(spawn(sea)).is_ok());
}

#[test]
fn storks_leave_for_winter_and_frogs_and_bears_sleep() {
    let mut engine = empty("season");
    let marsh = find(&engine, Terrain::Marsh);
    for species in [Species::Stork, Species::Bear] {
        let spawn = Command::Spawn {
            species,
            count: 3,
            cell: marsh,
        };
        engine.apply(spawn).unwrap();
    }
    assert!(!engine.dormant(Species::Stork));
    run(&mut engine, 280);
    assert!(engine.dormant(Species::Stork));
    assert!(engine.dormant(Species::Bear));
    assert!(engine.dormant(Species::Frog));
    assert!(!engine.dormant(Species::Wolf));
}

#[test]
fn foxes_eat_rabbits() {
    let mut engine = empty("fox");
    let cell = find(&engine, Terrain::Grassland);
    for (species, count) in [(Species::Rabbit, 100), (Species::Fox, 6)] {
        engine
            .apply(Command::Spawn {
                species,
                count,
                cell,
            })
            .unwrap();
    }
    let mut eaten = 0;
    for _ in 0..30 {
        engine.step();
        eaten += engine.today().deaths[Species::Rabbit as usize][1];
    }
    assert!(eaten > 0);
}

#[test]
fn a_lost_species_returns_from_outside_the_next_spring() {
    let mut counts = vec![0; Species::ALL.len()];
    counts[Species::Otter as usize] = 1;
    let mut engine = Engine::new(Config {
        size: 96,
        animals: counts,
        disaster_rate: 0.0,
        ..Config::default()
    })
    .unwrap();
    run(&mut engine, 360);
    let otters = engine
        .animals()
        .iter()
        .filter(|a| a.species == Species::Otter);
    assert!(otters.count() >= 2);
    // Never for a species the world did not start with.
    assert!(engine.animals().iter().all(|a| a.species == Species::Otter));
}

#[test]
fn hunters_rarely_bother_with_a_very_rare_prey() {
    // Ten foxes among three rabbits, over many days of hunting.
    let mut engine = empty("rare");
    let cell = find(&engine, Terrain::Grassland);
    for (species, count) in [(Species::Rabbit, 3), (Species::Fox, 10)] {
        engine
            .apply(Command::Spawn {
                species,
                count,
                cell,
            })
            .unwrap();
    }
    let mut eaten = 0;
    for _ in 0..20 {
        engine.step();
        eaten += engine.today().deaths[Species::Rabbit as usize][1];
    }
    assert!(eaten <= 1, "{eaten}");
}

/// Mean daily rabbits, deer and wolves in years six to ten of a 96 island.
fn small_island(seed: u32) -> [usize; 3] {
    let default = Config::default();
    let animals = default.animals.iter().map(|&n| n.div_ceil(4)).collect();
    let mut engine = Engine::new(Config {
        seed: seed.to_string(),
        size: 96,
        animals,
        ..default
    })
    .unwrap();
    run(&mut engine, 1800);
    let mut total = [0; 3];
    for _ in 0..1800 {
        engine.step();
        for a in engine.animals() {
            if let Some(n) = total.get_mut(a.species as usize) {
                *n += 1;
            }
        }
    }
    total.map(|n| n / 1800)
}

#[test]
fn the_small_island_keeps_its_rabbits_deer_and_hunters() {
    let runs = std::thread::scope(|scope| {
        let handles = [0, 1, 2, 3].map(|seed| scope.spawn(move || small_island(seed)));
        handles.map(|h| h.join().unwrap())
    });
    // Single islands vary widely, so the average of four is checked.
    let [rabbits, deer, wolves] = [0, 1, 2].map(|i| runs.iter().map(|r| r[i]).sum::<usize>() / 4);
    assert!(rabbits >= 100, "rabbits {rabbits} {runs:?}");
    assert!(deer >= 10, "deer {deer} {runs:?}");
    assert!(wolves >= 5, "wolves {wolves} {runs:?}");
}
