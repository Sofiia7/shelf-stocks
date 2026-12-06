import type { Metadata } from "next";
import { io } from "next/cache";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { SiteFooter, SiteHeader } from "@/app/site-header";
import { getCreator, type Creator } from "@/lib/ethos";
import type { Address } from "@/lib/math";
import { readShelf, type Position, type Shelf } from "@/lib/shelf";
import { minBuyUsd } from "@/lib/trade";
import { TradePanelLazy as TradePanel } from "./trade-panel-lazy";

const ADDRESS = /^0x[0-9a-fA-F]{40}$/;
const TOP = 4;

export const metadata: Metadata = {
  title: "Shelf: buy the stocks a creator really owns",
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
    <div className="rounded-2xl border border-zinc-800 bg-zinc-900 p-6 text-zinc-400 shadow-none">
      <div className="h-10 w-10 animate-pulse rounded-full bg-zinc-800" />
      <p className="mt-4">Reading the creator&apos;s wallet...</p>
    </div>
  );
}

async function ShelfView({ params }: { params: Promise<{ address: string }> }) {
  const { address } = await params;
  if (!ADDRESS.test(address)) notFound();
  const owner = address.toLowerCase() as Address;
  await io(); // the shelf is read live from Base on every request, never baked into the static shell
  const [shelf, creator] = await Promise.all([readShelf([owner]), getCreator(owner)]);
  const buyable = shelf.positions.filter((p) => p.buyable).length;

  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-6 lg:grid-cols-[minmax(0,1fr)_380px] lg:grid-rows-[auto_1fr] lg:items-start">
      <Intro owner={owner} creator={creator} shelf={shelf} minUsd={minBuyUsd()} />
      {shelf.positions.length > 0 && (
        <aside className="lg:col-start-2 lg:row-span-2 lg:row-start-1">
          <TradePanel owner={owner} buyable={buyable} />
        </aside>
      )}
      <Holdings shelf={shelf} />
    </div>
  );
}

/** The first screen: whose stocks these are, which ones, why they can be trusted, and what to do here. */
function Intro({
  owner,
  creator,
  shelf,
  minUsd,
}: {
  owner: Address;
  creator: Creator | null;
  shelf: Shelf;
  minUsd: number;
}) {
  const n = shelf.positions.length;
  const top = shelf.positions.slice(0, TOP);
  const more = n - top.length;
  return (
    <section className="rounded-2xl border border-zinc-800 bg-zinc-900 p-6 shadow-none sm:p-8 lg:col-start-1">
      <CreatorBadge owner={owner} creator={creator} />

      {n === 0 ? (
        <h1 className="mt-6 text-2xl font-semibold tracking-tight sm:text-3xl">This creator holds no stocks right now.</h1>
      ) : (
        <>
          <h1 className="mt-6 text-2xl font-semibold leading-tight tracking-tight sm:text-3xl">
            These are the stocks this creator really owns.
            <span className="block text-[#6b9bff]">You can buy the same set, from ${minUsd}.</span>
          </h1>
          <p className="mt-3 max-w-xl leading-relaxed text-zinc-300">
            We read them straight from the creator&apos;s wallet, so nobody can fake them. Choose an amount{" "}
            <span className="lg:hidden">below</span>
            <span className="hidden lg:inline">on the right</span>: you get the same stocks in the same proportions, in your own wallet.
          </p>

          <p className="eyebrow mt-7 text-zinc-400">What&apos;s inside</p>
          <ul className="mt-2 flex flex-wrap gap-2">
            {top.map((p) => (
              <li
                key={p.token.address}
                className="flex items-center gap-2 rounded-full border border-zinc-800 py-1 pl-1 pr-3 text-sm"
              >
                <Logo p={p} size={24} />
                <span className="max-w-44 truncate font-medium">{companyName(p.token.name)}</span>
                <span className="tabular-nums text-zinc-400">{pct(p.weight)}</span>
              </li>
            ))}
            {more > 0 && (
              <li className="flex items-center rounded-full bg-zinc-800 px-3 py-1 text-sm text-zinc-300">
                and {more} more
              </li>
            )}
          </ul>

          <dl className="mt-7 grid grid-cols-2 gap-4 border-t border-zinc-800 pt-5">
            <div>
              <dt className="eyebrow text-zinc-400">Worth right now</dt>
              <dd className="mt-1 font-mono text-xl font-semibold tabular-nums">{usd(shelf.stocksUsd)}</dd>
            </div>
            <div>
              <dt className="eyebrow text-zinc-400">Companies</dt>
              <dd className="mt-1 font-mono text-xl font-semibold tabular-nums">{n}</dd>
            </div>
          </dl>
        </>
      )}

      <p className="mt-5 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-zinc-400">
        <span className="inline-flex items-center gap-1.5 font-medium text-emerald-400">
          <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" aria-hidden="true" />
          Checked live just now
        </span>
        <span>on the Base network.</span>
        <a
          className="underline hover:text-white"
          href={`https://basescan.org/address/${owner}`}
          target="_blank"
          rel="noreferrer"
        >
          See the wallet yourself ↗
        </a>
      </p>
    </section>
  );
}

