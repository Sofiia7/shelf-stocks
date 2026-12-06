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
/** In-app browsers of X, Instagram, Facebook, TikTok, LINE and Android web views. */
const IN_APP_BROWSER = /Twitter|TwitterAndroid|Instagram|FBAN|FBAV|FB_IAB|TikTok|musical_ly|Line\/|; wv\)/i;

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
      </>
    );
  }

  return (
    <section className="rounded-2xl border border-zinc-800 bg-zinc-900 p-6 shadow-none">
      <h2 className="text-xl font-semibold tracking-tight">Buy the same stocks</h2>
      <p className="mt-1 text-sm leading-relaxed text-zinc-300">
        Any amount from ${minUsd}. It is split across the same stocks in the same proportions and lands in your own
        wallet.
      </p>
      <div className="mt-5">{body}</div>
    </section>
  );
}

function Step({
  n,
  title,
  muted,
  className = "mb-2 mt-4 first:mt-0",
}: {
  n: number;
  title: string;
  muted?: boolean;
  className?: string;
}) {
  return (
    <p className={`flex items-center gap-2 text-sm font-medium ${className} ${muted ? "text-zinc-500" : "text-zinc-50"}`}>
      <span
        className={`flex h-5 w-5 items-center justify-center rounded-full text-[11px] ${
          muted ? "bg-zinc-800 text-zinc-400" : "bg-white text-zinc-950"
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
  // Links from X, Instagram and the like open in the app's own browser, where passkeys and wallet popups often fail.
  // Wallet apps' own browsers inject a provider and sign fine, so they get no warning.
  const [inApp] = useState(
    () => IN_APP_BROWSER.test(navigator.userAgent) && !(window as { ethereum?: unknown }).ethereum,
  );
  return (
    <div>
      {inApp && (
        <div className="mb-3">
          <Callout tone="warn">
            You opened this inside an app. Base Account sign-in often fails here: open the page in Safari or Chrome
            (the ⋯ menu, then &quot;Open in browser&quot;).
          </Callout>
        </div>
      )}
      <button
        type="button"
        disabled={!connector || connect.isPending}
        onClick={() => connector && connect.mutate({ connector })}
        className={`flex w-full items-center justify-center gap-2 rounded-xl px-4 py-3 font-semibold text-white disabled:opacity-50 ${BLUE}`}
      >
        <span className="h-4 w-4 rounded-[4px] bg-white" aria-hidden="true" />
        {connect.isPending ? "Waiting for Base Account..." : "Connect Base Account"}
      </button>
      <p className="mt-2 text-xs text-zinc-400">No Base Account yet? You can create one in the same window. It is free.</p>
      {devConnector && (
        <button
          type="button"
          className="mt-2 text-xs text-zinc-500 underline"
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
    <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-zinc-800/60 px-3 py-2.5 text-sm">
      <span className="flex items-center gap-2">
        <span className="h-2 w-2 rounded-full bg-emerald-500" aria-hidden="true" />
        <span className="font-mono">{short(address)}</span>
      </span>
      <span className="flex gap-3 text-xs text-zinc-400">
        <button
          type="button"
          className="hover:text-white"
          onClick={() => navigator.clipboard.writeText(address).then(() => setCopied(true), () => setCopied(false))}
        >
          {copied ? "Copied" : "Copy"}
        </button>
        <Link className="hover:text-white" href={`/s/${address.toLowerCase()}`}>
          My shelf
        </Link>
        <button type="button" className="hover:text-white" onClick={() => disconnect.mutate({})}>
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

  if (done.data?.status === "success" && r) {
    const got = received(r, p.buyer, done.data.receipts ?? []);
    return (
      <div className="mt-4 rounded-xl bg-emerald-500/10 p-5 text-emerald-100">
        <p className="flex items-center gap-2 text-lg font-semibold">
          <span className="flex h-7 w-7 items-center justify-center rounded-full bg-emerald-600 text-white">✓</span>
          Done. You bought:
        </p>
        <ul className="mt-4 space-y-3">
          {got.map((l) => (
            <StockLine
              key={l.token}
              name={l.name}
              iconUrl={l.iconUrl}
              detail={`${shares(l.shares)} of a share · ${l.symbol}`}
              value={usdLine(l.usdc)}
            />
          ))}
        </ul>
        <p className="mt-4 border-t border-emerald-500/30 pt-3 text-sm">
          You paid {usd6(totalPaid(r))}, fees included. The stock tokens are in your wallet now.
        </p>
        <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1.5 text-sm font-medium">
          {txHash && (
            <a className="underline" href={`https://basescan.org/tx/${txHash}`} target="_blank" rel="noreferrer">
              Receipt on Basescan ↗
            </a>
          )}
          <Link className="underline" href={`/s/${p.buyer.toLowerCase()}`}>
            Your shelf
          </Link>
          <button type="button" className="underline" onClick={() => (send.reset(), preview.reset())}>
            Buy more
          </button>
        </div>
      </div>
    );
  }

  if (r) {
    const locked = send.isPending || Boolean(send.data);
    return (
      <div className="mt-4">
        <div className="mb-2 flex items-center justify-between">
          <Step n={3} title={`Check: what $${amount} buys`} className="" />
          {!locked && (
            <button type="button" className="text-sm font-medium text-[#6b9bff] hover:underline" onClick={() => setValue(amount)}>
              Change
            </button>
          )}
        </div>
        <BuyPreview r={r} />
        {stale ? (
          <button
            type="button"
            onClick={runPreview}
            className="mt-4 w-full rounded-xl bg-white px-4 py-3 font-semibold text-zinc-950 hover:bg-zinc-200"
          >
            Prices are over a minute old: refresh them
          </button>
        ) : (
          <>
            <button
              type="button"
              disabled={locked}
              onClick={() => buy(r)}
              className={`mt-4 w-full rounded-xl px-4 py-3 text-white disabled:opacity-60 ${BLUE}`}
            >
              <span className="block text-base font-semibold">
                {send.isPending ? "Confirm in your Base Account window..." : `Buy for ${usd6(totalPaid(r))}`}
              </span>
            </button>
            {!locked && (
              <p className="mt-2 text-center text-xs text-zinc-400">
                Prices held for {Math.max(0, Math.round((QUOTE_TTL_MS - age) / 1000))} s
              </p>
            )}
          </>
        )}
        {send.data && !done.data && (
          <p className="mt-3 flex items-center justify-center gap-2 text-sm text-zinc-300">
            <span className="h-3 w-3 animate-spin rounded-full border-2 border-zinc-700 border-t-zinc-700" />
            Waiting for Base to confirm...
          </p>
        )}
        {done.data?.status === "failure" && (
          <div className="mt-3">
            <Callout tone="error">
              The purchase did not go through and nothing was bought: it is all or nothing. Only a small network fee may
              have been spent. Refresh the prices and try again.
            </Callout>
          </div>
        )}
        {send.error && (
          <div className="mt-3">
            <Callout tone="error">{walletMessage(send.error)}</Callout>
          </div>
        )}
        <p className="mt-3 text-xs leading-relaxed text-zinc-400">
          Tokens, not shares: you get the price and can sell any time; redeeming or voting needs Coinbase&apos;s checks.{" "}
          <TermsLink />
        </p>
      </div>
    );
  }

  return (
    <div>
      <Step n={2} title="Choose an amount" />
      <div className="flex items-center rounded-xl border border-zinc-700 bg-zinc-950 px-4 py-3 focus-within:border-[#0052ff] focus-within:ring-2 focus-within:ring-blue-500/30">
        <span className="text-2xl text-zinc-500">$</span>
        <input
          inputMode="decimal"
          value={amount}
          onChange={(e) => setValue(e.target.value.trim())}
          className="ml-1 w-full min-w-0 text-2xl font-semibold tabular-nums outline-none"
          aria-label="Amount in US dollars"
        />
        <span className="text-sm text-zinc-400">USDC</span>
      </div>
      <div className="mt-2 flex gap-2">
        {quick.map((v) => (
          <button
            key={v}
            type="button"
            onClick={() => setValue(String(v))}
            className={`flex-1 rounded-lg border px-2 py-1.5 text-sm tabular-nums ${
              amount === String(v) ? "border-white bg-white text-zinc-950" : "border-zinc-800 hover:border-zinc-500"
            }`}
          >
            ${v}
          </button>
        ))}
      </div>

      <details className="mt-3 text-sm">
        <summary className="cursor-pointer text-zinc-300">
          Price protection: <span className="font-medium text-zinc-50">{p.slippageBps / 100}%</span>
        </summary>
        <div className="mt-2 flex gap-2">
          {SLIPPAGES.map((s) => (
            <button
              key={s}
              type="button"
              onClick={() => (p.setSlippageBps(s), preview.reset())}
              className={`flex-1 rounded-lg border px-2 py-1.5 ${
                p.slippageBps === s ? "border-white bg-white text-zinc-950" : "border-zinc-800 hover:border-zinc-500"
              }`}
            >
              {s / 100}%
            </button>
          ))}
        </div>
        <p className="mt-2 text-xs text-zinc-400">
          If any price gets worse than this before your purchase goes through, nothing is bought and your money stays
          put.
        </p>
      </details>

      <label className="mt-3 flex cursor-pointer items-start gap-3 rounded-xl border border-zinc-800 p-3 text-sm text-zinc-200 hover:border-zinc-600">
        <input
          type="checkbox"
          checked={agreed}
          onChange={(e) => setAgreed(e.target.checked)}
          className="mt-0.5 h-4 w-4 shrink-0 accent-[#0052ff]"
        />
        <span>
          I am not a US person and not in a sanctioned country. I understand these tokens track stocks but are not the
          stocks themselves. <TermsLink />
        </span>
      </label>

      <button
        type="button"
        disabled={!canPreview}
        onClick={runPreview}
        className="mt-3 w-full rounded-xl bg-white px-4 py-3 font-semibold text-zinc-950 hover:bg-zinc-200 disabled:bg-zinc-800 disabled:text-zinc-500"
      >
        {preview.isPending ? "Working it out..." : "See what I get"}
      </button>
      {hint && !preview.isPending && <p className="mt-2 text-center text-xs text-zinc-400">{hint}</p>}

      {preview.isPending && <Progress seconds={Math.max(0, Math.round((now - startedAt) / 1000))} stocks={p.buyable} />}
      {preview.error && (
        <div className="mt-3">
          <Callout tone="error">{preview.error.message}</Callout>
        </div>
      )}
      <SellBox owner={p.owner} seller={p.buyer} slippageBps={p.slippageBps} />
    </div>
  );
}

