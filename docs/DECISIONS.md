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
