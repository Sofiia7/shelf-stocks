// Pure money math for a shelf. USDC amounts are bigint in micro-USDC (6 decimals).

export type Address = `0x${string}`;

export type ValuedPosition = { token: Address; usd: number };
export type Weight = { token: Address; weight: number };

/** Share of each position in the shelf by USD value. Positions without value are dropped. */
export function toWeights(positions: ValuedPosition[]): Weight[] {
  const valued = positions.filter((p) => p.usd > 0);
  const total = valued.reduce((a, p) => a + p.usd, 0);
  if (total <= 0) return [];
  return valued.map((p) => ({ token: p.token, weight: p.usd / total }));
}

export type PlanInput = {
  amountUsdc: bigint;
  weights: (Weight & { buyable: boolean })[];
  authorFeeBps: number;
  appFeeBps: number;
};

export type PurchasePlan = {
  swaps: { token: Address; usdc: bigint }[];
  authorFee: bigint;
  appFee: bigint;
  /** Part of the amount that stays in the buyer's wallet (shelf positions that cannot be bought). */
  notSpent: bigint;
  /** Tokens left out: no route, or their part rounds down to zero. */
  skipped: Address[];
};

/**
 * Splits the buyer's amount exactly by the author's weights.
 * Tiny parts are kept as they are (no redistribution). The part of tokens that
 * cannot be bought is not spent. Fees are taken only from the part that is bought.
 * The sum of swaps, fees and notSpent always equals the amount.
 */
export function planPurchase(input: PlanInput): PurchasePlan {
  const { amountUsdc, authorFeeBps, appFeeBps } = input;
  const w = input.weights.map((x) => ({ ...x, units: BigInt(Math.round(x.weight * 1e9)) }));
  const totalUnits = w.reduce((a, x) => a + x.units, 0n);
  const buyable = w.filter((x) => x.buyable && x.units > 0n);
  const buyableUnits = buyable.reduce((a, x) => a + x.units, 0n);
  const skipped: Address[] = w.filter((x) => !x.buyable).map((x) => x.token);

  if (amountUsdc <= 0n || totalUnits === 0n || buyableUnits === 0n) {
    return { swaps: [], authorFee: 0n, appFee: 0n, notSpent: amountUsdc, skipped };
  }

  const allBuyable = buyable.length === w.filter((x) => x.units > 0n).length;
  const gross = allBuyable ? amountUsdc : (amountUsdc * buyableUnits) / totalUnits;
  const authorFee = (gross * BigInt(authorFeeBps)) / 10_000n;
  const appFee = (gross * BigInt(appFeeBps)) / 10_000n;
  const net = gross - authorFee - appFee;

  const raw = buyable.map((x) => ({ token: x.token, usdc: (net * x.units) / buyableUnits }));
  const remainder = net - raw.reduce((a, s) => a + s.usdc, 0n);
  if (remainder > 0n) {
    let largest = 0;
    raw.forEach((s, i) => {
      if (s.usdc > raw[largest].usdc) largest = i;
    });
    raw[largest].usdc += remainder;
  }

  const swaps = raw.filter((s) => s.usdc > 0n);
  for (const s of raw) if (s.usdc === 0n) skipped.push(s.token);

  return { swaps, authorFee, appFee, notSpent: amountUsdc - gross, skipped };
}
