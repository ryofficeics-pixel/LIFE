use crate::Terrain;

/// Every number of the model. Documented in docs/SCIENTIFIC_MODEL.md; change both together.
#[derive(Clone, Debug, PartialEq)]
pub struct Params {
    /// Elevation and wetness are ranks, so these lines are also shares of the map.
    pub sea_level: f64,
    pub beach_line: f64,
    pub hills_line: f64,
    pub mountain_line: f64,
    pub forest_wetness: f64,
    pub marsh_wetness: f64,
    pub lake_wetness: f64,
    pub beach_width: u32,
    /// How strongly land drops toward the map edge.
    pub island_edge: f64,
    /// Indexed by `Terrain`.
    pub biomes: [Biome; 12],

    pub temp_mean: f64,
    pub temp_amplitude: f64,
    pub temp_lag_days: f64,
    pub temp_lapse: f64,

    /// Daily chance of rain in spring, summer, autumn and winter.
    pub rain_chance: [f64; 4],
    pub rain_depth: f64,
    pub evapotranspiration: f64,
    pub shore_water: f64,

    pub grass_capacity: f64,
    pub grass_growth: f64,
    pub grass_seed: f64,
    pub grass_senescence: f64,
    /// Grazable grass at which intake is half its maximum, kg.
    pub grass_half: f64,
    pub grass_energy: f64,

    /// Daily cost as a multiple of the basal rate.
    pub activity: f64,
    /// Extra cost per °C below freezing.
    pub cold_cost: f64,
    /// Cost per cell walked, as a multiple of the basal rate.
    pub move_cost: f64,
    /// Grazers stop searching at this share of their maximum intake.
    pub content: f64,
    /// Animals below this share of their maximum energy look for food.
    pub hunger: f64,

    pub breeding_energy: f64,
    pub breeding_chance: f64,
    pub birth_energy: f64,
    pub parent_reserve: f64,

    pub cover_grass: f64,
    pub cover_factor: f64,
    /// Living prey per cell at which a hunter's success is halved.
    pub scarce_prey: f64,
    /// Islands of the playable sizes count as at least this many cells for `scarce_prey`,
    /// so a small one does not lose its last few dozen prey.
    pub scarce_area: u32,
    pub edible_share: f64,
    pub meat_energy: f64,

    /// In the order of `Species::ALL`.
    pub animals: Vec<AnimalParams>,
}

#[derive(Clone, Debug, PartialEq)]
pub struct Biome {
    /// Share of the grass capacity.
    pub grass: f64,
    /// Factor on the chance that an attack succeeds.
    pub cover: f64,
}

const fn biome(grass: f64, cover: f64) -> Biome {
    Biome { grass, cover }
}

#[derive(Clone, Debug, PartialEq)]
pub struct AnimalParams {
    pub mass: f64,
    pub energy_max: f64,
    /// Plants per day in kg; 0 for pure hunters.
    pub intake: f64,
    /// Grass this species cannot reach, kg per cell.
    pub residual: f64,
    pub speed: u32,
    pub sight: u32,
    pub maturity: u32,
    pub cooldown: u32,
    pub litter: (u32, u32),
    /// No breeding with this many others of the species (`.1`) within `.0` steps.
    pub crowd: (u32, u32),
    pub max_age: u32,
    pub death_rate: f64,
    /// Chance that an attack on this species succeeds before weakness and cover.
    pub catch_chance: f64,
    /// One bit per terrain it can live on.
    pub habitat: u16,
    /// One bit per species it hunts.
    pub prey: u32,
    /// Hunting attempts per day.
    pub attacks: u32,
    /// Most MJ per day from insects and other small life.
    pub insects: f64,
    pub scavenges: bool,
    /// Cost relative to a mammal of the same mass.
    pub metabolism: f64,
    /// Breeding seasons, one bit each from spring.
    pub breeding: u8,
    pub hibernates: bool,
    /// Away from the map in autumn and winter.
    pub leaves: bool,
    /// Stays with its own kind.
    pub social: bool,
    /// Lies still until hungry.
    pub ambush: bool,
}

impl AnimalParams {
    pub fn lives_on(&self, terrain: Terrain) -> bool {
        self.habitat & (1 << terrain as u16) != 0
    }

    pub fn swims(&self) -> bool {
        self.lives_on(Terrain::Lake) || self.lives_on(Terrain::Sea)
    }

    /// Birds: the only animals here that travel this far per day and breed by season.
    pub fn flies(&self) -> bool {
        self.speed >= 8 && self.mass < 5.0
    }
}

impl Default for Params {
    fn default() -> Self {
        Self {
            sea_level: 0.30,
            beach_line: 0.38,
            hills_line: 0.82,
            mountain_line: 0.94,
            forest_wetness: 0.68,
            marsh_wetness: 0.92,
            lake_wetness: 0.97,
            beach_width: 2,
            island_edge: 2.5,
            biomes: [
                biome(1.0, 1.0),
                biome(0.4, 0.5),
                biome(0.8, 0.8),
                biome(0.1, 1.0),
                biome(0.5, 0.8),
                biome(0.0, 1.0),
                biome(1.2, 1.0),
                biome(0.8, 1.0),
                biome(1.5, 1.0),
                biome(0.3, 0.7),
                biome(0.0, 1.0),
                biome(0.0, 1.0),
            ],

            temp_mean: 13.0,
            temp_amplitude: 9.0,
            temp_lag_days: 45.0,
            temp_lapse: 12.0,

            rain_chance: [0.35, 0.20, 0.35, 0.30],
            rain_depth: 8.0,
            evapotranspiration: 0.15,
            shore_water: 60.0,

            grass_capacity: 60.0,
            grass_growth: 0.08,
            grass_seed: 0.5,
            grass_senescence: 0.005,
            grass_half: 1.0,
            grass_energy: 10.0,

            activity: 1.8,
            cold_cost: 0.02,
            move_cost: 0.05,
            content: 0.7,
            hunger: 0.8,

            breeding_energy: 0.7,
            breeding_chance: 0.1,
            birth_energy: 0.2,
            parent_reserve: 0.3,

            cover_grass: 36.0,
            cover_factor: 0.6,
            scarce_prey: 0.002,
            scarce_area: 20_000,
            edible_share: 0.9,
            meat_energy: 7.0,

            animals: crate::species::table(),
        }
    }
}

impl Params {
    /// Grass one animal takes in a day from a cell holding `grass`, kg.
    pub fn ration(&self, animal: &AnimalParams, grass: f64) -> f64 {
        let available = (grass - animal.residual).max(0.0);
        (animal.intake * available / (available + self.grass_half)).min(available)
    }
}
