/**
 * Small keyed store = one JSON document (a map) per store name, guarded by a lock.
 * Local dev: .data/<name>.json. Hosted: Upstash Redis key "owed:<name>" + a cross-instance lock (lib/storage/kv.ts).
 * Every value is re-validated on read and write.
 */
import { getDoc, setDoc, withLock } from "./kv";

export function jsonFileStore<T>(name: string, validate: (v: unknown) => T) {
  async function readAll(): Promise<Record<string, T>> {
    const raw = (await getDoc<Record<string, unknown>>(name)) ?? {};
    return Object.fromEntries(Object.entries(raw).map(([k, v]) => [k, validate(v)]));
  }
  const locked = <R>(fn: () => Promise<R>) => withLock(name, fn);
  return {
    get: (k: string) => locked(async () => (await readAll())[k]),
    all: () => locked(async () => Object.values(await readAll())),
    /** Insert if absent; returns the stored value (existing one if the key was taken). */
    putIfAbsent: (k: string, v: T) =>
      locked(async () => {
        const all = await readAll();
        if (all[k] !== undefined) return all[k];
        all[k] = validate(v);
        await setDoc(name, all);
        return all[k];
      }),
    update: (k: string, fn: (v: T) => T) =>
      locked(async () => {
        const all = await readAll();
        if (all[k] === undefined) throw new Error("not_found");
        all[k] = validate(fn(all[k]));
        await setDoc(name, all);
        return all[k];
      }),
    remove: (k: string) =>
      locked(async () => {
        const all = await readAll();
        if (all[k] === undefined) return;
        delete all[k];
        await setDoc(name, all);
      }),
  };
}
