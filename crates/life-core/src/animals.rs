use crate::climate::{Season, at_elevation};
use crate::config::MAX_ANIMALS;
use crate::{Grid, Params, Rng, World};
use serde::{Deserialize, Serialize};

#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
#[repr(u8)]
pub enum Species {
    Rabbit = 0,
    Deer = 1,
    Wolf = 2,
}

impl Species {
    pub const ALL: [Self; 3] = [Self::Rabbit, Self::Deer, Self::Wolf];
}

#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct Animal {
    pub id: u32,
    pub species: Species,
    pub cell: u32,
    /// MJ.
    pub energy: f64,
    /// Days.
    pub age: u32,
    /// Days until it can reproduce again.
    pub cooldown: u32,
}

/// Index into the second axis of `DayStats::deaths`.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
#[repr(usize)]
pub enum Cause {
    Starvation = 0,
    Predation = 1,
    OldAge = 2,
    Background = 3,
}

/// MJ moved during one day.
#[derive(Clone, Debug, Default, PartialEq)]
pub struct EnergyFlow {
    pub grazed: f64,
    pub hunted: f64,
    pub spent: f64,
    pub lost_at_death: f64,
}

#[derive(Clone, Debug, Default, PartialEq)]
pub struct DayStats {
    pub births: [u32; 3],
    pub deaths: [[u32; 4]; 3],
    pub energy: EnergyFlow,
}

/// Kleiber's basal metabolic rate, MJ per day. Two square roots give the 3/4 power without `pow`.
pub fn basal_rate(mass: f64) -> f64 {
    0.293 * (mass * mass.sqrt()).sqrt()
}

const NONE: u32 = u32::MAX;

/// Which living prey stands where, as linked lists threaded through the animal indices.
struct Prey {
    first: Vec<u32>,
    next: Vec<u32>,
    prev: Vec<u32>,
}

impl Prey {
    fn new(cells: usize, animals: &[Animal]) -> Self {
        let mut prey = Self {
            first: vec![NONE; cells],
            next: vec![NONE; animals.len()],
            prev: vec![NONE; animals.len()],
        };
        for (i, animal) in animals.iter().enumerate() {
            if animal.species != Species::Wolf {
                prey.insert(i, animal.cell as usize);
            }
        }
        prey
    }

    fn insert(&mut self, i: usize, cell: usize) {
        let head = self.first[cell];
        self.next[i] = head;
        self.prev[i] = NONE;
        if head != NONE {
            self.prev[head as usize] = i as u32;
        }
        self.first[cell] = i as u32;
    }

    fn remove(&mut self, i: usize, cell: usize) {
        let (prev, next) = (self.prev[i], self.next[i]);
        if prev == NONE {
            self.first[cell] = next;
        } else {
            self.next[prev as usize] = next;
        }
        if next != NONE {
            self.prev[next as usize] = prev;
        }
    }

    fn at(&self, cell: usize) -> impl Iterator<Item = usize> {
        let mut i = self.first[cell];
        core::iter::from_fn(move || {
            let current = i;
            (current != NONE).then(|| {
                i = self.next[current as usize];
                current as usize
            })
        })
    }
}

/// Breadth-first search over passable cells, reusing its buffers between calls.
struct Paths {
    seen: Vec<u32>,
    stamp: u32,
    from: Vec<u32>,
    queue: Vec<(u32, u32)>,
}

impl Paths {
    fn new(cells: usize) -> Self {
        Self {
            seen: vec![0; cells],
            stamp: 0,
            from: vec![0; cells],
            queue: Vec::new(),
        }
    }

    /// Visits passable cells nearest first, up to `reach` steps away, until `visit` returns true.
    fn search(
        &mut self,
        world: &World,
        grid: Grid,
        start: usize,
        reach: u32,
        mut visit: impl FnMut(usize) -> bool,
    ) {
        self.stamp += 1;
        self.queue.clear();
        self.queue.push((start as u32, 0));
        self.seen[start] = self.stamp;
        let mut next = 0;
        while let Some(&(cell, steps)) = self.queue.get(next) {
            next += 1;
            if visit(cell as usize) {
                return;
            }
            if steps == reach {
                continue;
            }
            for n in grid.neighbours(cell as usize) {
                if self.seen[n] != self.stamp && world.terrain[n].passable() {
                    self.seen[n] = self.stamp;
                    self.from[n] = cell;
                    self.queue.push((n as u32, steps + 1));
                }
            }
        }
    }

