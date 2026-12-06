import { NextResponse, type NextRequest } from "next/server";
import { tradingBlocked } from "@/lib/market";
import { minBuyUsd } from "@/lib/trade";

/** Tells the page up front whether it may offer buying here, so a blocked visitor never sees the buy form. */
export function GET(req: NextRequest) {
  const paused = process.env.TRADING_PAUSED === "true";
  const blocked = tradingBlocked(req.headers.get("x-vercel-ip-country"), req.headers.get("x-vercel-ip-country-region"));
  const ready = /^0x[0-9a-fA-F]{40}$/.test(process.env.APP_FEE_ADDRESS ?? "");
  return NextResponse.json({ paused, blocked, ready, minUsd: minBuyUsd() }, { headers: { "cache-control": "no-store" } });
}
