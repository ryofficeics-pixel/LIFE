use life_core::{Command, Config, Engine, Stage, Terrain};

/// A camp on grassland near the sea.
fn camp(seed: &str) -> Engine {
    let mut engine = Engine::new(Config {
        seed: seed.into(),
        size: 96,
        disaster_rate: 0.0,
        ..Config::default()
    })
    .unwrap();
    let grid = life_core::Grid::new(96);
    let terrain = &engine.world().terrain;
    let cell = (0..grid.cells())
        .filter(|&c| terrain[c] == Terrain::Grassland)
        .min_by_key(|&c| {
            (0..grid.cells())
                .filter(|&s| terrain[s] == Terrain::Sea)
                .map(|s| grid.distance(c, s))
                .min()
        })
        .unwrap() as u32;
    engine.apply(Command::Settle { cell }).unwrap();
    engine
}

fn built(engine: &Engine, terrain: Terrain) -> usize {
    let cells = engine.world().terrain.iter();
    cells.filter(|&&t| t == terrain).count()
}

#[test]
fn a_camp_grows_farms_plants_and_builds_a_port() {
    let mut engine = camp("life");
    for _ in 0..3600 {
        engine.step();
    }
    let town = &engine.settlements()[0];
    assert_eq!(town.stage, Stage::PortTown, "{town:?}");
    assert!(built(&engine, Terrain::Field) > 0);
    assert!(built(&engine, Terrain::Plantation) > 0);
    assert!(built(&engine, Terrain::Port) > 0);
    assert!(town.people > 100.0);
}

#[test]
fn a_camp_on_water_is_refused() {
    let mut engine = camp("life");
    let sea = engine
        .world()
        .terrain
        .iter()
        .position(|&t| t == Terrain::Sea)
        .unwrap() as u32;
    assert!(engine.apply(Command::Settle { cell: sea }).is_err());
}

#[test]
fn a_settlement_survives_saving() {
    let mut engine = camp("life");
    for _ in 0..400 {
        engine.step();
    }
    let mut copy = Engine::load(&engine.save()).unwrap();
    for _ in 0..100 {
        engine.step();
        copy.step();
    }
    assert_eq!(engine.save(), copy.save());
}
