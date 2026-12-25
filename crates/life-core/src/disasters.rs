//! Ten hazards, random or triggered. Each is a record with days left and the cells it holds.

use crate::animals::{Cause, DayStats};
use crate::climate::Season;
use crate::settlements::Settlement;
use crate::{Animal, Grid, Params, Rng, Species, Terrain, World};
use serde::{Deserialize, Serialize};

#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub enum Disaster {
    Wildfire,
    Flood,
    Drought,
    HardWinter,
    Storm,
    Epidemic,
    Earthquake,
    Ashfall,
    Locusts,
    Spill,
}

impl Disaster {
    pub const ALL: [Self; 10] = [
        Self::Wildfire,
        Self::Flood,
        Self::Drought,
        Self::HardWinter,
        Self::Storm,
        Self::Epidemic,
        Self::Earthquake,
        Self::Ashfall,
        Self::Locusts,
        Self::Spill,
    ];

    fn days(self) -> u32 {
        match self {
            Self::Wildfire => 20,
            Self::Flood => 10,
            Self::Drought => 90,
            Self::HardWinter => 45,
            Self::Storm | Self::Earthquake => 2,
            Self::Epidemic | Self::Locusts | Self::Spill => 30,
            Self::Ashfall => 180,
        }
    }

    /// Chance per year at a rate of 1, when the season and weather allow it.
    fn per_year(self) -> f64 {
        match self {
            Self::Wildfire => 1.2,
            Self::Flood => 2.0,
            Self::Drought => 0.6,
            Self::HardWinter => 0.6,
            Self::Storm => 2.0,
            Self::Epidemic => 0.3,
            Self::Earthquake => 0.05,
            Self::Ashfall => 0.03,
            Self::Locusts => 0.4,
            Self::Spill => 0.2,
        }
    }
}

#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct Active {
    pub kind: Disaster,
    pub days_left: u32,
    pub center: u32,
    /// Burning front, flooded land, swarm or slick. Empty for weather.
    pub cells: Vec<u32>,
    /// Cells that have already burned.
    pub burnt: Vec<u32>,
    /// Who an epidemic strikes.
    pub species: Option<Species>,
}

/// What the weather loses or gains from the active hazards.
pub(crate) struct Weather {
    pub rain: f64,
    pub temperature: f64,
    pub growth: f64,
}

pub(crate) fn weather(active: &[Active]) -> Weather {
    let mut w = Weather {
        rain: 1.0,
        temperature: 0.0,
        growth: 1.0,
    };
    for a in active {
        match a.kind {
            Disaster::Drought => w.rain *= 0.2,
            Disaster::HardWinter => w.temperature -= 10.0,
            Disaster::Ashfall => {
                w.temperature -= 3.0;
                w.growth *= 0.5;
            }
            _ => {}
        }
    }
    w
}

pub(crate) struct Stage<'a> {
    pub grid: Grid,
    pub params: &'a Params,
    pub world: &'a mut World,
    pub animals: &'a mut Vec<Animal>,
    pub settlements: &'a mut [Settlement],
    pub rng: &'a mut Rng,
    pub stats: &'a mut DayStats,
}

