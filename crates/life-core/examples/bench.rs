//! Mean time of one day on the default map with a fixed number of animals.
//! `cargo run --release --example bench`

use life_core::{Config, Engine};
use std::time::{Duration, Instant};

fn main() {
    for total in [500, 2_000, 10_000] {
        let config = Config {
            rabbits: total * 9 / 10,
            deer: total * 9 / 100,
            wolves: total / 100,
            ..Config::default()
        };
        let mut spent = Duration::ZERO;
        // Short runs from a fresh world keep the count close to the target.
        for seed in 0..10 {
            let seed = seed.to_string();
            let mut engine = Engine::new(Config {
                seed,
                ..config.clone()
            })
            .unwrap();
            let start = Instant::now();
            for _ in 0..30 {
                engine.step();
            }
            spent += start.elapsed();
        }
        println!(
            "{total:>6} animals: {:.2} ms per day",
            spent.as_secs_f64() * 1000.0 / 300.0
        );
    }
}
