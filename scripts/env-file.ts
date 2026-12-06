/** Tiny helper: set KEY=value lines in .env.local without printing secrets. */
import { readFileSync, writeFileSync, existsSync } from "node:fs";

export const ENV_FILE = process.env.OWED_ENV_FILE || ".env.local";

export function loadEnv() {
  try {
    process.loadEnvFile(ENV_FILE);
  } catch {
    /* none yet */
  }
}

export function setEnv(key: string, value: string) {
  if (!/^[A-Z0-9_]+$/.test(key) || /[\r\n]/.test(value)) throw new Error("bad env key/value");
  const text = existsSync(ENV_FILE) ? readFileSync(ENV_FILE, "utf8") : "";
  const line = `${key}=${value}`;
  const re = new RegExp(`^${key}=.*$`, "m");
  writeFileSync(ENV_FILE, re.test(text) ? text.replace(re, () => line) : text.replace(/\n?$/, "\n") + line + "\n", { mode: 0o600 });
  process.env[key] = value;
}
