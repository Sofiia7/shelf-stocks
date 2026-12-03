import { NextResponse, type NextRequest } from "next/server";
import { isAddress, tradeGuard } from "@/lib/guard";
import type { Address } from "@/lib/math";
import { buildBuy, TradeError } from "@/lib/trade";

export async function POST(req: NextRequest) {
  const stop = tradeGuard(req);
  if (stop) return stop;

  const body = await req.json().catch(() => null);
  const { owner, buyer, amountUsdc, slippageBps } = body ?? {};
  if (!isAddress(owner) || !isAddress(buyer) || typeof amountUsdc !== "string" || !/^\d{1,15}$/.test(amountUsdc)) {
    return NextResponse.json({ error: "bad request" }, { status: 400 });
  }
  try {
    const result = await buildBuy({
      owner: owner.toLowerCase() as Address,
      buyer: buyer.toLowerCase() as Address,
      amountUsdc: BigInt(amountUsdc),
      slippageBps: Number(slippageBps),
    });
    return NextResponse.json(result, { headers: { "cache-control": "no-store" } });
  } catch (e) {
    if (e instanceof TradeError) return NextResponse.json({ error: e.message }, { status: 400 });
    console.error("buildBuy failed", e);
    return NextResponse.json({ error: "could not prepare the purchase, try again" }, { status: 502 });
  }
}
