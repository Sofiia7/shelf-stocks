import Link from "next/link";

export function SiteHeader() {
  return (
    <header className="border-b border-zinc-200 bg-white">
      <div className="mx-auto flex w-full max-w-6xl items-center justify-between px-5 py-3">
        <Link href="/" className="flex items-center gap-2 text-lg font-semibold tracking-tight">
          <Logo />
          Shelf
        </Link>
        <Link href="/terms" className="text-sm text-zinc-500 hover:text-zinc-900">
          Terms & Risks
        </Link>
      </div>
    </header>
  );
}

export function SiteFooter() {
  return (
    <footer className="mx-auto w-full max-w-6xl px-5 pb-10 pt-4 text-xs leading-relaxed text-zinc-500">
      Coinbase tokenized stocks on Base are tokens that track real shares, not the shares themselves, and give no
      shareholder rights. Nothing here is investment advice. Not available to US persons.{" "}
      <Link href="/terms" className="underline">
        Terms & Risks
      </Link>
    </footer>
  );
}

/** Three shelves, one square: the Base blue. */
function Logo() {
  return (
    <svg width="24" height="24" viewBox="0 0 24 24" aria-hidden="true">
      <rect width="24" height="24" rx="6" fill="#0052ff" />
      <rect x="5" y="6" width="14" height="2.5" rx="1.25" fill="#fff" />
      <rect x="5" y="10.75" width="10" height="2.5" rx="1.25" fill="#fff" />
      <rect x="5" y="15.5" width="6" height="2.5" rx="1.25" fill="#fff" />
    </svg>
  );
}
