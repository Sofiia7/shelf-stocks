# Shelf

See which stocks a creator really owns, and buy the same set in one signature.

Shelf reads a creator's wallet on Base and shows the Coinbase tokenized stocks in it: which companies, how much, what
share of the portfolio. Nobody can type these numbers in, because they come straight from the chain. A visitor picks an
amount and gets the same stocks in the same proportions, in their own wallet, with one Base Account signature.

Built for Base Stocks Maxxing, track Programmable Stock Markets. Runs on Base mainnet.

## How it works

1. **Read.** `/s/<address>` reads the wallet's balances of every Coinbase tokenized stock (Coinbase tokenized-stocks
   API for the list, a Base node for balances, DexScreener for prices) and shows the weights.
2. **Quote.** For the amount the visitor chose, the server splits it by the creator's weights, asks KyberSwap for a route
   per stock, and builds one batch: approve the exact USDC amount, one swap per stock, a 0.25% transfer to the creator
   and a 0.25% transfer to Shelf.
3. **Dry run.** The whole batch runs on a Base node with `eth_simulateV1` from the buyer's address. Only a batch that
   works is shown, with the exact share amount of each company.
4. **Sign.** The visitor's Base Account sends it with `wallet_sendCalls`, atomically: all or nothing. Every batch
   carries the Builder Code as an ERC-8021 data suffix.

Selling works the same way in reverse, without the Shelf fee.

Nothing is automatic: nothing is bought or sold without the visitor signing it. Shelf has no contract of its own and never
holds money or tokens.

## Fees

0.5% per purchase, shown on the button: 0.25% to the creator whose stocks you buy, 0.25% to Shelf. Selling has no
Shelf fee. The network fee is paid by the wallet.

## Run it locally

```bash
npm install
cp .env.example .env.local   # then fill in the values
npm run dev
```

Open http://localhost:3000 and paste any Base address that holds tokenized stocks.

| Variable | Meaning |
| --- | --- |
| `APP_FEE_ADDRESS` | Receives the 0.25% Shelf fee. Buying stays off until it is set. |
| `NEXT_PUBLIC_BUILDER_CODE` | Base Builder Code attached to every batch. |
| `BASE_RPC_URL` | Base node with `eth_simulateV1`. Default: publicnode. |
| `TRADING_PAUSED` | `true` stops all quotes. |
| `MIN_BUY_USD` | Minimum purchase in dollars. Default 10. |

```bash
npm test          # unit tests (vitest)
npx tsc --noEmit  # types
```

## Deploy

Shelf runs on Vercel. Set `APP_FEE_ADDRESS` and `NEXT_PUBLIC_BUILDER_CODE` in the project's environment variables, then deploy. `vercel.json` pins the server functions to Frankfurt (`fra1`), so quotes are fetched from outside the US. `.vercelignore` keeps local `.env` files out of the upload.

## Stack

Next.js 16, React 19, wagmi 3 with the Base Account connector, viem, Tailwind CSS 4, KyberSwap aggregator API.

## Not for everyone

Coinbase tokenized stocks track real shares but are not the shares themselves. Bought on Base, they give price exposure
and can be sold any time; redeeming or voting needs Coinbase's own checks. Not available to US persons or in sanctioned
countries. Nothing here is investment advice. See the Terms & Risks page in the app and [SECURITY.md](SECURITY.md).
