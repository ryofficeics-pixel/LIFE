use crate::animals::{self, Day, DayStats};
use crate::climate::{self, Season};
use crate::config::{MAX_ANIMALS, check_climate};
use crate::disasters::{self, Active};
use crate::events::Event;
use crate::events::Watch;
use crate::settlements::{self, News, Settlement};
use crate::species::COUNT;

const NEWCOMERS: usize = 4;
use crate::world::Cells;
use crate::{
    Animal, Config, EventRow, Grid, LogEntry, MODEL_VERSION, MetricRow, Params, Rng, Species,
    Terrain, World, grass,
};
use serde::{Deserialize, Serialize};

#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub(crate) struct Streams {
    world: Rng,
    weather: Rng,
    animals: Rng,
    pub(crate) disasters: Rng,
    people: Rng,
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
    pub(crate) disasters: Vec<Active>,
    pub(crate) settlements: Vec<Settlement>,
    pub(crate) next_settlement: u32,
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
    disasters: Vec<Active>,
    settlements: Vec<Settlement>,
    next_settlement: u32,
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
            disasters: Rng::new(&config.seed, 4),
            people: Rng::new(&config.seed, 5),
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
            disasters: Vec::new(),
            settlements: Vec::new(),
            next_settlement: 1,
            command_log: Vec::new(),
            watch: Watch::new([0; COUNT]),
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

    /// Places the starting populations at random in their habitat, with mixed ages.
    fn settle(&mut self) {
        for (index, &count) in self.config.animals.iter().enumerate() {
            let species = Species::ALL[index];
            let p = &self.params.animals[index];
            let home: Vec<u32> = (0..self.cells.terrain.len())
                .filter(|&c| p.lives_on(self.cells.terrain[c]))
                .map(|c| c as u32)
                .collect();
            if home.is_empty() {
                continue;
            }
            for _ in 0..count {
                let rng = &mut self.rng.world;
                self.animals.push(Animal {
                    id: self.next_id,
                    species,
                    cell: home[rng.below(home.len() as u32) as usize],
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
            animals: Vec::new(),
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
        let cells = grid.cells() as u32;
        let outside = |c: &u32| *c >= cells;
        if saved.settlements.len() > settlements::MAX_SETTLEMENTS
            || saved.settlements.iter().any(|s| {
                outside(&s.cell)
                    || ![s.people, s.food, s.wood]
                        .iter()
                        .all(|v| (0.0..=1e9).contains(v))
            })
            || saved.disasters.len() > disasters::Disaster::ALL.len()
            || saved.disasters.iter().any(|d| {
                outside(&d.center)
                    || d.days_left == 0
                    || d.cells.iter().chain(&d.burnt).any(outside)
            })
        {
            return Err("settlement or disaster record is out of range".into());
        }
        engine.disasters = saved.disasters;
        engine.settlements = saved.settlements;
        engine.next_settlement = saved.next_settlement;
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
            let terrain = self.cells.terrain.get(animal.cell as usize);
            if !terrain.is_some_and(|&t| self.can_live(animal.species, t)) {
                return Err(format!("animal {} is outside its habitat", animal.id));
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
            disasters: self.disasters.clone(),
            settlements: self.settlements.clone(),
            next_settlement: self.next_settlement,
            command_log: self.command_log.clone(),
            watch: self.watch.clone(),
        };
        serde_json::to_string(&snapshot).expect("a snapshot has only plain values")
    }

    /// Advance one simulated day.
    pub fn step(&mut self) {
        let weather = disasters::weather(&self.disasters);
        self.grow_land(&weather);
        let grid = Grid::new(self.config.size);
        let mut hazards = DayStats::default();
        let now = disasters::Now {
            rate: self.config.disaster_rate,
            season: Season::of(self.day),
            rain: self.rain,
            air: self.air(),
            soil_water: self.soil_water(),
            ports: self
                .settlements
                .iter()
                .any(|s| s.stage == settlements::Stage::PortTown),
        };
        let (began, ended) = disasters::Stage {
            grid,
            params: &self.params,
            world: &mut self.cells,
            animals: &mut self.animals,
            settlements: &mut self.settlements,
            rng: &mut self.rng.disasters,
            stats: &mut hazards,
        }
        .run(&mut self.disasters, now);
        let news = settlements::Land {
            day: self.day,
            grid,
            params: &self.params,
            world: &mut self.cells,
            animals: &mut self.animals,
            rng: &mut self.rng.people,
            stats: &mut hazards,
        }
        .run(&mut self.settlements, &mut self.next_settlement);
        self.rehome();
        let air = self.air() + weather.temperature;
        self.today = animals::live(Day {
            day: self.day,
            air,
            grid,
            params: &self.params,
            world: &mut self.cells,
            rng: &mut self.rng.animals,
            animals: &mut self.animals,
            next_id: &mut self.next_id,
        });
        self.today.absorb(&hazards);
        let arrived = self.immigrate();
        self.day += 1;
        let day = self.day;
        let happened = began
            .into_iter()
            .map(|disaster| Event::Disaster { disaster })
            .chain(
                ended
                    .into_iter()
                    .map(|disaster| Event::DisasterOver { disaster }),
            )
            .chain(news.into_iter().map(|n| match n {
                News::Founded => Event::Founded,
                News::Advanced(stage) => Event::Advanced { stage },
                News::Abandoned => Event::Abandoned,
            }))
            .chain(
                arrived
                    .into_iter()
                    .map(|species| Event::Arrived { species }),
            );
        self.events
            .extend(happened.map(|event| EventRow { day, event }));
        self.observe();
    }

    fn grow_land(&mut self, weather: &disasters::Weather) {
        let (p, grid) = (&self.params, Grid::new(self.config.size));
        let season = Season::of(self.day);
        let multiplier = self.climate.rain_mult * weather.rain;
        let rain = climate::rain(&mut self.rng.weather, season, multiplier, p);
        self.rain = rain;
        let air = climate::season_temperature(self.day, self.climate.temp_offset, p)
            + weather.temperature;
        for cell in 0..grid.cells() {
            self.cells.carrion[cell] *= 0.8;
            let terrain = self.cells.terrain[cell];
            let capacity = self.cells.capacity(cell, p);
            if !(terrain.passable() || terrain.water()) {
                continue;
            }
            let elevation = f64::from(self.cells.elevation[cell]);
            let t = climate::at_elevation(air, elevation, p);
            let water = if terrain.water() {
                100.0
            } else {
                let before = f64::from(self.cells.water[cell]);
                climate::bucket(before, t, rain, self.cells.moist[cell], p)
            };
            let before = f64::from(self.cells.grass[cell]);
            let mut grass = grass::grow(before, capacity, t, water, p);
            if grass > before {
                grass = before + (grass - before) * weather.growth;
            }
            self.cells.water[cell] = water as f32;
            self.cells.grass[cell] = grass as f32;
        }
    }

    /// Mean soil water over open land, mm.
    pub(crate) fn soil_water(&self) -> f64 {
        let (mut water, mut land) = (0.0, 0_u32);
        for (t, &w) in self.cells.terrain.iter().zip(&self.cells.water) {
            if t.passable() {
                water += f64::from(w);
                land += 1;
            }
        }
        water / f64::from(land.max(1))
    }

    /// Moves animals whose ground changed to the nearest fit cell, or drops them if none exists.
    pub(crate) fn rehome(&mut self) {
        let grid = Grid::new(self.config.size);
        let (cells, params) = (&self.cells, &self.params);
        self.animals.retain_mut(|animal| {
            let p = &params.animals[animal.species as usize];
            let here = animal.cell as usize;
            if p.lives_on(cells.terrain[here]) {
                return true;
            }
            let nearest = (0..grid.cells())
                .filter(|&c| p.lives_on(cells.terrain[c]))
                .min_by_key(|&c| grid.distance(here, c));
            animal.cell = nearest.map_or(animal.cell, |c| c as u32);
            nearest.is_some()
        });
    }

    /// Each spring a lost or lone species that the world began with may arrive again from outside.
    fn immigrate(&mut self) -> Vec<Species> {
        let mut arrived = Vec::new();
        if self.day % 360 != 359 {
            return arrived;
        }
        for (index, &begun) in self.config.animals.iter().enumerate() {
            let species = Species::ALL[index];
            let alive = self.animals.iter().filter(|a| a.species == species).count();
            let p = &self.params.animals[index];
            let home: Vec<u32> = (0..self.cells.terrain.len())
                .filter(|&c| p.lives_on(self.cells.terrain[c]))
                .map(|c| c as u32)
                .collect();
            if begun == 0 || alive >= 2 || home.is_empty() {
                continue;
            }
            let rng = &mut self.rng.animals;
            let cell = home[rng.below(home.len() as u32) as usize];
            let room = MAX_ANIMALS - self.animals.len();
            for _ in 0..NEWCOMERS.min(room) {
                self.animals.push(Animal {
                    id: self.next_id,
                    species,
                    cell,
                    energy: p.energy_max * 0.8,
                    age: p.maturity,
                    cooldown: 0,
                });
                self.next_id += 1;
            }
            let newcomers = NEWCOMERS.min(room);
            self.today.arrived[index] += newcomers as u32;
            self.today.energy.arrived += p.energy_max * 0.8 * newcomers as f64;
            arrived.push(species);
        }
        arrived
    }

    /// Air temperature at middle elevation, °C.
    pub fn air(&self) -> f64 {
        climate::season_temperature(self.day, self.climate.temp_offset, &self.params)
    }

    pub fn can_live(&self, species: Species, terrain: Terrain) -> bool {
        self.params.animals[species as usize].lives_on(terrain)
    }

    /// Whether the species sleeps or is away today.
    pub fn dormant(&self, species: Species) -> bool {
        animals::dormant(&self.params.animals[species as usize], Season::of(self.day))
    }

    pub fn active_disasters(&self) -> &[Active] {
        &self.disasters
    }

    pub fn settlements(&self) -> &[Settlement] {
        &self.settlements
    }

    /// Whether terrain changed since the last call.
    pub fn take_terrain_change(&mut self) -> bool {
        std::mem::take(&mut self.cells.changed)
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
