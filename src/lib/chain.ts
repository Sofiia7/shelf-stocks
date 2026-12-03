import { createPublicClient, erc20Abi, http, type PublicClient } from "viem";
import { base } from "viem/chains";
import type { Address } from "./math";

export const USDC: Address = "0x833589fcd6edb6e08f4c7c32d4f71b54bda02913";

let client: PublicClient | undefined;

export function baseClient(): PublicClient {
  if (!client) {
    const rpc = process.env.BASE_RPC_URL || "https://base-rpc.publicnode.com";
    client = createPublicClient({ chain: base, transport: http(rpc), batch: { multicall: true } }) as PublicClient;
  }
  return client;
}

/** Raw balances of many tokens for many wallets, summed per token. One multicall. */
export async function readBalances(owners: Address[], tokens: Address[]): Promise<Map<Address, bigint>> {
  const c = baseClient();
  const calls = owners.flatMap((owner) =>
    tokens.map((token) => ({ address: token, abi: erc20Abi, functionName: "balanceOf" as const, args: [owner] as const })),
  );
  const results = await c.multicall({ contracts: calls, allowFailure: true, batchSize: 4096 });
  const sums = new Map<Address, bigint>();
  results.forEach((r, i) => {
    if (r.status !== "success") return;
    const v = r.result as bigint;
    if (v === 0n) return;
    const token = tokens[i % tokens.length];
    sums.set(token, (sums.get(token) ?? 0n) + v);
  });
  return sums;
}

export async function readEthBalance(owners: Address[]): Promise<bigint> {
  const c = baseClient();
  const values = await Promise.all(owners.map((address) => c.getBalance({ address })));
  return values.reduce((a, v) => a + v, 0n);
}
