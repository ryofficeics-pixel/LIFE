//! Deterministic ecosystem engine. No DOM, JavaScript or clock dependency.

pub mod climate;
mod config;
mod engine;
pub mod grass;
mod hex;
mod params;
mod rng;
mod world;

pub use config::{Config, MAX_ANIMALS, SIZES};
pub use engine::Engine;
pub use hex::Grid;
pub use params::Params;
pub use rng::Rng;
pub use world::{Terrain, World};

/// Bump whenever a parameter, equation or random draw order changes.
pub const MODEL_VERSION: &str = "0.1.0";
