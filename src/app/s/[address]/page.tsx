import type { Metadata } from "next";
import { io } from "next/cache";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { SiteFooter, SiteHeader } from "@/app/site-header";
import type { Address } from "@/lib/math";
import { readShelf, type Position, type Shelf } from "@/lib/shelf";
import { TradePanelLazy as TradePanel } from "./trade-panel-lazy";

const ADDRESS = /^0x[0-9a-fA-F]{40}$/;

/** Categorical slots in fixed order (validated palette); everything past the eighth folds into Other. */
const SERIES = ["#257de0", "#f47230", "#00b894", "#f2a600", "#ee7fac", "#008a17", "#6a4ce2", "#ec4647"];
const OTHER = "#d4d4d8";

export const metadata: Metadata = {
  title: "Shelf: real stock holdings, read from a wallet",
};

export default function ShelfPage({ params }: PageProps<"/s/[address]">) {
  return (
    <>
      <SiteHeader />
      <main className="mx-auto w-full max-w-6xl flex-1 px-5 py-8">
        <Suspense fallback={<Loading />}>
          <ShelfView params={params} />
        </Suspense>
      </main>
      <SiteFooter />
    </>
  );
}

function Loading() {
  return (
    <div className="rounded-2xl border border-zinc-200 bg-white p-6 text-zinc-500 shadow-sm">
      <div className="h-14 w-14 animate-pulse rounded-full bg-zinc-100" />
      <p className="mt-4">Reading the wallet on Base...</p>
    </div>
  );
}

async function ShelfView({ params }: { params: Promise<{ address: string }> }) {
  const { address } = await params;
  if (!ADDRESS.test(address)) notFound();
  const owner = address.toLowerCase() as Address;
  await io(); // the shelf is read live from Base on every request, never baked into the static shell
  const shelf = await readShelf([owner]);
  const buyable = shelf.positions.filter((p) => p.buyable).length;

  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-6 lg:grid-cols-[minmax(0,1fr)_380px] lg:grid-rows-[auto_1fr] lg:items-start">
      <Profile owner={owner} shelf={shelf} />
      {shelf.positions.length > 0 && (
        <aside className="lg:sticky lg:top-6 lg:col-start-2 lg:row-span-2 lg:row-start-1 lg:max-h-[calc(100vh-3rem)] lg:overflow-y-auto lg:rounded-2xl">
          <TradePanel owner={owner} buyable={buyable} />
        </aside>
      )}
      <Holdings shelf={shelf} />
    </div>
  );
}

function Profile({ owner, shelf }: { owner: Address; shelf: Shelf }) {
  const readAt = new Date(shelf.readAt).toUTCString().slice(17, 22);
  const cash = shelf.other.filter((o) => o.usd >= 1);
  return (
    <section className="rounded-2xl border border-zinc-200 bg-white p-6 shadow-sm lg:col-start-1">
      <div className="flex items-center gap-4">
        <span className="h-14 w-14 shrink-0 rounded-full" style={{ background: avatar(owner) }} aria-hidden="true" />
        <div className="min-w-0">
          <p className="text-xs font-medium uppercase tracking-wide text-zinc-500">Creator&apos;s shelf</p>
          <h1 className="truncate font-mono text-xl font-semibold">{short(owner)}</h1>
        </div>
      </div>

      <div className="mt-4 flex flex-wrap gap-2 text-xs">
        <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-2.5 py-1 font-medium text-emerald-800">
          <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
          Live from the wallet on Base
        </span>
        <span className="rounded-full bg-zinc-100 px-2.5 py-1 text-zinc-600">Updated {readAt} UTC</span>
        <a
          className="rounded-full bg-zinc-100 px-2.5 py-1 text-zinc-600 hover:bg-zinc-200"
          href={`https://basescan.org/address/${owner}`}
          target="_blank"
          rel="noreferrer"
        >
          Check it on Basescan ↗
        </a>
      </div>

      <p className="mt-6 text-sm text-zinc-500">Stocks on this shelf</p>
      <p className="text-4xl font-semibold tracking-tight tabular-nums">{usd(shelf.stocksUsd)}</p>
      <p className="mt-1 text-sm text-zinc-600">
        {shelf.positions.length} {shelf.positions.length === 1 ? "company" : "companies"}
        {cash.length > 0 && <> · also holds {cash.map((o) => `${usd(o.usd)} in ${o.symbol}`).join(" and ")}</>}
      </p>
      <p className="mt-1 text-xs text-zinc-500">The creator cannot fake these numbers: they are read from the chain.</p>

      {shelf.positions.length > 0 && <Allocation positions={shelf.positions} />}
    </section>
  );
}

