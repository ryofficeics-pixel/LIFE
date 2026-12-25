use crate::animals::{self, Day, DayStats};
use crate::climate::{self, Season};
use crate::config::{MAX_ANIMALS, check_climate};
use crate::events::Watch;
use crate::world::Cells;
use crate::{
    Animal, Config, EventRow, Grid, LogEntry, MODEL_VERSION, MetricRow, Params, Rng, Species,
    World, grass,
};
use serde::{Deserialize, Serialize};

#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub(crate) struct Streams {
    world: Rng,
    weather: Rng,
    animals: Rng,
}

#[derive(Clone, Debug, PartialEq)]
pub struct Engine {
    pub(crate) config: Config,
    pub(crate) day: u32,
    pub(crate) rng: Streams,
    pub(crate) climate: Climate,
    pub(crate) cells: World,
    pub(crate) animals: Vec<Animal>,
    pub(crate) next_id: u32,
    pub(crate) command_log: Vec<LogEntry>,
    pub(crate) watch: Watch,
    pub(crate) today: DayStats,
    /// Rain of the last finished day, mm.
    pub(crate) rain: f64,
    pub(crate) metrics: Vec<MetricRow>,
    pub(crate) events: Vec<EventRow>,
    pub(crate) params: Params,
}

/// Everything needed to resume. Elevation and fertility come back from the seed.
#[derive(Serialize, Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
struct Snapshot {
    model_version: String,
    config: Config,
    day: u32,
    rng: Streams,
    climate: Climate,
    cells: Cells,
    animals: Vec<Animal>,
    next_id: u32,
    command_log: Vec<LogEntry>,
    watch: Watch,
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
        Self::with_params(config, Params::default())
    }

    /// For experiments. Snapshots do not store parameters and always load with the defaults.
    pub fn with_params(config: Config, params: Params) -> Result<Self, String> {
        config.validate()?;
        let mut rng = Streams {
            world: Rng::new(&config.seed, 1),
            weather: Rng::new(&config.seed, 2),
            animals: Rng::new(&config.seed, 3),
        };
        let cells = World::generate(config.size, &mut rng.world, &params);
        let climate = Climate {
            temp_offset: config.temp_offset,
            rain_mult: config.rain_mult,
        };
        let mut engine = Self {
            config,
            day: 0,
            rng,
            climate,
            cells,
            animals: Vec::new(),
            next_id: 1,
            command_log: Vec::new(),
            watch: Watch::new([0; 3]),
            today: DayStats::default(),
            rain: 0.0,
            metrics: Vec::new(),
            events: Vec::new(),
            params,
        };
        engine.settle();
        let start = engine.measure();
        engine.watch = Watch::new(start.counts);
        engine.metrics.push(start);
        Ok(engine)
    }

    /// Places the starting populations at random, with mixed ages.
    fn settle(&mut self) {
        let land: Vec<u32> = (0..self.cells.terrain.len())
            .filter(|&c| self.cells.terrain[c].passable())
            .map(|c| c as u32)
            .collect();
        let counts = [self.config.rabbits, self.config.deer, self.config.wolves];
        for (species, count) in Species::ALL.into_iter().zip(counts) {
            let p = &self.params.animals[species as usize];
            for _ in 0..count {
                let rng = &mut self.rng.world;
                self.animals.push(Animal {
                    id: self.next_id,
                    species,
                    cell: land[rng.below(land.len() as u32) as usize],
                    energy: p.energy_max * (0.5 + 0.3 * rng.f64()),
                    age: rng.below(p.max_age / 2),
                    cooldown: rng.below(p.cooldown),
                });
                self.next_id += 1;
            }
        }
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
        let saved: Snapshot = serde_json::from_str(state).map_err(bad)?;
        let empty = Config {
            rabbits: 0,
            deer: 0,
            wolves: 0,
            ..saved.config.clone()
        };
        let mut engine = Self::new(empty)?;
        check_climate(saved.climate.temp_offset, saved.climate.rain_mult)?;
        let grid = Grid::new(saved.config.size);
        engine.cells.restore(saved.cells, grid, &engine.params)?;
        saved.config.validate()?;
        engine.config = saved.config;
        engine.day = saved.day;
        engine.rng = saved.rng;
        engine.climate = saved.climate;
        engine.animals = saved.animals;
        engine.next_id = saved.next_id;
        engine.command_log = saved.command_log;
        engine.watch = saved.watch;
        engine.metrics.clear();
        engine.validate_animals()?;
        Ok(engine)
    }

    fn validate_animals(&self) -> Result<(), String> {
        if self.animals.len() > MAX_ANIMALS {
            return Err(format!("more than {MAX_ANIMALS} animals"));
        }
        let mut last_id = 0;
        for animal in &self.animals {
            if animal.id <= last_id || animal.id >= self.next_id {
                return Err(format!("animal id {} is out of order", animal.id));
            }
            last_id = animal.id;
            if !self.walkable(animal.cell) {
                return Err(format!("animal {} is not on land", animal.id));
            }
            let max = self.params.animals[animal.species as usize].energy_max;
            if !(0.0..=max).contains(&animal.energy) {
                return Err(format!("animal {} has impossible energy", animal.id));
            }
        }
        Ok(())
    }

    pub fn save(&self) -> String {
        let snapshot = Snapshot {
            model_version: MODEL_VERSION.into(),
            config: self.config.clone(),
            day: self.day,
            rng: self.rng.clone(),
            climate: self.climate.clone(),
            cells: self.cells.cells(),
            animals: self.animals.clone(),
            next_id: self.next_id,
            command_log: self.command_log.clone(),
            watch: self.watch.clone(),
        };
        serde_json::to_string(&snapshot).expect("a snapshot has only plain values")
    }

    /// Advance one simulated day.
    pub fn step(&mut self) {
        self.grow_land();
        self.today = animals::live(Day {
            day: self.day,
            air: self.air(),
            grid: Grid::new(self.config.size),
            params: &self.params,
            world: &mut self.cells,
            rng: &mut self.rng.animals,
            animals: &mut self.animals,
            next_id: &mut self.next_id,
        });
        self.day += 1;
        self.observe();
    }

    fn grow_land(&mut self) {
        let (p, grid) = (&self.params, Grid::new(self.config.size));
        let season = Season::of(self.day);
        let rain = climate::rain(&mut self.rng.weather, season, self.climate.rain_mult, p);
        self.rain = rain;
        let air = climate::season_temperature(self.day, self.climate.temp_offset, p);
        for cell in 0..grid.cells() {
            if !self.cells.terrain[cell].passable() {
                continue;
            }
            let elevation = f64::from(self.cells.elevation[cell]);
            let t = climate::at_elevation(air, elevation, p);
            let before = f64::from(self.cells.water[cell]);
            let water = climate::bucket(before, t, rain, self.cells.moist[cell], p);
            let capacity = self.cells.capacity(cell, p);
            let grass = f64::from(self.cells.grass[cell]);
            self.cells.water[cell] = water as f32;
            self.cells.grass[cell] = grass::grow(grass, capacity, t, water, p) as f32;
        }
    }

    /// Air temperature at middle elevation, °C.
    pub fn air(&self) -> f64 {
        climate::season_temperature(self.day, self.climate.temp_offset, &self.params)
    }

    pub(crate) fn walkable(&self, cell: u32) -> bool {
        let terrain = self.cells.terrain.get(cell as usize);
        terrain.is_some_and(|t| t.passable())
    }

    pub fn day(&self) -> u32 {
        self.day
    }

    pub fn world(&self) -> &World {
        &self.cells
    }

    pub fn animals(&self) -> &[Animal] {
        &self.animals
    }

    pub fn command_log(&self) -> &[LogEntry] {
        &self.command_log
    }

    /// What happened during the last step.
    pub fn today(&self) -> &DayStats {
        &self.today
    }

    pub fn params(&self) -> &Params {
        &self.params
    }

    pub fn climate(&self) -> &Climate {
        &self.climate
    }

    pub fn config(&self) -> &Config {
        &self.config
    }
}