function Progress({ seconds, stocks }: { seconds: number; stocks: number }) {
  const expected = Math.max(4, stocks * 1.3 + 3);
  const width = Math.min(95, (seconds / expected) * 100);
  return (
    <div className="mt-3 rounded-xl bg-blue-500/10 p-4 text-sm text-blue-100">
      <div className="flex justify-between gap-2">
        <span>
          Finding the best price for {stocks} {stocks === 1 ? "stock" : "stocks"}...
        </span>
        <span className="tabular-nums text-blue-300">{seconds} s</span>
      </div>
      <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-blue-500/20">
        <div className="h-full rounded-full bg-[#0052ff] transition-all duration-1000" style={{ width: `${width}%` }} />
      </div>
      <p className="mt-2 text-xs text-blue-200/80">
        Then the whole purchase is test-run on Base, so you only sign something that works. Big shelves take up to a
        minute.
      </p>
    </div>
  );
}

const SHOW_LINES = 5;

function BuyPreview({ r }: { r: BuyResult }) {
  const [all, setAll] = useState(false);
  const spent = r.lines.reduce((s, l) => s + BigInt(l.usdc), 0n);
  const lines = all ? r.lines : r.lines.slice(0, SHOW_LINES);
  return (
    <div className="space-y-3 text-sm">
      <div className="rounded-xl border border-zinc-800">
        <p className="px-4 pt-3 text-zinc-300">
          {r.lines.length === 1 ? "You get this stock:" : `You get these ${r.lines.length} stocks, in the creator's proportions:`}
        </p>
        <ul className="space-y-3 px-4 py-3">
          {lines.map((l) => (
            <StockLine
              key={l.token}
              name={l.name}
              iconUrl={l.iconUrl}
              detail={`${shares(l.shares)} of a share · ${l.symbol}`}
              value={usdLine(l.usdc)}
            />
          ))}
        </ul>
        {r.lines.length > SHOW_LINES && (
          <button
            type="button"
            onClick={() => setAll(!all)}
            className="w-full border-t border-zinc-800 px-4 py-2 text-left font-medium text-[#6b9bff] hover:bg-zinc-800"
          >
            {all ? "Show fewer" : `Show all ${r.lines.length} stocks`}
          </button>
        )}
        <dl className="space-y-1 border-t border-zinc-800 px-4 py-3 text-zinc-300">
          <Line label="Stocks" value={usd6(spent.toString())} />
          <Line label="Creator's cut, 0.25%" value={usd6(r.authorFee)} />
          <Line label="Shelf fee, 0.25%" value={usd6(r.appFee)} />
        </dl>
        <div className="flex items-baseline justify-between border-t border-zinc-800 px-4 py-3">
          <span className="font-medium">You pay</span>
          <span className="text-xl font-semibold tabular-nums">{usd6(totalPaid(r))}</span>
        </div>
        <p className="-mt-2 px-4 pb-3 text-right text-xs text-zinc-400">plus the network fee, {networkFee(r.networkFeeUsd)}</p>
      </div>
      {BigInt(r.notSpent) > 0n && (
        <Callout tone="info">
          {usd6(r.notSpent)} stays in your wallet: {r.skipped.join(", ")} cannot be bought right now.
        </Callout>
      )}
      {!r.marketOpen && (
        <Callout tone="warn">The US stock market is closed now, so prices can drift more than usual until it opens.</Callout>
      )}
      {r.thin.length > 0 && (
        <Callout tone="warn">Few buyers and sellers for {r.thin.join(", ")}: the price there may be a little worse.</Callout>
      )}
    </div>
  );
}

