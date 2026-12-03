import { encodeFunctionData, erc20Abi, type Hex } from "viem";
import { USDC } from "./chain";
import type { BuiltSwap } from "./kyber";
import type { Address } from "./math";

/** KyberSwap MetaAggregationRouterV2 on Base. Swaps to any other address are refused. */
export const KYBER_ROUTER: Address = "0x6131b5fae19ea4f9d964eac0408e4408b66337b5";
const ALLOWED_ROUTERS = new Set<string>([KYBER_ROUTER]);
const ZERO: Address = "0x0000000000000000000000000000000000000000";

export type Call = { to: Address; data: Hex; value: bigint };

function checkRouter(s: BuiltSwap) {
  if (!ALLOWED_ROUTERS.has(s.to.toLowerCase())) throw new Error(`swap router ${s.to} is not allowed`);
}

function approve(token: Address, spender: Address, amount: bigint): Call {
  return { to: token, data: encodeFunctionData({ abi: erc20Abi, functionName: "approve", args: [spender, amount] }), value: 0n };
}

function transfer(to: Address, amount: bigint): Call {
  return { to: USDC, data: encodeFunctionData({ abi: erc20Abi, functionName: "transfer", args: [to, amount] }), value: 0n };
}

/**
 * Buy batch, signed once by the buyer, all or nothing:
 * 1. approve USDC to the router for exactly the swapped sum,
 * 2. one swap per stock (recipient is the buyer, set when the route was built),
 * 3. fee to the creator, fee to the app.
 */
export function assembleBuyCalls(p: {
  swaps: BuiltSwap[];
  authorFee: bigint;
  appFee: bigint;
  author: Address;
  appFeeAddress: Address;
}): Call[] {
  if (p.swaps.length === 0) return [];
  p.swaps.forEach(checkRouter);
  if ((p.authorFee > 0n && p.author === ZERO) || (p.appFee > 0n && p.appFeeAddress === ZERO)) {
    throw new Error("fee address is missing");
  }
  const total = p.swaps.reduce((a, s) => a + s.amountIn, 0n);
  const calls: Call[] = [approve(USDC, KYBER_ROUTER, total)];
  for (const s of p.swaps) calls.push({ to: KYBER_ROUTER, data: s.data, value: 0n });
  if (p.authorFee > 0n) calls.push(transfer(p.author, p.authorFee));
  if (p.appFee > 0n) calls.push(transfer(p.appFeeAddress, p.appFee));
  return calls;
}

/** Sell batch: for each stock, approve exactly its amount to the router, then swap it to USDC. No fee. */
export function assembleSellCalls(parts: { token: Address; swap: BuiltSwap }[]): Call[] {
  const calls: Call[] = [];
  for (const { token, swap } of parts) {
    checkRouter(swap);
    calls.push(approve(token, KYBER_ROUTER, swap.amountIn));
    calls.push({ to: KYBER_ROUTER, data: swap.data, value: 0n });
  }
  return calls;
}
