import { Attribution } from "ox/erc8021";
import { describe, expect, it } from "vitest";
import { builderSuffix } from "./attribution";

describe("builderSuffix", () => {
  it("encodes the code and ends with the ERC-8021 marker", () => {
    const s = builderSuffix("bc_rjdf6xbd")!;
    expect(s.endsWith("80218021802180218021802180218021")).toBe(true);
    expect(Buffer.from(s.slice(2), "hex").toString("latin1")).toContain("bc_rjdf6xbd");
    expect(Attribution.fromData(`0xdeadbeef${s.slice(2)}`)?.codes).toEqual(["bc_rjdf6xbd"]);
  });

  it("returns nothing for a missing or malformed code", () => {
    expect(builderSuffix(undefined)).toBeUndefined();
    expect(builderSuffix("")).toBeUndefined();
    expect(builderSuffix("BC with spaces")).toBeUndefined();
  });
});
