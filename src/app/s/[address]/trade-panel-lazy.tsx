"use client";

import dynamic from "next/dynamic";

/**
 * The wallet panel renders only in the browser: the Base Account SDK's server build pulls optional modules
 * that are not installed, and a wallet has nothing to show before the page reaches the browser anyway.
 */
export const TradePanelLazy = dynamic(() => import("./trade-panel").then((m) => m.TradePanel), {
  ssr: false,
  loading: () => (
    <section className="mt-8 rounded-xl border border-zinc-200 p-5 text-sm text-zinc-500">Loading the buy panel...</section>
  ),
});