    /// The cell reached by walking at most `speed` steps toward `target`, and the steps taken.
    fn walk(&self, start: usize, target: usize, speed: u32) -> (usize, u32) {
        let mut route = vec![target];
        let mut cell = target;
        while cell != start {
            cell = self.from[cell] as usize;
            route.push(cell);
        }
        let steps = (route.len() - 1).min(speed as usize);
        (route[route.len() - 1 - steps], steps as u32)
    }
}

pub struct Day<'a> {
    pub day: u32,
    /// °C at middle elevation.
    pub air: f64,
    pub grid: Grid,
    pub params: &'a Params,
    pub world: &'a mut World,
    pub rng: &'a mut Rng,
    pub animals: &'a mut Vec<Animal>,
    pub next_id: &'a mut u32,
}

struct Run<'a> {
    env: Day<'a>,
    prey: Prey,
    paths: Paths,
    wolves: Vec<usize>,
    dead: Vec<bool>,
    newborns: Vec<Animal>,
    stats: DayStats,
}

/// One day for every animal, in random order.
pub fn live(env: Day) -> DayStats {
    let mut order: Vec<usize> = (0..env.animals.len()).collect();
    for i in (1..order.len()).rev() {
        order.swap(i, env.rng.below(i as u32 + 1) as usize);
    }
    let mut run = Run {
        prey: Prey::new(env.grid.cells(), env.animals),
        paths: Paths::new(env.grid.cells()),
        wolves: (0..env.animals.len())
            .filter(|&i| env.animals[i].species == Species::Wolf)
            .collect(),
        dead: vec![false; env.animals.len()],
        newborns: Vec::new(),
        stats: DayStats::default(),
        env,
    };
    for i in order {
        if !run.dead[i] {
            run.act(i);
        }
    }
    let Run {
        env,
        dead,
        newborns,
        stats,
        ..
    } = run;
    let mut dead = dead.into_iter();
    env.animals.retain(|_| !dead.next().unwrap_or(false));
    env.animals.extend(newborns);
    stats
}

