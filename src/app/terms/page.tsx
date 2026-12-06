import type { Metadata } from "next";
import { SiteHeader } from "@/app/site-header";

export const metadata: Metadata = {
  title: "Terms & Risks · Shelf",
};

export default function TermsPage() {
  return (
    <>
      <SiteHeader />
      <main className="mx-auto my-8 w-[calc(100%-2.5rem)] max-w-2xl rounded-2xl border border-zinc-800 bg-zinc-900 px-6 py-8 text-[15px] leading-relaxed text-zinc-200 shadow-none sm:px-10">
        <h1 className="text-2xl font-semibold tracking-tight">Terms & Risks</h1>
        <p className="mt-2 text-sm text-zinc-400">Please read this before you buy anything through Shelf.</p>

        <Section title="What Shelf is">
          <p>
            Shelf shows which Coinbase tokenized stocks a wallet on Base holds, read live from the chain, and lets you buy
            the same basket in the same proportions. Shelf is a viewer and a transaction builder. It has no smart contract
            of its own, never holds your money or your tokens, and cannot move anything without your signature in your
            own wallet.
          </p>
          <p>
            A purchase is one batch of transactions that your wallet signs: an approval of the exact USDC amount, one swap
            per stock through the KyberSwap aggregator on public Base markets, and two small fee transfers. The batch is
            all or nothing: if any part fails, nothing is bought.
          </p>
        </Section>

        <Section title="Fees">
          <p>
            Each purchase costs 0.5% of the amount: 0.25% goes to the creator whose stocks you buy, and 0.25% goes to
            Shelf. Both are shown before you sign. Selling has no Shelf fee. The network fee is paid by you, in ETH or
            USDC as your wallet chooses, and is shown by your wallet.
          </p>
          <p>
            Because the creator earns a part of every purchase of their shelf, they have a reason to promote it. A shelf
            is not a recommendation and not investment advice, from the creator or from Shelf.
          </p>
        </Section>

        <Section title="Tokens, not shares">
          <p>
            Coinbase tokenized stocks are tokens issued by a Coinbase entity under its own prospectus. Each token tracks the
            price of a listed share. It is not the share itself.
          </p>
          <p>
            When you buy these tokens on a public Base market, you become what the prospectus calls an unvested holder.
            You get the price exposure and you can sell the tokens at any time on Base. You are not recorded as the owner,
            you cannot redeem the tokens for real shares and you cannot vote until you pass Coinbase&apos;s own checks
            (identity and sanctions screening). If the issue is closed, an unvested holder may receive cash, and only after
            those checks.
          </p>
          <p>
            The issuer can restrict or freeze tokens held by addresses that do not pass its checks, and can add new
            restrictions at any time. Read the issuer&apos;s prospectus before you buy.
          </p>
        </Section>

        <Section title="Who may not use Shelf">
          <p>
            You may not buy through Shelf if you are a US person or you are in the United States, if you are a sanctioned
            person, or if you live in or are registered in a country under comprehensive sanctions or embargo, or in a
            country on the FATF list of high-risk jurisdictions subject to a call for action. Shelf blocks buying from
            some of these places by IP address, but that is not a full check: you are responsible for following the rules
            that apply to you.
          </p>
        </Section>

        <Section title="Market risks">
          <ul className="list-disc space-y-1 pl-5">
            <li>Stock prices go down as well as up. You can lose money.</li>
            <li>
              The tokens trade on Base around the clock, but the US stock market does not. When it is closed, token prices
              can move away from the last close.
            </li>
            <li>
              Some stocks have thin markets on Base. Shelf marks them, and the price you get there may be a little worse.
            </li>
            <li>
              You choose a maximum price slip, 1% by default. If any swap would get a worse price than that, the whole
              purchase is cancelled.
            </li>
            <li>
              A purchase is a snapshot. When the creator changes their stocks later, your wallet does not change with it.
              Nothing changes in your wallet on its own.
            </li>
            <li>Very small amounts of some stocks may not be bought; that money stays in your wallet and Shelf says so.</li>
          </ul>
        </Section>

        <Section title="No warranty">
          <p>
            Shelf is experimental, open source software provided as is, without any warranty. It depends on Base, on
            public markets and on outside services for prices and routes, any of which can fail or be wrong. Check what
            your wallet shows before you sign. Buying can be paused at any time.
          </p>
        </Section>
      </main>
    </>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="mt-8 space-y-3">
      <h2 className="text-lg font-semibold">{title}</h2>
      {children}
    </section>
  );
}
