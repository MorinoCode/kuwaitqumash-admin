import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { api } from "./axios";

// The network boundary is the axios adapter: each test answers the request itself,
// so the real interceptors of ./axios run.
function answerWith(status, body = {}) {
  return vi.fn(async (config) => {
    const response = { data: body, status, statusText: "", headers: {}, config };
    if (status >= 400) {
      const err = new Error(`Request failed with status code ${status}`);
      err.response = response;
      err.config = config;
      throw err;
    }
    return response;
  });
}

let originalAdapter;

beforeEach(() => {
  originalAdapter = api.defaults.adapter;
  localStorage.clear();
});

afterEach(() => {
  api.defaults.adapter = originalAdapter;
  vi.restoreAllMocks();
});

describe("adminPanel api/axios actions", () => {
  it("sends the stored admin token as a Bearer header", async () => {
    localStorage.setItem("admin_token", "tok-abc");
    const adapter = answerWith(200, { success: true, data: { id: 1 } });
    api.defaults.adapter = adapter;

    await api.get("/me");

    const sent = adapter.mock.calls[0][0];
    expect(sent.headers.Authorization).toBe("Bearer tok-abc");
    expect(sent.url).toBe("/me");
  });

  it("sends no Authorization header when no token is stored", async () => {
    const adapter = answerWith(200, { success: true, data: null });
    api.defaults.adapter = adapter;

    await api.get("/tenants");

    const sent = adapter.mock.calls[0][0];
    expect(sent.headers.Authorization).toBeUndefined();
  });

  it("posts JSON bodies to the admin API base path", async () => {
    const adapter = answerWith(200, { success: true });
    api.defaults.adapter = adapter;

    await api.post("/login", { email: "admin@qummash.kw", password: "pw" });

    const sent = adapter.mock.calls[0][0];
    expect(sent.method).toBe("post");
    expect(sent.baseURL).toMatch(/\/api\/admin$/);
    expect(JSON.parse(sent.data)).toEqual({ email: "admin@qummash.kw", password: "pw" });
  });

  it("on a 401 response removes the stored token and rejects with the server error", async () => {
    localStorage.setItem("admin_token", "tok-expired");
    api.defaults.adapter = answerWith(401, { message: "Unauthorized" });

    await expect(api.get("/tenants")).rejects.toMatchObject({
      response: { status: 401, data: { message: "Unauthorized" } },
    });
    expect(localStorage.getItem("admin_token")).toBeNull();
  });

  it("on a non-401 error keeps the stored token", async () => {
    localStorage.setItem("admin_token", "tok-valid");
    api.defaults.adapter = answerWith(500, { message: "Server exploded" });

    await expect(api.get("/tenants")).rejects.toMatchObject({
      response: { status: 500 },
    });
    expect(localStorage.getItem("admin_token")).toBe("tok-valid");
  });

  it("passes successful responses through unchanged", async () => {
    api.defaults.adapter = answerWith(200, { success: true, data: [{ id: 5 }] });

    const res = await api.get("/contact-messages");

    expect(res.status).toBe(200);
    expect(res.data).toEqual({ success: true, data: [{ id: 5 }] });
  });
});
