import { NextResponse, type NextRequest } from "next/server";
import { isAddress, tradeGuard } from "@/lib/guard";
import type { Address } from "@/lib/math";
import { buildSell, TradeError } from "@/lib/trade";

export async function POST(req: NextRequest) {
  const stop = tradeGuard(req);
  if (stop) return stop;

  const body = await req.json().catch(() => null);
  const { owner, seller, slippageBps } = body ?? {};
  if (!isAddress(owner) || !isAddress(seller)) return NextResponse.json({ error: "bad request" }, { status: 400 });
  try {
    const result = await buildSell({
      owner: owner.toLowerCase() as Address,
      seller: seller.toLowerCase() as Address,
      slippageBps: Number(slippageBps),
    });
    return NextResponse.json(result, { headers: { "cache-control": "no-store" } });
  } catch (e) {
    if (e instanceof TradeError) return NextResponse.json({ error: e.message }, { status: 400 });
    console.error("buildSell failed", e);
    return NextResponse.json({ error: "could not prepare the sale, try again" }, { status: 502 });
  }
}
