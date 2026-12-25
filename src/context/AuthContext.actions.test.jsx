import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, waitFor, fireEvent } from "@testing-library/react";
import { useEffect } from "react";
import { AuthProvider, useAuth } from "./AuthContext";
import { api } from "../api/axios";
import { stubApi, ok, fail, pending } from "../test/apiStub";

vi.mock("../api/axios", async () => {
  const { apiMock } = await import("../test/apiStub");
  return { api: apiMock() };
});

const ADMIN = { id: 1, email: "admin@qummash.kw", full_name: "Platform Admin" };

function Probe({ onAuth }) {
  const auth = useAuth();
  useEffect(() => {
    onAuth(auth);
  });
  return (
    <div>
      <span data-testid="state">
        {auth.loading ? "loading" : auth.user ? `user:${auth.user.email}` : "anonymous"}
      </span>
      <button type="button" onClick={() => auth.logout()}>
        logout-probe
      </button>
    </div>
  );
}

function renderProvider() {
  const holder = { auth: null };
  render(
    <AuthProvider>
      <Probe onAuth={(value) => (holder.auth = value)} />
    </AuthProvider>,
  );
  return holder;
}

beforeEach(() => {
  vi.clearAllMocks();
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe("AuthContext actions", () => {
  it("starts anonymous and does not call /me when no token is stored", async () => {
    stubApi(api, {});
    renderProvider();

    expect(screen.getByTestId("state")).toHaveTextContent("anonymous");
    expect(api.get).not.toHaveBeenCalled();
  });

  it("restores the user from /me on mount when a token is stored", async () => {
    localStorage.setItem("admin_token", "tok-saved");
    stubApi(api, { "GET /me": () => ok(ADMIN) });
    renderProvider();

    expect(screen.getByTestId("state")).toHaveTextContent("loading");
    expect(await screen.findByText("user:admin@qummash.kw")).toBeInTheDocument();
    expect(api.get).toHaveBeenCalledTimes(1);
    expect(api.get).toHaveBeenCalledWith("/me");
    expect(localStorage.getItem("admin_token")).toBe("tok-saved");
  });

  it("drops the stored token and ends anonymous when /me fails", async () => {
    localStorage.setItem("admin_token", "tok-expired");
    stubApi(api, { "GET /me": () => fail(401, "Token expired") });
    renderProvider();

    expect(await screen.findByText("anonymous")).toBeInTheDocument();
    expect(localStorage.getItem("admin_token")).toBeNull();
  });

  it("stays loading while the stored token is being checked", async () => {
    localStorage.setItem("admin_token", "tok-saved");
    stubApi(api, { "GET /me": () => pending() });
    renderProvider();

    expect(screen.getByTestId("state")).toHaveTextContent("loading");
  });

  it("login(token) stores the token, fetches /me and exposes the user", async () => {
    stubApi(api, { "GET /me": () => ok(ADMIN) });
    const holder = renderProvider();
    expect(screen.getByTestId("state")).toHaveTextContent("anonymous");

    await holder.auth.login("tok-new");

    expect(localStorage.getItem("admin_token")).toBe("tok-new");
    expect(api.get).toHaveBeenCalledWith("/me");
    expect(await screen.findByText("user:admin@qummash.kw")).toBeInTheDocument();
  });

  it("login(token) rejects when /me fails, so the caller can show the error", async () => {
    stubApi(api, { "GET /me": () => fail(403, "Account disabled") });
    const holder = renderProvider();

    await expect(holder.auth.login("tok-disabled")).rejects.toThrow("Account disabled");
    expect(screen.getByTestId("state")).toHaveTextContent("anonymous");
  });

  it("logout clears the token and user and tells the server", async () => {
    localStorage.setItem("admin_token", "tok-saved");
    stubApi(api, {
      "GET /me": () => ok(ADMIN),
      "POST /logout": () => ok(null),
    });
    renderProvider();
    await screen.findByText("user:admin@qummash.kw");

    fireEvent.click(screen.getByRole("button", { name: "logout-probe" }));

    expect(await screen.findByText("anonymous")).toBeInTheDocument();
    expect(localStorage.getItem("admin_token")).toBeNull();
    expect(api.post).toHaveBeenCalledWith("/logout", undefined, {
      headers: { Authorization: expect.stringMatching(/^Bearer (?!null).+/) },
    });
  });

  it("logout still clears the local session when the server logout fails", async () => {
    localStorage.setItem("admin_token", "tok-saved");
    stubApi(api, {
      "GET /me": () => ok(ADMIN),
      "POST /logout": () => fail(500, "down"),
    });
    renderProvider();
    await screen.findByText("user:admin@qummash.kw");

    fireEvent.click(screen.getByRole("button", { name: "logout-probe" }));

    await waitFor(() => expect(screen.getByTestId("state")).toHaveTextContent("anonymous"));
    expect(localStorage.getItem("admin_token")).toBeNull();
    expect(api.post).toHaveBeenCalledWith("/logout", undefined, {
      headers: { Authorization: expect.stringMatching(/^Bearer (?!null).+/) },
    });
  });

  it("useAuth throws a clear error when used outside the provider", () => {
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});
    expect(() => render(<Probe onAuth={() => {}} />)).toThrow("useAuth must be used within AuthProvider");
    errorSpy.mockRestore();
  });

  it("a failed login does not leave the rejected token in localStorage", async () => {
    // AuthContext.jsx:38-41: login() writes the token before /me is checked, and nothing removes it on failure.
    stubApi(api, { "GET /me": () => fail(500, "Server error") });
    const holder = renderProvider();

    await expect(holder.auth.login("tok-rejected")).rejects.toThrow();

    expect(localStorage.getItem("admin_token")).toBeNull();
  });
});
