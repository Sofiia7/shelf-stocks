import { decodeFunctionData, erc20Abi } from "viem";
import { describe, expect, it } from "vitest";
import { assembleBuyCalls, assembleSellCalls, KYBER_ROUTER } from "./calls";
import { USDC } from "./chain";

const AUTHOR = "0x2222222222222222222222222222222222222222";
const APP = "0x3333333333333333333333333333333333333333";
const TOKEN_A = "0x00000000000000000000000000000000000000aa";
const TOKEN_B = "0x00000000000000000000000000000000000000bb";

const swap = (amountIn: bigint) => ({ to: KYBER_ROUTER, data: "0xe21fd0e9" as const, amountIn, amountOut: 1n });

describe("assembleBuyCalls", () => {
  it("approves exactly the swapped sum, then swaps, then pays both fees", () => {
    const calls = assembleBuyCalls({
      swaps: [swap(4_975_000n), swap(4_975_000n)],
      authorFee: 25_000n,
      appFee: 25_000n,
      author: AUTHOR,
      appFeeAddress: APP,
    });
    expect(calls).toHaveLength(5);

    expect(calls[0].to).toBe(USDC);
    const approve = decodeFunctionData({ abi: erc20Abi, data: calls[0].data });
    expect(approve.functionName).toBe("approve");
    expect(lower(approve.args)).toEqual([KYBER_ROUTER, 9_950_000n]);

    expect(calls[1].to).toBe(KYBER_ROUTER);
    expect(calls[2].to).toBe(KYBER_ROUTER);

    const fee1 = decodeFunctionData({ abi: erc20Abi, data: calls[3].data });
    const fee2 = decodeFunctionData({ abi: erc20Abi, data: calls[4].data });
    expect(lower(fee1.args)).toEqual([AUTHOR, 25_000n]);
    expect(lower(fee2.args)).toEqual([APP, 25_000n]);
  });

  it("skips zero fee transfers", () => {
    const calls = assembleBuyCalls({ swaps: [swap(100n)], authorFee: 0n, appFee: 0n, author: AUTHOR, appFeeAddress: APP });
    expect(calls).toHaveLength(2);
  });

  it("refuses a swap that goes anywhere but the allowed router", () => {
    expect(() =>
      assembleBuyCalls({
        swaps: [{ ...swap(100n), to: "0x9999999999999999999999999999999999999999" }],
        authorFee: 0n,
        appFee: 0n,
        author: AUTHOR,
        appFeeAddress: APP,
      }),
    ).toThrow(/router/);
  });

  it("refuses to pay the author fee to the buyer's own zero address", () => {
    expect(() =>
      assembleBuyCalls({
        swaps: [swap(100n)],
        authorFee: 1n,
        appFee: 1n,
        author: "0x0000000000000000000000000000000000000000",
        appFeeAddress: APP,
      }),
    ).toThrow(/fee address/);
  });
});

describe("assembleSellCalls", () => {
  it("approves each token for exactly its amount right before its swap", () => {
    const calls = assembleSellCalls([
      { token: TOKEN_A, swap: swap(7n) },
      { token: TOKEN_B, swap: swap(9n) },
    ]);
    expect(calls).toHaveLength(4);
    expect(calls[0].to).toBe(TOKEN_A);
    expect(lower(decodeFunctionData({ abi: erc20Abi, data: calls[0].data }).args)).toEqual([KYBER_ROUTER, 7n]);
    expect(calls[1].to).toBe(KYBER_ROUTER);
    expect(calls[2].to).toBe(TOKEN_B);
    expect(lower(decodeFunctionData({ abi: erc20Abi, data: calls[2].data }).args)).toEqual([KYBER_ROUTER, 9n]);
  });
});

/** Decoded addresses come back checksummed; compare in lower case. */
function lower(args: readonly unknown[] | undefined) {
  return (args ?? []).map((a) => (typeof a === "string" ? a.toLowerCase() : a));
}
