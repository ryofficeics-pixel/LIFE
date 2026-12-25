use crate::{Grid, Params, Rng};
use serde::{Deserialize, Deserializer, Serialize, Serializer};

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
#[repr(u8)]
pub enum Terrain {
    Grassland = 0,
    Forest = 1,
    Marsh = 2,
    Beach = 3,
    Hills = 4,
    Mountain = 5,
    Lake = 6,
    Sea = 7,
    Field = 8,
    Plantation = 9,
    Town = 10,
    Port = 11,
}

impl Terrain {
    pub const ALL: [Self; 12] = [
        Self::Grassland,
        Self::Forest,
        Self::Marsh,
        Self::Beach,
        Self::Hills,
        Self::Mountain,
        Self::Lake,
        Self::Sea,
        Self::Field,
        Self::Plantation,
        Self::Town,
        Self::Port,
    ];

    /// Open land: where people can walk and most land animals live.
    pub fn passable(self) -> bool {
        !matches!(
            self,
            Self::Mountain | Self::Lake | Self::Sea | Self::Town | Self::Port
        )
    }

    pub fn water(self) -> bool {
        matches!(self, Self::Lake | Self::Sea)
    }

    fn from_code(code: u8) -> Result<Self, String> {
        Self::ALL
            .get(usize::from(code))
            .copied()
            .ok_or_else(|| format!("unknown terrain {code}"))
    }
}

impl Serialize for Terrain {
    fn serialize<S: Serializer>(&self, s: S) -> Result<S::Ok, S::Error> {
        s.serialize_u8(*self as u8)
    }
}

impl<'de> Deserialize<'de> for Terrain {
    fn deserialize<D: Deserializer<'de>>(d: D) -> Result<Self, D::Error> {
        Self::from_code(u8::deserialize(d)?).map_err(serde::de::Error::custom)
    }
}

/// Cell state as parallel arrays, row by row. Odd rows are shifted right by half a cell.
#[derive(Clone, Debug, PartialEq)]
pub struct World {
    pub terrain: Vec<Terrain>,
    /// Rank of the cell's height among all cells, 0 to 1.
    pub elevation: Vec<f32>,
    pub fertility: Vec<f32>,
    /// Soil water, mm.
    pub water: Vec<f32>,
    /// Plant dry matter, kg: grass on land, water plants and plankton in lake and sea.
    pub grass: Vec<f32>,
    /// Meat left by the dead, MJ.
    pub carrion: Vec<f32>,
    /// Set when terrain changed during a day.
    pub changed: bool,
    /// Derived from `terrain`: marsh, or next to a lake.
    pub moist: Vec<bool>,
}

/// The part of a world that the seed cannot reproduce.
#[derive(Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct Cells {
    /// One digit per cell.
    terrain: String,
    water: Vec<f32>,
    grass: Vec<f32>,
    carrion: Vec<f32>,
}

impl World {
    pub fn generate(size: u16, rng: &mut Rng, p: &Params) -> Self {
        let grid = Grid::new(size);
        let n = usize::from(size);
        let span = f64::from(size);

        let mut height = noise(n, span / 4.0, 5, rng);
        for (cell, h) in height.iter_mut().enumerate() {
            let from_center = |i: usize| ((2 * i + 1) as f64 / span - 1.0).abs();
            // A square with round corners: the fourth root of x^4 + y^4.
            let (x, y) = (from_center(cell % n), from_center(cell / n));
            let edge = (x * x * x * x + y * y * y * y).sqrt().sqrt();
            let t = ((edge - 0.5) / 0.5).max(0.0);
            *h -= p.island_edge * t * t;
        }
        let elevation = rank(&height);
        let fertility = rank(&noise(n, span / 9.0, 4, rng));
        let wetness = rank(&noise(n, span / 7.0, 4, rng));

        let mut world = Self {
            terrain: classify(grid, &elevation, &wetness, p),
            elevation,
            fertility,
            water: vec![0.0; grid.cells()],
            grass: vec![0.0; grid.cells()],
            carrion: vec![0.0; grid.cells()],
            changed: false,
            moist: Vec::new(),
        };
        world.derive_moisture(grid);
        for cell in 0..grid.cells() {
            if world.terrain[cell].passable() || world.terrain[cell].water() {
                let water = if world.terrain[cell].water() {
                    100.0
                } else {
                    p.shore_water
                };
                world.water[cell] = water as f32;
                world.grass[cell] = (world.capacity(cell, p) / 2.0) as f32;
            }
        }
        world
    }

    /// Most grass the cell can hold, kg.
    pub fn capacity(&self, cell: usize, p: &Params) -> f64 {
        let biome = &p.biomes[self.terrain[cell] as usize];
        p.grass_capacity * biome.grass * f64::from(self.fertility[cell])
    }

