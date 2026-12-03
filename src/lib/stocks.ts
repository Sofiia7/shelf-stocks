import type { Address } from "./math";

// Reference data for Coinbase tokenized stocks on Base.
// Docs: https://docs.base.org/sdks/tokenized-stocks/overview (public, no API key).
const API = "https://api.coinbase.com/v1/tokenized-stocks";

export type StockToken = {
  address: Address;
  symbol: string;
  name: string;
  decimals: number;
  multiplier: number;
  iconUrl?: string;
  /** Chainlink-based NAV per token unit; only some tokens have it. */
  navPrice?: number;
  navUpdatedAt?: string;
  pausedFeatures?: string[];
};

type ApiToken = {
  contract_address: string;
  symbol: string;
  name: string;
  decimals: number;
  multiplier?: number;
  icon_url?: string;
  nav_price?: number;
  nav_price_updated_at?: string;
  paused_features?: string[];
};

export function parseStockList(json: unknown): StockToken[] {
  const tokens = (json as { tokens?: ApiToken[] })?.tokens ?? [];
  return tokens
    .filter((t) => /^0x[0-9a-fA-F]{40}$/.test(t.contract_address) && Number.isInteger(t.decimals))
    .map((t) => ({
      address: t.contract_address.toLowerCase() as Address,
      symbol: String(t.symbol).slice(0, 16),
      name: String(t.name).slice(0, 80),
      decimals: t.decimals,
      multiplier: typeof t.multiplier === "number" && t.multiplier > 0 ? t.multiplier : 1,
      iconUrl: t.icon_url?.startsWith("https://") ? t.icon_url : undefined,
      navPrice: typeof t.nav_price === "number" && t.nav_price > 0 ? t.nav_price : undefined,
      navUpdatedAt: t.nav_price_updated_at,
      pausedFeatures: t.paused_features,
    }));
}

let listCache: { at: number; list: StockToken[] } | undefined;
const LIST_TTL_MS = 10 * 60_000;

/** Tokens with non-zero supply. Kept in memory for 10 minutes. */
export async function getStockList(): Promise<StockToken[]> {
  if (listCache && Date.now() - listCache.at < LIST_TTL_MS) return listCache.list;
  const all: StockToken[] = [];
  let pageToken = "";
  for (let i = 0; i < 5; i++) {
    const url = `${API}?page_size=500&include_zero_supply=false${pageToken ? `&page_token=${encodeURIComponent(pageToken)}` : ""}`;
    const res = await fetch(url, { cache: "no-store" });
    if (!res.ok) {
      if (listCache) return listCache.list; // serve the last good list
      throw new Error(`tokenized-stocks API ${res.status}`);
    }
    const json = await res.json();
    all.push(...parseStockList(json));
    pageToken = json.next_page_token ?? "";
    if (!pageToken) break;
  }
  listCache = { at: Date.now(), list: all };
  return all;
}
