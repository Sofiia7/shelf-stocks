import { describe, expect, it } from "vitest";
import { tradingBlocked, usMarketOpen } from "./market";

describe("usMarketOpen", () => {
  it("is open on a Wednesday at 11:00 in New York", () => {
    expect(usMarketOpen(new Date("2026-12-02T16:00:00Z"))).toBe(true);
  });
  it("is closed before 9:30 and after 16:00 New York time", () => {
    expect(usMarketOpen(new Date("2026-12-02T14:29:00Z"))).toBe(false);
    expect(usMarketOpen(new Date("2026-12-02T21:00:00Z"))).toBe(false);
  });
  it("is closed on Saturday 12.12 (submission day)", () => {
    expect(usMarketOpen(new Date("2026-12-12T16:00:00Z"))).toBe(false);
  });
});

describe("tradingBlocked", () => {
  it("blocks the US and its territories", () => {
    expect(tradingBlocked("US", null)).toBe(true);
    expect(tradingBlocked("pr", null)).toBe(true);
  });
  it("blocks sanctioned countries and occupied regions", () => {
    expect(tradingBlocked("IR", null)).toBe(true);
    expect(tradingBlocked("UA", "43")).toBe(true);
  });
  it("lets other countries trade", () => {
    expect(tradingBlocked("RS", null)).toBe(false);
    expect(tradingBlocked("UA", "30")).toBe(false);
    expect(tradingBlocked(null, null)).toBe(false);
  });
});
