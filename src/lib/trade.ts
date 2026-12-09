import { erc20Abi, formatUnits } from "viem";
import { assembleBuyCalls, assembleSellCalls, type Call } from "./calls";
import { baseClient, readBalances, USDC } from "./chain";
import { buildRoute, getRoute, type BuiltSwap } from "./kyber";
import { usMarketOpen } from "./market";
import { planPurchase, type Address } from "./math";
import { marketPrices, WETH } from "./prices";
import { readShelf } from "./shelf";
import { simulateBatch, type Simulation } from "./simulate";

export const AUTHOR_FEE_BPS = 25;
export const APP_FEE_BPS = 25;
/** Smallest purchase in whole dollars: $2, or MIN_BUY_USD (at least $1). */
export function minBuyUsd(): number {
  const v = Number(process.env.MIN_BUY_USD);
  return Number.isFinite(v) && v >= 1 ? Math.floor(v) : 2;
}
export const MAX_SLIPPAGE_BPS = 500; // 5%

export class TradeError extends Error {}

export type Line = {
  token: Address;
  symbol: string;
  /** Company name and logo, so the buyer sees "Apple Inc." and not only a ticker. */
  name: string;
  iconUrl?: string;
  usdc: string;
  expectedOut: string;
  minOut: string;
  /** What the buyer received when the batch was simulated on a Base node. */
  simulatedOut: string;
  decimals: number;
  /** Shares of the company the simulated amount stands for (token amount x multiplier). */
  shares: number;
};

export type BuyResult = {
  calls: { to: Address; data: `0x${string}`; value: string }[];
  lines: Line[];
  authorFee: string;
  appFee: string;
  notSpent: string;
  skipped: string[];
  marketOpen: boolean;
  thin: string[];
  /** Rough network fee in USD from the simulated gas, null when unknown. The wallet pays it in ETH or USDC. */
  networkFeeUsd: number | null;
};

/** Gas from the dry run times the current Base gas price, in USD. Best effort: null when a price is missing. */
async function networkFeeUsd(gasUsed: bigint): Promise<number | null> {
  try {
    const [gasPrice, prices] = await Promise.all([baseClient().getGasPrice(), marketPrices([WETH])]);
    const eth = prices.get(WETH)?.usd;
    if (!eth) return null;
    return (Number(gasUsed * gasPrice) / 1e18) * eth;
  } catch {
    return null;
  }
}

function serialize(calls: Call[]) {
  return calls.map((c) => ({ to: c.to, data: c.data, value: c.value.toString() }));
}

function appFeeAddress(): Address {
  const a = process.env.APP_FEE_ADDRESS ?? "";
  if (!/^0x[0-9a-fA-F]{40}$/.test(a)) throw new TradeError("buying is not configured yet");
  return a.toLowerCase() as Address;
}