    pub fn derive_moisture(&mut self, grid: Grid) {
        self.moist = (0..grid.cells())
            .map(|cell| {
                self.terrain[cell] == Terrain::Marsh
                    || grid
                        .neighbours(cell)
                        .any(|n| self.terrain[n] == Terrain::Lake)
            })
            .collect();
    }

    pub fn cells(&self) -> Cells {
        Cells {
            terrain: self
                .terrain
                .iter()
                .map(|&t| (b'0' + t as u8) as char)
                .collect(),
            water: self.water.clone(),
            grass: self.grass.clone(),
            carrion: self.carrion.clone(),
        }
    }

    /// Puts saved cells onto a world generated from the same config.
    pub fn restore(&mut self, saved: Cells, grid: Grid, p: &Params) -> Result<(), String> {
        let count = grid.cells();
        let lengths = [
            saved.terrain.len(),
            saved.water.len(),
            saved.grass.len(),
            saved.carrion.len(),
        ];
        if lengths != [count; 4] {
            return Err(format!("expected {count} cells per field"));
        }
        self.terrain = saved
            .terrain
            .bytes()
            .map(|b| Terrain::from_code(b.wrapping_sub(b'0')))
            .collect::<Result<_, _>>()?;
        let within =
            |values: &[f32], max: f64| values.iter().all(|&v| (0.0..=max as f32).contains(&v));
        let fullest = p.biomes.iter().map(|b| b.grass).fold(0.0, f64::max);
        if !within(&saved.water, 100.0)
            || !within(&saved.grass, p.grass_capacity * fullest)
            || !within(&saved.carrion, f64::from(f32::MAX))
        {
            return Err("cell value out of range".into());
        }
        self.water = saved.water;
        self.grass = saved.grass;
        self.carrion = saved.carrion;
        self.derive_moisture(grid);
        Ok(())
    }
}

fn classify(grid: Grid, elevation: &[f32], wetness: &[f32], p: &Params) -> Vec<Terrain> {
    let below = |cell: usize, line: f64| f64::from(elevation[cell]) < line;
    let above = |cell: usize, line: f64| f64::from(wetness[cell]) > line;
    let mut terrain: Vec<Terrain> = (0..grid.cells())
        .map(|cell| match cell {
            c if below(c, p.sea_level) => Terrain::Lake,
            c if !below(c, p.mountain_line) => Terrain::Mountain,
            c if above(c, p.lake_wetness) => Terrain::Lake,
            c if above(c, p.marsh_wetness) => Terrain::Marsh,
            c if above(c, p.forest_wetness) => Terrain::Forest,
            c if !below(c, p.hills_line) => Terrain::Hills,
            _ => Terrain::Grassland,
        })
        .collect();

    // Water connected to the edge of the map is sea.
    let mut open: Vec<usize> = (0..grid.cells())
        .filter(|&c| terrain[c] == Terrain::Lake && grid.neighbours(c).count() < 6)
        .collect();
    while let Some(cell) = open.pop() {
        if terrain[cell] == Terrain::Lake {
            terrain[cell] = Terrain::Sea;
            open.extend(grid.neighbours(cell));
        }
    }

    for _ in 0..p.beach_width {
        let shore: Vec<usize> = (0..grid.cells())
            .filter(|&c| terrain[c].passable() && terrain[c] != Terrain::Beach)
            .filter(|&c| below(c, p.beach_line))
            .filter(|&c| {
                grid.neighbours(c)
                    .any(|n| matches!(terrain[n], Terrain::Sea | Terrain::Beach))
            })
            .collect();
        for cell in shore {
            terrain[cell] = Terrain::Beach;
        }
    }
    terrain
}

/// Replaces values by their rank, 0 to 1, so every seed has the same share of each level.
fn rank(values: &[f64]) -> Vec<f32> {
    let mut order: Vec<usize> = (0..values.len()).collect();
    order.sort_by(|&a, &b| values[a].total_cmp(&values[b]).then(a.cmp(&b)));
    let mut ranks = vec![0.0; values.len()];
    for (position, cell) in order.into_iter().enumerate() {
        ranks[cell] = (position as f64 / (values.len() - 1) as f64) as f32;
    }
    ranks
}

/// Value noise. `feature` is the width in cells of the largest shapes; each octave halves it.
fn noise(n: usize, feature: f64, octaves: u32, rng: &mut Rng) -> Vec<f64> {
    let mut field = vec![0.0; n * n];
    let (mut scale, mut weight) = (feature, 1.0);
    for _ in 0..octaves {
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
    field
}

fn smooth(t: f64) -> f64 {
    t * t * (3.0 - 2.0 * t)
}
