use crate::{Grid, Params, Rng};
use serde::{Deserialize, Serialize};

#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[serde(try_from = "u8", into = "u8")]
#[repr(u8)]
pub enum Terrain {
    Soil = 0,
    Water = 1,
    Rock = 2,
}

impl From<Terrain> for u8 {
    fn from(terrain: Terrain) -> Self {
        terrain as u8
    }
}

impl TryFrom<u8> for Terrain {
    type Error = String;

    fn try_from(code: u8) -> Result<Self, String> {
        match code {
            0 => Ok(Self::Soil),
            1 => Ok(Self::Water),
            2 => Ok(Self::Rock),
            _ => Err(format!("unknown terrain {code}")),
        }
    }
}

/// Cell state as parallel arrays, row by row. Odd rows are shifted right by half a cell.
#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct World {
    pub terrain: Vec<Terrain>,
    pub elevation: Vec<f64>,
    pub fertility: Vec<f64>,
    /// Soil water, mm.
    pub water: Vec<f64>,
    /// Grass dry matter, kg.
    pub grass: Vec<f64>,
}

impl World {
    pub fn generate(size: u16, rng: &mut Rng, p: &Params) -> Self {
        let elevation = noise(size, 10.0, rng);
        let fertility = noise(size, 7.0, rng);
        let terrain: Vec<Terrain> = elevation
            .iter()
            .map(|&e| match e {
                e if e < p.sea_level => Terrain::Water,
                e if e > p.rock_line => Terrain::Rock,
                _ => Terrain::Soil,
            })
            .collect();
        let grass = terrain
            .iter()
            .zip(&fertility)
            .map(|(&t, &f)| match t {
                Terrain::Soil => p.grass_capacity * f / 2.0,
                _ => 0.0,
            })
            .collect();
        Self {
            water: vec![p.shore_water; terrain.len()],
            terrain,
            elevation,
            fertility,
            grass,
        }
    }

    pub fn near_water(&self, grid: Grid, cell: usize) -> bool {
        grid.neighbours(cell)
            .any(|n| self.terrain[n] == Terrain::Water)
    }

    pub fn validate(&self, size: u16, p: &Params) -> Result<(), String> {
        let cells = Grid::new(size).cells();
        let fields = [
            (&self.elevation, 1.0),
            (&self.fertility, 1.0),
            (&self.water, 100.0),
            (&self.grass, p.grass_capacity),
        ];
        if self.terrain.len() != cells || fields.iter().any(|(f, _)| f.len() != cells) {
            return Err(format!("expected {cells} cells per field"));
        }
        if fields
            .iter()
            .any(|(f, max)| f.iter().any(|v| !(0.0..=*max).contains(v)))
        {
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
