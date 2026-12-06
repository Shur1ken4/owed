/** Tiny locked JSON-file store (local dev). Hosted: same interface over Vercel KV (Day 8). */
import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import path from "node:path";

export function jsonFileStore<T>(name: string, validate: (v: unknown) => T) {
  const file = () => path.join(process.cwd(), process.env.OWED_DATA_DIR || ".data", `${name}.json`);
  let chain: Promise<unknown> = Promise.resolve();
  const locked = <R>(fn: () => Promise<R>): Promise<R> => {
    const run = chain.then(fn, fn);
    chain = run.catch(() => undefined);
    return run;
  };
  async function readAll(): Promise<Record<string, T>> {
    try {
      const raw = JSON.parse(await readFile(file(), "utf8")) as Record<string, unknown>;
      return Object.fromEntries(Object.entries(raw).map(([k, v]) => [k, validate(v)]));
    } catch (e) {
      if ((e as NodeJS.ErrnoException).code === "ENOENT") return {};
      throw e;
    }
  }
  async function writeAll(all: Record<string, T>) {
    await mkdir(path.dirname(file()), { recursive: true });
    const tmp = `${file()}.${process.pid}.tmp`;
    await writeFile(tmp, JSON.stringify(all, null, 2));
    await rename(tmp, file());
  }
  return {
    get: (k: string) => locked(async () => (await readAll())[k]),
    all: () => locked(async () => Object.values(await readAll())),
    /** Insert if absent; returns the stored value (existing one if the key was taken). */
    putIfAbsent: (k: string, v: T) =>
      locked(async () => {
        const all = await readAll();
        if (all[k] !== undefined) return all[k];
        all[k] = validate(v);
        await writeAll(all);
        return all[k];
      }),
    update: (k: string, fn: (v: T) => T) =>
      locked(async () => {
        const all = await readAll();
        if (all[k] === undefined) throw new Error("not_found");
        all[k] = validate(fn(all[k]));
        await writeAll(all);
        return all[k];
      }),
    remove: (k: string) =>
      locked(async () => {
        const all = await readAll();
        if (all[k] === undefined) return;
        delete all[k];
        await writeAll(all);
      }),
  };
}
