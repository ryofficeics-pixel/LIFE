//! The same file is checked by web/src/sim/wasm.test.ts, which proves native and WASM agree.
//! After an intended model change: bump MODEL_VERSION, then `LIFE_BLESS=1 cargo test`.

use life_core::{Config, Engine, MODEL_VERSION};
use serde_json::{Value, json};

const PATH: &str = concat!(env!("CARGO_MANIFEST_DIR"), "/tests/golden.json");

fn fnv1a(text: &str) -> String {
    let hash = text.bytes().fold(0xcbf2_9ce4_8422_2325_u64, |h, b| {
        (h ^ u64::from(b)).wrapping_mul(0x0100_0000_01b3)
    });
    format!("{hash:016x}")
}

#[test]
fn snapshot_hash_matches_golden() {
    let config = Config {
        seed: "golden".into(),
        size: 96,
        animals: vec![500, 75, 8],
        disaster_rate: 0.0,
        ..Config::default()
    };
    let days = 400;
    let mut engine = Engine::new(config.clone()).unwrap();
    for _ in 0..days {
        engine.step();
    }
    let actual = json!({
        "modelVersion": MODEL_VERSION,
        "config": config,
        "days": days,
        "fnv1a64": fnv1a(&engine.save()),
    });
    if std::env::var_os("LIFE_BLESS").is_some() {
        let text = serde_json::to_string_pretty(&actual).unwrap() + "\n";
        std::fs::write(PATH, text).unwrap();
    }
    let golden: Value = serde_json::from_str(&std::fs::read_to_string(PATH).unwrap()).unwrap();
    assert_eq!(actual, golden);
}
