# Changelog

Format follows [Keep a Changelog](https://keepachangelog.com/). No release yet.

## Unreleased

### Added

- Model 0.2.0: 18 more species (21 in all) with their own habitat, food and season; herds, packs, ambush, winter sleep, migration, carrion and newcomers from outside.
- Ten disasters, random or triggered.
- Settlements that farm, plant, build, hunt, fish and grow from camp to port town.
- Disaster and Settle tools, a settlement count and charts for every species.

Saves and export files from models 0.1.0 and 0.2.0 cannot be opened.

### Fixed

- Model 0.2.1: the small island keeps its rabbits, deer and hunters. Rabbits breed from spring to autumn and are harder to catch, deer are harder to catch, lynx and bears leave deer alone, hunters have small food of their own, and very rare prey is safer on small islands.

- MIT license.
- Engine in Rust: seeded islands with eight biomes, seasons, rain, soil water, grass, and individual rabbits, deer and wolves. Equal seeds and commands give equal worlds.
- Map with pan, zoom and an inspector; tools to add animals, paint biomes and change the climate.
- Charts and tables of populations, grass, births, deaths and diversity; an event log.
- Several saved worlds with autosave, recovery from a damaged save, export and import.
- Offline use after the first visit, with an update notice that saves first.
- Survey and benchmark programs, unit, scenario and end-to-end tests, CI, Vercel build setup.
- Project documentation set, design direction, open-source reference audit.
- Ponytail and Superpowers plugin declarations, vendored anti-slop skills.

### Changed

- Maps are 96, 192 or 288 cells per side instead of 32, 64 or 96.
- Terrain is eight biomes instead of soil, water and rock.
