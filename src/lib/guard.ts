import { NextResponse, type NextRequest } from "next/server";
import { tradingBlocked } from "./market";

const ADDRESS = /^0x[0-9a-fA-F]{40}$/;

export function isAddress(v: unknown): v is `0x${string}` {
  return typeof v === "string" && ADDRESS.test(v);
}

// Per-instance limit: 12 trade quotes per minute per IP. Each quote calls KyberSwap several times.
const hits = new Map<string, number[]>();
function tooMany(ip: string): boolean {
  const now = Date.now();
  const recent = (hits.get(ip) ?? []).filter((t) => now - t < 60_000);
  recent.push(now);
  hits.set(ip, recent);
  if (hits.size > 5_000) hits.clear();
  return recent.length > 12;
}

/** Returns a response when the request must stop: buying paused, blocked country, or too many requests. */
export function tradeGuard(req: NextRequest): NextResponse | null {
  if (process.env.TRADING_PAUSED === "true") {
    return NextResponse.json({ error: "Buying and selling are paused for maintenance." }, { status: 503 });
  }
  const country = req.headers.get("x-vercel-ip-country");
  const region = req.headers.get("x-vercel-ip-country-region");
  if (tradingBlocked(country, region)) {
    return NextResponse.json({ error: "Tokenized stocks are not available in your country." }, { status: 451 });
  }
  // Vercel sets x-real-ip to the caller's address itself; x-forwarded-for is only a fallback for other hosts.
  const ip = req.headers.get("x-real-ip") || req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "local";
  if (tooMany(ip)) return NextResponse.json({ error: "Too many requests, wait a minute." }, { status: 429 });
  return null;
}
