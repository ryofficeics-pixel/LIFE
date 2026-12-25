use crate::climate::{SEASON_DAYS, Season};
use crate::metrics::MetricRow;
use crate::species::COUNT;
use crate::{Command, Disaster, Engine, Species, Stage};
use serde::{Deserialize, Serialize};

const WINDOW_DAYS: usize = 30;
const SMALLEST_WATCHED: u32 = 10;
const DROUGHT_WATER: f64 = 20.0;
const DROUGHT_DAYS: u32 = 14;

#[derive(Clone, Debug, PartialEq, Serialize)]
#[serde(tag = "type", rename_all = "camelCase")]
pub enum Event {
    Season {
        season: Season,
    },
    Extinction {
        species: Species,
    },
    Surge {
        species: Species,
        from: u32,
        to: u32,
    },
    Crash {
        species: Species,
        from: u32,
        to: u32,
    },
    Drought {
        water: f64,
    },
    Disaster {
        disaster: Disaster,
    },
    DisasterOver {
        disaster: Disaster,
    },
    Arrived {
        species: Species,
    },
    Founded,
    Advanced {
        stage: Stage,
    },
    Abandoned,
    Intervention {
        command: Command,
    },
}

#[derive(Clone, Debug, PartialEq, Serialize)]
pub struct EventRow {
    pub day: u32,
    pub event: Event,
}

/// Detector memory. Part of the snapshot so that a resumed world neither repeats nor loses events.
#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub(crate) struct Watch {
    /// Up to 30 past daily counts per species, oldest first.
    counts: [Vec<u32>; COUNT],
    dry_days: u32,
}

impl Watch {
    pub(crate) fn new(counts: [u32; COUNT]) -> Self {
        Self {
            counts: counts.map(|n| vec![n]),
            dry_days: 0,
        }
    }

    /// Forgets the past of one species, so that a user addition does not read as a surge.
    pub(crate) fn restart(&mut self, species: Species, count: u32) {
        self.counts[species as usize] = vec![count];
    }

    fn observe(&mut self, row: &MetricRow) -> Vec<Event> {
        let mut events = Vec::new();
        if row.day.is_multiple_of(SEASON_DAYS) {
            events.push(Event::Season {
                season: Season::of(row.day),
            });
        }
        for species in Species::ALL {
            let to = row.counts[species as usize];
            let past = &mut self.counts[species as usize];
            let low = past.iter().copied().min().unwrap_or(to);
            let high = past.iter().copied().max().unwrap_or(to);
            let event = if to == 0 && past.last().is_some_and(|&n| n > 0) {
                Some(Event::Extinction { species })
            } else if high >= SMALLEST_WATCHED && to > 0 && to * 2 <= high {
                Some(Event::Crash {
                    species,
                    from: high,
                    to,
                })
            } else if low >= SMALLEST_WATCHED && to * 2 >= low * 3 {
                Some(Event::Surge {
                    species,
                    from: low,
                    to,
                })
            } else {
                None
            };
            if let Some(event) = event {
                events.push(event);
                past.clear();
            }
            past.push(to);
            if past.len() > WINDOW_DAYS {
                past.remove(0);
            }
        }
        self.dry_days = if row.soil_water < DROUGHT_WATER {
            self.dry_days.saturating_add(1)
        } else {
            0
        };
        if self.dry_days == DROUGHT_DAYS {
            events.push(Event::Drought {
                water: row.soil_water,
            });
        }
        events
    }
}

impl Engine {
    /// Records the finished day.
    pub(crate) fn observe(&mut self) {
        let row = self.measure();
        let day = row.day;
        let events = self.watch.observe(&row);
        self.events
            .extend(events.into_iter().map(|event| EventRow { day, event }));
        self.metrics.push(row);
    }

    /// Events since the last call, oldest first.
    pub fn drain_events(&mut self) -> Vec<EventRow> {
        std::mem::take(&mut self.events)
    }
}
