import type { AttemptRecord } from "@/types/result";
import type { Recording } from "@/engine/replay/recording";

export interface PracticeDay {
  day: string;
  seconds: number;
}

interface Stores {
  attempts: AttemptRecord;
  recordings: Recording;
  practice: PracticeDay;
}
type StoreName = keyof Stores;

const DB_NAME = "tekken-execution-lab";
const DB_VERSION = 1;

const request = <T>(source: IDBRequest<T>): Promise<T> =>
  new Promise((resolve, reject) => {
    source.onsuccess = () => resolve(source.result);
    source.onerror = () =>
      reject(source.error ?? new Error("Storage request failed"));
  });

const open = (): Promise<IDBDatabase> =>
  new Promise((resolve, reject) => {
    const opening = indexedDB.open(DB_NAME, DB_VERSION);
    opening.onupgradeneeded = (event) => {
      const db = opening.result;
      // Each step upgrades from the version before it, so old data is never dropped.
      if (event.oldVersion < 1) {
        db.createObjectStore("attempts", {
          keyPath: "id",
          autoIncrement: true,
        });
        db.createObjectStore("recordings", { keyPath: "id" });
        db.createObjectStore("practice", { keyPath: "day" });
      }
    };
    opening.onsuccess = () => resolve(opening.result);
    opening.onerror = () =>
      reject(opening.error ?? new Error("Storage could not be opened"));
    opening.onblocked = () =>
      reject(new Error("Storage is blocked by another tab"));
  });

/** IndexedDB behind a few calls. When the browser refuses storage, `isAvailable` is false and nothing is kept. */
export class TrainingDatabase {
  private db: IDBDatabase | null = null;

  get isAvailable(): boolean {
    return this.db !== null;
  }

  async connect(): Promise<boolean> {
    try {
      this.db = await open();
    } catch {
      this.db = null;
    }
    return this.isAvailable;
  }

  async all<K extends StoreName>(name: K): Promise<Stores[K][]> {
    if (!this.db) return [];
    return request(
      this.store(name, "readonly").getAll() as IDBRequest<Stores[K][]>,
    );
  }

  async put<K extends StoreName>(name: K, value: Stores[K]): Promise<void> {
    if (this.db) await request(this.store(name, "readwrite").put(value));
  }

  async putMany<K extends StoreName>(
    name: K,
    values: readonly Stores[K][],
  ): Promise<void> {
    if (!this.db || values.length === 0) return;
    const transaction = this.db.transaction(name, "readwrite");
    const store = transaction.objectStore(name);
    values.forEach((value) => store.put(value));
    await new Promise<void>((resolve, reject) => {
      transaction.oncomplete = () => resolve();
      transaction.onerror = () =>
        reject(transaction.error ?? new Error("Saving failed"));
    });
  }

  async remove(name: StoreName, key: IDBValidKey): Promise<void> {
    if (this.db) await request(this.store(name, "readwrite").delete(key));
  }

  async clear(name: StoreName): Promise<void> {
    if (this.db) await request(this.store(name, "readwrite").clear());
  }

  private store(name: StoreName, mode: IDBTransactionMode): IDBObjectStore {
    if (!this.db) throw new Error("Storage is not connected");
    return this.db.transaction(name, mode).objectStore(name);
  }
}
