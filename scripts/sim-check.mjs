// Money-free check of the buy or sell batch: the API builds it and dry-runs it on a Base node (eth_simulateV1).
// Run the dev server with APP_FEE_ADDRESS set, then:
//   node scripts/sim-check.mjs <shelfOwner> <buyer> [amountUsd] [sell]
const [owner, buyer, amount = "20", mode = "buy"] = process.argv.slice(2);
const API = process.env.API ?? "http://localhost:3000";
const t0 = Date.now();
const path = mode === "sell" ? "sell" : "buy";
const body =
  mode === "sell"
    ? { owner, seller: buyer, slippageBps: 100 }
    : { owner, buyer, amountUsdc: String(Math.round(Number(amount) * 1e6)), slippageBps: 100 };
const res = await fetch(`${API}/api/${path}`, {
  method: "POST",
  headers: { "content-type": "application/json" },
  body: JSON.stringify(body),
});
const r = await res.json();
console.log(`${res.status} in ${((Date.now() - t0) / 1000).toFixed(1)}s`);
if (r.error) {
  console.log("error:", r.error);
  process.exit(1);
}
if (mode === "sell") {
  console.log(`sell: ${r.lines.length} stocks, ${r.calls.length} calls, simulated USDC received ${r.simulatedUsdc}, skipped [${r.skipped}]`);
  process.exit(0);
}
const fmt = (v, d) => (Number(v) / 10 ** d).toPrecision(6);
let ok = true;
for (const l of r.lines) {
  const pass = BigInt(l.simulatedOut) >= BigInt(l.minOut);
  ok &&= pass;
  console.log(`  ${l.symbol.padEnd(8)} $${fmt(l.usdc, 6)} -> ${fmt(l.simulatedOut, l.decimals)} (min ${fmt(l.minOut, l.decimals)}) ${pass ? "OK" : "BELOW MIN"}`);
}
console.log(
  `calls ${r.calls.length}, author fee $${fmt(r.authorFee, 6)}, app fee $${fmt(r.appFee, 6)}, not spent $${fmt(r.notSpent, 6)}, skipped [${r.skipped}], market open ${r.marketOpen}, thin [${r.thin}]`,
);
process.exit(ok ? 0 : 1);