impl Stage<'_> {
    fn around(&self, center: usize, radius: u32) -> Vec<u32> {
        (0..self.grid.cells())
            .filter(|&c| self.grid.distance(center, c) <= radius)
            .map(|c| c as u32)
            .collect()
    }

    /// Each animal that `chance` names dies with that probability.
    fn kill(&mut self, chance: impl Fn(&Animal) -> f64) {
        let (rng, stats, params) = (&mut *self.rng, &mut *self.stats, self.params);
        let carrion = &mut self.world.carrion;
        self.animals.retain(|a| {
            let p = chance(a);
            if p <= 0.0 || !rng.chance(p) {
                return true;
            }
            stats.deaths[a.species as usize][Cause::Disaster as usize] += 1;
            stats.energy.lost_at_death += a.energy;
            let mass = params.animals[a.species as usize].mass;
            carrion[a.cell as usize] += (params.edible_share * mass * params.meat_energy) as f32;
            false
        });
    }

    fn start(&mut self, kind: Disaster, center: u32) -> Active {
        let here = center as usize;
        let mut active = Active {
            kind,
            days_left: kind.days(),
            center,
            cells: Vec::new(),
            burnt: Vec::new(),
            species: None,
        };
        let low =
            |w: &World, c: u32| w.terrain[c as usize].passable() && w.elevation[c as usize] < 0.5;
        match kind {
            Disaster::Wildfire => active.cells = vec![center],
            Disaster::Flood => {
                active.cells = self.around(here, 14);
                active.cells.retain(|&c| low(self.world, c));
                for &c in &active.cells {
                    self.world.grass[c as usize] *= 0.5;
                }
                let cells = sorted(&active.cells);
                let params = self.params;
                self.kill(|a| {
                    let p = &params.animals[a.species as usize];
                    let drowns = p.mass <= 6.0 && !p.swims() && !p.flies();
                    if drowns && cells.binary_search(&a.cell).is_ok() {
                        0.3
                    } else {
                        0.0
                    }
                });
            }
            Disaster::Storm => {
                for &c in &self.around(here, 20) {
                    let c = c as usize;
                    if matches!(self.world.terrain[c], Terrain::Forest | Terrain::Plantation) {
                        self.world.grass[c] *= 0.7;
                    }
                }
                let (grid, params) = (self.grid, self.params);
                self.kill(|a| {
                    let near = grid.distance(here, a.cell as usize) <= 20;
                    if near && params.animals[a.species as usize].flies() {
                        0.1
                    } else {
                        0.0
                    }
                });
                self.damage(here, 20, 0.0, 0.5);
            }
            Disaster::Earthquake => {
                let mut coast = self.around(here, 25);
                coast.retain(|&c| self.world.terrain[c as usize] == Terrain::Beach);
                self.kill(|a| {
                    if coast.binary_search(&a.cell).is_ok() {
                        0.5
                    } else {
                        0.0
                    }
                });
                self.damage(here, 25, 0.2, 0.5);
                active.cells = coast;
            }
            Disaster::Epidemic => {
                // The most numerous species at the chosen cell, else in the world.
                let mut here_count = [0u32; crate::species::COUNT];
                for a in self.animals.iter() {
                    here_count[a.species as usize] += if a.cell == center { 1_000_000 } else { 1 };
                }
                let most = (0..here_count.len()).max_by_key(|&s| here_count[s]);
                active.species = most.map(|s| Species::ALL[s]);
            }
            Disaster::Locusts => active.cells = self.around(here, 3),
            Disaster::Spill => {
                active.cells = self.around(here, 8);
                active.cells.retain(|&c| {
                    matches!(self.world.terrain[c as usize], Terrain::Lake | Terrain::Sea)
                });
            }
            Disaster::Drought | Disaster::HardWinter | Disaster::Ashfall => {}
        }
        active
    }

    fn damage(&mut self, center: usize, radius: u32, people: f64, stores: f64) {
        let grid = self.grid;
        for s in self.settlements.iter_mut() {
            if grid.distance(center, s.cell as usize) <= radius {
                s.people *= 1.0 - people;
                s.food *= 1.0 - stores;
                s.wood *= 1.0 - stores;
            }
        }
    }

    fn day(&mut self, active: &mut Active) {
        match active.kind {
            Disaster::Wildfire => self.burn(active),
            Disaster::Flood => {
                for &c in &active.cells {
                    self.world.water[c as usize] = 100.0;
                }
            }
            Disaster::Epidemic => {
                if let Some(sick) = active.species {
                    self.kill(|a| if a.species == sick { 0.015 } else { 0.0 });
                }
            }
            Disaster::Locusts => {
                let mut center = active.center as usize;
                for _ in 0..3 {
                    let way = self.rng.below(6) as usize;
                    center = self.grid.neighbour(center, way).unwrap_or(center);
                }
                active.center = center as u32;
                active.cells = self.around(center, 3);
                for &c in &active.cells {
                    self.world.grass[c as usize] *= 0.6;
                }
            }
            Disaster::Spill => {
                for &c in &active.cells {
                    self.world.grass[c as usize] *= 0.9;
                }
                let cells = sorted(&active.cells);
                self.kill(|a| {
                    if cells.binary_search(&a.cell).is_ok() {
                        0.03
                    } else {
                        0.0
                    }
                });
            }
            _ => {}
        }
    }

    /// The front burns out and may light dry neighbours.
    fn burn(&mut self, active: &mut Active) {
        let front = std::mem::take(&mut active.cells);
        if front.is_empty() {
            active.days_left = 1;
            return;
        }
        let lit = sorted(&front);
        let params = self.params;
        self.kill(|a| {
            let p = &params.animals[a.species as usize];
            if lit.binary_search(&a.cell).is_err() || p.flies() {
                0.0
            } else if p.speed <= 4 {
                0.5
            } else {
                0.1
            }
        });
        for &c in &front {
            let c = c as usize;
            self.world.grass[c] *= 0.1;
            if matches!(self.world.terrain[c], Terrain::Plantation | Terrain::Field) {
                self.world.terrain[c] = Terrain::Grassland;
                self.world.changed = true;
            }
            self.damage(c, 0, 0.05, 0.1);
            active.burnt.push(c as u32);
        }
        active.burnt.sort_unstable();
        for &c in &front {
            for n in self.grid.neighbours(c as usize) {
                let dry = self.world.terrain[n].passable()
                    && self.world.grass[n] > 2.0
                    && self.world.water[n] < 75.0;
                let fresh = active.burnt.binary_search(&(n as u32)).is_err()
                    && !active.cells.contains(&(n as u32));
                if dry && fresh && self.rng.chance(0.3) {
                    active.cells.push(n as u32);
                }
            }
        }
    }

    pub fn trigger(&mut self, active: &mut Vec<Active>, kind: Disaster, center: u32) {
        let next = self.start(kind, center);
        active.retain(|a| a.kind != kind);
        active.push(next);
    }

    /// Rolls for new hazards, runs the active ones and returns those that began and ended.
    pub fn run(&mut self, active: &mut Vec<Active>, now: Now) -> (Vec<Disaster>, Vec<Disaster>) {
        let mut began = Vec::new();
        if now.rate > 0.0 {
            for kind in Disaster::ALL {
                let allowed = match kind {
                    Disaster::Wildfire => now.season == Season::Summer && now.soil_water < 60.0,
                    Disaster::Flood => now.rain > 15.0,
                    Disaster::Drought => now.season == Season::Summer,
                    Disaster::HardWinter => now.season == Season::Winter,
                    Disaster::Storm => matches!(now.season, Season::Autumn | Season::Winter),
                    Disaster::Locusts => now.season == Season::Summer && now.air > 18.0,
                    Disaster::Spill => now.ports,
                    _ => true,
                };
                // A flood follows one rainy day, so its chance is per such day.
                let per_day = match kind {
                    Disaster::Flood => kind.per_year() / 40.0,
                    Disaster::Epidemic
                    | Disaster::Earthquake
                    | Disaster::Ashfall
                    | Disaster::Spill => kind.per_year() / 360.0,
                    _ => kind.per_year() / 90.0,
                };
                if allowed
                    && !active.iter().any(|a| a.kind == kind)
                    && self.rng.chance(per_day * now.rate)
                {
                    let center = self.rng.below(self.grid.cells() as u32);
                    self.trigger(active, kind, center);
                    began.push(kind);
                }
            }
        }
        let mut ended = Vec::new();
        for a in active.iter_mut() {
            self.day(a);
            a.days_left -= 1;
            if a.days_left == 0 {
                ended.push(a.kind);
            }
        }
        active.retain(|a| a.days_left > 0);
        (began, ended)
    }
}

pub(crate) struct Now {
    pub rate: f64,
    pub season: Season,
    pub rain: f64,
    pub air: f64,
    pub soil_water: f64,
    pub ports: bool,
}

fn sorted(cells: &[u32]) -> Vec<u32> {
    let mut cells = cells.to_vec();
    cells.sort_unstable();
    cells
}
