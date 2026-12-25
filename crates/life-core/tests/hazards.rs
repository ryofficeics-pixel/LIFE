use life_core::{Command, Config, Disaster, Engine, Terrain};

fn world(rate: f64) -> Engine {
    Engine::new(Config {
        size: 96,
        disaster_rate: rate,
        ..Config::default()
    })
    .unwrap()
}

fn grass(engine: &Engine) -> f64 {
    let cells = engine.world().terrain.iter().zip(&engine.world().grass);
    cells
        .filter(|(t, _)| t.passable())
        .map(|(_, &g)| f64::from(g))
        .sum()
}

#[test]
fn every_disaster_can_be_triggered_and_ends() {
    for kind in Disaster::ALL {
        let mut engine = world(0.0);
        let cell = engine
            .world()
            .terrain
            .iter()
            .position(|&t| t == Terrain::Grassland)
            .unwrap() as u32;
        engine.apply(Command::Disaster { kind, cell }).unwrap();
        for _ in 0..400 {
            engine.step();
        }
        assert!(engine.active_disasters().is_empty(), "{kind:?}");
    }
}

#[test]
fn a_wildfire_burns_grass() {
    let (mut burnt, mut calm) = (world(0.0), world(0.0));
    let cell = burnt
        .world()
        .terrain
        .iter()
        .position(|&t| t == Terrain::Grassland)
        .unwrap() as u32;
    let kind = Disaster::Wildfire;
    burnt.apply(Command::Disaster { kind, cell }).unwrap();
    for _ in 0..10 {
        burnt.step();
        calm.step();
    }
    assert!(grass(&burnt) < grass(&calm));
}

#[test]
fn random_disasters_are_reproducible_and_can_be_off() {
    let run = |rate| {
        let mut engine = world(rate);
        for _ in 0..720 {
            engine.step();
        }
        engine.save()
    };
    assert_eq!(run(2.0), run(2.0));
    let mut quiet = world(0.0);
    for _ in 0..720 {
        quiet.step();
        assert!(quiet.active_disasters().is_empty());
    }
}
