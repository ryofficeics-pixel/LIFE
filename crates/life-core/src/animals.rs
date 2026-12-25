use crate::climate::{Season, at_elevation};
use crate::config::MAX_ANIMALS;
use crate::grass::temperature_factor;
use crate::species::COUNT;
use crate::{AnimalParams, Grid, Params, Rng, Species, World};
use serde::{Deserialize, Serialize};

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
    Disaster = 4,
    Human = 5,
}

/// MJ moved during one day.
#[derive(Clone, Debug, Default, PartialEq)]
pub struct EnergyFlow {
    pub grazed: f64,
    pub hunted: f64,
    /// Insects and carrion.
    pub foraged: f64,
    /// Carried in by newcomers.
    pub arrived: f64,
    pub spent: f64,
    pub lost_at_death: f64,
}

#[derive(Clone, Debug, Default, PartialEq)]
pub struct DayStats {
    pub births: [u32; COUNT],
    pub arrived: [u32; COUNT],
    /// By species, then in the order of `Cause`.
    pub deaths: [[u32; 6]; COUNT],
    pub energy: EnergyFlow,
}

/// Kleiber's basal metabolic rate, MJ per day. Two square roots give the 3/4 power without `pow`.
pub fn basal_rate(mass: f64) -> f64 {
    0.293 * (mass * mass.sqrt()).sqrt()
}

const NONE: u32 = u32::MAX;

/// Which awake animal stands where, as linked lists threaded through the animal indices.
struct Index {
    first: Vec<u32>,
    next: Vec<u32>,
    prev: Vec<u32>,
}

