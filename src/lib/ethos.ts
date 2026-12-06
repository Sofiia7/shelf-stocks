import type { Address } from "./math";

// Ethos public API: who stands behind a wallet (name, avatar, linked X account). No key needed.
// Docs: https://developers.ethos.network
const API = "https://api.ethos.network/api/v2/user/by/address";
const TTL_MS = 10 * 60_000;
const TIMEOUT_MS = 3_000;

export type Creator = {
  /** Name to show: Ethos display name (often an ENS or Base name, or the X name). */
  name: string;
  /** X handle without @, only when the wallet is linked to an X account in Ethos. */
  x?: string;
  avatarUrl?: string;
  /** The Ethos profile page. */
  profileUrl?: string;
};

type EthosUser = {
  displayName?: unknown;
  username?: unknown;
  avatarUrl?: unknown;
  userkeys?: unknown;
  links?: { profile?: unknown };
};

const HANDLE = /^[A-Za-z0-9_]{1,15}$/;

/** Turns an Ethos user into what the page shows; null when there is nothing useful. */
export function parseEthosUser(json: unknown): Creator | null {
  const u = json as EthosUser | null;
  if (!u || typeof u !== "object") return null;
  const keys = Array.isArray(u.userkeys) ? u.userkeys.filter((k): k is string => typeof k === "string") : [];
  const linkedX = keys.some((k) => k.startsWith("service:x.com:"));
  const x = linkedX && typeof u.username === "string" && HANDLE.test(u.username) ? u.username : undefined;
  const name = typeof u.displayName === "string" ? u.displayName.trim().slice(0, 60) : "";
  if (!name && !x) return null;
  const avatar = typeof u.avatarUrl === "string" && u.avatarUrl.startsWith("https://") ? u.avatarUrl : undefined;
  const profile =
    typeof u.links?.profile === "string" && u.links.profile.startsWith("https://app.ethos.network/")
      ? u.links.profile
      : undefined;
  return { name: name || `@${x}`, x, avatarUrl: avatar, profileUrl: profile };
}

const cache = new Map<string, { at: number; value: Creator | null }>();

/** The creator behind a wallet, or null when Ethos does not know it or does not answer within 3 s. */
export async function getCreator(address: Address): Promise<Creator | null> {
  const key = address.toLowerCase();
  const hit = cache.get(key);
  if (hit && Date.now() - hit.at < TTL_MS) return hit.value;
  try {
    const res = await fetch(`${API}/${key}`, {
      headers: { "X-Ethos-Client": "authorshelf" },
      cache: "no-store",
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    if (res.status !== 200 && res.status !== 404) return null; // a hiccup: try again next time
    const value = res.status === 200 ? parseEthosUser(await res.json()) : null;
    if (cache.size > 2_000) cache.clear();
    cache.set(key, { at: Date.now(), value });
    return value;
  } catch {
    return null;
  }
}
