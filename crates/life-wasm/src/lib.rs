//! Type conversion only. Model logic belongs in life-core.

use life_core::{Command, Config, Engine};
use serde::Serialize;
use wasm_bindgen::prelude::*;

fn js(message: String) -> JsError {
    JsError::new(&message)
}

fn json(value: &impl Serialize) -> String {
    serde_json::to_string(value).expect("reports hold only plain values")
}

#[wasm_bindgen(js_name = modelVersion)]
pub fn model_version() -> String {
    life_core::MODEL_VERSION.into()
}

#[wasm_bindgen]
pub struct Sim {
    engine: Engine,
    terrain_version: u32,
}

impl From<Engine> for Sim {
    fn from(engine: Engine) -> Self {
        Self {
            engine,
            terrain_version: 0,
        }
    }
}

#[wasm_bindgen]
impl Sim {
    pub fn create(config_json: &str) -> Result<Sim, JsError> {
        let config = Config::from_json(config_json).map_err(js)?;
        Engine::new(config).map(Sim::from).map_err(js)
    }

    pub fn load(state_json: &str) -> Result<Sim, JsError> {
        Engine::load(state_json).map(Sim::from).map_err(js)
    }

    pub fn save(&self) -> String {
        self.engine.save()
    }

    pub fn step(&mut self, days: u32) {
        for _ in 0..days {
            self.engine.step();
        }
        self.terrain_version += u32::from(self.engine.take_terrain_change());
    }

    pub fn command(&mut self, command_json: &str) -> Result<(), JsError> {
        let command = Command::from_json(command_json).map_err(js)?;
        let paints = matches!(command, Command::Paint { .. });
        self.engine.apply(command).map_err(js)?;
        let changed = self.engine.take_terrain_change();
        self.terrain_version += u32::from(paints || changed);
        Ok(())
    }

    /// A cell report as JSON, or nothing outside the map.
    pub fn inspect(&self, cell: u32) -> Option<String> {
        self.engine.inspect(cell).map(|report| json(&report))
    }

    #[wasm_bindgen(js_name = drainMetrics)]
    pub fn drain_metrics(&mut self) -> String {
        json(&self.engine.drain_metrics())
    }

    #[wasm_bindgen(js_name = drainEvents)]
    pub fn drain_events(&mut self) -> String {
        json(&self.engine.drain_events())
    }

    #[wasm_bindgen(js_name = configJson)]
    pub fn config_json(&self) -> String {
        json(self.engine.config())
    }

    pub fn day(&self) -> u32 {
        self.engine.day()
    }

    #[wasm_bindgen(js_name = tempOffset)]
    pub fn temp_offset(&self) -> f64 {
        self.engine.climate().temp_offset
    }

    #[wasm_bindgen(js_name = rainMult)]
    pub fn rain_mult(&self) -> f64 {
        self.engine.climate().rain_mult
    }

    /// °C at middle elevation.
    pub fn temperature(&self) -> f64 {
        self.engine.air()
    }

    /// °C lost between the lowest and the highest cell.
    #[wasm_bindgen(js_name = tempLapse)]
    pub fn temp_lapse(&self) -> f64 {
        self.engine.params().temp_lapse
    }

    /// Rises when `terrain` changes.
    #[wasm_bindgen(js_name = terrainVersion)]
    pub fn terrain_version(&self) -> u32 {
        self.terrain_version
    }

    pub fn terrain(&self) -> Vec<u8> {
        let terrain = &self.engine.world().terrain;
        terrain.iter().map(|&t| t as u8).collect()
    }

    pub fn elevation(&self) -> Vec<f32> {
        self.engine.world().elevation.clone()
    }

    /// Share of the largest possible sward, 0 to 1.
    pub fn grass(&self) -> Vec<f32> {
        let full = self.engine.params().grass_capacity as f32;
        let grass = self.engine.world().grass.iter();
        grass.map(|g| (g / full).min(1.0)).collect()
    }

    /// One bit per species that has left the map for the season.
    pub fn away(&self) -> u32 {
        let params = &self.engine.params().animals;
        life_core::Species::ALL
            .into_iter()
            .filter(|&s| params[s as usize].leaves && self.engine.dormant(s))
            .fold(0, |bits, s| bits | 1 << s as u32)
    }

    /// People in all settlements.
    pub fn people(&self) -> f64 {
        self.engine.settlements().iter().map(|s| s.people).sum()
    }

    /// The active disasters as a JSON list of kinds.
    pub fn disasters(&self) -> String {
        let active = self.engine.active_disasters();
        json(&active.iter().map(|a| a.kind).collect::<Vec<_>>())
    }

    #[wasm_bindgen(js_name = animalCells)]
    pub fn animal_cells(&self) -> Vec<u32> {
        self.engine.animals().iter().map(|a| a.cell).collect()
    }

    #[wasm_bindgen(js_name = animalSpecies)]
    pub fn animal_species(&self) -> Vec<u8> {
        let animals = self.engine.animals().iter();
        animals.map(|a| a.species as u8).collect()
    }

    #[wasm_bindgen(js_name = animalIds)]
    pub fn animal_ids(&self) -> Vec<u32> {
        self.engine.animals().iter().map(|a| a.id).collect()
    }
}
