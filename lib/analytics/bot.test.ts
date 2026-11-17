import { describe, expect, it } from "vitest";
import { ehBot, ehPrefetch } from "./bot";

const NAVEGADOR = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0 Safari/537.36";
const IPHONE = "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148 Safari/604.1";

describe("ehBot", () => {
  it("navegador comum não é bot", () => {
    expect(ehBot(NAVEGADOR)).toBe(false);
    expect(ehBot(IPHONE)).toBe(false);
  });

  it("user agent ausente ou vazio conta como bot", () => {
    expect(ehBot(null)).toBe(true);
    expect(ehBot(undefined)).toBe(true);
    expect(ehBot("")).toBe(true);
    expect(ehBot("   ")).toBe(true);
  });

  it.each([
    "Googlebot/2.1 (+http://www.google.com/bot.html)",
    "facebookexternalhit/1.1",
    "WhatsApp/2.23.20.0 A",
    "Mozilla/5.0 (compatible; bingbot/2.0)",
    "Mozilla/5.0 (compatible; YandexBot/3.0)",
    "Mozilla/5.0 HeadlessChrome/120.0",
    "Mozilla/5.0 (Linux) Spider/1.0",
    "Slackbot-LinkExpanding 1.0",
    "TelegramBot (like TwitterBot)",
    "curl/8.5.0",
    "python-requests/2.31",
    "Mozilla/5.0 (compatible; Crawler)",
    "Link preview generator",
  ])("reconhece %s", (ua) => {
    expect(ehBot(ua)).toBe(true);
  });
});

describe("ehPrefetch", () => {
  it("Sec-Purpose: prefetch é prefetch", () => {
    expect(ehPrefetch({ secPurpose: "prefetch;prerender" })).toBe(true);
  });

  it("Purpose: prefetch também", () => {
    expect(ehPrefetch({ purpose: "prefetch" })).toBe(true);
  });

  it("cabeçalho do prefetch do Next também", () => {
    expect(ehPrefetch({ nextPrefetch: "1" })).toBe(false);
    expect(ehPrefetch({ nextPrefetch: "prefetch" })).toBe(true);
  });

  it("sem cabeçalhos, não é prefetch", () => {
    expect(ehPrefetch({})).toBe(false);
    expect(ehPrefetch({ secPurpose: null, purpose: null })).toBe(false);
  });
});
