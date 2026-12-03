import { formatUnits } from "viem";
import { readBalances, readEthBalance, USDC } from "./chain";
import { marketPrices, MIN_LIQUIDITY_USD, THIN_LIQUIDITY_USD, WETH } from "./prices";
import { toWeights, type Address } from "./math";
import { getStockList, type StockToken } from "./stocks";

/** Positions worth less than this are dust and not shown. */
const DUST_USD = 0.01;
const DUST_UNPRICED_AMOUNT = 0.0001;
/** NAV older than this is not used (covers a long weekend with a holiday). */
const NAV_MAX_AGE_MS = 4 * 24 * 3600 * 1000;

export type Position = {
  token: StockToken;
  raw: string;
  amount: number;
  /** Underlying shares: token amount x multiplier. */
  shares: number;
  usd: number;
  priceSource: "nav" | "market" | "none";
  /** false: no pool deep enough to buy through. */
  buyable: boolean;
  /** true: the pool is shallow, the buyer sees a warning. */
  thin: boolean;
  weight: number;
};

export type Shelf = {
  owners: Address[];
  positions: Position[];
  stocksUsd: number;
  other: { symbol: string; amount: number; usd: number }[];
  readAt: string;
};

export async function readShelf(owners: Address[]): Promise<Shelf> {
  const stocks = await getStockList();
  const byAddress = new Map(stocks.map((s) => [s.address, s]));
  const [balances, eth] = await Promise.all([
    readBalances(owners, [...stocks.map((s) => s.address), USDC]),
    readEthBalance(owners),
  ]);

  const held = [...balances.entries()].filter(([a]) => byAddress.has(a));
  const prices = await marketPrices([...held.map(([a]) => a), WETH]);
  const positions: Position[] = held.map(([address, raw]) => {
    const token = byAddress.get(address)!;
    const amount = Number(formatUnits(raw, token.decimals));
    const shares = amount * token.multiplier;
    const fresh =
      token.navPrice !== undefined &&
      token.navUpdatedAt !== undefined &&
      Date.now() - Date.parse(token.navUpdatedAt) < NAV_MAX_AGE_MS;
    const market = prices.get(address);
    const usd = fresh ? amount * token.navPrice! : market ? amount * market.usd : 0;
    const liquidity = market?.liquidityUsd ?? 0;
    return {
      token,
      raw: raw.toString(),
      amount,
      shares,
      usd,
      priceSource: fresh ? "nav" : market ? "market" : "none",
      buyable: liquidity >= MIN_LIQUIDITY_USD,
      thin: liquidity < THIN_LIQUIDITY_USD,
      weight: 0,
    } satisfies Position;
  });

  // Dust: worth under a cent, or (when there is no price) a tiny token amount.
  const shown = positions.filter((p) => (p.priceSource === "none" ? p.amount >= DUST_UNPRICED_AMOUNT : p.usd >= DUST_USD));
  const weights = new Map(toWeights(shown.map((p) => ({ token: p.token.address, usd: p.usd }))).map((w) => [w.token, w.weight]));
  for (const p of shown) p.weight = weights.get(p.token.address) ?? 0;
  shown.sort((a, b) => b.usd - a.usd);

  const other: Shelf["other"] = [];
  const usdcRaw = balances.get(USDC) ?? 0n;
  if (usdcRaw > 0n) {
    const amount = Number(formatUnits(usdcRaw, 6));
    other.push({ symbol: "USDC", amount, usd: amount });
  }
  if (eth > 0n) {
    const amount = Number(formatUnits(eth, 18));
    other.push({ symbol: "ETH", amount, usd: amount * (prices.get(WETH)?.usd ?? 0) });
  }

  return {
    owners,
    positions: shown,
    stocksUsd: shown.reduce((a, p) => a + p.usd, 0),
    other,
    readAt: new Date().toISOString(),
  };
}
