import { OpenShelfForm } from "./open-shelf-form";
import { SiteFooter, SiteHeader } from "./site-header";
import { minBuyUsd } from "@/lib/trade";

const POINTS = [
  {
    title: "Real, not drawn",
    text: "Every position is read live from the creator's wallet on Base. Nobody can type the numbers in by hand.",
  },
  {
    title: "The same set in one tap",
    text: `Buy the same Coinbase tokenized stocks in the same proportions, from $${minBuyUsd()}, straight into your own wallet.`,
  },
  {
    title: "Fair and visible",
    text: "0.5% per purchase, half of it to the creator, shown before you sign. Selling is free. We never hold your money.",
  },
];

export default function Home() {
  return (
    <>
      <SiteHeader />
      <main className="mx-auto w-full max-w-6xl flex-1 px-5 py-14">
        <section className="max-w-2xl">
          <p className="eyebrow text-[#6b9bff]">Coinbase tokenized stocks on Base</p>
          <h1 className="mt-3 text-4xl font-semibold tracking-tight sm:text-5xl">
            See what a creator really holds. Buy the same stocks.
          </h1>
          <p className="mt-4 text-lg leading-relaxed text-zinc-300">
            A creator&apos;s stock index, read straight from their wallet. Nothing is automatic: you sign every buy and every
            sell yourself.
          </p>
        </section>

        <section className="mt-8 max-w-2xl rounded-2xl border border-zinc-800 bg-zinc-900 p-5 shadow-none">
          <p className="eyebrow text-zinc-400">Open a creator&apos;s portfolio</p>
          <p className="mt-1 text-sm text-zinc-400">Paste the creator&apos;s wallet address on Base.</p>
          <OpenShelfForm />
        </section>

        <section className="mt-12 grid gap-4 sm:grid-cols-3">
          {POINTS.map((p) => (
            <div key={p.title} className="rounded-2xl border border-zinc-800 bg-zinc-900 p-5 shadow-none">
              <p className="font-semibold">{p.title}</p>
              <p className="mt-2 text-sm leading-relaxed text-zinc-300">{p.text}</p>
            </div>
          ))}
        </section>
      </main>
      <SiteFooter />
    </>
  );
}
