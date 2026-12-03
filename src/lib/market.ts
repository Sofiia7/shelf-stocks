/** Rough US stock market hours: Mon-Fri 9:30-16:00 New York time. Holidays are not counted. */
export function usMarketOpen(at: Date = new Date()): boolean {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: "America/New_York",
    weekday: "short",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(at);
  const get = (t: string) => parts.find((p) => p.type === t)?.value ?? "";
  const day = get("weekday");
  if (day === "Sat" || day === "Sun") return false;
  const minutes = Number(get("hour")) * 60 + Number(get("minute"));
  return minutes >= 9 * 60 + 30 && minutes < 16 * 60;
}

// Where buying and selling is closed: the US and its territories (Regulation S),
// countries under comprehensive US sanctions, and FATF "call for action" countries.
const BLOCKED_COUNTRIES = new Set(["US", "PR", "GU", "VI", "AS", "MP", "UM", "CU", "IR", "KP", "SY", "MM"]);
// Occupied regions of Ukraine under comprehensive sanctions (ISO 3166-2 subdivision codes).
const BLOCKED_UA_REGIONS = new Set(["43", "40", "14", "09"]);

export function tradingBlocked(country: string | null, region: string | null): boolean {
  const c = (country ?? "").toUpperCase();
  if (BLOCKED_COUNTRIES.has(c)) return true;
  if (c === "UA" && BLOCKED_UA_REGIONS.has((region ?? "").toUpperCase())) return true;
  return false;
}