export async function buildBuy(p: { owner: Address; buyer: Address; amountUsdc: bigint; slippageBps: number }): Promise<BuyResult> {
  const min = minBuyUsd();
  if (p.amountUsdc < BigInt(min) * 1_000_000n) throw new TradeError(`the minimum is $${min}`);
  if (!(p.slippageBps >= 10 && p.slippageBps <= MAX_SLIPPAGE_BPS)) throw new TradeError("slippage must be 0.1-5%");
  const feeTo = appFeeAddress();

  const balance = await baseClient().readContract({ address: USDC, abi: erc20Abi, functionName: "balanceOf", args: [p.buyer] });
  if (balance < p.amountUsdc) throw new TradeError(`not enough USDC on Base: you have ${formatUnits(balance, 6)}. USDC on other networks does not count.`);

  const shelf = await readShelf([p.owner]);
  const byToken = new Map(shelf.positions.map((x) => [x.token.address, x]));
  const unbuyable = new Set(shelf.positions.filter((x) => !x.buyable).map((x) => x.token.address));

  // A route can disappear between the shelf read and the build: then that part is left unbought and the plan is redone.
  for (let round = 0; round < 3; round++) {
    const plan = planPurchase({
      amountUsdc: p.amountUsdc,
      weights: shelf.positions.map((x) => ({ token: x.token.address, weight: x.weight, buyable: !unbuyable.has(x.token.address) })),
      authorFeeBps: AUTHOR_FEE_BPS,
      appFeeBps: APP_FEE_BPS,
    });
    if (plan.swaps.length === 0) throw new TradeError("nothing on this shelf can be bought right now");

    const route = async (token: Address, usdc: bigint): Promise<BuiltSwap | null> => {
      const quote = await getRoute(USDC, token, usdc).catch(() => null);
      const swap = quote ? await buildRoute(quote.routeSummary, p.buyer, p.buyer, p.slippageBps) : null;
      if (!swap || swap.amountIn !== usdc) {
        console.warn("buy route failed", token, usdc.toString(), quote ? "build" : "quote", swap?.amountIn?.toString());
        return null;
      }
      return swap;
    };

    const built: { token: Address; swap: BuiltSwap | null }[] = [];
    for (const s of plan.swaps) {
      // Sequential on purpose: KyberSwap rate-limits bursts.
      built.push({ token: s.token, swap: await route(s.token, s.usdc) });
    }
    const failed = built.filter((b) => !b.swap).map((b) => b.token);
    if (failed.length > 0) {
      failed.forEach((t) => unbuyable.add(t));
      continue;
    }

    const assemble = () =>
      assembleBuyCalls({ swaps: built.map((b) => b.swap!), authorFee: plan.authorFee, appFee: plan.appFee, author: p.owner, appFeeAddress: feeTo });
    const watch = built.map((b) => ({ token: b.token, holder: p.buyer }));
    const failedSwap = (s: Simulation) => (!s.ok && s.failedCall >= 1 && s.failedCall <= built.length ? s.failedCall - 1 : -1);

    // Dry run on a Base node before the buyer signs anything.
    let calls = assemble();
    let sim = await simulateBatch(p.buyer, calls, watch);
    let bad = failedSwap(sim);
    if (bad >= 0) {
      // The first quotes can go stale while the later ones are fetched: give the failing swap one fresh route.
      const fresh = await route(built[bad].token, built[bad].swap!.amountIn);
      if (fresh) {
        built[bad] = { token: built[bad].token, swap: fresh };
        calls = assemble();
        sim = await simulateBatch(p.buyer, calls, watch);
        bad = failedSwap(sim);
      }
      if (bad >= 0 && built.length > 1) {
        // Still failing: leave that stock unbought (the buyer sees it before signing) and plan again.
        console.warn("buy simulation failed, skipping", byToken.get(built[bad].token)?.token.symbol, !sim.ok && sim.reason);
        unbuyable.add(built[bad].token);
        continue;
      }
    }
    if (!sim.ok) {
      const what = sim.failedCall === 0 ? "USDC approval" : sim.failedCall <= built.length ? `swap into ${byToken.get(built[sim.failedCall - 1].token)?.token.symbol}` : "fee transfer";
      console.warn("buy simulation failed", what, sim.reason);
      throw new TradeError(`the purchase would fail at the ${what}; nothing was sent. Try again in a minute.`);
    }
    return {
      calls: serialize(calls),
      lines: built.map((b, i) => {
        const pos = byToken.get(b.token)!;
        const minOut = (b.swap!.amountOut * BigInt(10_000 - p.slippageBps)) / 10_000n;
        return {
          token: b.token,
          symbol: pos.token.symbol,
          name: pos.token.name,
          iconUrl: pos.token.iconUrl,
          usdc: b.swap!.amountIn.toString(),
          expectedOut: b.swap!.amountOut.toString(),
          minOut: minOut.toString(),
          simulatedOut: sim.deltas[i].toString(),
          decimals: pos.token.decimals,
          shares: Number(formatUnits(sim.deltas[i], pos.token.decimals)) * pos.token.multiplier,
        };
      }),
      authorFee: plan.authorFee.toString(),
      appFee: plan.appFee.toString(),
      notSpent: plan.notSpent.toString(),
      skipped: plan.skipped.map((t) => byToken.get(t)?.token.symbol ?? t),
      marketOpen: usMarketOpen(),
      thin: plan.swaps.filter((s) => byToken.get(s.token)?.thin).map((s) => byToken.get(s.token)!.token.symbol),
      networkFeeUsd: await networkFeeUsd(sim.gasUsed),
    };
  }
  throw new TradeError("prices are moving too fast, try again in a minute");
}

export type SellResult = {
  calls: BuyResult["calls"];
  lines: { symbol: string; name: string; shares: number; expectedUsdc: string }[];
  skipped: string[];
  simulatedUsdc: string;
  networkFeeUsd: number | null;
};

/** Sells the seller's holdings of every stock on this shelf back to USDC. */
export async function buildSell(p: { owner: Address; seller: Address; slippageBps: number }): Promise<SellResult> {
  if (!(p.slippageBps >= 10 && p.slippageBps <= MAX_SLIPPAGE_BPS)) throw new TradeError("slippage must be 0.1-5%");
  const shelf = await readShelf([p.owner]);
  const tokens = shelf.positions.map((x) => x.token.address);
  const held = await readBalances([p.seller], tokens);
  if (held.size === 0) throw new TradeError("you hold none of this shelf's stocks");

  const parts: { token: Address; swap: BuiltSwap }[] = [];
  const lines: SellResult["lines"] = [];
  const skipped: string[] = [];
  for (const pos of shelf.positions) {
    const amount = held.get(pos.token.address);
    if (!amount) continue;
    const quote = await getRoute(pos.token.address, USDC, amount).catch(() => null);
    const swap = quote ? await buildRoute(quote.routeSummary, p.seller, p.seller, p.slippageBps) : null;
    if (!swap || swap.amountIn !== amount) {
      skipped.push(pos.token.symbol);
      continue;
    }
    parts.push({ token: pos.token.address, swap });
    lines.push({
      symbol: pos.token.symbol,
      name: pos.token.name,
      shares: Number(formatUnits(amount, pos.token.decimals)) * pos.token.multiplier,
      expectedUsdc: formatUnits(swap.amountOut, 6),
    });
  }
  if (parts.length === 0) throw new TradeError("none of your stocks from this shelf can be sold right now");
  const calls = assembleSellCalls(parts);
  const sim = await simulateBatch(p.seller, calls, [{ token: USDC, holder: p.seller }]);
  if (!sim.ok) {
    console.warn("sell simulation failed", sim.failedCall, sim.reason);
    throw new TradeError("the sale would fail right now; nothing was sent. Try again in a minute.");
  }
  return {
    calls: serialize(calls),
    lines,
    skipped,
    simulatedUsdc: formatUnits(sim.deltas[0], 6),
    networkFeeUsd: await networkFeeUsd(sim.gasUsed),
  };
}
