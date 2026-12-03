import { Attribution } from "ox/erc8021";

/** ERC-8021 data suffix carrying a Base Builder Code; wallets append it to the batch calldata. */
export function builderSuffix(code: string | undefined): `0x${string}` | undefined {
  if (!code || !/^[a-z0-9_]{1,32}$/.test(code)) return undefined;
  return Attribution.toDataSuffix({ codes: [code] });
}
