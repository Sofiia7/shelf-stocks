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
const BLUE = "bg-[#0052ff] hover:bg-[#0045d8]";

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
  const [slippageBps, setSlippageBps] = useState(100);
  const minUsd = status.data?.minUsd ?? 10;

  let body: ReactNode;
  if (status.data?.blocked) {
    body = <Callout tone="info">Tokenized stocks are not available in your country, so buying is switched off here.</Callout>;
  } else if (status.data?.paused) {
    body = <Callout tone="info">Buying and selling are paused for maintenance. Your stocks stay in your wallet.</Callout>;
  } else if (status.data && !status.data.ready) {
    body = <Callout tone="info">Buying opens soon.</Callout>;
  } else if (buyable === 0) {
    body = <Callout tone="info">Nothing on this shelf can be bought right now.</Callout>;
  } else if (!isConnected || !address) {
    body = (
      <>
        <Step n={1} title="Connect your wallet" />
        <ConnectButton />
        <Step n={2} title="Choose an amount" muted />
        <Step n={3} title="Check and confirm" muted />
      </>
    );
  } else {
    body = (
      <>
        <WalletChip address={address} />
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
    <section className="rounded-2xl border border-zinc-200 bg-white p-6 shadow-sm">
      <h2 className="text-xl font-semibold tracking-tight">Copy this shelf</h2>
      <p className="mt-1 text-sm leading-relaxed text-zinc-600">
        Buy the same stocks in the same proportions, from ${minUsd}. They land in your own wallet: Shelf never holds your
        money.
      </p>
      <div className="mt-5">{body}</div>
    </section>
  );
}

function Step({ n, title, muted }: { n: number; title: string; muted?: boolean }) {
  return (
    <p className={`mb-2 mt-4 flex items-center gap-2 text-sm font-medium first:mt-0 ${muted ? "text-zinc-400" : "text-zinc-900"}`}>
      <span
        className={`flex h-5 w-5 items-center justify-center rounded-full text-[11px] ${
          muted ? "bg-zinc-100 text-zinc-400" : "bg-zinc-900 text-white"
        }`}
      >
        {n}
      </span>
      {title}
    </p>
  );
}

function ConnectButton() {
  const connectors = useConnectors();
  const connect = useConnect();
  const connector = connectors.find((c) => c.type === "baseAccount");
  // The read-only test wallet exists only in development, and only shows with ?dev in the address bar.
  const [showDev] = useState(() => new URLSearchParams(window.location.search).has("dev"));
  const devConnector = showDev ? connectors.find((c) => c.type === "mock") : undefined;
  return (
    <div>
      <button
        type="button"
        disabled={!connector || connect.isPending}
        onClick={() => connector && connect.mutate({ connector })}
        className={`flex w-full items-center justify-center gap-2 rounded-xl px-4 py-3 font-semibold text-white disabled:opacity-50 ${BLUE}`}
      >
        <span className="h-4 w-4 rounded-[4px] bg-white" aria-hidden="true" />
        {connect.isPending ? "Waiting for Base Account..." : "Connect Base Account"}
      </button>
      <p className="mt-2 text-xs text-zinc-500">No Base Account yet? You can create one in the same window. It is free.</p>
      {devConnector && (
        <button
          type="button"
          className="mt-2 text-xs text-zinc-400 underline"
          onClick={() => connect.mutate({ connector: devConnector })}
        >
          Dev: read-only test wallet
        </button>
      )}
      {connect.error && (
        <div className="mt-3">
          <Callout tone="error">{walletMessage(connect.error)}</Callout>
        </div>
      )}
    </div>
  );
}

