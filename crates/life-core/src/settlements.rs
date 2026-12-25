//! Rule-based villages: gather, farm, plant, log, fish, trade, grow and decline.

use crate::Rng;
use crate::animals::{Cause, DayStats};
use crate::{Animal, Grid, Params, Species, Terrain, World};
use serde::{Deserialize, Serialize};

pub const MAX_SETTLEMENTS: usize = 4;
/// MJ one person needs per day.
const NEED: f64 = 10.0;
/// MJ per kg of crop.
const CROP_ENERGY: f64 = 14.0;
const FOUNDERS: f64 = 20.0;

#[derive(Clone, Copy, Debug, PartialEq, Eq, PartialOrd, Ord, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub enum Stage {
    Camp,
    Village,
    Town,
    PortTown,
}

impl Stage {
    fn capacity(self) -> f64 {
        [40.0, 150.0, 500.0, 1500.0][self as usize]
    }

    fn radius(self) -> u32 {
        [8, 12, 18, 22][self as usize]
    }
}

#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct Settlement {
    pub id: u32,
    pub cell: u32,
    pub people: f64,
    /// MJ.
    pub food: f64,
    pub wood: f64,
    pub stage: Stage,
}

impl Settlement {
    pub(crate) fn new(id: u32, cell: u32, people: f64) -> Self {
        Self {
            id,
            cell,
            people,
            food: people * NEED * 90.0,
            wood: 10.0,
            stage: Stage::Camp,
        }
    }

    pub(crate) fn founders(id: u32, cell: u32) -> Self {
        Self::new(id, cell, FOUNDERS)
    }
}

#[derive(Clone, Copy, Debug, PartialEq)]
pub(crate) enum News {
    Founded,
    Advanced(Stage),
    Abandoned,
}

pub(crate) struct Land<'a> {
    pub day: u32,
    pub grid: Grid,
    pub params: &'a Params,
    pub world: &'a mut World,
    pub animals: &'a mut Vec<Animal>,
    pub rng: &'a mut Rng,
    pub stats: &'a mut DayStats,
}

/// Cells of each use within a settlement's reach, nearest first.
struct Around {
    cells: Vec<usize>,
}

impl Around {
    fn of(grid: Grid, center: usize, radius: u32) -> Self {
        let mut cells: Vec<usize> = (0..grid.cells())
            .filter(|&c| grid.distance(center, c) <= radius)
            .collect();
        cells.sort_by_key(|&c| (grid.distance(center, c), c));
        Self { cells }
    }

    fn count(&self, world: &World, terrain: Terrain) -> usize {
        self.cells
            .iter()
            .filter(|&&c| world.terrain[c] == terrain)
            .count()
    }
}

