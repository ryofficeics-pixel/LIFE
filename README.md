# LIFE

An ecosystem simulator that runs in the browser. You generate an island with forests, mountains and sea, add rabbits, deer and wolves, change temperature and rainfall, and watch the populations respond.

## Status

Live: https://life-web-smoky.vercel.app See [PROGRESS.md](PROGRESS.md).

## Run it

Needs Rust with the `wasm32-unknown-unknown` target, wasm-pack 0.15.2 and Node 22. Details: [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md).

```sh
cd web
npm ci
npm run wasm
npm run dev
```

Tests: `cargo test --release` in the root; `npm test` and `npm run e2e` in `web`.

## Stack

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
