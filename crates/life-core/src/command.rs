use crate::config::{MAX_ANIMALS, check_climate};
use crate::disasters;
use crate::settlements::{MAX_SETTLEMENTS, Settlement};
use crate::{Animal, DayStats, Disaster, Engine, Event, EventRow, Grid, Species, Terrain};
use serde::{Deserialize, Serialize};

const MAX_RADIUS: u32 = 3;

/// A user intervention. It takes effect between two days.
#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
#[serde(
    tag = "type",
    rename_all = "camelCase",
    rename_all_fields = "camelCase",
    deny_unknown_fields
)]
pub enum Command {
    Spawn {
        species: Species,
        count: u32,
        cell: u32,
    },
    Paint {
        cell: u32,
        radius: u32,
        terrain: Terrain,
    },
    Climate {
        temp_offset: f64,
        rain_mult: f64,
    },
    Disaster {
        kind: Disaster,
        cell: u32,
    },
    Settle {
        cell: u32,
    },
}

#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct LogEntry {
    pub day: u32,
    pub command: Command,
}

impl Command {
    pub fn from_json(text: &str) -> Result<Self, String> {
        serde_json::from_str(text).map_err(|e| format!("command is not readable: {e}"))
    }
}

impl Engine {
    /// Applies and logs a command, or returns the reason and leaves the world unchanged.
    pub fn apply(&mut self, command: Command) -> Result<(), String> {
        match command.clone() {
            Command::Spawn {
                species,
                count,
                cell,
            } => self.spawn(species, count, cell)?,
            Command::Paint {
                cell,
                radius,
                terrain,
            } => self.paint(cell, radius, terrain)?,
            Command::Climate {
                temp_offset,
                rain_mult,
            } => {
                check_climate(temp_offset, rain_mult)?;
                self.climate.temp_offset = temp_offset;
                self.climate.rain_mult = rain_mult;
            }
            Command::Disaster { kind, cell } => self.strike(kind, cell)?,
            Command::Settle { cell } => self.found(cell)?,
        }
        self.command_log.push(LogEntry {
            day: self.day,
            command: command.clone(),
        });
        self.events.push(EventRow {
            day: self.day,
            event: Event::Intervention { command },
        });
        Ok(())
    }

    fn spawn(&mut self, species: Species, count: u32, cell: u32) -> Result<(), String> {
        let terrain = self.world().terrain.get(cell as usize).copied();
        if !terrain.is_some_and(|t| self.can_live(species, t)) {
            return Err("that species cannot live there".into());
        }
        if count == 0 || self.animals.len() + count as usize > MAX_ANIMALS {
            return Err(format!("the world holds 1 to {MAX_ANIMALS} animals"));
        }
        let p = &self.params.animals[species as usize];
        for _ in 0..count {
            self.animals.push(Animal {
                id: self.next_id,
                species,
                cell,
                energy: self.params.breeding_energy * p.energy_max,
                age: p.maturity,
                cooldown: 0,
            });
            self.next_id += 1;
        }
        let total = self.animals.iter().filter(|a| a.species == species);
        self.watch.restart(species, total.count() as u32);
        Ok(())
    }

    fn paint(&mut self, center: u32, radius: u32, terrain: Terrain) -> Result<(), String> {
        let grid = Grid::new(self.config.size);
        if center as usize >= grid.cells() {
            return Err("that cell is outside the map".into());
        }
        if radius > MAX_RADIUS {
            return Err(format!("brush radius must be 0 to {MAX_RADIUS}"));
        }
        let mut painted = self.cells.terrain.clone();
        for (cell, target) in painted.iter_mut().enumerate() {
            if grid.distance(center as usize, cell) <= radius {
                *target = terrain;
            }
        }
        if matches!(terrain, Terrain::Town | Terrain::Port) {
            return Err("towns and ports are built by settlements".into());
        }
        if !painted.iter().any(|t| t.passable()) {
            return Err("at least one walkable cell must remain".into());
        }
        self.cells.terrain = painted;
        self.cells.derive_moisture(grid);
        for cell in 0..grid.cells() {
            let capacity = self.cells.capacity(cell, &self.params) as f32;
            self.cells.grass[cell] = self.cells.grass[cell].min(capacity);
        }
        self.rehome();
        Ok(())
    }

    fn strike(&mut self, kind: Disaster, cell: u32) -> Result<(), String> {
        let grid = Grid::new(self.config.size);
        if cell as usize >= grid.cells() {
            return Err("that cell is outside the map".into());
        }
        let mut stats = DayStats::default();
        disasters::Stage {
            grid,
            params: &self.params,
            world: &mut self.cells,
            animals: &mut self.animals,
            settlements: &mut self.settlements,
            rng: &mut self.rng.disasters,
            stats: &mut stats,
        }
        .trigger(&mut self.disasters, kind, cell);
        Ok(())
    }

    fn found(&mut self, cell: u32) -> Result<(), String> {
        let terrain = self.world().terrain.get(cell as usize).copied();
        if !terrain.is_some_and(|t| t.passable()) {
            return Err("people need open land".into());
        }
        if self.settlements.len() >= MAX_SETTLEMENTS {
            return Err(format!("at most {MAX_SETTLEMENTS} settlements"));
        }
        let id = self.next_settlement;
        self.settlements.push(Settlement::founders(id, cell));
        self.next_settlement += 1;
        self.cells.terrain[cell as usize] = Terrain::Town;
        self.cells.grass[cell as usize] = 0.0;
        self.cells.changed = true;
        self.rehome();
        Ok(())
    }
}