impl Land<'_> {
    fn build(&mut self, cell: usize, terrain: Terrain) {
        self.world.terrain[cell] = terrain;
        let capacity = self.world.capacity(cell, self.params) as f32;
        self.world.grass[cell] = self.world.grass[cell].min(capacity);
        self.world.changed = true;
    }

    /// People take up to `quota` animals of `quarry` in reach and return the meat.
    fn catch(&mut self, center: usize, radius: u32, quarry: &[Species], quota: f64) -> f64 {
        let whole = quota as u32 + u32::from(self.rng.chance(quota.fract()));
        let (mut taken, mut meat) = (0, 0.0);
        let (grid, params, stats) = (self.grid, self.params, &mut *self.stats);
        let rng = &mut *self.rng;
        self.animals.retain(|a| {
            if taken >= whole
                || !quarry.contains(&a.species)
                || grid.distance(center, a.cell as usize) > radius
                || !rng.chance(0.3)
            {
                return true;
            }
            taken += 1;
            meat +=
                params.edible_share * params.animals[a.species as usize].mass * params.meat_energy;
            stats.deaths[a.species as usize][Cause::Human as usize] += 1;
            stats.energy.lost_at_death += a.energy;
            false
        });
        meat
    }

    /// One day of one settlement.
    fn live(&mut self, s: &mut Settlement) -> Vec<News> {
        use Species::{Boar, Carp, Deer, Herring, Mallard, Rabbit, Wolf};
        let center = s.cell as usize;
        let reach = s.stage.radius();
        let around = Around::of(self.grid, center, reach);

        // Fields: a fixed share of the standing crop, as far as there are hands.
        let mut hands = s.people as usize;
        let mut harvest = 0.0;
        for &c in &around.cells {
            if hands == 0 {
                break;
            }
            if self.world.terrain[c] == Terrain::Field {
                hands -= 1;
                // Only the surplus, so the field keeps regrowing.
                let keep = 0.3 * self.world.capacity(c, self.params);
                let crop = (f64::from(self.world.grass[c]) - keep).max(0.0) * 0.1;
                self.world.grass[c] -= crop as f32;
                harvest += crop * CROP_ENERGY;
            }
        }
        let fields = around.count(self.world, Terrain::Field);
        let groves = around.count(self.world, Terrain::Plantation);
        let forest = around.count(self.world, Terrain::Forest);

        let gathered = s.people.min(80.0) * 8.0;
        let hungry = s.food < s.people * NEED * 180.0;
        let game = if hungry {
            self.catch(
                center,
                reach,
                &[Deer, Boar, Rabbit, Mallard],
                s.people / 100.0,
            )
        } else {
            0.0
        };
        // Wolves near houses are driven off or shot.
        self.catch(center, 6, &[Wolf], 0.02);
        let mut fish = 0.0;
        if s.stage == Stage::PortTown && hungry {
            fish = self.catch(center, 40, &[Herring, Carp], s.people / 150.0);
        }
        let orchard = groves as f64 * 5.0;
        s.food += harvest + gathered + game + fish + orchard;

        let logs = (forest as f64 * 0.02 + groves as f64 * 0.2).min(s.people * 0.05);
        s.wood += logs;
        // A port trades surplus wood for food.
        if s.stage == Stage::PortTown && s.food < s.people * NEED * 60.0 {
            let sold = s.wood.min(20.0);
            s.wood -= sold;
            s.food += sold * 50.0;
        }

        let need = s.people * NEED;
        if s.food >= need {
            s.food -= need;
            // Families grow only with a winter's worth in store.
            if s.food > need * 45.0 {
                s.people = (s.people * 1.002).min(s.stage.capacity());
            }
        } else {
            s.people -= (need - s.food) / NEED * 0.005;
            s.food = 0.0;
        }
        s.food = s.food.min(s.people * NEED * 360.0);
        s.wood = s.wood.min(500.0);

        if self.day.is_multiple_of(5) {
            self.expand(s, &around, fields, groves);
        }
        self.advance(s, fields)
    }

    fn expand(&mut self, s: &mut Settlement, around: &Around, fields: usize, groves: usize) {
        if s.wood < 5.0 {
            return;
        }
        let open = |w: &World, c: usize| {
            matches!(
                w.terrain[c],
                Terrain::Grassland | Terrain::Hills | Terrain::Forest
            )
        };
        let houses = around.count(self.world, Terrain::Town);
        let want = if s.people > 150.0 * houses as f64 {
            Some(Terrain::Town)
        } else if (fields as f64) < s.people / 2.0 {
            Some(Terrain::Field)
        } else if s.stage >= Stage::Town && groves < fields / 4 + 1 {
            Some(Terrain::Plantation)
        } else {
            None
        };
        let Some(terrain) = want else { return };
        // Grassland first, so forest is only cleared when the open ground is gone.
        let site = around
            .cells
            .iter()
            .copied()
            .find(|&c| self.world.terrain[c] == Terrain::Grassland)
            .or_else(|| around.cells.iter().copied().find(|&c| open(self.world, c)));
        if let Some(c) = site {
            self.build(c, terrain);
            s.wood -= 5.0;
        }
    }

    fn advance(&mut self, s: &mut Settlement, fields: usize) -> Vec<News> {
        let next = match s.stage {
            Stage::Camp if s.people >= 30.0 && s.food >= s.people * NEED * 30.0 => Stage::Village,
            Stage::Village if s.people >= 120.0 && fields >= 20 => Stage::Town,
            Stage::Town if s.people >= 250.0 && s.wood >= 40.0 => {
                let coast = Around::of(self.grid, s.cell as usize, 40);
                let Some(&site) = coast
                    .cells
                    .iter()
                    .find(|&&c| self.world.terrain[c] == Terrain::Beach)
                else {
                    return Vec::new();
                };
                self.build(site, Terrain::Port);
                s.wood -= 40.0;
                Stage::PortTown
            }
            _ => return Vec::new(),
        };
        s.stage = next;
        vec![News::Advanced(next)]
    }

    fn abandon(&mut self, s: &Settlement) {
        let around = Around::of(self.grid, s.cell as usize, 40);
        for &c in &around.cells {
            match self.world.terrain[c] {
                Terrain::Field | Terrain::Plantation | Terrain::Town => {
                    self.build(c, Terrain::Grassland);
                }
                Terrain::Port => self.build(c, Terrain::Beach),
                _ => {}
            }
        }
    }

    pub fn run(&mut self, settlements: &mut Vec<Settlement>, next_id: &mut u32) -> Vec<News> {
        let mut news = Vec::new();
        for s in settlements.iter_mut() {
            news.extend(self.live(s));
        }
        // A crowded town sends settlers out once a year.
        if self.day % 360 == 359 && settlements.len() < MAX_SETTLEMENTS {
            let parent = settlements
                .iter()
                .position(|s| s.stage >= Stage::Town && s.people > 0.8 * s.stage.capacity());
            if let Some(i) = parent {
                let from = settlements[i].cell as usize;
                let free = |c: usize| {
                    self.world.terrain[c] == Terrain::Grassland
                        && settlements
                            .iter()
                            .all(|s| self.grid.distance(c, s.cell as usize) >= 30)
                };
                let site = (0..self.grid.cells())
                    .filter(|&c| free(c))
                    .min_by_key(|&c| (self.grid.distance(from, c), c));
                if let Some(c) = site {
                    settlements[i].people -= FOUNDERS;
                    settlements.push(Settlement::founders(*next_id, c as u32));
                    *next_id += 1;
                    self.build(c, Terrain::Town);
                    news.push(News::Founded);
                }
            }
        }
        let mut i = 0;
        while i < settlements.len() {
            if settlements[i].people < 5.0 {
                let gone = settlements.remove(i);
                self.abandon(&gone);
                news.push(News::Abandoned);
            } else {
                i += 1;
            }
        }
        news
    }
}
