import { OpenShelfForm } from "./open-shelf-form";

export default function Home() {
  return (
    <main className="mx-auto w-full max-w-2xl px-5 py-16">
      <h1 className="text-3xl font-semibold tracking-tight">Shelf</h1>
      <p className="mt-4 text-lg leading-relaxed text-zinc-700">
        A creator&apos;s stock index, read straight from their wallet on Base. Nobody can draw a shelf: every position is a
        Coinbase tokenized stock the creator really holds. Followers can buy the same basket from $10, into their own
        wallet, with one confirmation.
      </p>
      <ul className="mt-6 space-y-2 text-zinc-600">
        <li>No copy trading: every buy and every sell is signed by the follower.</li>
        <li>We never hold your money or your tokens.</li>
        <li>0.5% fee per purchase, half of it goes to the creator, shown before you sign.</li>
      </ul>
      <OpenShelfForm />
      <p className="mt-16 text-xs text-zinc-500">
        Coinbase tokenized stocks are not available to US persons and in other restricted jurisdictions.
      </p>
    </main>
  );
}