/** One stacked bar of the shelf's weights: the eight largest in colour, the rest as Other. */
function Allocation({ positions }: { positions: Position[] }) {
  const top = positions.slice(0, SERIES.length);
  const rest = positions.slice(SERIES.length);
  const restWeight = rest.reduce((s, p) => s + p.weight, 0);
  const segments = [
    ...top.map((p, i) => ({ key: p.token.address, label: p.token.symbol, weight: p.weight, color: SERIES[i] })),
    ...(rest.length > 0
      ? [{ key: "other", label: `${rest.length} other${rest.length === 1 ? "" : "s"}`, weight: restWeight, color: OTHER }]
      : []),
  ];
  return (
    <div className="mt-6">
      <div className="flex h-3 w-full gap-0.5 overflow-hidden rounded-full" role="img" aria-label="Share of each stock">
        {segments.map((s) => (
          <span
            key={s.key}
            title={`${s.label} ${pct(s.weight)}`}
            className="h-full first:rounded-l-full last:rounded-r-full"
            style={{ width: `${Math.max(s.weight * 100, 0.6)}%`, background: s.color }}
          />
        ))}
      </div>
      <ul className="mt-3 flex flex-wrap gap-x-4 gap-y-1.5 text-xs text-zinc-700">
        {segments.map((s) => (
          <li key={s.key} className="flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-sm" style={{ background: s.color }} aria-hidden="true" />
            {s.label} <span className="tabular-nums text-zinc-500">{pct(s.weight)}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

function Holdings({ shelf }: { shelf: Shelf }) {
  if (shelf.positions.length === 0) {
    return (
      <section className="rounded-2xl border border-zinc-200 bg-white p-6 text-zinc-600 shadow-sm lg:col-start-1">
        This wallet holds no Coinbase tokenized stocks right now.
      </section>
    );
  }
  const maxWeight = shelf.positions[0]?.weight || 1;
  return (
    <section className="rounded-2xl border border-zinc-200 bg-white shadow-sm lg:col-start-1">
      <div className="flex items-baseline justify-between border-b border-zinc-100 px-6 py-4">
        <h2 className="font-semibold">What&apos;s on the shelf</h2>
        <span className="text-xs text-zinc-500">value · share of shelf</span>
      </div>
      <ul className="divide-y divide-zinc-100">
        {shelf.positions.map((p, i) => (
          <Row key={p.token.address} p={p} color={SERIES[i] ?? OTHER} maxWeight={maxWeight} />
        ))}
      </ul>
    </section>
  );
}

function Row({ p, color, maxWeight }: { p: Position; color: string; maxWeight: number }) {
  return (
    <li className="flex items-center gap-3 px-4 py-3.5 sm:px-6">
      {p.token.iconUrl ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={p.token.iconUrl} alt="" width={36} height={36} className="h-9 w-9 shrink-0 rounded-full" />
      ) : (
        <span className="h-9 w-9 shrink-0 rounded-full bg-zinc-200" />
      )}
      <div className="min-w-0 flex-1">
        <p className="line-clamp-2 font-medium leading-snug sm:truncate">{p.token.name}</p>
        <p className="mt-0.5 flex flex-wrap items-center gap-x-1.5 gap-y-1 text-xs text-zinc-500">
          <span className="whitespace-nowrap tabular-nums">
            {p.token.symbol} · {num(p.shares)} shares
          </span>
          {!p.buyable && <Pill tone="zinc">can&apos;t be bought now</Pill>}
          {p.buyable && p.thin && <Pill tone="amber">thin market</Pill>}
        </p>
      </div>
      <div className="shrink-0 text-right sm:w-28">
        <p className="font-medium tabular-nums">{p.priceSource === "none" ? "no price" : usd(p.usd)}</p>
        <div className="mt-1 flex items-center justify-end gap-2">
          <span className="hidden h-1.5 w-12 overflow-hidden rounded-full bg-zinc-100 sm:block">
            <span
              className="block h-full rounded-full"
              style={{ width: `${Math.max((p.weight / maxWeight) * 100, 4)}%`, background: color }}
            />
          </span>
          <span className="w-11 text-xs tabular-nums text-zinc-600">{pct(p.weight)}</span>
        </div>
      </div>
    </li>
  );
}

function Pill({ tone, children }: { tone: "zinc" | "amber"; children: React.ReactNode }) {
  const cls = tone === "amber" ? "bg-amber-50 text-amber-800" : "bg-zinc-100 text-zinc-600";
  return <span className={`rounded-full px-2 py-0.5 text-[11px] font-medium ${cls}`}>{children}</span>;
}

/** A stable two-colour gradient from the address, so every wallet gets its own face. */
function avatar(a: string) {
  const h1 = parseInt(a.slice(2, 6), 16) % 360;
  const h2 = parseInt(a.slice(-4), 16) % 360;
  return `linear-gradient(135deg, hsl(${h1} 75% 60%), hsl(${h2} 70% 42%))`;
}

function short(a: string) {
  return `${a.slice(0, 6)}...${a.slice(-4)}`;
}

function usd(v: number) {
  return v.toLocaleString("en-US", { style: "currency", currency: "USD", maximumFractionDigits: v < 10 ? 2 : 0 });
}

function pct(w: number) {
  return `${(w * 100).toFixed(w < 0.01 ? 2 : 1)}%`;
}

function num(v: number) {
  if (v === 0) return "0";
  if (v < 1) return v.toLocaleString("en-US", { maximumSignificantDigits: 4 });
  return v.toLocaleString("en-US", { maximumFractionDigits: 4 });
}
