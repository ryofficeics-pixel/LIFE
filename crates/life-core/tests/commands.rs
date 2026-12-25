use life_core::{Command, Config, Engine, Grid, Species, Terrain};

fn engine() -> Engine {
    Engine::new(Config {
        seed: "meadow".into(),
        size: 32,
        animals: vec![100, 20, 4],
        disaster_rate: 0.0,
        ..Config::default()
    })
    .unwrap()
}

fn first(engine: &Engine, terrain: Terrain) -> u32 {
    engine
        .world()
        .terrain
        .iter()
        .position(|&t| t == terrain)
        .unwrap() as u32
}

fn wolves(engine: &Engine) -> usize {
    engine
        .animals()
        .iter()
        .filter(|a| a.species == Species::Wolf)
        .count()
}

#[test]
fn spawn_adds_adults_at_the_cell() {
    let mut engine = engine();
    let cell = first(&engine, Terrain::Grassland);
    engine
        .apply(Command::Spawn {
            species: Species::Wolf,
            count: 10,
            cell,
        })
        .unwrap();
    assert_eq!(wolves(&engine), 14);
    assert!(
        engine
            .animals()
            .iter()
            .rev()
            .take(10)
            .all(|a| a.cell == cell)
    );
    assert!(Engine::load(&engine.save()).is_ok());
}

#[test]
fn refused_commands_change_nothing() {
    let mut engine = engine();
    let before = engine.save();
    let (soil, water) = (
        first(&engine, Terrain::Grassland),
        first(&engine, Terrain::Sea),
    );
    let spawn = |count, cell| Command::Spawn {
        species: Species::Rabbit,
        count,
        cell,
    };
    let climate = |temp_offset, rain_mult| Command::Climate {
        temp_offset,
        rain_mult,
    };
    let refused = [
        spawn(1, water),
        spawn(1, 32 * 32),
        spawn(0, soil),
        spawn(50_000, soil),
        climate(11.0, 1.0),
        climate(f64::NAN, 1.0),
        climate(0.0, -0.1),
        Command::Paint {
            cell: 32 * 32,
            radius: 0,
            terrain: Terrain::Lake,
        },
        Command::Paint {
            cell: soil,
            radius: 4,
            terrain: Terrain::Lake,
        },
    ];
    for command in refused {
        let text = format!("{command:?}");
        assert!(engine.apply(command).is_err(), "{text}");
        assert_eq!(engine.save(), before, "{text}");
    }
}

#[test]
fn painting_moves_everyone_to_land() {
    let mut engine = engine();
    let grid = Grid::new(32);
    let count = engine.animals().len();
    for cell in (0..32 * 32).step_by(7) {
        // Refused once it would remove the last walkable cell.
        let _ = engine.apply(Command::Paint {
            cell,
            radius: 1,
            terrain: if cell % 2 == 0 {
                Terrain::Lake
            } else {
                Terrain::Mountain
            },
        });
        assert_eq!(engine.animals().len(), count);
        for a in engine.animals() {
            assert!(engine.world().terrain[a.cell as usize].passable());
        }
    }
    assert!(engine.world().terrain.iter().any(|t| t.passable()));
    for cell in 0..grid.cells() {
        assert!(
            engine.world().terrain[cell] != Terrain::Mountain || engine.world().grass[cell] == 0.0
        );
    }
    engine.step();
    assert!(Engine::load(&engine.save()).is_ok());
}

#[test]
fn painting_the_last_land_is_refused() {
    let mut engine = engine();
    let mut refused = 0;
    for cell in 0..32 * 32 {
        let paint = Command::Paint {
            cell,
            radius: 0,
            terrain: Terrain::Mountain,
        };
        refused += u32::from(engine.apply(paint).is_err());
    }
    assert_eq!(refused, 1);
    assert_eq!(
        engine
            .world()
            .terrain
            .iter()
            .filter(|t| t.passable())
            .count(),
        1
    );
}

#[test]
fn climate_change_reaches_grass() {
    let mut normal = engine();
    let mut frozen = engine();
    frozen
        .apply(Command::Climate {
            temp_offset: -10.0,
            rain_mult: 0.0,
        })
        .unwrap();
    for _ in 0..90 {
        normal.step();
        frozen.step();
    }
    let grass = |e: &Engine| e.world().grass.iter().map(|&g| f64::from(g)).sum::<f64>();
    assert!(grass(&frozen) < 0.8 * grass(&normal));
}

#[test]
fn config_and_log_replay_the_run() {
    let mut original = engine();
    let soil = first(&original, Terrain::Grassland);
    let script = [
        (
            3,
            Command::Spawn {
                species: Species::Deer,
                count: 5,
                cell: soil,
            },
        ),
        (
            3,
            Command::Climate {
                temp_offset: 2.0,
                rain_mult: 0.5,
            },
        ),
        (
            40,
            Command::Paint {
                cell: 500,
                radius: 2,
                terrain: Terrain::Lake,
            },
        ),
        (
            90,
            Command::Paint {
                cell: 500,
                radius: 1,
                terrain: Terrain::Grassland,
            },
        ),
    ];
    for day in 0..150 {
        for (_, command) in script.iter().filter(|(at, _)| *at == day) {
            original.apply(command.clone()).unwrap();
        }
        original.step();
    }
    let mut replay = Engine::new(original.config().clone()).unwrap();
    for day in 0..150 {
        for entry in original.command_log().iter().filter(|e| e.day == day) {
            replay.apply(entry.command.clone()).unwrap();
        }
        replay.step();
    }
    assert_eq!(original.command_log().len(), 4);
    assert_eq!(replay.save(), original.save());
}
