"use client";

import { useMutation, useQuery } from "@tanstack/react-query";
import Link from "next/link";
import { useEffect, useState, type ReactNode } from "react";
import { formatUnits, parseUnits } from "viem";
import { useConnect, useConnection, useConnectors, useDisconnect, useSendCalls, useWaitForCallsStatus } from "wagmi";
import { base } from "wagmi/chains";
import { Providers } from "@/app/providers";
import type { BuyResult, SellResult } from "@/lib/trade";
import { DATA_SUFFIX } from "@/lib/wagmi";

type Hex = `0x${string}`;
type TradeStatus = { paused: boolean; blocked: boolean; ready: boolean; minUsd: number };

const QUOTE_TTL_MS = 60_000;
const SLIPPAGES = [50, 100, 200, 300];

export function TradePanel(props: { owner: Hex; buyable: number }) {
  return (
    <Providers>
      <Panel {...props} />
    </Providers>
  );
}

function Panel({ owner, buyable }: { owner: Hex; buyable: number }) {
  const status = useQuery({
    queryKey: ["trade-status"],
    queryFn: () => fetch("/api/trade-status").then((r) => r.json() as Promise<TradeStatus>),
  });
  const { address, isConnected } = useConnection();
  const disconnect = useDisconnect();
  const [slippageBps, setSlippageBps] = useState(100);
  const minUsd = status.data?.minUsd ?? 10;

  let body: ReactNode;
  if (status.data?.blocked) {
    body = <p className="text-zinc-700">Tokenized stocks are not available in your country, so buying is switched off here.</p>;
  } else if (status.data?.paused) {
    body = <p className="text-zinc-700">Buying and selling are paused for maintenance. Your stocks stay in your wallet.</p>;
  } else if (status.data && !status.data.ready) {
    body = <p className="text-zinc-700">Buying opens soon.</p>;
  } else if (buyable === 0) {
    body = <p className="text-zinc-700">Nothing on this shelf can be bought right now.</p>;
  } else if (!isConnected || !address) {
    body = <ConnectButton />;
  } else {
    body = (
      <>
        <p className="flex flex-wrap items-center gap-x-3 text-sm text-zinc-600">
          <span>
            Wallet <span className="font-mono">{short(address)}</span>
          </span>
          <CopyButton text={address} />
          <Link className="underline" href={`/s/${address.toLowerCase()}`}>
            Your shelf
          </Link>
          <button type="button" className="underline" onClick={() => disconnect.mutate({})}>
            Disconnect
          </button>
        </p>
        <BuyForm
          owner={owner}
          buyer={address}
          buyable={buyable}
          minUsd={minUsd}
          slippageBps={slippageBps}
          setSlippageBps={setSlippageBps}
        />
        <SellBox owner={owner} seller={address} slippageBps={slippageBps} />
      </>
    );
  }

  return (
    <section className="mt-8 rounded-xl border border-zinc-200 p-5">
      <h2 className="text-lg font-semibold">Buy this shelf</h2>
      <p className="mt-1 text-sm text-zinc-600">
        The same stocks in the same proportions, from ${minUsd}. They go straight to your own wallet; Shelf never holds your
        money.
      </p>
      <div className="mt-4">{body}</div>
    </section>
  );
}

function ConnectButton() {
  const connectors = useConnectors();
  const connect = useConnect();
  const connector = connectors.find((c) => c.type === "baseAccount");
  const devConnector = connectors.find((c) => c.type === "mock");
  return (
    <div>
      <button
        type="button"
        disabled={!connector || connect.isPending}
        onClick={() => connector && connect.mutate({ connector })}
        className="rounded-lg bg-blue-600 px-4 py-2.5 font-medium text-white hover:bg-blue-700 disabled:opacity-50"
      >
        {connect.isPending ? "Opening Base Account..." : "Connect Base Account"}
      </button>
      {devConnector && (
        <button type="button" className="ml-4 text-xs text-zinc-400 underline" onClick={() => connect.mutate({ connector: devConnector })}>
          Dev: read-only test wallet
        </button>
      )}
      {connect.error && <p className="mt-2 text-sm text-red-700">{walletMessage(connect.error)}</p>}
    </div>
  );
}

