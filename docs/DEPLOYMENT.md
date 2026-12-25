# Deployment

**Nothing is deployed.** The deploy job needs GitHub Pages, which is off.

## Prerequisites

Rust stable (verified 1.97.0), target `wasm32-unknown-unknown`, wasm-pack 0.15.2, Node 22.22 or newer.

## Build

```sh
rustup target add wasm32-unknown-unknown
cargo install wasm-pack --version 0.15.2 --locked
npm --prefix web ci
npm --prefix web run wasm       # output: web/src/wasm
npm --prefix web run build      # output: web/dist
```

## wasm-opt

In the cloud container, wasm-pack cannot download Binaryen (GitHub release blocked), so `crates/life-wasm/Cargo.toml` turns it off. The `.wasm` is 355 kB, 123 kB gzip. The setting:

```toml
[package.metadata.wasm-pack.profile.release]
wasm-opt = false
```

CI uses the same setting, so its tests cover the file that would be deployed.

## Hosting

Static files only: GitHub Pages through GitHub Actions, with Vite `base: '/LIFE/'`.

The `deploy` job in `.github/workflows/ci.yml` publishes the tested build after a push to the default branch. It fails while Pages is off. To turn it on:

1. Repository Settings, Pages, Source: GitHub Actions.
2. Actions, newest CI run on the default branch, Re-run all jobs.

The address will be `https://ryofficeics-pixel.github.io/LIFE/`. Alternative: Vercel with `base: '/'`.

## PWA updates

`registerType: 'prompt'`: a new version never reloads mid-run. Save, then update.

## Release checklist

1. CI green.
2. Open the deployed URL; create, run, save, reload.
3. Go offline; reload.
4. Record URL, commit and date in PROGRESS.md.

## Rollback

Redeploy the previous commit. If the schema version rose, the older build refuses newer saves; export first.
