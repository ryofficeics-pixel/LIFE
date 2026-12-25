use crate::climate::temperature;
use crate::{Engine, Settlement, Species, Terrain};
use serde::Serialize;

#[derive(Clone, Debug, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct CellReport {
    pub cell: u32,
    pub terrain: Terrain,
    pub elevation: f32,
    pub fertility: f32,
    pub water: f32,
    pub temperature: f64,
    pub grass: f64,
    pub capacity: f64,
    pub animals: Vec<AnimalReport>,
    pub settlement: Option<Settlement>,
}

#[derive(Clone, Debug, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct AnimalReport {
    pub id: u32,
    pub species: Species,
    pub age: u32,
    pub energy: f64,
    pub energy_max: f64,
    pub mature: bool,
}

impl Engine {
    pub fn inspect(&self, cell: u32) -> Option<CellReport> {
        let i = cell as usize;
        let (world, p) = (&self.cells, &self.params);
        let elevation = *world.elevation.get(i)?;
        Some(CellReport {
            cell,
            terrain: world.terrain[i],
            elevation,
            fertility: world.fertility[i],
            water: world.water[i],
            temperature: temperature(self.day, f64::from(elevation), self.climate.temp_offset, p),
            grass: f64::from(world.grass[i]),
            capacity: world.capacity(i, p),
            animals: self
                .animals
                .iter()
                .filter(|a| a.cell == cell)
                .map(|a| {
                    let species = &p.animals[a.species as usize];
                    AnimalReport {
                        id: a.id,
                        species: a.species,
                        age: a.age,
                        energy: a.energy,
                        energy_max: species.energy_max,
                        mature: a.age >= species.maturity,
                    }
                })
                .collect(),
            settlement: self.settlements.iter().find(|s| s.cell == cell).cloned(),
        })
    }
}