function BuyForm(p: {
  owner: Hex;
  buyer: Hex;
  buyable: number;
  minUsd: number;
  slippageBps: number;
  setSlippageBps: (v: number) => void;
}) {
  const [amount, setAmount] = useState("10");
  const [agreed, setAgreed] = useState(false);
  const [startedAt, setStartedAt] = useState(0);
  const [preparedAt, setPreparedAt] = useState(0);
  const preview = useMutation({
    mutationFn: (v: { amountUsdc: string; slippageBps: number }) =>
      postJson<BuyResult>("/api/buy", { owner: p.owner, buyer: p.buyer, ...v }),
    onSuccess: () => setPreparedAt(Date.now()),
  });
  const send = useSendCalls();
  const done = useWaitForCallsStatus({ id: send.data?.id ?? "", query: { enabled: Boolean(send.data?.id) } });
  const now = useNow(preview.isPending || Boolean(preview.data));

  const units = toUsdcUnits(amount);
  const tooSmall = units !== null && units < BigInt(p.minUsd) * 1_000_000n;
  const canPreview = units !== null && !tooSmall && agreed && !preview.isPending && !send.isPending;
  const stale = preview.data && preparedAt > 0 && now - preparedAt > QUOTE_TTL_MS;

  function runPreview() {
    if (units === null) return;
    send.reset();
    setStartedAt(Date.now());
    preview.mutate({ amountUsdc: units.toString(), slippageBps: p.slippageBps });
  }

  function buy(r: BuyResult) {
    send.mutate({
      calls: r.calls.map((c) => ({ to: c.to, data: c.data, value: BigInt(c.value) })),
      chainId: base.id,
      forceAtomic: true,
      capabilities: DATA_SUFFIX ? { dataSuffix: { value: DATA_SUFFIX, optional: true } } : undefined,
    });
  }

  const r = preview.data;
  const txHash = done.data?.receipts?.[0]?.transactionHash;

  if (done.data?.status === "success") {
    return (
      <div className="mt-4 rounded-lg bg-green-50 p-4 text-sm text-green-900">
        <p className="font-medium">Done. The stocks are in your wallet.</p>
        <p className="mt-1">
          {txHash && (
            <a className="underline" href={`https://basescan.org/tx/${txHash}`} target="_blank" rel="noreferrer">
              See the transaction on Basescan
            </a>
          )}
          {txHash && " · "}
          <Link className="underline" href={`/s/${p.buyer.toLowerCase()}`}>
            Open your own shelf
          </Link>
        </p>
        <button type="button" className="mt-3 underline" onClick={() => (send.reset(), preview.reset())}>
          Buy more
        </button>
      </div>
    );
  }

  return (
    <div className="mt-4">
      <div className="flex flex-wrap items-end gap-4">
        <label className="text-sm">
          <span className="block text-zinc-600">Amount, USDC</span>
          <span className="mt-1 flex items-center rounded-lg border border-zinc-300 px-3 py-2">
            <span className="text-zinc-500">$</span>
            <input
              inputMode="decimal"
              value={amount}
              onChange={(e) => (setAmount(e.target.value.trim()), preview.reset())}
              className="ml-1 w-24 outline-none"
              aria-label="Amount in US dollars"
            />
          </span>
        </label>
        <label className="text-sm">
          <span className="block text-zinc-600">Max price slip</span>
          <select
            value={p.slippageBps}
            onChange={(e) => (p.setSlippageBps(Number(e.target.value)), preview.reset())}
            className="mt-1 rounded-lg border border-zinc-300 px-3 py-2"
          >
            {SLIPPAGES.map((s) => (
              <option key={s} value={s}>
                {s / 100}%
              </option>
            ))}
          </select>
        </label>
      </div>
      {tooSmall && <p className="mt-2 text-sm text-red-700">The minimum is ${p.minUsd}.</p>}
      {units === null && amount !== "" && <p className="mt-2 text-sm text-red-700">Type an amount like 10 or 25.50.</p>}

      <label className="mt-4 flex items-start gap-2 text-sm text-zinc-700">
        <input type="checkbox" checked={agreed} onChange={(e) => setAgreed(e.target.checked)} className="mt-1" />
        <span>
          I am not a US person, I am not in a sanctioned country, and I understand these are tokens that track stocks,
          not the stocks themselves. <TermsLink />
        </span>
      </label>

      {!r && (
        <button
          type="button"
          disabled={!canPreview}
          onClick={runPreview}
          className="mt-4 rounded-lg bg-zinc-900 px-4 py-2.5 font-medium text-white disabled:opacity-40"
        >
          Show what I would get
        </button>
      )}
      {preview.isPending && (
        <p className="mt-3 text-sm text-zinc-600">
          Finding a price for each of {p.buyable} stocks and test-running the purchase on Base. Big shelves take up to a
          minute. {Math.max(0, Math.round((now - startedAt) / 1000))}s
        </p>
      )}
      {preview.error && <p className="mt-3 text-sm text-red-700">{preview.error.message}</p>}

      {r && (
        <div className="mt-5">
          <BuyPreview r={r} />
          <p className="mt-4 text-xs leading-relaxed text-zinc-600">
            Bought on Base, these tokens give you the stock&apos;s price and you can sell them any time. To swap them
            for real shares or to vote you would first have to pass Coinbase&apos;s own checks. <TermsLink />
          </p>
          {stale ? (
            <button
              type="button"
              onClick={runPreview}
              className="mt-4 rounded-lg bg-zinc-900 px-4 py-2.5 font-medium text-white"
            >
              Prices are over a minute old: check again
            </button>
          ) : (
            <button
              type="button"
              disabled={send.isPending || Boolean(send.data)}
              onClick={() => buy(r)}
              className="mt-4 w-full rounded-lg bg-blue-600 px-4 py-3 font-medium text-white hover:bg-blue-700 disabled:opacity-50 sm:w-auto"
            >
              {send.isPending
                ? "Confirm in your wallet..."
                : `Buy for ${usd6(totalPaid(r))} · fee 0.5%, half goes to the creator`}
            </button>
          )}
          {send.data && !done.data && <p className="mt-3 text-sm text-zinc-600">Waiting for Base to confirm...</p>}
          {done.data?.status === "failure" && (
            <p className="mt-3 text-sm text-red-700">
              The purchase did not go through and nothing was bought: it is all or nothing. Only a small network fee may
              have been spent. Check again and retry.
            </p>
          )}
          {send.error && <p className="mt-3 text-sm text-red-700">{walletMessage(send.error)}</p>}
        </div>
      )}
    </div>
  );
}

