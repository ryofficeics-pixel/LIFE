# CLAUDE.md

LIFE: scientific ecosystem simulator. Rust engine, WASM, React + TypeScript, Canvas 2D, IndexedDB. No backend, auth, cloud DB, paid API or runtime AI.

Start every session with [PROGRESS.md](PROGRESS.md). Read other docs only as the task needs them.

## Mandatory standards (all phases, never omit silently)

| Standard | How it is active | Rule |
|---|---|---|
| [Superpowers](https://github.com/obra/superpowers) | Plugin declared in `.claude/settings.json` | brainstorming before new design, writing-plans before each phase, test-driven-development for code, systematic-debugging for bugs, verification-before-completion before any "done" |
| [Ponytail](https://github.com/DietrichGebert/ponytail) | Plugin declared in `.claude/settings.json` (source confirmed by owner, 2026-12-25) | Smallest complete change; rules below apply even if the plugin is not loaded |
| [Anti-Slop](https://github.com/miqdadbadjuber/anti-slop) | Skills vendored in `.claude/skills/antislop*` (commit 1ca0be1) | Mode "during". Delivery Gate on every UI, copy or comment change |

If a standard is not loaded in a session, say so in the reply and in PROGRESS.md.

### Minimal-code ladder

Take the first option that works:

1. Skip it if nobody asked for it.
2. Reuse what the repo already has.
3. Use the standard library or platform.
4. Use an installed dependency.
5. Write the minimum code, with one test for non-trivial logic.

Never cut input validation, data-loss protection, security or accessibility.

### Anti-slop pointer

antislop mode: during. For UI, copy or code-comment work, read [DESIGN.md](DESIGN.md) for direction, then `.claude/skills/antislop/SKILL.md`, plus the matching `antislop-*` skill. No em dashes in any text you write.

## Invariants

- The engine (`crates/life-core`) has no DOM, JS or wall-clock dependency.
- One tick is one simulated day.
- Same model version + config + seed + command log gives the same state.
- Engine randomness comes only from the stored PCG streams. No `HashMap` iteration in simulation order. Transcendental math through `libm`.
- UI never edits engine state directly; it sends commands.
- A failed save never replaces a valid one.
- Every model parameter is in [docs/SCIENTIFIC_MODEL.md](docs/SCIENTIFIC_MODEL.md). Change code and doc together and bump `modelVersion`.
- Never report an unrun test or an unverified deployment as passing.

## Definition of done for a milestone

Tests pass (output seen), docs match the code, PROGRESS.md and CHANGELOG.md updated, anti-slop gate run for UI or copy.

## Git

Work on the branch the session assigns. No pull request unless the owner asks.
