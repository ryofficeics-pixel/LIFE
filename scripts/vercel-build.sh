#!/bin/sh
# Vercel's build image has Node but no Rust, and the WASM package is not in the repository.
set -eu
cd "$(dirname "$0")/.."

command -v cc >/dev/null || dnf install -y gcc

if ! command -v rustup >/dev/null; then
  curl --proto '=https' --tlsv1.2 -sSf https://sh.rustup.rs | sh -s -- -y --profile minimal --default-toolchain none
  . "${CARGO_HOME:-$HOME/.cargo}/env"
fi
# Reads rust-toolchain.toml.
rustup toolchain install

if ! command -v wasm-pack >/dev/null; then
  tools=$(mktemp -d)
  name=wasm-pack-v0.15.2-x86_64-unknown-linux-musl
  curl -sSfL "https://github.com/wasm-bindgen/wasm-pack/releases/download/v0.15.2/$name.tar.gz" -o "$tools/wasm-pack.tar.gz"
  echo "2de6f571dc0dcaa5e141930310b2ac63be16d93712f74897c110399a16203adf  $tools/wasm-pack.tar.gz" | sha256sum -c -
  tar -xzf "$tools/wasm-pack.tar.gz" -C "$tools"
  PATH="$tools/$name:$PATH"
  export PATH
fi

npm --prefix web run wasm
npm --prefix web run build