function WalletChip({ address }: { address: Hex }) {
  const disconnect = useDisconnect();
  const [copied, setCopied] = useState(false);
  return (
    <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-zinc-50 px-3 py-2.5 text-sm">
      <span className="flex items-center gap-2">
        <span className="h-2 w-2 rounded-full bg-emerald-500" aria-hidden="true" />
        <span className="font-mono">{short(address)}</span>
      </span>
      <span className="flex gap-3 text-xs text-zinc-500">
        <button
          type="button"
          className="hover:text-zinc-900"
          onClick={() => navigator.clipboard.writeText(address).then(() => setCopied(true), () => setCopied(false))}
        >
          {copied ? "Copied" : "Copy"}
        </button>
        <Link className="hover:text-zinc-900" href={`/s/${address.toLowerCase()}`}>
          My shelf
        </Link>
        <button type="button" className="hover:text-zinc-900" onClick={() => disconnect.mutate({})}>
          Disconnect
        </button>
      </span>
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
  const age = preparedAt > 0 && now > 0 ? now - preparedAt : 0;
  const stale = Boolean(preview.data) && age > QUOTE_TTL_MS;
  const quick = [...new Set([p.minUsd, 25, 50, 100])].filter((v) => v >= p.minUsd).slice(0, 4);

  let hint = "";
  if (units === null) hint = amount === "" ? "Type an amount." : "Type an amount like 10 or 25.50.";
  else if (tooSmall) hint = `The minimum is $${p.minUsd}.`;
  else if (!agreed) hint = "Tick the box above to continue.";

  function setValue(v: string) {
    setAmount(v);
    preview.reset();
    send.reset();
  }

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
      <div className="mt-5 rounded-xl bg-emerald-50 p-5 text-emerald-900">
        <p className="flex items-center gap-2 text-lg font-semibold">
          <span className="flex h-7 w-7 items-center justify-center rounded-full bg-emerald-600 text-white">✓</span>
          Done. The stocks are in your wallet.
        </p>
        <div className="mt-3 flex flex-col gap-1.5 text-sm">
          {txHash && (
            <a className="underline" href={`https://basescan.org/tx/${txHash}`} target="_blank" rel="noreferrer">
              See the purchase on Basescan ↗
            </a>
          )}
          <Link className="underline" href={`/s/${p.buyer.toLowerCase()}`}>
            Open your own shelf
          </Link>
          <button type="button" className="text-left underline" onClick={() => (send.reset(), preview.reset())}>
            Buy more
          </button>
        </div>
      </div>
    );
  }

  return (
    <div>
      <Step n={2} title="Choose an amount" />
      <div className="flex items-center rounded-xl border border-zinc-300 bg-white px-4 py-3 focus-within:border-[#0052ff] focus-within:ring-2 focus-within:ring-blue-100">
        <span className="text-2xl text-zinc-400">$</span>
        <input
          inputMode="decimal"
          value={amount}
          onChange={(e) => setValue(e.target.value.trim())}
          className="ml-1 w-full min-w-0 text-2xl font-semibold tabular-nums outline-none"
          aria-label="Amount in US dollars"
        />
        <span className="text-sm text-zinc-500">USDC</span>
      </div>
      <div className="mt-2 flex gap-2">
        {quick.map((v) => (
          <button
            key={v}
            type="button"
            onClick={() => setValue(String(v))}
            className={`flex-1 rounded-lg border px-2 py-1.5 text-sm tabular-nums ${
              amount === String(v) ? "border-zinc-900 bg-zinc-900 text-white" : "border-zinc-200 hover:border-zinc-400"
            }`}
          >
            ${v}
          </button>
        ))}
      </div>

      <details className="mt-3 text-sm">
        <summary className="cursor-pointer text-zinc-600">
          Price protection: <span className="font-medium text-zinc-900">{p.slippageBps / 100}%</span>{" "}
          <span className="text-zinc-400">change</span>
        </summary>
        <div className="mt-2 flex gap-2">
          {SLIPPAGES.map((s) => (
            <button
              key={s}
              type="button"
              onClick={() => (p.setSlippageBps(s), preview.reset())}
              className={`flex-1 rounded-lg border px-2 py-1.5 ${
                p.slippageBps === s ? "border-zinc-900 bg-zinc-900 text-white" : "border-zinc-200 hover:border-zinc-400"
              }`}
            >
              {s / 100}%
            </button>
          ))}
        </div>
        <p className="mt-2 text-xs text-zinc-500">
          If any price gets worse than this before your purchase goes through, nothing is bought and your money stays
          put.
        </p>
      </details>

      <Step n={3} title="Check and confirm" />
      <label className="flex cursor-pointer items-start gap-3 rounded-xl border border-zinc-200 p-3 text-sm text-zinc-700 hover:border-zinc-300">
        <input
          type="checkbox"
          checked={agreed}
          onChange={(e) => setAgreed(e.target.checked)}
          className="mt-0.5 h-4 w-4 accent-[#0052ff]"
        />
        <span>
          I am not a US person and not in a sanctioned country. I understand these tokens track stocks but are not the
          stocks themselves. <TermsLink />
        </span>
      </label>

      {!r && (
        <>
          <button
            type="button"
            disabled={!canPreview}
            onClick={runPreview}
            className="mt-3 w-full rounded-xl bg-zinc-900 px-4 py-3 font-semibold text-white hover:bg-zinc-800 disabled:bg-zinc-200 disabled:text-zinc-500"
          >
            {preview.isPending ? "Working it out..." : "See what I get"}
          </button>
          {hint && !preview.isPending && <p className="mt-2 text-center text-xs text-zinc-500">{hint}</p>}
        </>
      )}

      {preview.isPending && <Progress seconds={Math.max(0, Math.round((now - startedAt) / 1000))} stocks={p.buyable} />}
      {preview.error && (
        <div className="mt-3">
          <Callout tone="error">{preview.error.message}</Callout>
        </div>
      )}

      {r && (
        <div className="mt-4">
          <BuyPreview r={r} />
          {stale ? (
            <button
              type="button"
              onClick={runPreview}
              className="mt-4 w-full rounded-xl bg-zinc-900 px-4 py-3 font-semibold text-white hover:bg-zinc-800"
            >
              Prices are over a minute old: refresh them
            </button>
          ) : (
            <>
              <button
                type="button"
                disabled={send.isPending || Boolean(send.data)}
                onClick={() => buy(r)}
                className={`mt-4 w-full rounded-xl px-4 py-3 text-white disabled:opacity-60 ${BLUE}`}
              >
                <span className="block text-base font-semibold">
                  {send.isPending ? "Confirm in your Base Account window..." : `Buy for ${usd6(totalPaid(r))}`}
                </span>
                {!send.isPending && (
                  <span className="block text-xs text-blue-100">0.5% fee included · half of it goes to the creator</span>
                )}
              </button>
              {!send.data && !send.isPending && (
                <p className="mt-2 text-center text-xs text-zinc-500">
                  Prices held for {Math.max(0, Math.round((QUOTE_TTL_MS - age) / 1000))} s
                </p>
              )}
            </>
          )}
          {send.data && !done.data && (
            <p className="mt-3 flex items-center justify-center gap-2 text-sm text-zinc-600">
              <span className="h-3 w-3 animate-spin rounded-full border-2 border-zinc-300 border-t-zinc-700" />
              Waiting for Base to confirm...
            </p>
          )}
          {done.data?.status === "failure" && (
            <div className="mt-3">
              <Callout tone="error">
                The purchase did not go through and nothing was bought: it is all or nothing. Only a small network fee
                may have been spent. Refresh the prices and try again.
              </Callout>
            </div>
          )}
          {send.error && (
            <div className="mt-3">
              <Callout tone="error">{walletMessage(send.error)}</Callout>
            </div>
          )}
          <p className="mt-4 text-xs leading-relaxed text-zinc-500">
            Bought on Base, these tokens give you the stock&apos;s price and you can sell them any time. To turn them into
            real shares or to vote you would first have to pass Coinbase&apos;s own checks. <TermsLink />
          </p>
        </div>
      )}
    </div>
  );
}

