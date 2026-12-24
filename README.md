# LIFE

A scientific ecosystem simulator that runs in the browser. You generate a world, add grass, rabbits, deer and wolves, change temperature and rainfall, and watch populations over simulated days.

## Status

Phase 0 (documentation). There is no application code yet. See [PROGRESS.md](PROGRESS.md).

## Planned stack

| Part | Choice |
|---|---|
| Simulation | Rust, compiled to WebAssembly with wasm-bindgen |
| Interface | React, TypeScript, Vite |
| Drawing | HTML Canvas 2D |
| Storage | IndexedDB (worlds), localStorage (UI preferences) |
| Tests | cargo test, Vitest, Playwright |

## Scientific honesty

LIFE uses a simplified model with provisional parameters. It has not been validated against field data and must not be used for research conclusions or management decisions. Details: [docs/SCIENTIFIC_MODEL.md](docs/SCIENTIFIC_MODEL.md).

## Documents

| Document | Content |
|---|---|
| [PRD](docs/PRD.md) | Requirements, journeys, acceptance criteria, risks |
| [Scientific model](docs/SCIENTIFIC_MODEL.md) | Equations, parameters, assumptions, limits |
| [Architecture](docs/ARCHITECTURE.md) | Modules, data flow, determinism |
| [UX spec](docs/UX_SPEC.md) | Screens and interactions |
| [Design direction](DESIGN.md) | Visual identity |
| [Data schema](docs/DATA_SCHEMA.md) | IndexedDB stores, export format |
| [Test plan](docs/TEST_PLAN.md) | Test levels and scenarios |
| [Deployment](docs/DEPLOYMENT.md) | Build and hosting |
| [Decisions](docs/DECISIONS.md) | Choices and rejected options |
| [Open-source references](docs/OPEN_SOURCE_REFERENCES.md) | Audit of 14 repositories |
| [Repository audit](docs/REPOSITORY_AUDIT.md) | Starting state and toolchain |
| [Roadmap](docs/ROADMAP.md) | Phases |
| [Contributing](docs/CONTRIBUTING.md) | Workflow |

## License

No license chosen yet. Until the owner adds one, default copyright applies.
