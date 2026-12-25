//! The species table. Behaviour is shared code; a species is only its traits.

use crate::{AnimalParams, Terrain};
use serde::{Deserialize, Serialize};

macro_rules! species {
    ($($name:ident),*) => {
        #[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize, Deserialize)]
        #[serde(rename_all = "camelCase")]
        #[repr(u8)]
        pub enum Species { $($name),* }

        impl Species {
            pub const ALL: [Self; COUNT] = [$(Self::$name),*];
        }
    };
}

pub const COUNT: usize = 21;

species!(
    Rabbit, Deer, Wolf, Vole, Beaver, Boar, Fox, Lynx, Bear, Otter, Seal, Mallard, Heron, Stork,
    Owl, Eagle, Gull, Frog, Pike, Carp, Herring
);

const fn on(terrain: Terrain) -> u16 {
    1 << terrain as u16
}

const fn mask<const N: usize>(list: [Species; N]) -> u32 {
    let (mut bits, mut i) = (0, 0);
    while i < N {
        bits |= 1 << list[i] as u32;
        i += 1;
    }
    bits
}

const GRASS: u16 = on(Terrain::Grassland);
const FOREST: u16 = on(Terrain::Forest);
const MARSH: u16 = on(Terrain::Marsh);
const BEACH: u16 = on(Terrain::Beach);
const HILLS: u16 = on(Terrain::Hills);
const PEAK: u16 = on(Terrain::Mountain);
const LAKE: u16 = on(Terrain::Lake);
const SEA: u16 = on(Terrain::Sea);
const FIELD: u16 = on(Terrain::Field);
const GROVE: u16 = on(Terrain::Plantation);
const BUILT: u16 = on(Terrain::Town) | on(Terrain::Port);
const LAND: u16 = GRASS | FOREST | MARSH | BEACH | HILLS | FIELD | GROVE;

pub const SPRING: u8 = 1;
pub const SUMMER: u8 = 2;
pub const AUTUMN: u8 = 4;
const ALL_YEAR: u8 = 15;
/// Seasons in which the first three species could already breed in model 0.1.0.
const NOT_WINTER: u8 = SPRING | SUMMER | AUTUMN;

/// A species with no prey, no special habit and a grazer's defaults.
#[allow(clippy::too_many_arguments)]
fn base(
    mass: f64,
    energy_max: f64,
    speed: u32,
    sight: u32,
    life: (u32, u32, u32),
    litter: (u32, u32),
    crowd: (u32, u32),
    death_rate: f64,
    habitat: u16,
) -> AnimalParams {
    let (maturity, cooldown, max_age) = life;
    AnimalParams {
        mass,
        energy_max,
        intake: 0.0,
        residual: 0.2,
        speed,
        sight,
        maturity,
        cooldown,
        litter,
        crowd,
        max_age,
        death_rate,
        catch_chance: 0.0,
        habitat,
        prey: 0,
        attacks: 4,
        insects: 0.0,
        scavenges: false,
        metabolism: 1.0,
        breeding: SPRING,
        hibernates: false,
        leaves: false,
        social: false,
        ambush: false,
    }
}

