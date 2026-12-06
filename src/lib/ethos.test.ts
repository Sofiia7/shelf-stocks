import { describe, expect, it } from "vitest";
import { parseEthosUser } from "./ethos";

describe("parseEthosUser", () => {
  it("shows the X handle only when an X account is linked", () => {
    const c = parseEthosUser({
      displayName: "jesse.base.eth",
      username: "jessepollak",
      avatarUrl: "https://pbs.twimg.com/a.jpg",
      userkeys: ["address:0x849151d7D0bF1F34b70d5caD5149D28CC2308bf1", "service:x.com:18876842"],
      links: { profile: "https://app.ethos.network/profile/x/jessepollak" },
    });
    expect(c).toEqual({
      name: "jesse.base.eth",
      x: "jessepollak",
      avatarUrl: "https://pbs.twimg.com/a.jpg",
      profileUrl: "https://app.ethos.network/profile/x/jessepollak",
    });
  });

  it("keeps an ENS-style name without X", () => {
    const c = parseEthosUser({ displayName: "vitalik.eth", username: null, userkeys: ["address:0xd8dA"] });
    expect(c).toEqual({ name: "vitalik.eth", x: undefined, avatarUrl: undefined, profileUrl: undefined });
  });

  it("ignores a username that is not a linked X account", () => {
    const c = parseEthosUser({ displayName: "", username: "someone", userkeys: ["address:0x1"] });
    expect(c).toBeNull();
  });

  it("rejects non-https avatars, foreign profile links and odd handles", () => {
    const c = parseEthosUser({
      displayName: "Name",
      username: "bad handle!",
      avatarUrl: "http://example.com/a.png",
      userkeys: ["service:x.com:1"],
      links: { profile: "https://evil.example/profile" },
    });
    expect(c).toEqual({ name: "Name", x: undefined, avatarUrl: undefined, profileUrl: undefined });
  });

  it("returns null for junk", () => {
    expect(parseEthosUser(null)).toBeNull();
    expect(parseEthosUser("x")).toBeNull();
  });
});
