//! Deterministic ecosystem engine. No DOM, JavaScript or clock dependency.

mod config;
mod engine;
mod rng;
mod world;

pub use config::{Config, MAX_ANIMALS, SIZES};
pub use engine::Engine;
pub use world::World;

/// Bump whenever a parameter, equation or random draw order changes.
pub const MODEL_VERSION: &str = "0.1.0";