/** Who the creator is: name, avatar and X account from Ethos when the wallet is linked, otherwise just the wallet. */
function CreatorBadge({ owner, creator }: { owner: Address; creator: Creator | null }) {
  return (
    <div className="flex items-center gap-3">
      {creator?.avatarUrl ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={creator.avatarUrl}
          alt=""
          width={44}
          height={44}
          referrerPolicy="no-referrer"
          className="h-11 w-11 shrink-0 rounded-full bg-zinc-800 object-cover ring-1 ring-white/10"
        />
      ) : (
        <span className="h-11 w-11 shrink-0 rounded-full" style={{ background: avatar(owner) }} aria-hidden="true" />
      )}
      <div className="min-w-0">
        <p className="eyebrow text-zinc-400">Creator&apos;s portfolio</p>
        <p className="truncate text-lg font-semibold leading-tight">{creator?.name ?? short(owner)}</p>
        <p className="flex flex-wrap items-center gap-x-2 text-xs text-zinc-400">
          {creator?.x && (
            <a
              className="font-medium text-zinc-200 hover:text-white"
              href={`https://x.com/${creator.x}`}
              target="_blank"
              rel="noreferrer"
            >
              @{creator.x} on X ↗
            </a>
          )}
          {creator?.profileUrl && (
            <a className="hover:text-white" href={creator.profileUrl} target="_blank" rel="noreferrer">
              linked via Ethos
            </a>
          )}
          {creator && <span className="font-mono">wallet {short(owner)}</span>}
          {!creator && <span>No public profile is linked to this wallet.</span>}
        </p>
      </div>
    </div>
  );
}

function Holdings({ shelf }: { shelf: Shelf }) {
  if (shelf.positions.length === 0) return null;
  const maxWeight = shelf.positions[0]?.weight || 1;
  return (
    <section className="rounded-2xl border border-zinc-800 bg-zinc-900 shadow-none lg:col-start-1">
      <div className="flex items-baseline justify-between gap-3 border-b border-zinc-800 px-4 py-4 sm:px-6">
        <h2 className="font-semibold">All stocks in this portfolio</h2>
        <span className="eyebrow shrink-0 text-zinc-500">value · share</span>
      </div>
      <ul className="divide-y divide-zinc-800">
        {shelf.positions.map((p) => (
          <Row key={p.token.address} p={p} maxWeight={maxWeight} />
        ))}
      </ul>
    </section>
  );
}

function Row({ p, maxWeight }: { p: Position; maxWeight: number }) {
  return (
    <li className="flex items-center gap-3 px-4 py-3.5 sm:px-6">
      <Logo p={p} size={36} />
      <div className="min-w-0 flex-1">
        <p className="line-clamp-2 font-medium leading-snug sm:truncate">{p.token.name}</p>
        <p className="mt-0.5 flex flex-wrap items-center gap-x-1.5 gap-y-1 text-xs text-zinc-400">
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
          <span className="hidden h-1.5 w-12 overflow-hidden rounded-full bg-zinc-800 sm:block">
            <span
              className="block h-full rounded-full bg-[#4d82ff]"
              style={{ width: `${Math.max((p.weight / maxWeight) * 100, 4)}%` }}
            />
          </span>
          <span className="w-11 text-xs tabular-nums text-zinc-300">{pct(p.weight)}</span>
        </div>
      </div>
    </li>
  );
}

function Logo({ p, size }: { p: Position; size: number }) {
  const cls = size > 30 ? "h-9 w-9" : "h-6 w-6";
  return p.token.iconUrl ? (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={p.token.iconUrl} alt="" width={size} height={size} className={`${cls} shrink-0 rounded-full bg-white ring-1 ring-white/10`} />
  ) : (
    <span className={`${cls} shrink-0 rounded-full bg-zinc-700`} />
  );
}

function Pill({ tone, children }: { tone: "zinc" | "amber"; children: React.ReactNode }) {
  const cls = tone === "amber" ? "bg-amber-500/10 text-amber-300" : "bg-zinc-800 text-zinc-300";
  return <span className={`rounded-full px-2 py-0.5 text-[11px] font-medium ${cls}`}>{children}</span>;
}

/** "Apple Inc." reads as "Apple": drop the legal suffix in the short chips. */
function companyName(name: string) {
  return name.replace(/,?\s+(Inc\.?|Corporation|Corp\.?|PBC|Ltd\.?|plc|N\.V\.|S\.A\.|Holdings|Co\.)$/i, "").trim();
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
  return `${(w * 100).toFixed(w < 0.01 ? 2 : w >= 0.995 ? 0 : 1)}%`;
}

function num(v: number) {
  if (v === 0) return "0";
  if (v < 1) return v.toLocaleString("en-US", { maximumSignificantDigits: 4 });
  return v.toLocaleString("en-US", { maximumFractionDigits: 4 });
}
