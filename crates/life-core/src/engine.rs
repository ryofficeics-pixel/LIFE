use crate::{MODEL_VERSION, config::Config, rng::Rng, world::World};
use serde::{Deserialize, Serialize};

#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
struct Streams {
    world: Rng,
    weather: Rng,
    animals: Rng,
}

#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct Engine {
    model_version: String,
    config: Config,
    day: u32,
    rng: Streams,
    cells: World,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct VersionOnly {
    model_version: String,
}

impl Engine {
    pub fn new(config: Config) -> Result<Self, String> {
        config.validate()?;
        let mut rng = Streams {
            world: Rng::new(&config.seed, 1),
            weather: Rng::new(&config.seed, 2),
            animals: Rng::new(&config.seed, 3),
        };
        let cells = World::generate(config.size, &mut rng.world);
        Ok(Self {
            model_version: MODEL_VERSION.into(),
            config,
            day: 0,
            rng,
            cells,
        })
    }

    pub fn load(state: &str) -> Result<Self, String> {
        let bad = |e: serde_json::Error| format!("snapshot is not readable: {e}");
        let version: VersionOnly = serde_json::from_str(state).map_err(bad)?;
        if version.model_version != MODEL_VERSION {
            return Err(format!(
                "snapshot uses model {}, this build runs {MODEL_VERSION}",
                version.model_version
            ));
        }
        let engine: Self = serde_json::from_str(state).map_err(bad)?;
        engine.config.validate()?;
        engine.cells.validate(engine.config.size)?;
        Ok(engine)
    }

    pub fn save(&self) -> String {
        serde_json::to_string(self).expect("engine state holds only finite numbers and string keys")
    }

    /// Advance one simulated day.
    pub fn step(&mut self) {
        self.day += 1;
    }

    pub fn day(&self) -> u32 {
        self.day
    }

    pub fn world(&self) -> &World {
        &self.cells
    }

    pub fn config(&self) -> &Config {
        &self.config
    }
}
