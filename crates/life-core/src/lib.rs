//! Deterministic ecosystem engine. No DOM, JavaScript or clock dependency.

mod animals;
pub mod climate;
mod command;
mod config;
mod disasters;
mod engine;
mod events;
pub mod grass;
mod hex;
mod inspect;
mod metrics;
mod params;
mod rng;
mod settlements;
mod species;
mod world;

pub use animals::{Animal, Cause, DayStats, EnergyFlow, basal_rate};
pub use command::{Command, LogEntry};
pub use config::{Config, MAX_ANIMALS, SIZES};
pub use disasters::{Active, Disaster};
pub use engine::{Climate, Engine};
pub use events::{Event, EventRow};
pub use hex::Grid;
pub use inspect::{AnimalReport, CellReport};
pub use metrics::MetricRow;
pub use params::{AnimalParams, Biome, Params};
pub use rng::Rng;
pub use settlements::{MAX_SETTLEMENTS, Settlement, Stage};
pub use species::{COUNT as SPECIES_COUNT, Species};
pub use world::{Terrain, World};

/// Bump whenever a parameter, equation or random draw order changes.
pub const MODEL_VERSION: &str = "0.2.1";
