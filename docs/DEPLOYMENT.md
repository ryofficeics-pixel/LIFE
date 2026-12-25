# Deployment

Live: https://life-web-smoky.vercel.app (Vercel project `life-web`).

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

Vercel, static files only, served from the root path. `web/vercel.json` holds every setting; `scripts/vercel-build.sh` installs Rust and wasm-pack, which the Vercel build image lacks, then builds.

1. Vercel, Add New, Project, import `ryofficeics-pixel/LIFE`.
2. Keep `web` as the Root Directory, which Vercel picks by itself, and leave the build settings untouched. "Include files outside the Root Directory" must stay on, because the Rust code is outside.
3. Deploy. Each later push to the production branch deploys again.

The production branch is the repository's default branch unless changed in the project settings.

## PWA updates

`registerType: 'prompt'`: a new version never reloads mid-run. Save, then update.

## Release checklist

1. CI green.
2. Open the deployed URL; create, run, save, reload.
3. Go offline; reload.
4. Record URL, commit and date in PROGRESS.md.

## Rollback

Vercel, Deployments, choose the previous one, Instant Rollback. If the schema version rose, the older build refuses newer saves; export first.
