import type { Metadata, Viewport } from "next";
import { JetBrains_Mono, Space_Grotesk } from "next/font/google";
import "./globals.css";

const sans = Space_Grotesk({
  variable: "--font-shelf-sans",
  subsets: ["latin"],
});

const mono = JetBrains_Mono({
  variable: "--font-shelf-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "Shelf",
  description: "See which stocks a creator really owns, read from their wallet on Base, and buy the same set.",
};

export const viewport: Viewport = {
  themeColor: "#09090b",
  colorScheme: "dark",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${sans.variable} ${mono.variable} h-full antialiased`}>
      <body className="flex min-h-full flex-col bg-zinc-950 text-zinc-100">{children}</body>
    </html>
  );
}
