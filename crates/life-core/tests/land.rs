use life_core::climate::{Season, bucket, rain, temperature};
use life_core::grass::{grow, temperature_factor, water_factor};
use life_core::{Config, Engine, Grid, Params, Rng, Terrain};

fn close(a: f64, b: f64) -> bool {
    (a - b).abs() < 1e-9
}

fn engine(size: u16, seed: &str, rain_mult: f64) -> Engine {
    Engine::new(Config {
        seed: seed.into(),
        size,
        rabbits: 0,
        deer: 0,
        wolves: 0,
        rain_mult,
        ..Config::default()
    })
    .unwrap()
}

#[test]
fn hex_neighbours_are_symmetric_and_adjacent() {
    let grid = Grid::new(32);
    for cell in 0..grid.cells() {
        let neighbours: Vec<usize> = grid.neighbours(cell).collect();
        assert!((2..=6).contains(&neighbours.len()));
        for n in neighbours {
            assert!(grid.neighbours(n).any(|back| back == cell));
            assert_eq!(grid.distance(cell, n), 1);
        }
    }
    assert_eq!(grid.neighbours(33).count(), 6);
}

#[test]
fn hex_distance_matches_walking() {
    let grid = Grid::new(32);
    let start = 16 * 32 + 16;
    let mut steps = vec![u32::MAX; grid.cells()];
    let mut queue = std::collections::VecDeque::from([start]);
    steps[start] = 0;
    while let Some(cell) = queue.pop_front() {
        for n in grid.neighbours(cell) {
            if steps[n] == u32::MAX {
                steps[n] = steps[cell] + 1;
                queue.push_back(n);
            }
        }
    }
    for (cell, &walked) in steps.iter().enumerate() {
        assert_eq!(grid.distance(start, cell), walked);
        assert_eq!(grid.distance(cell, start), walked);
    }
}

#[test]
fn every_seed_gives_mostly_soil_and_some_water() {
    for size in [32, 64, 96] {
        for seed in 0..50 {
            let engine = engine(size, &seed.to_string(), 1.0);
            let terrain = &engine.world().terrain;
            let count = |kind| terrain.iter().filter(|&&t| t == kind).count();
            let soil = count(Terrain::Soil) as f64 / terrain.len() as f64;
            assert!((0.5..=0.95).contains(&soil), "{size}/{seed}: soil {soil}");
            assert!(count(Terrain::Water) > 0, "{size}/{seed}: no water");
        }
    }
}

#[test]
fn temperature_response_of_grass() {
    for (t, factor) in [
        (4.0, 0.0),
        (10.0, 0.5),
        (15.0, 1.0),
        (25.0, 1.0),
        (30.0, 0.5),
        (36.0, 0.0),
    ] {
        assert!(close(temperature_factor(t), factor), "{t} C");
    }
    assert!(close(water_factor(25.0), 0.5));
    assert!(close(water_factor(80.0), 1.0));
}

#[test]
fn summer_is_warmest_and_winter_coldest() {
    let p = Params::default();
    let mean = |s: u32| {
        (s * 90..(s + 1) * 90)
            .map(|d| temperature(d, 0.5, 0.0, &p))
            .sum::<f64>()
            / 90.0
    };
    let (spring, summer, autumn, winter) = (mean(0), mean(1), mean(2), mean(3));
    assert!(summer > spring + 5.0 && summer > autumn + 5.0);
    assert!(winter < spring - 5.0 && winter < autumn - 5.0);
    assert!(close(
        temperature(0, 1.0, 2.0, &p),
        temperature(0, 0.5, 0.0, &p) - 3.0 + 2.0
    ));
    assert_eq!(Season::of(89), Season::Spring);
    assert_eq!(Season::of(90), Season::Summer);
    assert_eq!(Season::of(360 + 270), Season::Winter);
}

#[test]
fn mean_rain_matches_probability_times_depth() {
    let p = Params::default();
    let mut rng = Rng::new("rain", 2);
    let days = 100_000;
    let total: f64 = (0..days)
        .map(|_| rain(&mut rng, Season::Spring, 1.0, &p))
        .sum();
    let expected = 0.35 * 8.0;
    assert!((total / f64::from(days) - expected).abs() < 0.03 * expected);
    assert!(close(rain(&mut rng, Season::Spring, 0.0, &p), 0.0));
}

#[test]
fn soil_water_stays_in_range_and_shores_stay_moist() {
    let p = Params::default();
    assert!(close(
        bucket(50.0, 20.0, 0.0, false, &p),
        50.0 - 0.15 * 20.0 * 0.5
    ));
    assert!(close(bucket(50.0, -5.0, 0.0, false, &p), 50.0));
    assert!(close(bucket(95.0, 0.0, 40.0, false, &p), 100.0));
    assert!(close(bucket(0.0, 30.0, 0.0, true, &p), 60.0));
}

#[test]
fn grass_alone_approaches_capacity() {
    let p = Params::default();
    let mut g = 0.0;
    for _ in 0..360 {
        g = grow(g, 8.0, 20.0, 80.0, &p);
        assert!((0.0..=8.0).contains(&g));
    }
    assert!(g > 0.99 * 8.0, "{g}");
}

#[test]
fn grass_respects_zero_and_tiny_capacity() {
    let p = Params::default();
    assert!(close(grow(0.0, 0.0, 20.0, 80.0, &p), 0.0));
    let mut g = 0.0;
    for _ in 0..1000 {
        g = grow(g, 0.05, 20.0, 80.0, &p);
        assert!((0.0..=0.05).contains(&g));
    }
}

#[test]
fn a_world_without_rain_loses_its_grass() {
    let mut world = engine(32, "meadow", 0.0);
    let grid = Grid::new(32);
    let inland: Vec<usize> = (0..grid.cells())
        .filter(|&c| world.world().terrain[c] == Terrain::Soil)
        .filter(|&c| {
            grid.neighbours(c)
                .all(|n| world.world().terrain[n] != Terrain::Water)
        })
        .collect();
    let biomass = |e: &Engine| inland.iter().map(|&c| e.world().grass[c]).sum::<f64>();
    let start = biomass(&world);
    assert!(start > 0.0);
    for _ in 0..5 * 360 {
        world.step();
    }
    let end = biomass(&world);
    assert!(end >= 0.0 && end < 0.01 * start, "{start} -> {end}");
}

#[test]
fn a_default_world_keeps_its_grass() {
    let mut world = engine(32, "meadow", 1.0);
    let biomass = |e: &Engine| e.world().grass.iter().sum::<f64>();
    let start = biomass(&world);
    for _ in 0..5 * 360 {
        world.step();
    }
    let after_winter = biomass(&world);
    for _ in 0..120 {
        world.step();
    }
    let midsummer = biomass(&world);
    assert!(after_winter > 0.2 * start, "{start} -> {after_winter}");
    assert!(midsummer > 1.8 * start, "{start} -> {midsummer}");
    for (cell, &g) in world.world().grass.iter().enumerate() {
        let soil = world.world().terrain[cell] == Terrain::Soil;
        assert!(soil || g == 0.0);
    }
}
