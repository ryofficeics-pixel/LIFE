use crate::rng::Rng;
use serde::{Deserialize, Serialize};

/// Cell state as parallel arrays, row by row. Odd rows are shifted right by half a cell.
#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct World {
    pub elevation: Vec<f64>,
    pub fertility: Vec<f64>,
}

impl World {
    pub fn generate(size: u16, rng: &mut Rng) -> Self {
        Self {
            elevation: noise(size, 10.0, rng),
            fertility: noise(size, 7.0, rng),
        }
    }

    pub fn validate(&self, size: u16) -> Result<(), String> {
        let cells = usize::from(size) * usize::from(size);
        if self.elevation.len() != cells || self.fertility.len() != cells {
            return Err(format!("expected {cells} cells per field"));
        }
        let unit = |values: &[f64]| values.iter().all(|v| (0.0..=1.0).contains(v));
        if !unit(&self.elevation) || !unit(&self.fertility) {
            return Err("cell value out of range".into());
        }
        Ok(())
    }
}

/// Three octaves of value noise, stretched to exactly 0..1.
fn noise(size: u16, feature_cells: f64, rng: &mut Rng) -> Vec<f64> {
    let n = usize::from(size);
    let mut field = vec![0.0; n * n];
    let (mut scale, mut weight) = (feature_cells, 1.0);
    for _ in 0..3 {
        let side = (n as f64 / scale) as usize + 3;
        let lattice: Vec<f64> = (0..side * side).map(|_| rng.f64()).collect();
        for (i, value) in field.iter_mut().enumerate() {
            let (row, col) = (i / n, i % n);
            let x = (col as f64 + if row % 2 == 1 { 0.5 } else { 0.0 }) / scale;
            let y = row as f64 * 0.866 / scale;
            let (x0, y0) = (x as usize, y as usize);
            let (tx, ty) = (smooth(x - x0 as f64), smooth(y - y0 as f64));
            let at = |dx: usize, dy: usize| lattice[(y0 + dy) * side + x0 + dx];
            let top = at(0, 0) + (at(1, 0) - at(0, 0)) * tx;
            let bottom = at(0, 1) + (at(1, 1) - at(0, 1)) * tx;
            *value += weight * (top + (bottom - top) * ty);
        }
        scale /= 2.0;
        weight /= 2.0;
    }
    let min = field.iter().copied().fold(f64::INFINITY, f64::min);
    let max = field.iter().copied().fold(f64::NEG_INFINITY, f64::max);
    for value in &mut field {
        *value = (*value - min) / (max - min);
    }
    field
}

fn smooth(t: f64) -> f64 {
    t * t * (3.0 - 2.0 * t)
}
