import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen } from "@testing-library/react";
import App from "./App";
import { AuthProvider } from "./context/AuthContext";
import { api } from "./api/axios";
import { stubApi, ok, pending } from "./test/apiStub";

vi.mock("./api/axios", async () => {
  const { apiMock } = await import("./test/apiStub");
  return { api: apiMock() };
});

const ADMIN = { id: 1, email: "admin@qummash.kw", full_name: "Platform Admin" };

const TENANT = {
  id: 3,
  name: "Qummash Silk",
  slug: "qummash-silk",
  owner_name: "Ali",
  phone: "99887766",
  subscription_status: "active",
};

function renderApp(path) {
  window.history.pushState({}, "", path);
  return render(
    <AuthProvider>
      <App />
    </AuthProvider>,
  );
}

function allRoutes() {
  return {
    "GET /me": () => ok(ADMIN),
    "GET /tenants": () => ok([]),
    "GET /contact-messages": () => ok([]),
    "GET /tenants/3": () => ok(TENANT),
    "GET /tenants/3/branches": () => ok([]),
  };
}

beforeEach(() => {
  vi.clearAllMocks();
  window.history.pushState({}, "", "/");
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe("adminPanel App route guards", () => {
  it("sends a visitor without a token from a protected page to the login form", async () => {
    stubApi(api, allRoutes());
    renderApp("/tenants");

    expect(await screen.findByRole("button", { name: "Sign in" })).toBeInTheDocument();
    expect(window.location.pathname).toBe("/login");
    expect(api.get).not.toHaveBeenCalled();
  });

  it("shows Loading while the stored token is being checked", () => {
    localStorage.setItem("admin_token", "tok-saved");
    stubApi(api, { "GET /me": () => pending() });
    renderApp("/tenants");

    expect(screen.getByText("Loading...")).toBeInTheDocument();
  });

  it("opens a tenant's detail page for a signed-in admin at /tenants/:id", async () => {
    localStorage.setItem("admin_token", "tok-saved");
    stubApi(api, allRoutes());
    renderApp("/tenants/3");

    expect(await screen.findByRole("heading", { level: 1 })).toHaveTextContent("Qummash Silk");
    expect(api.get).toHaveBeenCalledWith("/tenants/3");
    expect(screen.getByRole("link", { name: "Tenants" })).toHaveAttribute("href", "/tenants");
  });

  it("opens the account requests page at /messages for a signed-in admin", async () => {
    localStorage.setItem("admin_token", "tok-saved");
    stubApi(api, allRoutes());
    renderApp("/messages");

    expect(await screen.findByRole("heading", { name: /Account Creation Requests/ })).toBeInTheDocument();
    expect(api.get).toHaveBeenCalledWith("/contact-messages");
  });

  it("redirects an unknown path to the dashboard for a signed-in admin", async () => {
    localStorage.setItem("admin_token", "tok-saved");
    stubApi(api, allRoutes());
    renderApp("/does-not-exist");

    expect(await screen.findByRole("heading", { name: "Dashboard" })).toBeInTheDocument();
    expect(window.location.pathname).toBe("/");
  });
});
