import { erc20Abi } from "viem";
import { baseClient } from "./chain";
import type { Call } from "./calls";
import type { Address } from "./math";

export type Watch = { token: Address; holder: Address };

export type Simulation =
  | { ok: true; deltas: bigint[]; gasUsed: bigint }
  | { ok: false; failedCall: number; reason: string };

/**
 * Runs the batch on a Base node (eth_simulateV1) from the user's address, in order, without sending anything.
 * The node executes the B20 stock precompiles, so blocked addresses, paused tokens and missing funds show up here.
 * Returns how each watched balance changed.
 */
export async function simulateBatch(from: Address, calls: Call[], watch: Watch[]): Promise<Simulation> {
  const reads = watch.map((w) => ({ to: w.token, abi: erc20Abi, functionName: "balanceOf" as const, args: [w.holder] as const }));
  const { results } = await baseClient().simulateCalls({
    account: from,
    calls: [...reads, ...calls.map((c) => ({ to: c.to, data: c.data, value: c.value })), ...reads],
  });
  const n = reads.length;
  for (let i = 0; i < calls.length; i++) {
    const r = results[n + i];
    if (r.status !== "success") {
      return { ok: false, failedCall: i, reason: r.error?.message?.split("\n")[0] ?? "reverted" };
    }
  }
  const deltas = watch.map((_, i) => {
    const before = results[i].result as unknown as bigint;
    const after = results[n + calls.length + i].result as unknown as bigint;
    return after - before;
  });
  const gasUsed = results.slice(n, n + calls.length).reduce((sum, r) => sum + (r.gasUsed ?? 0n), 0n);
  return { ok: true, deltas, gasUsed };
}
