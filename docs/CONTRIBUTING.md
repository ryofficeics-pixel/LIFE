# Contributing

Read [CLAUDE.md](../CLAUDE.md) first. It applies to people and AI agents.

## Workflow

1. Pick the next item in [PROGRESS.md](../PROGRESS.md).
2. Write the plan, then a failing test, then the code.
3. Run all checks and read the output.
4. Update docs, PROGRESS.md and CHANGELOG.md in the same change.

## Checks (from Phase 1)

```sh
cargo fmt --check
cargo clippy --workspace --all-targets -- -D warnings
cargo test --workspace
npm --prefix web run typecheck
npm --prefix web test
npm --prefix web run e2e
```

## Style

- Small modules, no abstraction without a second user.
- Comments state why, not what.
- A new dependency needs a row in [DECISIONS.md](DECISIONS.md) with license and reason.
- Model changes update [SCIENTIFIC_MODEL.md](SCIENTIFIC_MODEL.md) and `modelVersion`.

## Commits

Short imperative subject, one topic per commit.
