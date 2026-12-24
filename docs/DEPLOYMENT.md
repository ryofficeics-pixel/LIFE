# Deployment

Nothing is deployed. Commands below become real in Phase 1.

## Prerequisites

Rust stable (verified 1.97.0), target `wasm32-unknown-unknown`, wasm-pack 0.15.2, Node 22.22 or newer.

## Build

```sh
rustup target add wasm32-unknown-unknown
cargo install wasm-pack --version 0.15.2 --locked
wasm-pack build crates/life-wasm --target web --out-dir ../../web/src/wasm
npm --prefix web ci
npm --prefix web run build      # output: web/dist
```

## wasm-opt

In the cloud container, wasm-pack cannot download Binaryen (GitHub release blocked). The spike still produced a working, unoptimised `.wasm` (122 kB, 53 kB gzip). Where the download fails, set:

```toml
[package.metadata.wasm-pack.profile.release]
wasm-opt = false
```

CI should keep `wasm-opt` on if its download works. Measure the size either way.

## Hosting

Static files only. Default: GitHub Pages through GitHub Actions, with Vite `base: '/LIFE/'`. Pages for a private repository depends on the owner's GitHub plan. Alternative: Vercel with `base: '/'`.

## PWA updates

`registerType: 'prompt'`: a new version never reloads mid-run. Save, then update.

## Release checklist

1. CI green.
2. Open the deployed URL; create, run, save, reload.
3. Go offline; reload.
4. Record URL, commit and date in PROGRESS.md.

## Rollback

Redeploy the previous commit. If the schema version rose, the older build refuses newer saves; export first.
