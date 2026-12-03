import { describe, expect, it } from "vitest";
import { planPurchase, toWeights } from "./math";

const A = "0x00000000000000000000000000000000000000aa";
const B = "0x00000000000000000000000000000000000000bb";
const C = "0x00000000000000000000000000000000000000cc";

describe("toWeights", () => {
  it("turns USD values into weights that sum to 1", () => {
    const w = toWeights([
      { token: A, usd: 30 },
      { token: B, usd: 70 },
    ]);
    expect(w).toEqual([
      { token: A, weight: 0.3 },
      { token: B, weight: 0.7 },
    ]);
  });

  it("drops positions without value", () => {
    const w = toWeights([
      { token: A, usd: 0 },
      { token: B, usd: 5 },
    ]);
    expect(w).toEqual([{ token: B, weight: 1 }]);
  });

  it("returns nothing for an empty shelf", () => {
    expect(toWeights([])).toEqual([]);
  });
});

describe("planPurchase", () => {
  it("takes 0.5% fee split between author and app and swaps the rest by weight", () => {
    const p = planPurchase({
      amountUsdc: 10_000_000n, // $10
      weights: [
        { token: A, weight: 0.5, buyable: true },
        { token: B, weight: 0.5, buyable: true },
      ],
      authorFeeBps: 25,
      appFeeBps: 25,
    });
    expect(p.authorFee).toBe(25_000n); // $0.025
    expect(p.appFee).toBe(25_000n);
    expect(p.swaps).toEqual([
      { token: A, usdc: 4_975_000n },
      { token: B, usdc: 4_975_000n },
    ]);
    expect(p.notSpent).toBe(0n);
    expect(p.authorFee + p.appFee + sum(p.swaps) + p.notSpent).toBe(10_000_000n);
  });

  it("keeps tiny parts as they are, no redistribution", () => {
    const p = planPurchase({
      amountUsdc: 10_000_000n,
      weights: [
        { token: A, weight: 0.9999, buyable: true },
        { token: B, weight: 0.0001, buyable: true },
      ],
      authorFeeBps: 25,
      appFeeBps: 25,
    });
    const b = p.swaps.find((s) => s.token === B)!;
    expect(b.usdc).toBe(995n); // 0.0001 of $9.95
  });

  it("leaves the part for unbuyable tokens in the buyer's wallet", () => {
    const p = planPurchase({
      amountUsdc: 10_000_000n,
      weights: [
        { token: A, weight: 0.6, buyable: true },
        { token: C, weight: 0.4, buyable: false },
      ],
      authorFeeBps: 25,
      appFeeBps: 25,
    });
    // fee only on what is actually bought: 60% of $10 = $6
    expect(p.authorFee).toBe(15_000n);
    expect(p.appFee).toBe(15_000n);
    expect(p.swaps).toEqual([{ token: A, usdc: 5_970_000n }]);
    expect(p.notSpent).toBe(4_000_000n);
    expect(p.skipped).toEqual([C]);
    expect(p.authorFee + p.appFee + sum(p.swaps) + p.notSpent).toBe(10_000_000n);
  });

  it("never spends more than the amount because of rounding", () => {
    const p = planPurchase({
      amountUsdc: 10_000_001n,
      weights: [
        { token: A, weight: 1 / 3, buyable: true },
        { token: B, weight: 1 / 3, buyable: true },
        { token: C, weight: 1 / 3, buyable: true },
      ],
      authorFeeBps: 25,
      appFeeBps: 25,
    });
    expect(p.authorFee + p.appFee + sum(p.swaps) + p.notSpent).toBe(10_000_001n);
    expect(p.notSpent).toBe(0n);
  });

  it("drops a swap that rounds down to zero and reports it", () => {
    const p = planPurchase({
      amountUsdc: 1_000_000n, // $1
      weights: [
        { token: A, weight: 0.9999999, buyable: true },
        { token: B, weight: 0.0000001, buyable: true },
      ],
      authorFeeBps: 25,
      appFeeBps: 25,
    });
    expect(p.swaps.map((s) => s.token)).toEqual([A]);
    expect(p.skipped).toEqual([B]);
  });
});

function sum(swaps: { usdc: bigint }[]) {
  return swaps.reduce((a, s) => a + s.usdc, 0n);
}
