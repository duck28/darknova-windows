import { describe, expect, it } from "vitest";
import { normalizeTheme, resolveTheme } from "./theme";

describe("normalizeTheme", () => {
  it("keeps the three supported themes", () => {
    expect(normalizeTheme("system")).toBe("system");
    expect(normalizeTheme("dark")).toBe("dark");
    expect(normalizeTheme("light")).toBe("light");
  });

  it("maps retired and unknown themes to dark", () => {
    expect(normalizeTheme("midnight")).toBe("dark");
    expect(normalizeTheme("high-contrast")).toBe("dark");
    expect(normalizeTheme("solarized")).toBe("dark");
    expect(normalizeTheme("")).toBe("dark");
    expect(normalizeTheme(undefined)).toBe("dark");
  });
});

describe("resolveTheme", () => {
  it("passes explicit themes through", () => {
    expect(resolveTheme("dark")).toBe("dark");
    expect(resolveTheme("light")).toBe("light");
  });
});
