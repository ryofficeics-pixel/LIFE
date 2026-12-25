use crate::Params;

/// 0 below 5 °C, 1 from 15 to 25 °C, 0 above 35 °C, linear between.
pub fn temperature_factor(t: f64) -> f64 {
    ((t - 5.0) / 10.0).min((35.0 - t) / 10.0).clamp(0.0, 1.0)
}

pub fn water_factor(water: f64) -> f64 {
    (water / 50.0).min(1.0)
}

/// Grass dry matter in kg after one day of growth and senescence.
pub fn grow(grass: f64, capacity: f64, temperature: f64, water: f64, p: &Params) -> f64 {
    if capacity <= 0.0 {
        return 0.0;
    }
    let favour = temperature_factor(temperature) * water_factor(water);
    let growth = p.grass_growth * favour * grass.max(p.grass_seed) * (1.0 - grass / capacity);
    let loss = p.grass_senescence * (1.0 - favour) * grass;
    (grass + growth - loss).clamp(0.0, capacity)
}
