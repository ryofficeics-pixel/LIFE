//! Runs many seeds without a browser and reports how often each species persists.
//! `cargo run --release --example survey -- [seeds] [years] [default|sensitivity] [first seed]`

use life_core::{Config, Engine, Params, SPECIES_COUNT as COUNT, Species};
use std::{ops::Range, thread};

struct Outcome {
    alive: [bool; COUNT],
    mean: [f64; COUNT],
}

fn run(seed: u32, years: u32, params: Params) -> Outcome {
    let config = Config {
        seed: seed.to_string(),
        ..Config::default()
    };
    let mut engine = Engine::with_params(config, params).expect("default config is valid");
    let mut sums = [0u64; COUNT];
    let days = years * 360;
    for _ in 0..days {
        engine.step();
        for animal in engine.animals() {
            sums[animal.species as usize] += 1;
        }
    }
    Outcome {
        alive: Species::ALL.map(|s| engine.animals().iter().any(|a| a.species == s)),
        mean: sums.map(|s| s as f64 / f64::from(days)),
    }
}

fn survey(label: &str, seeds: Range<u32>, years: u32, params: &Params) {
    let outcomes: Vec<Outcome> = thread::scope(|scope| {
        let handles: Vec<_> = seeds
            .map(|seed| scope.spawn(move || run(seed, years, params.clone())))
            .collect();
        handles.into_iter().map(|h| h.join().unwrap()).collect()
    });
    let share = |test: &dyn Fn(&Outcome) -> bool| {
        100 * outcomes.iter().filter(|o| test(o)).count() / outcomes.len()
    };
    let median = |s: usize| {
        let mut means: Vec<f64> = outcomes.iter().map(|o| o.mean[s]).collect();
        means.sort_by(f64::total_cmp);
        means[means.len() / 2]
    };
    println!(
        "{label:<28} all {:>3}%",
        share(&|o| o.alive.iter().all(|&a| a))
    );
    for (i, species) in Species::ALL.iter().enumerate() {
        println!(
            "    {species:<10?} {:>3}% ({:>6.0})",
            share(&|o| o.alive[i]),
            median(i)
        );
    }
}

/// Rounds away from the start value, so small counts also change.
fn scale(count: &mut u32, k: f64) {
    let scaled = f64::from(*count) * k;
    *count = if k < 1.0 {
        scaled.floor()
    } else {
        scaled.ceil()
    } as u32;
}

type Knob = (&'static str, fn(&mut Params, f64));

const KNOBS: [Knob; 19] = [
    ("temp_mean", |p, k| p.temp_mean *= k),
    ("rain_depth", |p, k| p.rain_depth *= k),
    ("evapotranspiration", |p, k| p.evapotranspiration *= k),
    ("grass_capacity", |p, k| p.grass_capacity *= k),
    ("grass_growth", |p, k| p.grass_growth *= k),
    ("grass_senescence", |p, k| p.grass_senescence *= k),
    ("grass_half", |p, k| p.grass_half *= k),
    ("grass_energy", |p, k| p.grass_energy *= k),
    ("activity", |p, k| p.activity *= k),
    ("breeding_chance", |p, k| p.breeding_chance *= k),
    ("birth_energy", |p, k| p.birth_energy *= k),
    ("cover_factor", |p, k| p.cover_factor *= k),
    ("meat_energy", |p, k| p.meat_energy *= k),
    ("rabbit catch_chance", |p, k| p.animals[0].catch_chance *= k),
    ("deer catch_chance", |p, k| p.animals[1].catch_chance *= k),
    ("rabbit crowd", |p, k| scale(&mut p.animals[0].crowd.1, k)),
    ("deer crowd", |p, k| scale(&mut p.animals[1].crowd.1, k)),
    ("wolf crowd", |p, k| scale(&mut p.animals[2].crowd.1, k)),
    ("wolf energy_max", |p, k| p.animals[2].energy_max *= k),
];

fn main() {
    let args: Vec<String> = std::env::args().skip(1).collect();
    let number = |i: usize, default| args.get(i).and_then(|a| a.parse().ok()).unwrap_or(default);
    let (seeds, years, first) = (number(0, 20), number(1, 5), number(3, 0));
    let seeds = first..first + seeds;
    println!(
        "seeds {seeds:?}, {years} years: share of seeds alive at the end (median of mean count)"
    );
    survey("default", seeds.clone(), years, &Params::default());
    if args.get(2).is_some_and(|a| a == "sensitivity") {
        for (name, change) in KNOBS {
            for factor in [0.8, 1.2] {
                let mut params = Params::default();
                change(&mut params, factor);
                survey(&format!("{name} x{factor}"), seeds.clone(), years, &params);
            }
        }
    }
}
