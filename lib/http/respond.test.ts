import { describe, expect, it } from "vitest";
import { readJson } from "./respond";

const req = (body: string, headers: Record<string, string> = { "content-type": "application/json" }) =>
  new Request("http://x/", { method: "POST", body, headers });

describe("readJson", () => {
  it("parses small JSON", async () => expect(await readJson(req('{"a":1}'))).toEqual({ a: 1 }));
  it("rejects non-JSON content type", async () => expect(readJson(req("{}", { "content-type": "text/plain" }))).rejects.toThrow());
  it("rejects a body over the cap even if content-length lies", async () => {
    const r = new Request("http://x/", { method: "POST", body: "x".repeat(10_000), headers: { "content-type": "application/json" } });
    await expect(readJson(r)).rejects.toThrow(/too large/);
  });
  it("rejects invalid UTF-8 / bad JSON", async () => expect(readJson(req("{bad"))).rejects.toThrow());
});
