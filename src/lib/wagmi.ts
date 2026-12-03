import { createConfig, http } from "wagmi";
import { base } from "wagmi/chains";
import { baseAccount } from "wagmi/connectors/baseAccount";
import { mock } from "wagmi/connectors/mock";
import { builderSuffix } from "./attribution";

// Development only: a read-only stand-in wallet to click through the buy flow without signing anything.
const devWallet = process.env.NODE_ENV === "development" ? process.env.NEXT_PUBLIC_DEV_WALLET : undefined;

export const wagmiConfig = createConfig({
  chains: [base],
  connectors: [
    baseAccount({ appName: "Shelf" }),
    ...(devWallet && /^0x[0-9a-fA-F]{40}$/.test(devWallet) ? [mock({ accounts: [devWallet as `0x${string}`] })] : []),
  ],
  transports: { [base.id]: http() },
  ssr: true,
});

declare module "wagmi" {
  interface Register {
    config: typeof wagmiConfig;
  }
}

/** Base Builder Code, appended to every batch as an ERC-8021 data suffix so Base can attribute the trades to this app. */
export const DATA_SUFFIX = builderSuffix(process.env.NEXT_PUBLIC_BUILDER_CODE);
