use crate::{Params, Rng};

pub const SEASON_DAYS: u32 = 90;
pub const YEAR_DAYS: u32 = 4 * SEASON_DAYS;

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Season {
    Spring,
    Summer,
    Autumn,
    Winter,
}

impl Season {
    pub fn of(day: u32) -> Self {
        match day % YEAR_DAYS / SEASON_DAYS {
            0 => Self::Spring,
            1 => Self::Summer,
            2 => Self::Autumn,
            _ => Self::Winter,
        }
    }
}

/// Air temperature in °C at sea-level-to-peak elevation 0..1.
pub fn temperature(day: u32, elevation: f64, offset: f64, p: &Params) -> f64 {
    let turn = (f64::from(day) - p.temp_lag_days) / f64::from(YEAR_DAYS);
    p.temp_mean + p.temp_amplitude * libm::sin(core::f64::consts::TAU * turn)
        - p.temp_lapse * (elevation - 0.5)
        + offset
}

/// Rain depth of one day in mm. Always draws twice so the multiplier cannot shift the stream.
pub fn rain(rng: &mut Rng, season: Season, multiplier: f64, p: &Params) -> f64 {
    let falls = rng.chance(p.rain_chance[season as usize]);
    let depth = -p.rain_depth * libm::log(1.0 - rng.f64());
    if falls { depth * multiplier } else { 0.0 }
}

/// Soil water in mm after one day of rain and evapotranspiration.
pub fn bucket(water: f64, temperature: f64, rain: f64, near_water: bool, p: &Params) -> f64 {
    let loss = p.evapotranspiration * temperature.max(0.0) * water / 100.0;
    let floor = if near_water { p.shore_water } else { 0.0 };
    (water + rain - loss).clamp(floor, 100.0)
}