function BuyPreview({ r }: { r: BuyResult }) {
  const spent = r.lines.reduce((s, l) => s + BigInt(l.usdc), 0n);
  return (
    <div className="text-sm">
      <div className="max-h-64 overflow-y-auto rounded-lg border border-zinc-200 px-3">
        <table className="w-full border-collapse">
          <thead className="sticky top-0 bg-white">
            <tr className="border-b border-zinc-200 text-left text-zinc-500">
              <th className="py-1.5 font-normal">Stock</th>
              <th className="py-1.5 text-right font-normal">You pay</th>
              <th className="py-1.5 text-right font-normal">You get, shares</th>
            </tr>
          </thead>
          <tbody>
            {r.lines.map((l) => (
              <tr key={l.token} className="border-b border-zinc-100">
                <td className="py-1.5">{l.symbol}</td>
                <td className="py-1.5 text-right tabular-nums">{usd6(l.usdc)}</td>
                <td className="py-1.5 text-right tabular-nums">{shares(l.shares)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <dl className="mt-3 grid grid-cols-[1fr_auto] gap-x-6 gap-y-1 text-zinc-700">
        <dt>Into {r.lines.length} stocks</dt>
        <dd className="text-right tabular-nums">{usd6(spent.toString())}</dd>
        <dt>Creator&apos;s share of the fee, 0.25%</dt>
        <dd className="text-right tabular-nums">{usd6(r.authorFee)}</dd>
        <dt>Shelf&apos;s share of the fee, 0.25%</dt>
        <dd className="text-right tabular-nums">{usd6(r.appFee)}</dd>
        <dt className="font-medium">Total from your wallet</dt>
        <dd className="text-right font-medium tabular-nums">{usd6(totalPaid(r))}</dd>
        <dt className="text-zinc-500">Network fee, paid in ETH</dt>
        <dd className="text-right text-zinc-500 tabular-nums">
          {r.networkFeeUsd === null ? "shown in your wallet" : `about $${r.networkFeeUsd.toFixed(2)}`}
        </dd>
      </dl>
      {BigInt(r.notSpent) > 0n && (
        <p className="mt-3 text-zinc-700">
          {usd6(r.notSpent)} stays in your wallet: {r.skipped.join(", ")} cannot be bought right now, and the rest is
          not spread over the other stocks.
        </p>
      )}
      {!r.marketOpen && (
        <p className="mt-3 rounded-lg bg-amber-50 p-3 text-amber-900">
          The US stock market is closed right now. These tokens still trade on Base, but until it opens their price can
          drift further from the last close than usual.
        </p>
      )}
      {r.thin.length > 0 && (
        <p className="mt-3 rounded-lg bg-amber-50 p-3 text-amber-900">
          Few buyers and sellers for {r.thin.join(", ")}: the price there may be a little worse.
        </p>
      )}
      <p className="mt-3 text-xs text-zinc-500">
        Every swap was test-run on Base just now. If any price moves more than your limit, the whole purchase is
        cancelled and nothing is bought.
      </p>
    </div>
  );
}

function SellBox({ owner, seller, slippageBps }: { owner: Hex; seller: Hex; slippageBps: number }) {
  const [open, setOpen] = useState(false);
  const preview = useMutation({
    mutationFn: () => postJson<SellResult>("/api/sell", { owner, seller, slippageBps }),
  });
  const send = useSendCalls();
  const done = useWaitForCallsStatus({ id: send.data?.id ?? "", query: { enabled: Boolean(send.data?.id) } });
  const r = preview.data;
  const txHash = done.data?.receipts?.[0]?.transactionHash;

  if (!open) {
    return (
      <button
        type="button"
        className="mt-6 text-sm text-zinc-600 underline"
        onClick={() => (setOpen(true), preview.mutate())}
      >
        Sell my stocks from this shelf
      </button>
    );
  }

  return (
    <div className="mt-6 border-t border-zinc-200 pt-4 text-sm">
      <h3 className="font-medium">Sell back to USDC</h3>
      {preview.isPending && <p className="mt-2 text-zinc-600">Checking what you hold and test-running the sale...</p>}
      {preview.error && <p className="mt-2 text-zinc-700">{preview.error.message}</p>}
      {r && done.data?.status !== "success" && (
        <>
          <ul className="mt-2 space-y-1 text-zinc-700">
            {r.lines.map((l) => (
              <li key={l.symbol}>
                {shares(l.shares)} {l.symbol} for about ${Number(l.expectedUsdc).toFixed(2)}
              </li>
            ))}
          </ul>
          {r.skipped.length > 0 && (
            <p className="mt-2 text-zinc-600">Cannot be sold right now, stays in your wallet: {r.skipped.join(", ")}</p>
          )}
          <p className="mt-2 text-zinc-600">
            No Shelf fee on selling. Network fee{" "}
            {r.networkFeeUsd === null ? "shown in your wallet" : `about $${r.networkFeeUsd.toFixed(2)}`}, paid in ETH.
          </p>
          <button
            type="button"
            disabled={send.isPending || Boolean(send.data)}
            onClick={() =>
              send.mutate({
                calls: r.calls.map((c) => ({ to: c.to, data: c.data, value: BigInt(c.value) })),
                chainId: base.id,
                forceAtomic: true,
                capabilities: DATA_SUFFIX ? { dataSuffix: { value: DATA_SUFFIX, optional: true } } : undefined,
              })
            }
            className="mt-3 rounded-lg border border-zinc-900 px-4 py-2 font-medium disabled:opacity-50"
          >
            {send.isPending ? "Confirm in your wallet..." : `Sell for about $${Number(r.simulatedUsdc).toFixed(2)}`}
          </button>
          {send.error && <p className="mt-2 text-red-700">{walletMessage(send.error)}</p>}
          {send.data && !done.data && <p className="mt-2 text-zinc-600">Waiting for Base to confirm...</p>}
          {done.data?.status === "failure" && (
            <p className="mt-2 text-red-700">The sale did not go through; your stocks are still in your wallet.</p>
          )}
        </>
      )}
      {done.data?.status === "success" && (
        <p className="mt-2 text-green-800">
          Sold. The USDC is in your wallet.{" "}
          {txHash && (
            <a className="underline" href={`https://basescan.org/tx/${txHash}`} target="_blank" rel="noreferrer">
              See it on Basescan
            </a>
          )}
        </p>
      )}
    </div>
  );
}

function CopyButton({ text }: { text: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <button
      type="button"
      className="underline"
      onClick={() => navigator.clipboard.writeText(text).then(() => setCopied(true), () => setCopied(false))}
    >
      {copied ? "Copied" : "Copy address"}
    </button>
  );
}

function TermsLink() {
  return (
    <Link href="/terms" className="underline" target="_blank">
      Terms & Risks
    </Link>
  );
}

/** Ticks once a second while active, so the page can show elapsed time and quote age. */
function useNow(active: boolean) {
  const [now, setNow] = useState(0);
  useEffect(() => {
    if (!active) return;
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, [active]);
  return now;
}

async function postJson<T>(url: string, body: unknown): Promise<T> {
  const res = await fetch(url, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(json.error ?? `Something went wrong (${res.status}). Try again.`);
  return json as T;
}

function walletMessage(e: Error) {
  const m = (e as { shortMessage?: string }).shortMessage ?? e.message;
  if (/reject|denied|cancel/i.test(m)) return "You cancelled in the wallet. Nothing was sent.";
  return `The wallet did not send it (${m.split("\n")[0]}). Nothing was bought or sold.`;
}

/** Dollars typed by the user to USDC units (6 decimals); null when it is not a plain amount. */
function toUsdcUnits(v: string): bigint | null {
  if (!/^\d{1,9}(\.\d{0,2})?$/.test(v)) return null;
  return parseUnits(v, 6);
}

function totalPaid(r: BuyResult): string {
  const spent = r.lines.reduce((s, l) => s + BigInt(l.usdc), 0n);
  return (spent + BigInt(r.authorFee) + BigInt(r.appFee)).toString();
}

function usd6(units: string) {
  const v = Number(formatUnits(BigInt(units), 6));
  return `$${v.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 4 })}`;
}

/** Plain decimals even for tiny amounts (0.0000952), never exponent notation. */
function shares(v: number) {
  return v.toLocaleString("en-US", { maximumSignificantDigits: 4 });
}

function short(a: string) {
  return `${a.slice(0, 6)}...${a.slice(-4)}`;
}