/// In the order of `Species::ALL`. Values are provisional; see docs/SCIENTIFIC_MODEL.md.
pub(crate) fn table() -> Vec<AnimalParams> {
    use Species::*;
    vec![
        // Rabbit
        AnimalParams {
            intake: 0.2,
            residual: 0.5,
            catch_chance: 0.6,
            breeding: SPRING | SUMMER,
            ..base(
                2.0,
                10.0,
                2,
                3,
                (120, 40, 1080),
                (1, 4),
                (3, 22),
                0.004,
                LAND,
            )
        },
        // Deer
        AnimalParams {
            intake: 3.0,
            catch_chance: 0.07,
            social: true,
            breeding: NOT_WINTER,
            ..base(
                80.0,
                300.0,
                4,
                5,
                (540, 300, 4320),
                (1, 1),
                (8, 4),
                0.0002,
                LAND,
            )
        },
        // Wolf
        AnimalParams {
            prey: mask([Rabbit, Deer, Boar, Beaver]),
            social: true,
            breeding: NOT_WINTER,
            residual: 0.0,
            scavenges: true,
            ..base(
                40.0,
                400.0,
                10,
                10,
                (540, 270, 2880),
                (2, 4),
                (15, 3),
                0.0003,
                LAND,
            )
        },
        // Vole: one mark is a colony.
        AnimalParams {
            intake: 0.1,
            catch_chance: 0.45,
            breeding: NOT_WINTER,
            ..base(
                0.5,
                4.0,
                1,
                2,
                (30, 30, 540),
                (2, 5),
                (2, 12),
                0.006,
                GRASS | MARSH | FOREST | FIELD,
            )
        },
        // Beaver
        AnimalParams {
            intake: 1.2,
            catch_chance: 0.1,
            ..base(
                20.0,
                100.0,
                2,
                4,
                (540, 300, 3600),
                (1, 3),
                (3, 4),
                0.0003,
                LAKE | MARSH,
            )
        },
        // Boar
        AnimalParams {
            intake: 3.0,
            catch_chance: 0.08,
            insects: 4.0,
            scavenges: true,
            social: true,
            ..base(
                80.0,
                300.0,
                4,
                5,
                (360, 300, 2880),
                (2, 5),
                (6, 6),
                0.0005,
                GRASS | FOREST | MARSH | FIELD | GROVE,
            )
        },
        // Fox
        AnimalParams {
            prey: mask([Vole, Rabbit, Mallard, Frog]),
            catch_chance: 0.12,
            insects: 1.2,
            scavenges: true,
            attacks: 3,
            ..base(
                6.0,
                50.0,
                6,
                8,
                (300, 300, 1800),
                (2, 4),
                (12, 2),
                0.0006,
                LAND,
            )
        },
        // Lynx
        AnimalParams {
            prey: mask([Rabbit, Deer, Fox, Vole]),
            ambush: true,
            attacks: 3,
            insects: 1.5,
            ..base(
                20.0,
                200.0,
                8,
                8,
                (660, 300, 4320),
                (1, 2),
                (30, 1),
                0.0002,
                FOREST | HILLS | GROVE,
            )
        },
        // Bear: omnivore, sleeps through winter.
        AnimalParams {
            intake: 4.0,
            prey: mask([Deer]),
            insects: 6.0,
            scavenges: true,
            hibernates: true,
            attacks: 1,
            ..base(
                180.0,
                2500.0,
                6,
                8,
                (1440, 700, 7200),
                (1, 2),
                (30, 1),
                0.0001,
                FOREST | HILLS | MARSH | GRASS | PEAK,
            )
        },
        // Otter
        AnimalParams {
            prey: mask([Carp, Frog]),
            breeding: ALL_YEAR,
            insects: 1.8,
            attacks: 3,
            ..base(
                8.0,
                60.0,
                5,
                6,
                (540, 300, 2880),
                (1, 3),
                (10, 2),
                0.0003,
                LAKE | MARSH | BEACH,
            )
        },
        // Seal
        AnimalParams {
            prey: mask([Herring]),
            breeding: AUTUMN,
            attacks: 4,
            insects: 9.0,
            ..base(
                80.0,
                500.0,
                6,
                10,
                (1440, 330, 7200),
                (1, 1),
                (10, 4),
                0.0001,
                SEA | BEACH,
            )
        },
        // Mallard
        AnimalParams {
            intake: 0.15,
            insects: 0.4,
            catch_chance: 0.15,
            social: true,
            ..base(
                1.1,
                12.0,
                8,
                5,
                (300, 200, 1440),
                (3, 6),
                (3, 8),
                0.0015,
                LAKE | MARSH,
            )
        },
        // Heron
        AnimalParams {
            prey: mask([Frog, Vole, Carp]),
            ambush: true,
            insects: 0.55,
            attacks: 1,
            ..base(
                1.5,
                20.0,
                8,
                8,
                (540, 300, 3600),
                (2, 3),
                (10, 3),
                0.0005,
                MARSH | BEACH | LAKE,
            )
        },
        // Stork: leaves for the warm season elsewhere.
        AnimalParams {
            prey: mask([Frog, Vole]),
            insects: 1.6,
            leaves: true,
            attacks: 1,
            ..base(
                3.5,
                40.0,
                10,
                8,
                (900, 300, 5400),
                (2, 3),
                (12, 3),
                0.0003,
                GRASS | MARSH | FIELD,
            )
        },
        // Owl
        AnimalParams {
            prey: mask([Vole, Frog]),
            insects: 0.1,
            attacks: 2,
            ..base(
                0.5,
                8.0,
                6,
                6,
                (300, 300, 1800),
                (2, 3),
                (10, 2),
                0.0005,
                FOREST | GROVE | GRASS,
            )
        },
        // Eagle
        AnimalParams {
            prey: mask([Rabbit, Fox, Mallard]),
            scavenges: true,
            attacks: 2,
            ..base(
                4.5,
                60.0,
                15,
                12,
                (1440, 330, 7200),
                (1, 1),
                (40, 1),
                0.0001,
                HILLS | PEAK | GRASS,
            )
        },
        // Gull
        AnimalParams {
            prey: mask([Herring]),
            insects: 0.6,
            scavenges: true,
            social: true,
            attacks: 1,
            ..base(
                1.0,
                10.0,
                10,
                8,
                (720, 300, 3600),
                (1, 3),
                (6, 6),
                0.0004,
                BEACH | SEA | FIELD | BUILT | MARSH,
            )
        },
        // Frog: one mark is a group. Cold-blooded, sleeps through winter.
        AnimalParams {
            insects: 0.2,
            catch_chance: 0.12,
            metabolism: 0.2,
            hibernates: true,
            breeding: SPRING | SUMMER,
            ..base(
                0.5,
                2.0,
                1,
                2,
                (360, 120, 1440),
                (5, 12),
                (2, 10),
                0.002,
                MARSH | LAKE,
            )
        },
        // Pike
        AnimalParams {
            prey: mask([Carp, Frog, Mallard]),
            metabolism: 0.2,
            ambush: true,
            attacks: 1,
            insects: 0.12,
            ..base(
                3.0,
                25.0,
                4,
                5,
                (540, 300, 3600),
                (2, 6),
                (6, 2),
                0.0005,
                LAKE,
            )
        },
        // Carp
        AnimalParams {
            intake: 0.08,
            insects: 0.05,
            catch_chance: 0.08,
            metabolism: 0.2,
            breeding: SPRING | SUMMER,
            social: true,
            ..base(
                3.0,
                15.0,
                3,
                4,
                (360, 200, 3600),
                (3, 8),
                (3, 8),
                0.0005,
                LAKE,
            )
        },
        // Herring: one mark is a shoal.
        AnimalParams {
            intake: 0.1,
            catch_chance: 0.12,
            metabolism: 0.3,
            social: true,
            breeding: NOT_WINTER,
            ..base(
                5.0,
                20.0,
                5,
                4,
                (300, 150, 1440),
                (3, 7),
                (3, 8),
                0.001,
                SEA,
            )
        },
    ]
}