impl Run<'_> {
    fn act(&mut self, i: usize) {
        let animal = &mut self.env.animals[i];
        animal.age += 1;
        animal.cooldown = animal.cooldown.saturating_sub(1);
        let species = animal.species;
        let params = self.env.params;
        let p = &params.animals[species as usize];
        let elevation = f64::from(self.env.world.elevation[animal.cell as usize]);
        let t = at_elevation(self.env.air, elevation, params);
        let cold = 1.0 + params.cold_cost * (-t).max(0.0);
        let rate = basal_rate(p.mass);
        self.spend(i, params.activity * rate * cold);

        let hungry = self.env.animals[i].energy < params.hunger * p.energy_max;
        let steps = match species {
            Species::Wolf if hungry => self.hunt(i),
            Species::Wolf => self.wander(i),
            _ => {
                let steps = match self.nearest_wolf(i) {
                    Some(wolf) => self.flee(i, wolf),
                    None if hungry => self.seek_grass(i),
                    None => self.wander(i),
                };
                if hungry {
                    self.graze(i);
                }
                steps
            }
        };
        self.spend(i, params.move_cost * rate * f64::from(steps));
        self.reproduce(i);

        let animal = &self.env.animals[i];
        if animal.energy <= 0.0 {
            self.die(i, Cause::Starvation);
        } else if animal.age > p.max_age {
            self.die(i, Cause::OldAge);
        } else if self.env.rng.chance(p.death_rate) {
            self.die(i, Cause::Background);
        }
    }

    fn spend(&mut self, i: usize, energy: f64) {
        self.env.animals[i].energy -= energy;
        self.stats.energy.spent += energy;
    }

    fn cell(&self, i: usize) -> usize {
        self.env.animals[i].cell as usize
    }

    fn move_to(&mut self, i: usize, cell: usize) {
        if self.env.animals[i].species != Species::Wolf {
            self.prey.remove(i, self.cell(i));
            self.prey.insert(i, cell);
        }
        self.env.animals[i].cell = cell as u32;
    }

    fn nearest_wolf(&self, i: usize) -> Option<usize> {
        let sight = self.env.params.animals[self.env.animals[i].species as usize].sight;
        let here = self.cell(i);
        self.wolves
            .iter()
            .filter(|&&w| !self.dead[w])
            .map(|&w| (self.env.grid.distance(here, self.cell(w)), self.cell(w)))
            .filter(|&(distance, _)| distance <= sight)
            .min()
            .map(|(_, cell)| cell)
    }

    fn flee(&mut self, i: usize, wolf: usize) -> u32 {
        let grid = self.env.grid;
        let mut cell = self.cell(i);
        let mut steps = 0;
        while steps < self.env.params.animals[self.env.animals[i].species as usize].speed {
            let farther = grid
                .neighbours(cell)
                .filter(|&n| self.env.world.terrain[n].passable())
                .map(|n| (grid.distance(n, wolf), n))
                .max()
                .filter(|&(distance, _)| distance > grid.distance(cell, wolf));
            let Some((_, next)) = farther else { break };
            cell = next;
            steps += 1;
        }
        self.move_to(i, cell);
        steps
    }

    fn wander(&mut self, i: usize) -> u32 {
        let direction = self.env.rng.below(7) as usize;
        let target = self
            .env
            .grid
            .neighbour(self.cell(i), direction)
            .filter(|&n| self.env.world.terrain[n].passable());
        target.map_or(0, |cell| {
            self.move_to(i, cell);
            1
        })
    }

    /// A hungry animal with no food in sight walks a straight line as far as it can.
    fn roam(&mut self, i: usize) -> u32 {
        let speed = self.env.params.animals[self.env.animals[i].species as usize].speed;
        let direction = self.env.rng.below(6) as usize;
        let start = self.cell(i);
        let (mut cell, mut steps) = (start, 0);
        while steps < speed {
            let ahead = self.env.grid.neighbour(cell, direction);
            let Some(next) = ahead.filter(|&n| self.env.world.terrain[n].passable()) else {
                break;
            };
            cell = next;
            steps += 1;
        }
        self.move_to(i, cell);
        steps
    }

    fn seek_grass(&mut self, i: usize) -> u32 {
        let params = self.env.params;
        let p = &params.animals[self.env.animals[i].species as usize];
        let start = self.cell(i);
        let world = &*self.env.world;
        let (mut best, mut target) = (0.0, start);
        self.paths
            .search(world, self.env.grid, start, p.sight, |cell| {
                let ration = params.ration(p, f64::from(world.grass[cell]));
                if ration > best {
                    (best, target) = (ration, cell);
                }
                best >= params.content * p.intake
            });
        if best <= 0.0 {
            return self.roam(i);
        }
        let (cell, steps) = self.paths.walk(start, target, p.speed);
        self.move_to(i, cell);
        steps
    }

    fn graze(&mut self, i: usize) {
        let params = self.env.params;
        let p = &params.animals[self.env.animals[i].species as usize];
        let cell = self.cell(i);
        let room = (p.energy_max - self.env.animals[i].energy) / params.grass_energy;
        let ration = params
            .ration(p, f64::from(self.env.world.grass[cell]))
            .min(room);
        self.env.world.grass[cell] -= ration as f32;
        self.env.animals[i].energy += ration * params.grass_energy;
        self.stats.energy.grazed += ration * params.grass_energy;
    }

    /// Goes from prey to prey until the wolf is fed, out of attempts or out of range for the day.
    fn hunt(&mut self, i: usize) -> u32 {
        let params = self.env.params;
        let p = &params.animals[Species::Wolf as usize];
        let mut walked = 0;
        for _ in 0..params.attacks {
            if self.env.animals[i].energy >= params.hunger * p.energy_max {
                break;
            }
            let start = self.cell(i);
            let Some(target) = self.find_prey(start, p.sight) else {
                break;
            };
            let (cell, steps) = self.paths.walk(start, target, p.speed - walked);
            self.move_to(i, cell);
            walked += steps;
            if self.env.grid.distance(cell, target) > 1 {
                break;
            }
            self.attack(i, target);
        }
        if walked == 0 { self.roam(i) } else { walked }
    }

    /// The nearest cell with prey within `reach` steps.
    fn find_prey(&mut self, start: usize, reach: u32) -> Option<usize> {
        let prey = &self.prey;
        let mut found = None;
        self.paths
            .search(self.env.world, self.env.grid, start, reach, |cell| {
                found = prey.at(cell).next().map(|_| cell);
                found.is_some()
            });
        found
    }

    fn attack(&mut self, wolf: usize, cell: usize) {
        let params = self.env.params;
        let herd = self.prey.at(cell).count() as u32;
        let pick = self.env.rng.below(herd) as usize;
        let Some(victim) = self.prey.at(cell).nth(pick) else {
            return;
        };
        let target = &self.env.animals[victim];
        let p = &params.animals[target.species as usize];
        let world = &*self.env.world;
        let mut cover = params.biomes[world.terrain[cell] as usize].cover;
        if target.species == Species::Rabbit && f64::from(world.grass[cell]) > params.cover_grass {
            cover *= params.cover_factor;
        }
        let weakness = 1.5 - target.energy / p.energy_max;
        if !self.env.rng.chance(p.catch_chance * weakness * cover) {
            return;
        }
        self.die(victim, Cause::Predation);
        let hunter = &mut self.env.animals[wolf];
        let room = params.animals[Species::Wolf as usize].energy_max - hunter.energy;
        let meal = (params.edible_share * p.mass * params.meat_energy).min(room);
        hunter.energy += meal;
        self.stats.energy.hunted += meal;
    }

    fn reproduce(&mut self, i: usize) {
        let params = self.env.params;
        let parent = &self.env.animals[i];
        let p = &params.animals[parent.species as usize];
        if parent.age < p.maturity
            || parent.cooldown > 0
            || parent.energy < params.breeding_energy * p.energy_max
            || Season::of(self.env.day) == Season::Winter
            || !self.env.rng.chance(params.breeding_chance)
        {
            return;
        }
        if self.crowded(i) {
            return;
        }
        let parent = &self.env.animals[i];
        let litter = p.litter.0 + self.env.rng.below(p.litter.1 - p.litter.0 + 1);
        let share = params.birth_energy * p.energy_max;
        let spare = parent.energy - params.parent_reserve * p.energy_max;
        let room = MAX_ANIMALS - self.env.animals.len() - self.newborns.len();
        let born = litter.min((spare / share) as u32).min(room as u32);
        if born == 0 {
            return;
        }
        let (species, cell) = (parent.species, parent.cell);
        for _ in 0..born {
            self.newborns.push(Animal {
                id: *self.env.next_id,
                species,
                cell,
                energy: share,
                age: 0,
                cooldown: 0,
            });
            *self.env.next_id += 1;
        }
        let parent = &mut self.env.animals[i];
        parent.energy -= share * f64::from(born);
        parent.cooldown = p.cooldown;
        self.stats.births[species as usize] += born;
    }

    fn crowded(&mut self, i: usize) -> bool {
        let species = self.env.animals[i].species;
        let (reach, limit) = self.env.params.animals[species as usize].crowd;
        let start = self.cell(i);
        let mut others = 0;
        if species == Species::Wolf {
            let near = |&&w: &&usize| {
                w != i && !self.dead[w] && self.env.grid.distance(start, self.cell(w)) <= reach
            };
            others = self.wolves.iter().filter(near).count() as u32;
        } else {
            let (prey, animals) = (&self.prey, &*self.env.animals);
            self.paths
                .search(self.env.world, self.env.grid, start, reach, |cell| {
                    let kin = prey.at(cell).filter(|&a| a != i);
                    others += kin.filter(|&a| animals[a].species == species).count() as u32;
                    others >= limit
                });
        }
        others >= limit
    }

    fn die(&mut self, i: usize, cause: Cause) {
        let animal = &self.env.animals[i];
        self.dead[i] = true;
        self.stats.deaths[animal.species as usize][cause as usize] += 1;
        self.stats.energy.lost_at_death += animal.energy;
        if animal.species != Species::Wolf {
            self.prey.remove(i, animal.cell as usize);
        }
    }
}
