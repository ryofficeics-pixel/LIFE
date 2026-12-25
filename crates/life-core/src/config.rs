use crate::species::COUNT;
use serde::{Deserialize, Serialize};

/// 32 is for tests; the interface offers the other three.
pub const SIZES: [u16; 4] = [32, 96, 192, 288];
pub const MAX_ANIMALS: usize = 50_000;

#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct Config {
    pub seed: String,
    pub size: u16,
    /// Starting numbers in the order of `Species::ALL`; missing ones are 0.
    pub animals: Vec<u32>,
    pub temp_offset: f64,
    pub rain_mult: f64,
    /// How often hazards strike on their own: 0 never, 1 normal, 2 twice as often.
    pub disaster_rate: f64,
}

impl Default for Config {
    fn default() -> Self {
        Self {
            seed: "life".into(),
            size: 192,
            // Rabbit, deer, wolf, vole, beaver, boar, fox, lynx, bear, otter, seal,
            // mallard, heron, stork, owl, eagle, gull, frog, pike, carp, herring.
            animals: vec![
                4000, 300, 12, 1500, 40, 120, 40, 8, 8, 10, 8, 120, 12, 30, 30, 6, 40, 800, 16,
                200, 2000,
            ],
            temp_offset: 0.0,
            rain_mult: 1.0,
            disaster_rate: 1.0,
        }
    }
}

impl Config {
    pub fn from_json(text: &str) -> Result<Self, String> {
        serde_json::from_str(text).map_err(|e| format!("config is not readable: {e}"))
    }

    pub fn validate(&self) -> Result<(), String> {
        if !SIZES.contains(&self.size) {
            return Err(format!(
                "size must be 32, 96, 192 or 288, got {}",
                self.size
            ));
        }
        if self.animals.len() > COUNT {
            return Err(format!("at most {COUNT} species"));
        }
        if !(0.0..=2.0).contains(&self.disaster_rate) {
            return Err(format!(
                "disaster rate must be 0 to 2, got {}",
                self.disaster_rate
            ));
        }
        let animals: u64 = self.animals.iter().map(|&n| u64::from(n)).sum();
        if animals > MAX_ANIMALS as u64 {
            return Err(format!("at most {MAX_ANIMALS} animals, got {animals}"));
        }
        check_climate(self.temp_offset, self.rain_mult)
    }
}

pub fn check_climate(temp_offset: f64, rain_mult: f64) -> Result<(), String> {
    if !(-10.0..=10.0).contains(&temp_offset) {
        return Err(format!(
            "temperature offset must be -10 to 10, got {temp_offset}"
        ));
    }
    if !(0.0..=2.0).contains(&rain_mult) {
        return Err(format!("rain multiplier must be 0 to 2, got {rain_mult}"));
    }
    Ok(())
}
