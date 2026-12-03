import type { Address } from "./math";

// KyberSwap aggregator on Base. No API key, only a client id header.
// Docs: https://docs.kyberswap.com/kyberswap-solutions/kyberswap-aggregator/aggregator-api-specification/evm-swaps
const KYBER = "https://aggregator-api.kyberswap.com/base/api/v1";
const CLIENT_ID = "authorshelf";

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
  for (let attempt = 0; attempt < 3; attempt++) {
    if (attempt > 0) await new Promise((r) => setTimeout(r, 1200 * attempt));
    const res = await fetch(url, { headers: { "x-client-id": CLIENT_ID }, cache: "no-store" }).catch(() => null);
    const json = res ? await res.json().catch(() => null) : null;
    if (res?.ok && json?.code === 0 && json.data?.routeSummary) {
      return { routeSummary: json.data.routeSummary, routerAddress: String(json.data.routerAddress).toLowerCase() as Address };
    }
    if (json?.code === NO_ROUTE) return null;
  }
  throw new QuoteUnavailable(`kyber quote unavailable for ${tokenOut}`);
}

export type BuiltSwap = { to: Address; data: `0x${string}`; amountIn: bigint; amountOut: bigint };

export async function buildRoute(
  routeSummary: RouteSummary,
  sender: Address,
  recipient: Address,
  slippageBps: number,
): Promise<BuiltSwap | null> {
  const res = await fetch(`${KYBER}/route/build`, {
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
  if (!res.ok) return null;
  const json = await res.json().catch(() => null);
  const d = json?.data;
  if (!json || json.code !== 0 || !d?.data || !d?.routerAddress) return null;
  return {
    to: String(d.routerAddress).toLowerCase() as Address,
    data: d.data,
    amountIn: BigInt(d.amountIn),
    amountOut: BigInt(d.amountOut),
  };
}
