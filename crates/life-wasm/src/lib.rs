//! Type conversion only. Model logic belongs in life-core.

use life_core::{Config, Engine};
use wasm_bindgen::prelude::*;

fn js(message: String) -> JsError {
    JsError::new(&message)
}

#[wasm_bindgen]
pub struct Sim(Engine);

#[wasm_bindgen]
impl Sim {
    pub fn create(config_json: &str) -> Result<Sim, JsError> {
        let config = Config::from_json(config_json).map_err(js)?;
        Engine::new(config).map(Sim).map_err(js)
    }

    pub fn load(state_json: &str) -> Result<Sim, JsError> {
        Engine::load(state_json).map(Sim).map_err(js)
    }

    pub fn save(&self) -> String {
        self.0.save()
    }

    pub fn step(&mut self, days: u32) {
        for _ in 0..days {
            self.0.step();
        }
    }

    pub fn day(&self) -> u32 {
        self.0.day()
    }
}
