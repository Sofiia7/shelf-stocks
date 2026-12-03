import { NextResponse, type NextRequest } from "next/server";
import { readShelf } from "@/lib/shelf";
import type { Address } from "@/lib/math";

const ADDRESS = /^0x[0-9a-fA-F]{40}$/;
const MAX_OWNERS = 5;

export async function GET(req: NextRequest) {
  const owners = (req.nextUrl.searchParams.get("owners") ?? "")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
  if (owners.length === 0 || owners.length > MAX_OWNERS || !owners.every((o) => ADDRESS.test(o))) {
    return NextResponse.json({ error: "owners must be 1-5 comma-separated addresses" }, { status: 400 });
  }
  try {
    const shelf = await readShelf([...new Set(owners.map((o) => o.toLowerCase() as Address))]);
    return NextResponse.json(shelf, { headers: { "cache-control": "public, s-maxage=30, stale-while-revalidate=60" } });
  } catch (e) {
    console.error("readShelf failed", e);
    return NextResponse.json({ error: "could not read the shelf right now" }, { status: 502 });
  }
}
