import type { Metadata } from "next";
import { io } from "next/cache";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { readShelf, type Position } from "@/lib/shelf";
import type { Address } from "@/lib/math";
import { TradePanelLazy as TradePanel } from "./trade-panel-lazy";

const ADDRESS = /^0x[0-9a-fA-F]{40}$/;

export const metadata: Metadata = {
  title: "Shelf: real stock holdings, read from a wallet",
};

export default function ShelfPage({ params }: PageProps<"/s/[address]">) {
  return (
    <main className="mx-auto w-full max-w-3xl px-5 py-10">
      <Link href="/" className="text-sm text-zinc-500 hover:text-zinc-800">
        Shelf
      </Link>
      <Suspense fallback={<p className="mt-10 text-zinc-500">Reading the wallet on Base...</p>}>
        <ShelfView params={params} />
      </Suspense>
      <footer className="mt-16 border-t border-zinc-200 pt-6 text-xs leading-relaxed text-zinc-500">
        These are Coinbase tokenized stocks on Base: tokens that track real shares, not the shares themselves, and they
        give no shareholder rights. Nothing here is investment advice. Not available to US persons.{" "}
        <Link href="/terms" className="underline">
          Terms & Risks
        </Link>
      </footer>
    </main>
  );
}

async function ShelfView({ params }: { params: Promise<{ address: string }> }) {
  const { address } = await params;
  if (!ADDRESS.test(address)) notFound();
  const owner = address.toLowerCase() as Address;
  await io(); // the shelf is read live from Base on every request, never baked into the static shell
  const shelf = await readShelf([owner]);
  const readAt = new Date(shelf.readAt);

  return (
    <>
      <header className="mt-6">
        <h1 className="text-2xl font-semibold tracking-tight">
          Shelf of <span className="font-mono text-xl">{short(owner)}</span>
        </h1>
        <p className="mt-2 text-sm text-zinc-600">
          Read live from this wallet on Base at {readAt.toUTCString().slice(17, 22)} UTC. Nobody can type these numbers
          in by hand.{" "}
          <a className="underline" href={`https://basescan.org/address/${owner}`} target="_blank" rel="noreferrer">
            Check on Basescan
          </a>
        </p>
        <p className="mt-4 text-3xl font-semibold">{usd(shelf.stocksUsd)}</p>
        <p className="text-sm text-zinc-500">in {shelf.positions.length} tokenized stocks</p>
      </header>

      {shelf.positions.length > 0 && <TradePanel owner={owner} buyable={shelf.positions.filter((p) => p.buyable).length} />}

      {shelf.positions.length === 0 ? (
        <p className="mt-10 text-zinc-600">This wallet holds no Coinbase tokenized stocks right now.</p>
      ) : (
        <table className="mt-8 w-full border-collapse text-sm">
          <thead>
            <tr className="border-b border-zinc-200 text-left text-zinc-500">
              <th className="py-2 font-normal">Company</th>
              <th className="hidden py-2 text-right font-normal sm:table-cell">Shares</th>
              <th className="py-2 text-right font-normal">Value</th>
              <th className="py-2 pl-3 text-right font-normal">
                <span className="sm:hidden">Share</span>
                <span className="hidden sm:inline">Share of shelf</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {shelf.positions.map((p) => (
              <Row key={p.token.address} p={p} />
            ))}
          </tbody>
        </table>
      )}

      {shelf.other.length > 0 && (
        <p className="mt-6 text-sm text-zinc-600">
          Also in the wallet:{" "}
          {shelf.other.map((o) => `${num(o.amount)} ${o.symbol}${o.usd > 0 ? ` (${usd(o.usd)})` : ""}`).join(", ")}
        </p>
      )}
    </>
  );
}

function Row({ p }: { p: Position }) {
  return (
    <tr className="border-b border-zinc-100">
      <td className="py-3">
        <div className="flex items-center gap-3">
          {p.token.iconUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={p.token.iconUrl} alt="" width={28} height={28} className="rounded-full" />
          ) : (
            <span className="h-7 w-7 rounded-full bg-zinc-200" />
          )}
          <div>
            <div className="font-medium">{p.token.name}</div>
            <div className="text-xs text-zinc-500">
              {p.token.symbol}
              <span className="sm:hidden"> · {num(p.shares)} shares</span>
              {!p.buyable && " · cannot be bought right now"}
              {p.buyable && p.thin && " · thin market"}
            </div>
          </div>
        </div>
      </td>
      <td className="hidden py-3 text-right tabular-nums sm:table-cell">{num(p.shares)}</td>
      <td className="py-3 text-right tabular-nums">{p.priceSource === "none" ? "no price" : usd(p.usd)}</td>
      <td className="py-3 text-right tabular-nums">{(p.weight * 100).toFixed(p.weight < 0.01 ? 2 : 1)}%</td>
    </tr>
  );
}

function short(a: string) {
  return `${a.slice(0, 6)}...${a.slice(-4)}`;
}

function usd(v: number) {
  return v.toLocaleString("en-US", { style: "currency", currency: "USD", maximumFractionDigits: v < 10 ? 2 : 0 });
}

function num(v: number) {
  if (v === 0) return "0";
  if (v < 1) return v.toLocaleString("en-US", { maximumSignificantDigits: 4 });
  return v.toLocaleString("en-US", { maximumFractionDigits: 4 });
}
