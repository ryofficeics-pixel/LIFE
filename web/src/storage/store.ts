import { type DBSchema, type IDBPDatabase, openDB } from 'idb';
import type { Opened } from '../sim/protocol';
import { type Content, checksum } from './checksum';

export interface WorldRecord {
  id: string;
  name: string;
  seed: string;
  size: number;
  createdAt: string;
  updatedAt: string;
  day: number;
  modelVersion: string;
  schemaVersion: 1;
  /** Newest save. */
  generation: number;
}

export interface SaveRecord extends Content {
  worldId: string;
  generation: number;
  savedAt: string;
  checksum: string;
}

export interface Handle {
  world: WorldRecord;
  /** The save that the running state came from. */
  base: number;
}

interface Schema extends DBSchema {
  worlds: { key: string; value: WorldRecord };
  saves: { key: [string, number]; value: SaveRecord };
}

const generations = (id: string) => IDBKeyRange.bound([id, 0], [id, Infinity]);

export class Store {
  constructor(private db: IDBPDatabase<Schema>) {}

  close = () => this.db.close();

  async list(): Promise<WorldRecord[]> {
    const worlds = await this.db.getAll('worlds');
    return worlds.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  }

  async create(name: string, opened: Opened, content: Content): Promise<Handle> {
    const now = new Date().toISOString();
    const world: WorldRecord = {
      id: crypto.randomUUID(),
      name,
      seed: opened.config.seed,
      size: opened.config.size,
      createdAt: now,
      updatedAt: now,
      day: opened.day,
      modelVersion: opened.modelVersion,
      schemaVersion: 1,
      generation: 0,
    };
    return this.write(world, 0, opened.day, content, true);
  }

  save({ world, base }: Handle, day: number, content: Content): Promise<Handle> {
    return this.write(world, base, day, content, false);
  }

  private async write(
    world: WorldRecord,
    base: number,
    day: number,
    content: Content,
    isNew: boolean,
  ): Promise<Handle> {
    const { state, metrics, events } = content;
    // Hashed first: a transaction closes by itself while it waits for anything else.
    const sum = await checksum(content);
    const tx = this.db.transaction(['worlds', 'saves'], 'readwrite');
    const worlds = tx.objectStore('worlds');
    const saves = tx.objectStore('saves');
    try {
      const current = isNew ? world : await worlds.get(world.id);
      if (!current) throw new Error('This world was deleted in another tab.');
      if (current.generation !== world.generation) {
        throw new Error('This world was saved in another tab. Open it again to continue from there.');
      }
      const generation = current.generation + 1;
      const now = new Date().toISOString();
      const next = { ...current, day, generation, updatedAt: now };
      await saves.put({
        worldId: world.id,
        generation,
        savedAt: now,
        state,
        metrics,
        events,
        checksum: sum,
      });
      await worlds.put(next);
      for (const key of await saves.getAllKeys(generations(world.id))) {
        if (key[1] !== generation && key[1] !== base) await saves.delete(key);
      }
      await tx.done;
      return { world: next, base: generation };
    } catch (error) {
      // The browser may have aborted already; either way the old save stays.
      tx.done.catch(() => {});
      try {
        tx.abort();
      } catch {}
      throw error;
    }
  }

  /** The intact saves of a world, newest first. */
  async load(id: string): Promise<{ world: WorldRecord; saves: SaveRecord[] }> {
    const world = await this.db.get('worlds', id);
    if (!world) throw new Error('This world no longer exists.');
    const saves: SaveRecord[] = [];
    for (const save of (await this.db.getAll('saves', generations(id))).reverse()) {
      if ((await checksum(save)) === save.checksum) saves.push(save);
    }
    return { world, saves };
  }

  async rename(id: string, name: string) {
    const tx = this.db.transaction('worlds', 'readwrite');
    const world = await tx.store.get(id);
    if (world) await tx.store.put({ ...world, name });
    await tx.done;
  }

  async remove(id: string) {
    const tx = this.db.transaction(['worlds', 'saves'], 'readwrite');
    await tx.objectStore('worlds').delete(id);
    await tx.objectStore('saves').delete(generations(id));
    await tx.done;
  }
}

export async function openStore(): Promise<Store> {
  const db = await openDB<Schema>('life', 1, {
    upgrade(database) {
      database.createObjectStore('worlds', { keyPath: 'id' });
      database.createObjectStore('saves', { keyPath: ['worldId', 'generation'] });
    },
    // Lets a newer version of the app upgrade the database from another tab.
    blocking(_current, _blocked, event) {
      (event.target as IDBDatabase).close();
    },
  });
  return new Store(db);
}
