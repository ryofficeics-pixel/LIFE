# Phase 5: Storage Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Worlds survive a closed tab, a full disk, a damaged save and a second tab, and move between devices as a file.

**Architecture:** `storage/` knows IndexedDB and files but not the engine. `app/session.ts` joins the store and `SimClient`, owns autosave and the save status, and is the only caller of both. Built before the screens of Phase 4, because every screen shows the open world and its save status.

**Tech Stack:** idb 8.0.4, `crypto.subtle`, fake-indexeddb 6.2.9 in tests.

**Spec:** [DATA_SCHEMA](../../DATA_SCHEMA.md), [UX_SPEC](../../UX_SPEC.md), [TEST_PLAN](../../TEST_PLAN.md) T12 to T16, J4, J5.

## Global Constraints

- A failed save never replaces a valid one. Records are never deleted without the user asking.
- The snapshot stays an opaque string in JavaScript.
- Checksum: SHA-256 hex of `JSON.stringify([state, metrics, events])`, computed before the transaction opens.
- Import limit 20 MB. Import always creates a new world id.

## Review Focus

- World deleted in another tab while this one runs: the save is refused with a reason, export still works.
- Recovery from generation n-1, then a save: the good n-1 stays, not the damaged n.
- A save requested while one is running: no lost update, no parallel transactions.
- An import whose metrics rows have the wrong shape: rejected, no crash in the charts later.
- Private mode without IndexedDB: the app runs, says saving is off, and exports.

### Task 1: Store

**Files:** `web/src/storage/store.ts`, `web/src/storage/checksum.ts`, `web/src/storage/store.test.ts`

- `openStore(): Promise<Store>`
- `Store.list(): Promise<WorldRecord[]>` newest first; `create(name, opened, content): Promise<Handle>`; `save(handle, day, content): Promise<Handle>`; `load(id): Promise<{ world, saves: SaveRecord[] }>` with only intact saves, newest first; `rename(id, name)`; `remove(id)`.
- `Handle { world: WorldRecord; base: number }`, `base` is the generation the running state came from.
- [ ] Tests: round trip; T12 abort keeps the previous save; T13 damaged newest save is skipped; T16 a stale handle is refused; saving after recovery keeps the recovered generation; a removed world is refused.

### Task 2: Files

**Files:** `web/src/storage/file.ts`, `web/src/storage/file.test.ts`

- `exportFile(name, modelVersion, content): Promise<string>`, `readFile(blob: Blob): Promise<{ name, content }>` which throws an `Error` with a sentence for the user.
- [ ] Test T15: oversize, truncated, wrong format, newer schema, bad checksum, wrong row shapes.

### Task 3: Session

**Files:** `web/src/app/session.ts`, `web/src/app/session.test.ts`, `web/src/app/prefs.ts`

- State `{ world, status, worlds, notice }`; status is one of saving, saved, unsaved, failed with a reason, off.
- [ ] Tests: J4 resume; T14 quota error gives "Not saved" and keeps the old save; coalesced saves; recovery notice names the day; import runs the engine check before writing.
