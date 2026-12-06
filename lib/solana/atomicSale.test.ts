import { describe, expect, it } from "vitest";
import { unexpectedPlugins } from "./atomicSale";

describe("claim NFT plugin allow-list", () => {
  it("accepts an asset with only Owed's Attributes plugin", () => {
    expect(unexpectedPlugins({ publicKey: "x", owner: "y", attributes: { attributeList: [] }, oracles: [], lifecycleHooks: [] })).toEqual([]);
  });
  it("refuses delegates or adapters a seller could add", () => {
    expect(unexpectedPlugins({ attributes: {}, burnDelegate: {} })).toEqual(["burnDelegate"]);
    expect(unexpectedPlugins({ freezeDelegate: { frozen: true }, transferDelegate: {} })).toEqual(["freezeDelegate", "transferDelegate"]);
    expect(unexpectedPlugins({ lifecycleHooks: [{}] })).toEqual(["lifecycleHooks"]);
  });
});
