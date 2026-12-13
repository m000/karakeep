import { describe, expect, it } from "vitest";

import { isValidMetadataValue, parseIsoDateValue } from "./htmlMetadata";

describe("isValidMetadataValue", () => {
  it("rejects interstitial phrases as publisher names", () => {
    for (const bad of [
      "Prove your humanity",
      "Just a moment...",
      "One moment, please...",
      "Pardon Our Interruption",
      "Vercel Security Checkpoint",
      "Access Denied",
      "Are you a robot?",
      "Log in or sign up to view",
    ]) {
      expect(isValidMetadataValue(bad, { propName: "publisher" })).toBe(false);
    }
    expect(isValidMetadataValue("Reddit", { propName: "publisher" })).toBe(
      true,
    );
  });

  it("rejects numeric and UI-label author values", () => {
    expect(isValidMetadataValue("123456", { propName: "author" })).toBe(false);
    expect(isValidMetadataValue("Changes by", { propName: "author" })).toBe(
      false,
    );
    expect(isValidMetadataValue("Jane Doe", { propName: "author" })).toBe(true);
  });

  it("rejects placeholder, tracking-pixel and favicon images", () => {
    for (const bad of [
      "https://s0.wp.com/i/blank.jpg",
      "https://example.com/img/spacer.gif",
      "https://example.com/blank.png?v=2",
      "https://example.com/pixel.webp",
      "https://example.com/track/1x1.jpeg",
      "https://example.com/favicon.ico",
    ]) {
      expect(isValidMetadataValue(bad, { propName: "image" })).toBe(false);
    }
    for (const good of [
      "https://example.com/uploads/2021/02/cover.jpg",
      "https://example.com/blank-canvas-painting.jpg",
      "https://example.com/pixel-art.png",
    ]) {
      expect(isValidMetadataValue(good, { propName: "image" })).toBe(true);
    }
  });
});

describe("parseIsoDateValue", () => {
  it("normalizes valid ISO timestamps and ignores invalid values", () => {
    expect(parseIsoDateValue("2009-10-24T23:57:33-07:00")).toBe(
      "2009-10-25T06:57:33.000Z",
    );
    expect(parseIsoDateValue("")).toBeUndefined();
    expect(parseIsoDateValue("not-a-date")).toBeUndefined();
    expect(parseIsoDateValue(null)).toBeUndefined();
  });
});
