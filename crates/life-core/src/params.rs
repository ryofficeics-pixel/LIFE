/// Every number of the model. Documented in docs/SCIENTIFIC_MODEL.md; change both together.
#[derive(Clone, Debug, PartialEq)]
pub struct Params {
    pub sea_level: f64,
    pub rock_line: f64,

    pub temp_mean: f64,
    pub temp_amplitude: f64,
    pub temp_lag_days: f64,
    pub temp_lapse: f64,

    /// Daily chance of rain in spring, summer, autumn and winter.
    pub rain_chance: [f64; 4],
    pub rain_depth: f64,
    pub evapotranspiration: f64,
    pub shore_water: f64,

    pub grass_capacity: f64,
    pub grass_growth: f64,
    pub grass_seed: f64,
    pub grass_senescence: f64,
}

impl Default for Params {
    fn default() -> Self {
        Self {
            sea_level: 0.28,
            rock_line: 0.85,

            temp_mean: 12.0,
            temp_amplitude: 10.0,
            temp_lag_days: 45.0,
            temp_lapse: 6.0,

            rain_chance: [0.35, 0.20, 0.35, 0.30],
            rain_depth: 8.0,
            evapotranspiration: 0.15,
            shore_water: 60.0,

            grass_capacity: 10.0,
            grass_growth: 0.08,
            grass_seed: 0.2,
            grass_senescence: 0.01,
        }
    }
}
