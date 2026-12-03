import type { Address } from "./math";

// Market prices from DexScreener: up to 30 tokens per request, no key.
// Docs: https://docs.dexscreener.com/api/reference (tokens/v1, 300 requests per minute).
const DEX = "https://api.dexscreener.com/tokens/v1/base";
const TTL_MS = 60_000;
/** Below this pool depth a position is shown but not bought: the trade would move the price too much. */
export const MIN_LIQUIDITY_USD = 100;
/** Below this pool depth the buyer sees a "thin market" warning. */
export const THIN_LIQUIDITY_USD = 5_000;

export const WETH: Address = "0x4200000000000000000000000000000000000006";

export type MarketPrice = { usd: number; liquidityUsd: number };

const cache = new Map<string, { at: number; value: MarketPrice | null }>();

type Pair = {
  baseToken?: { address?: string };
  priceUsd?: string;
  liquidity?: { usd?: number };
};

/** Best (deepest) pool price per token. Missing from the map = no pool found. */
export async function marketPrices(tokens: Address[]): Promise<Map<Address, MarketPrice>> {
  const out = new Map<Address, MarketPrice>();
  const todo: Address[] = [];
  for (const t of tokens) {
    const hit = cache.get(t);
    if (hit && Date.now() - hit.at < TTL_MS) {
      if (hit.value) out.set(t, hit.value);
    } else todo.push(t);
  }

  for (let i = 0; i < todo.length; i += 30) {
    const chunk = todo.slice(i, i + 30);
    const res = await fetch(`${DEX}/${chunk.join(",")}`, { cache: "no-store" }).catch(() => null);
    if (!res?.ok) continue; // unknown right now: not cached, shown as "no price"
    const pairs = ((await res.json().catch(() => [])) as Pair[]) ?? [];
    const best = new Map<Address, MarketPrice>();
    for (const p of pairs) {
      const addr = p.baseToken?.address?.toLowerCase() as Address | undefined;
      const usd = Number(p.priceUsd);
      const liquidityUsd = Number(p.liquidity?.usd ?? 0);
      if (!addr || !(usd > 0)) continue;
      const prev = best.get(addr);
      if (!prev || liquidityUsd > prev.liquidityUsd) best.set(addr, { usd, liquidityUsd });
    }
    for (const t of chunk) {
      const v = best.get(t) ?? null;
      cache.set(t, { at: Date.now(), value: v });
      if (v) out.set(t, v);
    }
  }
  return out;
}
