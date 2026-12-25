use crate::climate::{self, Season};
use crate::config::check_climate;
use crate::{Config, Grid, MODEL_VERSION, Params, Rng, Terrain, World, grass};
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
    climate: Climate,
    cells: World,
    #[serde(skip)]
    params: Params,
}

/// Current user overrides; the config keeps the values the world started with.
#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct Climate {
    pub temp_offset: f64,
    pub rain_mult: f64,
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
        let params = Params::default();
        let cells = World::generate(config.size, &mut rng.world, &params);
        let climate = Climate {
            temp_offset: config.temp_offset,
            rain_mult: config.rain_mult,
        };
        Ok(Self {
            model_version: MODEL_VERSION.into(),
            config,
            day: 0,
            rng,
            climate,
            cells,
            params,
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
        check_climate(engine.climate.temp_offset, engine.climate.rain_mult)?;
        engine.cells.validate(engine.config.size, &engine.params)?;
        Ok(engine)
    }

    pub fn save(&self) -> String {
        serde_json::to_string(self).expect("engine state holds only finite numbers and string keys")
    }

    /// Advance one simulated day.
    pub fn step(&mut self) {
        self.grow_land();
        self.day += 1;
    }

    fn grow_land(&mut self) {
        let (p, grid) = (&self.params, Grid::new(self.config.size));
        let season = Season::of(self.day);
        let rain = climate::rain(&mut self.rng.weather, season, self.climate.rain_mult, p);
        for cell in 0..grid.cells() {
            if self.cells.terrain[cell] != Terrain::Soil {
                continue;
            }
            let elevation = self.cells.elevation[cell];
            let t = climate::temperature(self.day, elevation, self.climate.temp_offset, p);
            let near_water = self.cells.near_water(grid, cell);
            let water = climate::bucket(self.cells.water[cell], t, rain, near_water, p);
            let capacity = p.grass_capacity * self.cells.fertility[cell];
            self.cells.water[cell] = water;
            self.cells.grass[cell] = grass::grow(self.cells.grass[cell], capacity, t, water, p);
        }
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