function Progress({ seconds, stocks }: { seconds: number; stocks: number }) {
  const expected = Math.max(4, stocks * 1.3 + 3);
  const width = Math.min(95, (seconds / expected) * 100);
  return (
    <div className="mt-3 rounded-xl bg-blue-50 p-4 text-sm text-blue-950">
      <div className="flex justify-between gap-2">
        <span>
          Finding the best price for {stocks} {stocks === 1 ? "stock" : "stocks"}...
        </span>
        <span className="tabular-nums text-blue-700">{seconds} s</span>
      </div>
      <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-blue-100">
        <div className="h-full rounded-full bg-[#0052ff] transition-all duration-1000" style={{ width: `${width}%` }} />
      </div>
      <p className="mt-2 text-xs text-blue-900/80">
        Then the whole purchase is test-run on Base, so you only sign something that works. Big shelves take up to a
        minute.
      </p>
    </div>
  );
}

function BuyPreview({ r }: { r: BuyResult }) {
  const spent = r.lines.reduce((s, l) => s + BigInt(l.usdc), 0n);
  return (
    <div className="space-y-3 text-sm">
      <div className="rounded-xl border border-zinc-200">
        <div className="p-4">
          <div className="flex items-baseline justify-between">
            <span className="text-zinc-600">You pay</span>
            <span className="text-2xl font-semibold tabular-nums">{usd6(totalPaid(r))}</span>
          </div>
          <dl className="mt-3 space-y-1.5 text-zinc-700">
            <Line label={`Goes into ${r.lines.length} ${r.lines.length === 1 ? "stock" : "stocks"}`} value={usd6(spent.toString())} />
            <Line label="Creator's cut, 0.25%" value={usd6(r.authorFee)} />
            <Line label="Shelf fee, 0.25%" value={usd6(r.appFee)} />
            <Line
              label="Network fee, paid in ETH"
              value={r.networkFeeUsd === null ? "in your wallet" : `about $${r.networkFeeUsd.toFixed(2)}`}
              muted
            />
          </dl>
        </div>
        <details className="border-t border-zinc-200" open={r.lines.length <= 5}>
          <summary className="cursor-pointer px-4 py-3 font-medium">
            What you get: {r.lines.length} {r.lines.length === 1 ? "stock" : "stocks"}
          </summary>
          <ul className="max-h-60 space-y-1.5 overflow-y-auto px-4 pb-3">
            {r.lines.map((l) => (
              <li key={l.token} className="flex justify-between gap-3 tabular-nums">
                <span className="font-medium">{l.symbol}</span>
                <span className="text-zinc-600">
                  {shares(l.shares)} sh. for {usd6(l.usdc)}
                </span>
              </li>
            ))}
          </ul>
        </details>
      </div>
      {BigInt(r.notSpent) > 0n && (
        <Callout tone="info">
          {usd6(r.notSpent)} stays in your wallet: {r.skipped.join(", ")} cannot be bought right now, and that part is not
          spread over the other stocks.
        </Callout>
      )}
      {!r.marketOpen && (
        <Callout tone="warn">
          The US stock market is closed now. These tokens still trade on Base, but until it opens their price can drift
          further from the last close than usual.
        </Callout>
      )}
      {r.thin.length > 0 && (
        <Callout tone="warn">Few buyers and sellers for {r.thin.join(", ")}: the price there may be a little worse.</Callout>
      )}
    </div>
  );
}

