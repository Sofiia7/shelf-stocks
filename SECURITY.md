# Security

Shelf has no smart contract and no database. It reads public data from Base, builds an unsigned batch of calls, and
hands it to the visitor's own wallet. Nothing moves without the visitor's signature.

## What Shelf trusts and what it controls

| Piece | Who controls it | What it can do |
| --- | --- | --- |
| The visitor's wallet (Base Account) | The visitor | Signs or rejects every batch. Shelf never sees keys. |
| `APP_FEE_ADDRESS` (server env) | The Shelf operator | Receives the 0.25% Shelf fee. Changing it needs no redeploy of code, only an env change. |
| Creator fee recipient | The shelf owner address in the URL | Receives the 0.25% creator fee. It is the wallet whose holdings are shown. |
| KyberSwap aggregator API | KyberSwap | Supplies swap routes. The server only accepts calls to the KyberSwap router address and checks the amounts. |
| Base RPC (`BASE_RPC_URL`, default publicnode) | RPC provider | Reads balances and runs `eth_simulateV1`. A lying RPC could show wrong numbers; it cannot sign. |
| Coinbase tokenized-stocks API, DexScreener | Coinbase, DexScreener | Token list and prices for display. Swap limits come from the route and the simulation, not from these prices. |
| `TRADING_PAUSED` (server env) | The Shelf operator | Stops all buy and sell quotes at once. |

## How a purchase is protected

- The batch is atomic (`wallet_sendCalls` with `forceAtomic`): approval of the exact USDC amount, one swap per stock,
  two fee transfers. If any call fails, nothing happens.
- Every swap carries a minimum output from the visitor's slippage setting (0.1-5%, default 1%).
- Before the batch is returned, the server runs the whole batch on a Base node (`eth_simulateV1`) from the buyer's
  address and checks that each stock arrives. A batch that would fail is never offered for signing.
- The approval is for the exact amount, never unlimited.
- The Builder Code is attached as an ERC-8021 data suffix. It carries no permissions.

## Scanner results (6 December 2026)

| Check | Result | What the code does |
| --- | --- | --- |
| gitleaks over the whole git history | 0 findings | Secrets live only in `.env.local`, which `.gitignore` excludes (`.env*`). |
| `npm audit --omit=dev` | 2 high, now 0 | `ws` 8.21.0 pinned by `viem` (memory exhaustion via pong replies). Shelf uses only HTTP transports, so `ws` never runs, but `package.json` now overrides `ws` to 8.23.1 anyway. |

## Launch checklist

| Item | Verdict |
| --- | --- |
| Rate limiting | Buy and sell quotes: 12 per minute per IP per server instance (`src/lib/guard.ts`), keyed on `x-real-ip` set by Vercel. Shelf reads are not limited; prices are cached for 60 s and the token list for 10 minutes. No login exists, so there is nothing to brute force. |
| Keys in the repository | None in code or history (gitleaks). `NEXT_PUBLIC_BUILDER_CODE` is public by design: it is written into every transaction. |
| IDOR | No stored user data. Anyone may ask for a quote for any address, but a quote is an unsigned batch: only that address's wallet can sign it. |
| Admin requests | There are no admin endpoints. Pausing and the fee address are environment variables. |
| SQL injection | Not applicable: no database. Every address is checked against `^0x[0-9a-fA-F]{40}$` before use. |
| Forged webhooks | Not applicable: no webhooks. |
| Session theft | Not applicable: no sessions or cookies. The wallet connection lives in the visitor's browser and every action needs a fresh signature. |
| SSRF and uploads | No uploads. The server calls only fixed hosts (Coinbase, KyberSwap, DexScreener, the Base RPC) with validated addresses in the path. |
| CORS | No CORS headers: other sites cannot read API responses from a browser. Pages send `X-Frame-Options: DENY` and `frame-ancestors 'none'` against clickjacking. |
| Race conditions | No server-side balances or limits. Double-clicking can at most open the wallet twice; each batch is checked on chain on its own. |
| Dependencies | 0 known vulnerabilities in production packages after the `ws` override. |
| Errors in responses and logs | Responses carry short messages only. Server logs keep error details and public addresses, no secrets. |

Limits we know about: the per-IP limit is per server instance, not global; US and sanctioned-country blocking is by IP
country only, and the terms make the visitor responsible for the rules that apply to them.

## Reporting a vulnerability

Please open a private security advisory on this repository (Security tab, "Report a vulnerability"). Do not open a
public issue for anything that could put someone's funds at risk.
