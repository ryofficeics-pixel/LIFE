# Decisions

| ID | Decision | Alternatives rejected | Reason |
|---|---|---|---|
| D01 | PWA | Native Android | One codebase, no store, offline |
| D02 | Rust core + WASM | TypeScript engine | Required; native testing and speed headroom |
| D03 | Individual animals, grass as cell field | All aggregate equations; individual plants | Inspectable animals at affordable cost |
| D04 | Hex grid | Square grid | Six equal neighbours; matches the reference mood |
| D05 | One Web Worker, single-threaded engine | Main thread; multithreaded WASM | Responsive UI without cross-origin isolation |
| D06 | Native Canvas 2D | two.js, zCanvas, WebGL | No dependency needed |
| D07 | `idb` wrapper | Raw IndexedDB, Dexie | Small, no dependencies, promise transactions |
| D08 | JSON string snapshot | Binary format | Debuggable and exportable; revisit if size hurts |
| D09 | `rand_pcg`, pinned | `rand` default generator, own generator | Stable algorithm, serialisable state |
| D10 | Hand-written charts in Canvas or SVG | Chart library | Few simple line charts; reconsider uPlot if not enough |
| D11 | Hand-written import checks | zod | Engine already validates state; envelope is small |
| D12 | No state library | Redux, Zustand | Context is enough |
| D13 | Vite 8, React 19, TypeScript 7.1, Vitest 5, Playwright 1.66 | Older majors | Passed the spike together |
| D14 | Anti-slop vendored, Superpowers declared as plugin | Vendor both; installer script | Superpowers uses session hooks, anti-slop is plain skill files; no third-party script run |
| D15 | Ponytail from `DietrichGebert/ponytail` | `miqdadbadjuber/ponytail` | Listed URL is 404; owner confirmed the replacement |
| D16 | Trees and birds after v1 | Include now | Master prompt species list is grass, rabbit, deer, wolf |
| D17 | Waterfall documents, then iterations without approval gates | Superpowers design approval gate | Owner said to proceed without routine approval |
| D18 | `libm` for `sin` and `ln` | Platform math | Same bits native and in WASM |
| D19 | Map sides 96, 192, 288; default 192 | 32, 64, 96 | Owner asked for a map three times bigger |
| D20 | Eight biomes as cell types, island shape | Soil, water, rock | Owner asked for more biomes, with mountains and sea |
| D21 | Elevation, fertility and wetness as ranks | Raw noise | Every seed gets the same share of sea and mountain |
| D22 | No breeding in crowded surroundings | Tuning rates only | Random search over the rates found no set in which the species lasted; the crowding rule fixed the boom and crash |
| D23 | Storage built before the screens | Roadmap order | Screens need the session that joins engine and storage |
| D24 | Import is checked by loading it, no separate check call | A `check` request | One code path decides what is a valid world |
| D25 | No raw export of a world whose saves are all damaged | Raw export | Nothing can read such a file; the records stay in the browser |
| D26 | `glob` override under `workbox-build` | Accept 4 moderate audit findings | Build-time only, and the build and offline test pass with it |
| D27 | Deploy job on the default branch; it fails while Pages is off | Job on `main`; skipping while Pages is off | The repository has no `main`; a skipped job stays skipped when it is run again |
| D28 | Hexagon icon as a placeholder | Generated logo | A logo is the owner's choice |