function Line({ label, value, muted }: { label: string; value: string; muted?: boolean }) {
  return (
    <div className={`flex justify-between gap-3 ${muted ? "text-zinc-500" : ""}`}>
      <dt>{label}</dt>
      <dd className="tabular-nums">{value}</dd>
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

  return (
    <div className="mt-6 border-t border-zinc-100 pt-4 text-sm">
      {!open ? (
        <button
          type="button"
          className="w-full rounded-xl border border-zinc-200 px-4 py-2.5 text-zinc-700 hover:border-zinc-400"
          onClick={() => (setOpen(true), preview.mutate())}
        >
          Already bought? Sell back to USDC
        </button>
      ) : (
        <>
          <p className="font-medium">Sell back to USDC</p>
          {preview.isPending && <p className="mt-2 text-zinc-600">Checking what you hold and test-running the sale...</p>}
          {preview.error && (
            <div className="mt-2">
              <Callout tone="info">{preview.error.message}</Callout>
            </div>
          )}
          {r && done.data?.status !== "success" && (
            <>
              <ul className="mt-2 space-y-1 text-zinc-700">
                {r.lines.map((l) => (
                  <li key={l.symbol} className="flex justify-between tabular-nums">
                    <span>
                      {shares(l.shares)} sh. {l.symbol}
                    </span>
                    <span>about ${Number(l.expectedUsdc).toFixed(2)}</span>
                  </li>
                ))}
              </ul>
              {r.skipped.length > 0 && (
                <p className="mt-2 text-zinc-600">Cannot be sold right now, stays in your wallet: {r.skipped.join(", ")}</p>
              )}
              <p className="mt-2 text-xs text-zinc-500">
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
                className="mt-3 w-full rounded-xl border border-zinc-900 px-4 py-2.5 font-semibold hover:bg-zinc-50 disabled:opacity-50"
              >
                {send.isPending ? "Confirm in your Base Account window..." : `Sell for about $${Number(r.simulatedUsdc).toFixed(2)}`}
              </button>
              {send.error && (
                <div className="mt-2">
                  <Callout tone="error">{walletMessage(send.error)}</Callout>
                </div>
              )}
              {send.data && !done.data && <p className="mt-2 text-zinc-600">Waiting for Base to confirm...</p>}
              {done.data?.status === "failure" && (
                <div className="mt-2">
                  <Callout tone="error">The sale did not go through; your stocks are still in your wallet.</Callout>
                </div>
              )}
            </>
          )}
          {done.data?.status === "success" && (
            <p className="mt-2 rounded-xl bg-emerald-50 p-3 text-emerald-900">
              Sold. The USDC is in your wallet.{" "}
              {txHash && (
                <a className="underline" href={`https://basescan.org/tx/${txHash}`} target="_blank" rel="noreferrer">
                  See it on Basescan ↗
                </a>
              )}
            </p>
          )}
        </>
      )}
    </div>
  );
}

function Callout({ tone, children }: { tone: "error" | "warn" | "info"; children: ReactNode }) {
  const styles = {
    error: "bg-red-50 text-red-900 border-red-200",
    warn: "bg-amber-50 text-amber-900 border-amber-200",
    info: "bg-zinc-50 text-zinc-700 border-zinc-200",
  }[tone];
  const icon = { error: "!", warn: "!", info: "i" }[tone];
  return (
    <div className={`flex gap-2.5 rounded-xl border p-3 text-sm leading-relaxed ${styles}`} role={tone === "error" ? "alert" : undefined}>
      <span className="mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-full border border-current text-[10px] font-bold">
        {icon}
      </span>
      <div>{children}</div>
    </div>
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
  return `$${v.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: v < 1 ? 4 : 2 })}`;
}

/** Plain decimals even for tiny amounts (0.0000952), never exponent notation. */
function shares(v: number) {
  return v.toLocaleString("en-US", { maximumSignificantDigits: 4 });
}

function short(a: string) {
  return `${a.slice(0, 6)}...${a.slice(-4)}`;
}
