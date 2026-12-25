use life_core::{Command, Config, Engine, Event, EventRow, Params, Species, Terrain};

fn engine(rabbits: u32, deer: u32, wolves: u32) -> Engine {
    Engine::new(Config {
        seed: "meadow".into(),
        size: 32,
        animals: vec![rabbits, deer, wolves],
        disaster_rate: 0.0,
        ..Config::default()
    })
    .unwrap()
}

/// Wolves that cannot live on small prey, so they starve on schedule.
fn starving_wolves(wolves: u32) -> Engine {
    let mut params = Params::default();
    params.animals[Species::Wolf as usize].insects = 0.0;
    let config = Config {
        seed: "meadow".into(),
        size: 32,
        animals: vec![0, 0, wolves],
        disaster_rate: 0.0,
        ..Config::default()
    };
    Engine::with_params(config, params).unwrap()
}

fn run(engine: &mut Engine, days: u32) -> Vec<EventRow> {
    for _ in 0..days {
        engine.step();
    }
    engine.drain_events()
}

fn land(engine: &Engine) -> u32 {
    engine
        .world()
        .terrain
        .iter()
        .position(|t| t.passable())
        .unwrap() as u32
}

#[test]
fn one_row_per_day_starting_at_zero() {
    let mut engine = engine(100, 20, 4);
    run(&mut engine, 30);
    let rows = engine.drain_metrics();
    assert_eq!(
        rows.iter().map(|r| r.day).collect::<Vec<_>>(),
        (0..=30).collect::<Vec<_>>()
    );
    assert_eq!(rows[0].counts[..3], [100, 20, 4]);
    assert!(rows[0].births.iter().all(|&b| b == 0));
    assert!(engine.drain_metrics().is_empty());
}

#[test]
fn rows_match_the_world() {
    let mut engine = engine(100, 20, 4);
    run(&mut engine, 10);
    let row = engine.drain_metrics().pop().unwrap();
    let counts =
        Species::ALL.map(|s| engine.animals().iter().filter(|a| a.species == s).count() as u32);
    assert_eq!(row.counts, counts);
    let mass =
        f64::from(counts[0]) * 2.0 + f64::from(counts[1]) * 80.0 + f64::from(counts[2]) * 40.0;
    assert!((row.animal_biomass - mass).abs() < 1e-9);
    let land = engine.world().terrain.iter().zip(&engine.world().grass);
    let grass: f64 = land
        .filter(|(t, _)| t.passable())
        .map(|(_, &g)| f64::from(g))
        .sum();
    assert!((row.grass - grass).abs() < 1e-6);
    assert_eq!(row.deaths, engine.today().deaths);
}

#[test]
fn diversity_is_zero_for_one_species_and_ln3_for_an_even_mix() {
    let row = |e: &mut Engine| e.drain_metrics().pop().unwrap();
    let even = row(&mut engine(10, 10, 10));
    assert!((even.shannon - 3.0_f64.ln()).abs() < 1e-9);
    assert_eq!(even.groups, 4);
    let single = row(&mut engine(10, 0, 0));
    assert_eq!(single.shannon, 0.0);
    assert_eq!(single.groups, 2);
    let none = row(&mut engine(0, 0, 0));
    assert_eq!(none.shannon, 0.0);
    assert_eq!(none.groups, 1);
}

#[test]
fn extinction_fires_once() {
    let mut engine = starving_wolves(5);
    let events = run(&mut engine, 200);
    let gone = |e: &&EventRow| {
        matches!(
            e.event,
            Event::Extinction {
                species: Species::Wolf
            }
        )
    };
    assert_eq!(events.iter().filter(gone).count(), 1);
    assert_eq!(
        events
            .iter()
            .filter(|e| matches!(e.event, Event::Extinction { .. }))
            .count(),
        1
    );
}

#[test]
fn seasons_are_announced_once_each() {
    let mut engine = engine(0, 0, 0);
    let events = run(&mut engine, 360);
    let days: Vec<u32> = events
        .iter()
        .filter(|e| matches!(e.event, Event::Season { .. }))
        .map(|e| e.day)
        .collect();
    assert_eq!(days, [90, 180, 270, 360]);
}

#[test]
fn drought_fires_once_and_again_after_recovery() {
    let mut engine = engine(0, 0, 0);
    let climate = |temp_offset, rain_mult| Command::Climate {
        temp_offset,
        rain_mult,
    };
    let droughts = |events: Vec<EventRow>| {
        events
            .iter()
            .filter(|e| matches!(e.event, Event::Drought { .. }))
            .count()
    };
    engine.apply(climate(10.0, 0.0)).unwrap();
    assert_eq!(droughts(run(&mut engine, 200)), 1);
    engine.apply(climate(0.0, 2.0)).unwrap();
    assert_eq!(droughts(run(&mut engine, 60)), 0);
    engine.apply(climate(10.0, 0.0)).unwrap();
    assert_eq!(droughts(run(&mut engine, 300)), 1);
}

#[test]
fn a_crash_fires_when_a_population_halves() {
    let mut engine = starving_wolves(40);
    let events = run(&mut engine, 200);
    let first = events
        .iter()
        .find(|e| matches!(e.event, Event::Crash { .. }))
        .expect("starving wolves crash");
    let Event::Crash { species, from, to } = first.event else {
        unreachable!()
    };
    assert_eq!(species, Species::Wolf);
    assert!(from >= 10 && to * 2 <= from);
}

#[test]
fn additions_are_interventions_not_surges() {
    let mut engine = engine(20, 0, 0);
    run(&mut engine, 5);
    let cell = land(&engine);
    engine
        .apply(Command::Spawn {
            species: Species::Rabbit,
            count: 200,
            cell,
        })
        .unwrap();
    let events = run(&mut engine, 1);
    assert!(
        events
            .iter()
            .any(|e| e.day == 5 && matches!(e.event, Event::Intervention { .. }))
    );
    assert!(
        !events
            .iter()
            .any(|e| matches!(e.event, Event::Surge { .. }))
    );
}

#[test]
fn resuming_does_not_repeat_or_lose_events() {
    let mut whole = engine(100, 20, 30);
    let mut expected = run(&mut whole, 100);
    expected.extend(run(&mut whole, 200));
    let mut first = engine(100, 20, 30);
    let mut actual = run(&mut first, 100);
    let mut second = Engine::load(&first.save()).unwrap();
    assert!(second.drain_metrics().is_empty());
    actual.extend(run(&mut second, 200));
    assert_eq!(actual, expected);
}

#[test]
fn painting_is_logged_as_an_intervention() {
    let mut engine = engine(0, 0, 0);
    let command = Command::Paint {
        cell: 40,
        radius: 0,
        terrain: Terrain::Lake,
    };
    engine.apply(command.clone()).unwrap();
    assert_eq!(
        engine.drain_events(),
        [EventRow {
            day: 0,
            event: Event::Intervention { command }
        }]
    );
}

#[test]
fn inspecting_a_cell_reports_land_and_animals() {
    let mut engine = engine(0, 0, 0);
    let cell = land(&engine);
    engine
        .apply(Command::Spawn {
            species: Species::Deer,
            count: 2,
            cell,
        })
        .unwrap();
    let report = engine.inspect(cell).unwrap();
    assert_eq!(report.terrain, engine.world().terrain[cell as usize]);
    assert!(report.grass <= report.capacity);
    assert_eq!(report.animals.len(), 2);
    assert_eq!(report.animals[0].energy_max, 300.0);
    assert!(report.animals[0].mature);
    assert!(engine.inspect(32 * 32).is_none());
}
