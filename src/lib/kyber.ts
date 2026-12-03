import type { Address } from "./math";

// KyberSwap aggregator on Base. No API key, only a client id header.
// Docs: https://docs.kyberswap.com/kyberswap-solutions/kyberswap-aggregator/aggregator-api-specification/evm-swaps
const KYBER = "https://aggregator-api.kyberswap.com/base/api/v1";
const CLIENT_ID = "authorshelf";

// KyberSwap allows about 20 requests per 10 seconds per IP (measured 3.12.2026).
// Every call goes through this window of 16 per 10 s; a 429 waits and retries.
const WINDOW_MS = 10_000;
const PER_WINDOW = 16;
const stamps: number[] = [];
let chain: Promise<void> = Promise.resolve();

function slot(): Promise<void> {
  const next = chain.then(async () => {
    for (;;) {
      const now = Date.now();
      while (stamps.length && now - stamps[0] > WINDOW_MS) stamps.shift();
      if (stamps.length < PER_WINDOW) {
        stamps.push(now);
        return;
      }
      await new Promise((r) => setTimeout(r, WINDOW_MS - (now - stamps[0]) + 50));
    }
  });
  chain = next.catch(() => undefined);
  return next;
}

async function kyberFetch(url: string, init: RequestInit): Promise<Response | null> {
  for (let attempt = 0; attempt < 4; attempt++) {
    await slot();
    const res = await fetch(url, init).catch(() => null);
    if (res && res.status !== 429) return res;
    await new Promise((r) => setTimeout(r, 2_000 * (attempt + 1)));
  }
  return null;
}

export type RouteSummary = Record<string, unknown> & {
  tokenIn: string;
  tokenOut: string;
  amountIn: string;
  amountOut: string;
  amountInUsd?: string;
  amountOutUsd?: string;
  gasUsd?: string;
};

export type Quote = { routeSummary: RouteSummary; routerAddress: Address };

/** Thrown when KyberSwap is rate-limiting or failing: the answer is unknown, not "no route". */
export class QuoteUnavailable extends Error {}

const NO_ROUTE = 4008;

/** Quote or null when there is no route. Retries rate limits; throws QuoteUnavailable if it still fails. */
export async function getRoute(tokenIn: Address, tokenOut: Address, amountIn: bigint): Promise<Quote | null> {
  if (amountIn <= 0n) return null;
  const url = `${KYBER}/routes?tokenIn=${tokenIn}&tokenOut=${tokenOut}&amountIn=${amountIn.toString()}`;
  const res = await kyberFetch(url, { headers: { "x-client-id": CLIENT_ID }, cache: "no-store" });
  const json = res ? await res.json().catch(() => null) : null;
  if (res?.ok && json?.code === 0 && json.data?.routeSummary) {
    return { routeSummary: json.data.routeSummary, routerAddress: String(json.data.routerAddress).toLowerCase() as Address };
  }
  if (json?.code === NO_ROUTE) return null;
  throw new QuoteUnavailable(`kyber quote unavailable for ${tokenOut}`);
}

export type BuiltSwap = { to: Address; data: `0x${string}`; amountIn: bigint; amountOut: bigint };

export async function buildRoute(
  routeSummary: RouteSummary,
  sender: Address,
  recipient: Address,
  slippageBps: number,
): Promise<BuiltSwap | null> {
  const res = await kyberFetch(`${KYBER}/route/build`, {
    method: "POST",
    headers: { "content-type": "application/json", "x-client-id": CLIENT_ID },
    body: JSON.stringify({
      routeSummary,
      sender,
      recipient,
      slippageTolerance: slippageBps,
      deadline: Math.floor(Date.now() / 1000) + 20 * 60,
      source: CLIENT_ID,
    }),
    cache: "no-store",
  });
  const json = res ? await res.json().catch(() => null) : null;
  const d = json?.data;
  if (!res?.ok || !json || json.code !== 0 || !d?.data || !d?.routerAddress) {
    console.warn("kyber build", res?.status, json?.code, json?.message);
    return null;
  }
  return {
    to: String(d.routerAddress).toLowerCase() as Address,
    data: d.data,
    amountIn: BigInt(d.amountIn),
    amountOut: BigInt(d.amountOut),
  };
}