function StockLine({ name, iconUrl, detail, value }: { name: string; iconUrl?: string; detail: string; value: string }) {
  return (
    <li className="flex items-center gap-3">
      {iconUrl ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={iconUrl} alt="" width={28} height={28} className="h-7 w-7 shrink-0 rounded-full bg-white ring-1 ring-white/10" />
      ) : (
        <span className="h-7 w-7 shrink-0 rounded-full bg-zinc-700" />
      )}
      <span className="min-w-0 flex-1">
        <span className="block truncate font-medium text-zinc-50">{name}</span>
        <span className="block text-xs tabular-nums text-zinc-400">{detail}</span>
      </span>
      <span className="shrink-0 font-medium tabular-nums text-zinc-50">{value}</span>
    </li>
  );
}

function Line({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex justify-between gap-3">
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
    <div className="mt-6 border-t border-zinc-800 pt-4 text-sm">
      {!open ? (
        <button
          type="button"
          className="w-full rounded-xl border border-zinc-800 px-4 py-2.5 text-zinc-200 hover:border-zinc-500"
          onClick={() => (setOpen(true), preview.mutate())}
        >
          Already bought? Sell back to USDC
        </button>
      ) : (
        <>
          <p className="font-medium">Sell back to USDC</p>
          {preview.isPending && <p className="mt-2 text-zinc-300">Checking what you hold and test-running the sale...</p>}
          {preview.error && (
            <div className="mt-2">
              <Callout tone="info">{preview.error.message}</Callout>
            </div>
          )}
          {r && done.data?.status !== "success" && (
            <>
              <ul className="mt-2 space-y-1 text-zinc-200">
                {r.lines.map((l) => (
                  <li key={l.symbol} className="flex justify-between tabular-nums">
                    <span>
                      {l.name}: {shares(l.shares)} {l.shares === 1 ? "share" : "shares"}
                    </span>
                    <span>about ${Number(l.expectedUsdc).toFixed(2)}</span>
                  </li>
                ))}
              </ul>
              {r.skipped.length > 0 && (
                <p className="mt-2 text-zinc-300">Cannot be sold right now, stays in your wallet: {r.skipped.join(", ")}</p>
              )}
              <p className="mt-2 text-xs text-zinc-400">
                No Shelf fee on selling. Network fee{" "}
                {networkFee(r.networkFeeUsd)}.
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
                className="mt-3 w-full rounded-xl border border-zinc-600 px-4 py-2.5 font-semibold hover:bg-zinc-800 disabled:opacity-50"
              >
                {send.isPending ? "Confirm in your Base Account window..." : `Sell for about $${Number(r.simulatedUsdc).toFixed(2)}`}
              </button>
              {send.error && (
                <div className="mt-2">
                  <Callout tone="error">{walletMessage(send.error)}</Callout>
                </div>
              )}
              {send.data && !done.data && <p className="mt-2 text-zinc-300">Waiting for Base to confirm...</p>}
              {done.data?.status === "failure" && (
                <div className="mt-2">
                  <Callout tone="error">The sale did not go through; your stocks are still in your wallet.</Callout>
                </div>
              )}
            </>
          )}
          {done.data?.status === "success" && (
            <p className="mt-2 rounded-xl bg-emerald-500/10 p-3 text-emerald-100">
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
    error: "bg-red-500/10 text-red-200 border-red-500/30",
    warn: "bg-amber-500/10 text-amber-200 border-amber-500/30",
    info: "bg-zinc-800/50 text-zinc-300 border-zinc-700",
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

/** What each stock line really delivered, read from the token transfers to the buyer in the confirmed receipts. */
function received(
  r: BuyResult,
  buyer: Hex,
  receipts: readonly { logs: readonly { address: string; data: string; topics: readonly string[] }[] }[],
) {
  const TRANSFER = "0xddf252ad1be2c89b69c2b068fc378daa952ba7f163c4a11628f55a4df523b3ef";
  const to = buyer.slice(2).toLowerCase();
  return r.lines.map((l) => {
    let got = 0n;
    for (const rc of receipts) {
      for (const log of rc.logs) {
        if (
          log.address.toLowerCase() === l.token.toLowerCase() &&
          log.topics[0] === TRANSFER &&
          log.topics[2]?.toLowerCase().endsWith(to)
        ) {
          got += BigInt(log.data);
        }
      }
    }
    const sim = BigInt(l.simulatedOut);
    return { ...l, shares: got > 0n && sim > 0n ? (l.shares * Number(got)) / Number(sim) : l.shares };
  });
}

function networkFee(v: number | null) {
  if (v === null) return "shown in your wallet";
  return v < 0.01 ? "under $0.01" : `about $${v.toFixed(2)}`;
}

function totalPaid(r: BuyResult): string {
  const spent = r.lines.reduce((s, l) => s + BigInt(l.usdc), 0n);
  return (spent + BigInt(r.authorFee) + BigInt(r.appFee)).toString();
}

function usd6(units: string) {
  const v = Number(formatUnits(BigInt(units), 6));
  return `$${v.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: v < 1 ? 4 : 2 })}`;
}

/** Cents for stock lines; more digits only when a line is under ten cents. */
function usdLine(units: string) {
  const v = Number(formatUnits(BigInt(units), 6));
  return v >= 0.1 ? `$${v.toFixed(2)}` : usd6(units);
}

/** Plain decimals even for tiny amounts (0.0000952), never exponent notation. */
function shares(v: number) {
  return v.toLocaleString("en-US", { maximumSignificantDigits: 4 });
}

function short(a: string) {
  return `${a.slice(0, 6)}...${a.slice(-4)}`;
}
