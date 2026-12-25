use crate::species::COUNT;
use crate::{Engine, Species};
use serde::Serialize;

/// One day of measurements. Species in the order of `Species::ALL`.
#[derive(Clone, Debug, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct MetricRow {
    pub day: u32,
    pub counts: [u32; COUNT],
    pub births: [u32; COUNT],
    /// By species, then starvation, predation, old age, background, disaster, people.
    pub deaths: [[u32; 6]; COUNT],
    /// People in all settlements.
    pub people: f64,
    /// kg.
    pub grass: f64,
    /// kg.
    pub animal_biomass: f64,
    /// How many kinds of life are present: grass and each animal species.
    pub groups: u32,
    /// Over animal species only.
    pub shannon: f64,
    /// Mean over walkable cells, mm.
    pub soil_water: f64,
    /// At middle elevation, °C.
    pub temperature: f64,
    /// mm.
    pub rain: f64,
}

impl Engine {
    pub(crate) fn measure(&self) -> MetricRow {
        let mut counts = [0; COUNT];
        for animal in &self.animals {
            counts[animal.species as usize] += 1;
        }
        let (mut grass, mut water, mut land) = (0.0, 0.0, 0_u32);
        for cell in 0..self.cells.terrain.len() {
            if self.cells.terrain[cell].passable() {
                grass += f64::from(self.cells.grass[cell]);
                water += f64::from(self.cells.water[cell]);
                land += 1;
            }
        }
        let mass = |s: Species| self.params.animals[s as usize].mass;
        MetricRow {
            day: self.day,
            counts,
            births: self.today.births,
            deaths: self.today.deaths,
            people: self.settlements.iter().map(|s| s.people).sum(),
            grass,
            animal_biomass: Species::ALL
                .iter()
                .map(|&s| mass(s) * f64::from(counts[s as usize]))
                .sum(),
            groups: u32::from(grass > 0.0) + counts.iter().map(|&n| u32::from(n > 0)).sum::<u32>(),
            shannon: shannon(counts),
            soil_water: water / f64::from(land.max(1)),
            temperature: self.air(),
            rain: self.rain,
        }
    }

    /// Rows since the last call, oldest first.
    pub fn drain_metrics(&mut self) -> Vec<MetricRow> {
        std::mem::take(&mut self.metrics)
    }
}

fn shannon(counts: [u32; COUNT]) -> f64 {
    let total = f64::from(counts.iter().sum::<u32>());
    let sum: f64 = counts
        .iter()
        .filter(|&&n| n > 0)
        .map(|&n| f64::from(n) / total)
        .map(|p| p * libm::log(p))
        .sum();
    // Adding zero turns the -0.0 of a single species into 0.0.
    -sum + 0.0
}
