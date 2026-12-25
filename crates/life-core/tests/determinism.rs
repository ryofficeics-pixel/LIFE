use life_core::{Config, Engine};

fn config(seed: &str) -> Config {
    Config {
        seed: seed.into(),
        size: 32,
        ..Config::default()
    }
}

fn run(engine: &mut Engine, days: u32) {
    for _ in 0..days {
        engine.step();
    }
}

#[test]
fn same_seed_same_world() {
    let a = Engine::new(config("meadow")).unwrap();
    let b = Engine::new(config("meadow")).unwrap();
    assert_eq!(a.save(), b.save());
}

#[test]
fn other_seed_differs() {
    let a = Engine::new(config("meadow")).unwrap();
    let b = Engine::new(config("forest")).unwrap();
    assert_ne!(a.world().elevation, b.world().elevation);
}

#[test]
fn thousand_days_twice_equal() {
    let mut a = Engine::new(config("meadow")).unwrap();
    let mut b = Engine::new(config("meadow")).unwrap();
    run(&mut a, 1000);
    run(&mut b, 1000);
    assert_eq!(a.day(), 1000);
    assert_eq!(a.save(), b.save());
}

#[test]
fn resume_equals_uninterrupted() {
    let mut whole = Engine::new(config("meadow")).unwrap();
    run(&mut whole, 300);
    let mut first = Engine::new(config("meadow")).unwrap();
    run(&mut first, 200);
    let mut resumed = Engine::load(&first.save()).unwrap();
    run(&mut resumed, 100);
    assert_eq!(whole.save(), resumed.save());
}

#[test]
fn rejects_bad_size() {
    for size in [0, 31, 33, 128, u16::MAX] {
        let result = Engine::new(Config {
            size,
            ..config("x")
        });
        assert!(result.err().unwrap().contains("size"), "size {size}");
    }
}

#[test]
fn any_string_is_a_seed() {
    let long = "a".repeat(200);
    for seed in ["", "0", "-1", "草原 🐇", long.as_str()] {
        let mut engine = Engine::new(config(seed)).unwrap();
        run(&mut engine, 2);
        assert!(Engine::load(&engine.save()).is_ok());
    }
}

#[test]
fn rejects_truncated_snapshot() {
    let state = Engine::new(config("meadow")).unwrap().save();
    assert!(Engine::load(&state[..state.len() / 2]).is_err());
    assert!(Engine::load("").is_err());
    assert!(Engine::load("null").is_err());
}

#[test]
fn rejects_wrong_cell_count() {
    let state = Engine::new(config("meadow")).unwrap().save();
    let shrunk = state.replacen("\"size\":32", "\"size\":96", 1);
    assert_ne!(state, shrunk);
    assert!(Engine::load(&shrunk).err().unwrap().contains("cell"));
}

#[test]
fn rejects_other_model_version() {
    let state = Engine::new(config("meadow")).unwrap().save();
    let current = format!("\"modelVersion\":\"{}\"", life_core::MODEL_VERSION);
    let old = state.replacen(&current, "\"modelVersion\":\"0.0.1\"", 1);
    let error = Engine::load(&old).err().unwrap();
    assert!(error.contains("0.0.1") && error.contains(life_core::MODEL_VERSION));
}