impl Index {
    fn new(cells: usize, animals: &[Animal], awake: &[bool; COUNT]) -> Self {
        let mut index = Self {
            first: vec![NONE; cells],
            next: vec![NONE; animals.len()],
            prev: vec![NONE; animals.len()],
        };
        for (i, animal) in animals.iter().enumerate() {
            if awake[animal.species as usize] {
                index.insert(i, animal.cell as usize);
            }
        }
        index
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
        habitat: &AnimalParams,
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
                if self.seen[n] != self.stamp && habitat.lives_on(world.terrain[n]) {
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

/// Asleep or gone this season, so it neither acts nor can be hunted.
pub fn dormant(p: &AnimalParams, season: Season) -> bool {
    (p.hibernates && season == Season::Winter)
        || (p.leaves && matches!(season, Season::Autumn | Season::Winter))
}

struct Run<'a> {
    env: Day<'a>,
    season: Season,
    index: Index,
    paths: Paths,
    /// Animal indices by species, for the few that are looked up by distance.
    herds: Vec<Vec<usize>>,
    /// The species that hunt each species.
    hunters: Vec<Vec<usize>>,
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
    let season = Season::of(env.day);
    let table = &env.params.animals;
    let awake: [bool; COUNT] = core::array::from_fn(|s| !dormant(&table[s], season));
    let mut herds = vec![Vec::new(); COUNT];
    for (i, a) in env.animals.iter().enumerate() {
        if awake[a.species as usize] {
            herds[a.species as usize].push(i);
        }
    }
    let hunters = (0..COUNT)
        .map(|prey| {
            (0..COUNT)
                .filter(|&h| table[h].prey & (1 << prey) != 0)
                .collect()
        })
        .collect();
    let mut run = Run {
        season,
        index: Index::new(env.grid.cells(), env.animals, &awake),
        paths: Paths::new(env.grid.cells()),
        herds,
        hunters,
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

impl DayStats {
    /// Adds the deaths that happened outside the animals' own day.
    pub(crate) fn absorb(&mut self, other: &DayStats) {
        for (mine, theirs) in self.deaths.iter_mut().zip(&other.deaths) {
            for (a, b) in mine.iter_mut().zip(theirs) {
                *a += b;
            }
        }
        self.energy.lost_at_death += other.energy.lost_at_death;
    }
}

impl<'a> Run<'a> {
    fn traits(&self, i: usize) -> &'a AnimalParams {
        &self.env.params.animals[self.env.animals[i].species as usize]
    }

    fn act(&mut self, i: usize) {
        let animal = &mut self.env.animals[i];
        animal.age += 1;
        animal.cooldown = animal.cooldown.saturating_sub(1);
        let params = self.env.params;
        let p = self.traits(i);
        let rate = basal_rate(p.mass) * p.metabolism;
        if dormant(p, self.season) {
            if p.hibernates {
                self.spend(i, 0.2 * rate);
            }
            self.age_and_chance(i, p);
            return;
        }
        let elevation = f64::from(self.env.world.elevation[self.cell(i)]);
        let t = at_elevation(self.env.air, elevation, params);
        let cold = 1.0 + params.cold_cost * (-t).max(0.0);
        self.spend(i, params.activity * rate * cold);

        let hungry = self.env.animals[i].energy < params.hunger * p.energy_max;
        let steps = match self.nearest_threat(i) {
            Some(threat) => self.flee(i, threat),
            None if hungry => self.forage(i),
            None if p.ambush => 0,
            None => self.wander(i),
        };
        if hungry {
            self.feed(i, t);
        }
        self.spend(i, params.move_cost * rate * f64::from(steps));
        self.reproduce(i);
        self.age_and_chance(i, p);
    }

    fn age_and_chance(&mut self, i: usize, p: &AnimalParams) {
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
        self.index.remove(i, self.cell(i));
        self.index.insert(i, cell);
        self.env.animals[i].cell = cell as u32;
    }

    fn open(&self, p: &AnimalParams, cell: usize) -> bool {
        p.lives_on(self.env.world.terrain[cell])
    }

    fn nearest_threat(&self, i: usize) -> Option<usize> {
        let sight = self.traits(i).sight;
        let here = self.cell(i);
        self.hunters[self.env.animals[i].species as usize]
            .iter()
            .flat_map(|&s| &self.herds[s])
            .filter(|&&h| h != i && !self.dead[h])
            .map(|&h| (self.env.grid.distance(here, self.cell(h)), self.cell(h)))
            .filter(|&(distance, _)| distance <= sight)
            .min()
            .map(|(_, cell)| cell)
    }

    fn flee(&mut self, i: usize, threat: usize) -> u32 {
        let grid = self.env.grid;
        let p = self.traits(i);
        let mut cell = self.cell(i);
        let mut steps = 0;
        while steps < p.speed {
            let farther = grid
                .neighbours(cell)
                .filter(|&n| self.open(p, n))
                .map(|n| (grid.distance(n, threat), n))
                .max()
                .filter(|&(distance, _)| distance > grid.distance(cell, threat));
            let Some((_, next)) = farther else { break };
            cell = next;
            steps += 1;
        }
        self.move_to(i, cell);
        steps
    }

    /// A step at random. Social animals step toward the nearest of their kind half the time.
    fn wander(&mut self, i: usize) -> u32 {
        let p = self.traits(i);
        let direction = self.env.rng.below(7) as usize;
        let mut target = self.env.grid.neighbour(self.cell(i), direction);
        if p.social && self.env.rng.chance(0.5) {
            target = self.toward_kin(i, p).or(target);
        }
        target.filter(|&n| self.open(p, n)).map_or(0, |cell| {
            self.move_to(i, cell);
            1
        })
    }

    fn toward_kin(&mut self, i: usize, p: &AnimalParams) -> Option<usize> {
        let species = self.env.animals[i].species;
        let start = self.cell(i);
        let (index, animals) = (&self.index, &*self.env.animals);
        let mut found = None;
        let reach = p.sight.min(5);
        self.paths
            .search(self.env.world, self.env.grid, start, reach, p, |cell| {
                let kin = |a: usize| a != i && animals[a].species == species;
                if cell != start && index.at(cell).any(kin) {
                    found = Some(cell);
                }
                found.is_some()
            });
        found.map(|cell| self.paths.walk(start, cell, 1).0)
    }

    /// A hungry animal with no food in sight walks a straight line as far as it can.
    fn roam(&mut self, i: usize) -> u32 {
        let p = self.traits(i);
        let direction = self.env.rng.below(6) as usize;
        let (mut cell, mut steps) = (self.cell(i), 0);
        while steps < p.speed {
            let ahead = self.env.grid.neighbour(cell, direction);
            let Some(next) = ahead.filter(|&n| self.open(p, n)) else {
                break;
            };
            cell = next;
            steps += 1;
        }
        self.move_to(i, cell);
        steps
    }

    /// Goes where the food is: prey first, then carrion, then plants.
    fn forage(&mut self, i: usize) -> u32 {
        let p = self.traits(i);
        if p.prey != 0
            && let Some(steps) = self.hunt(i)
        {
            return steps;
        }
        if p.scavenges
            && let Some(steps) = self.seek(i, |world, cell| f64::from(world.carrion[cell]), 1.0)
        {
            return steps;
        }
        let params = self.env.params;
        if p.intake > 0.0 {
            let plants =
                |world: &World, cell: usize| params.ration(p, f64::from(world.grass[cell]));
            let enough = params.content * p.intake;
            return self.seek(i, plants, enough).unwrap_or_else(|| self.roam(i));
        }
        if p.insects > 0.0 {
            let insects = |world: &World, cell: usize| f64::from(world.grass[cell]);
            return self.seek(i, insects, 5.0).unwrap_or_else(|| self.roam(i));
        }
        self.roam(i)
    }

    /// Walks toward the first cell worth `enough`, else the best in sight.
    fn seek(&mut self, i: usize, worth: impl Fn(&World, usize) -> f64, enough: f64) -> Option<u32> {
        let p = self.traits(i);
        let start = self.cell(i);
        let world = &*self.env.world;
        let (mut best, mut target) = (0.0, start);
        self.paths
            .search(world, self.env.grid, start, p.sight, p, |cell| {
                let value = worth(world, cell);
                if value > best {
                    (best, target) = (value, cell);
                }
                best >= enough
            });
        if best <= 0.0 {
            return None;
        }
        let (cell, steps) = self.paths.walk(start, target, p.speed);
        self.move_to(i, cell);
        Some(steps)
    }

    /// Eats whatever this species can take from the cell it stands on.
    fn feed(&mut self, i: usize, temperature: f64) {
        let params = self.env.params;
        let p = self.traits(i);
        let cell = self.cell(i);
        let animal = &mut self.env.animals[i];
        if p.intake > 0.0 {
            let room = (p.energy_max - animal.energy) / params.grass_energy;
            let ration = params
                .ration(p, f64::from(self.env.world.grass[cell]))
                .min(room);
            self.env.world.grass[cell] -= ration as f32;
            animal.energy += ration * params.grass_energy;
            self.stats.energy.grazed += ration * params.grass_energy;
        }
        // Insects live on the plants and are gone in the cold.
        let hunter = p.intake == 0.0 && p.prey != 0;
        let abundance = if hunter {
            1.0
        } else {
            (f64::from(self.env.world.grass[cell]) / 5.0).min(1.0)
        };
        // Small life is scarcer in the cold but never gone.
        let warmth = if hunter {
            1.0
        } else {
            0.4 + 0.6 * temperature_factor(temperature)
        };
        let insects = p.insects * abundance * warmth;
        let carrion = if p.scavenges {
            f64::from(self.env.world.carrion[cell])
        } else {
            0.0
        };
        let room = (p.energy_max - animal.energy).max(0.0);
        let from_carrion = carrion.min(room);
        let from_insects = insects.min(room - from_carrion);
        self.env.world.carrion[cell] -= from_carrion as f32;
        animal.energy += from_carrion + from_insects;
        self.stats.energy.foraged += from_carrion + from_insects;
    }

    /// Goes from prey to prey until fed, out of attempts or out of range for the day.
    /// Returns nothing when there was no prey in sight.
    fn hunt(&mut self, i: usize) -> Option<u32> {
        let params = self.env.params;
        let p = self.traits(i);
        let mut walked = 0;
        for attempt in 0..p.attacks {
            if self.env.animals[i].energy >= params.hunger * p.energy_max {
                break;
            }
            let start = self.cell(i);
            let Some((stand, target)) = self.find_prey(start, p) else {
                if attempt == 0 {
                    return None;
                }
                break;
            };
            let (cell, steps) = self.paths.walk(start, stand, p.speed - walked);
            self.move_to(i, cell);
            walked += steps;
            if self.env.grid.distance(cell, target) > 1 {
                break;
            }
            self.attack(i, target);
        }
        Some(walked)
    }

    /// The nearest prey, and a cell of the hunter's habitat from which to reach it.
    fn find_prey(&mut self, start: usize, p: &AnimalParams) -> Option<(usize, usize)> {
        let (index, animals) = (&self.index, &*self.env.animals);
        let (world, grid) = (&*self.env.world, self.env.grid);
        let prey_at = |cell: usize| {
            index
                .at(cell)
                .any(|a| p.prey & (1 << animals[a].species as u32) != 0)
        };
        let mut found = None;
        self.paths.search(world, grid, start, p.sight, p, |cell| {
            found = if prey_at(cell) {
                Some((cell, cell))
            } else {
                // A heron on the bank reaches into the water.
                grid.neighbours(cell)
                    .find(|&n| !p.lives_on(world.terrain[n]) && prey_at(n))
                    .map(|n| (cell, n))
            };
            found.is_some()
        });
        found
    }

    fn attack(&mut self, hunter: usize, cell: usize) {
        let params = self.env.params;
        let h = self.traits(hunter);
        let hunted =
            |a: &usize| *a != hunter && h.prey & (1 << self.env.animals[*a].species as u32) != 0;
        let herd = self.index.at(cell).filter(hunted).count() as u32;
        if herd == 0 {
            return;
        }
        let pick = self.env.rng.below(herd) as usize;
        let Some(victim) = self.index.at(cell).filter(hunted).nth(pick) else {
            return;
        };
        let target = &self.env.animals[victim];
        let p = &params.animals[target.species as usize];
        let world = &*self.env.world;
        let mut chance = params.biomes[world.terrain[cell] as usize].cover;
        if target.species == Species::Rabbit && f64::from(world.grass[cell]) > params.cover_grass {
            chance *= params.cover_factor;
        }
        // Many eyes and bodies: a herd or shoal is harder to take from.
        if p.social {
            chance /= 1.0 + 0.03 * f64::from(herd - 1);
        }
        // A pack does better than one hunter.
        if h.social {
            let species = self.env.animals[hunter].species as usize;
            let here = self.cell(hunter);
            let mates = self.herds[species]
                .iter()
                .filter(|&&m| m != hunter && !self.dead[m])
                .filter(|&&m| self.env.grid.distance(here, self.cell(m)) <= 3)
                .take(5)
                .count();
            chance *= 1.0 + 0.1 * mates as f64;
        }
        // Hunters learn to look for what is common and pass over what is rare.
        let alive = self.herds[target.species as usize].len() as f64;
        // 96 is the smallest island a user can make; tests use 32.
        let mut area = self.env.grid.cells() as u32;
        if area >= 96 * 96 {
            area = area.max(params.scarce_area);
        }
        let scarce = params.scarce_prey * f64::from(area);
        chance *= alive * alive / (alive * alive + scarce * scarce);
        let weakness = 1.5 - target.energy / p.energy_max;
        if !self.env.rng.chance(p.catch_chance * weakness * chance) {
            return;
        }
        let carcass = params.edible_share * p.mass * params.meat_energy;
        self.die(victim, Cause::Predation);
        let eater = &mut self.env.animals[hunter];
        let meal = carcass.min(h.energy_max - eater.energy);
        eater.energy += meal;
        self.stats.energy.hunted += meal;
        self.env.world.carrion[cell] += (carcass - meal) as f32;
    }

    fn reproduce(&mut self, i: usize) {
        let params = self.env.params;
        let parent = &self.env.animals[i];
        let p = self.traits(i);
        if parent.age < p.maturity
            || parent.cooldown > 0
            || parent.energy < params.breeding_energy * p.energy_max
            || p.breeding & (1 << self.season as u8) == 0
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
        let p = self.traits(i);
        let (reach, limit) = p.crowd;
        let start = self.cell(i);
        let mut others = 0;
        // Hunters are few and range far; the rest are many and crowd nearby.
        if p.prey != 0 {
            let near = |&&m: &&usize| {
                m != i && !self.dead[m] && self.env.grid.distance(start, self.cell(m)) <= reach
            };
            others = self.herds[species as usize].iter().filter(near).count() as u32;
        } else {
            let (index, animals) = (&self.index, &*self.env.animals);
            self.paths
                .search(self.env.world, self.env.grid, start, reach, p, |cell| {
                    let kin = index.at(cell).filter(|&a| a != i);
                    others += kin.filter(|&a| animals[a].species == species).count() as u32;
                    others >= limit
                });
        }
        others >= limit
    }

    fn die(&mut self, i: usize, cause: Cause) {
        let animal = &self.env.animals[i];
        let (species, cell, energy) = (animal.species, animal.cell as usize, animal.energy);
        self.dead[i] = true;
        self.stats.deaths[species as usize][cause as usize] += 1;
        self.stats.energy.lost_at_death += energy;
        // A starved body has no meat left, and a kill is shared out at the attack.
        if cause != Cause::Predation && cause != Cause::Starvation {
            let params = self.env.params;
            let mass = params.animals[species as usize].mass;
            self.env.world.carrion[cell] +=
                (params.edible_share * mass * params.meat_energy) as f32;
        }
        // A sleeper or a traveller was never in the index.
        if !dormant(&self.env.params.animals[species as usize], self.season) {
            self.index.remove(i, cell);
        }
    }
}
