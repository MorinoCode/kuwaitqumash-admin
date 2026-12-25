import { describe, it, expect, vi } from "vitest";
import { api, resolveApiBaseUrl } from "./axios";

describe("adminPanel api/axios", () => {
  it("resolves localhost:4100 for local development", () => {
    expect(resolveApiBaseUrl({ hostname: "localhost", envUrl: "" })).toBe(
      "http://localhost:4100",
    );
    expect(api.defaults.baseURL).toMatch(/\/api\/admin$/);
  });

  it("uses VITE_API_URL in non-local production environments", () => {
    expect(
      resolveApiBaseUrl({
        hostname: "admin.qummash.com",
        envUrl: "https://api.qummash.com",
      }),
    ).toBe("https://api.qummash.com");
  });

  it("throws when VITE_API_URL is missing in non-local/production environments", () => {
    const errSpy = vi.spyOn(console, "error").mockImplementation(() => {});
    expect(() =>
      resolveApiBaseUrl({ hostname: "admin.qummash.com", envUrl: "" }),
    ).toThrow(/VITE_API_URL/);
    expect(() =>
      resolveApiBaseUrl({ hasWindow: false, isProd: true, envUrl: "" }),
    ).toThrow(/VITE_API_URL/);
    errSpy.mockRestore();
  });
});
