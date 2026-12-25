import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, fireEvent, within } from "@testing-library/react";
import { MemoryRouter, Routes, Route } from "react-router-dom";
import DashboardPage from "./DashboardPage";
import { AuthProvider } from "../context/AuthContext";
import { api } from "../api/axios";
import { stubApi, ok, fail, pending } from "../test/apiStub";

vi.mock("../api/axios", async () => {
  const { apiMock } = await import("../test/apiStub");
  return { api: apiMock() };
});

const ADMIN = { id: 1, email: "admin@qummash.kw", full_name: "Platform Admin" };

const TENANTS = [{ id: 1 }, { id: 2 }, { id: 3 }];
const MESSAGES = [
  { id: 10, status: "new" },
  { id: 11, status: "new" },
  { id: 12, status: "read" },
];

function renderDashboard({ withSession = true } = {}) {
  if (withSession) localStorage.setItem("admin_token", "tok-admin");
  return render(
    <AuthProvider>
      <MemoryRouter initialEntries={["/"]}>
        <Routes>
          <Route path="/" element={<DashboardPage />} />
          <Route path="/tenants" element={<p>Tenants page</p>} />
          <Route path="/messages" element={<p>Messages page</p>} />
        </Routes>
      </MemoryRouter>
    </AuthProvider>,
  );
}

function tenantsCard() {
  return screen.getByRole("link", { name: /tenants/i });
}

function requestsCard() {
  return screen.getByRole("link", { name: /new account requests/i });
}

beforeEach(() => {
  vi.clearAllMocks();
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe("DashboardPage actions", () => {
  it("loads tenants and contact messages once on mount", async () => {
    stubApi(api, {
      "GET /me": () => ok(ADMIN),
      "GET /tenants": () => ok(TENANTS),
      "GET /contact-messages": () => ok(MESSAGES),
    });
    renderDashboard();

    expect(await screen.findByText("3", { selector: ".admin-dashboard__card__number" })).toBeInTheDocument();
    expect(api.get).toHaveBeenCalledWith("/tenants");
    expect(api.get).toHaveBeenCalledWith("/contact-messages");
    expect(api.get).toHaveBeenCalledTimes(3);
  });

  it("shows the tenant count and the number of new requests with the total", async () => {
    stubApi(api, {
      "GET /me": () => ok(ADMIN),
      "GET /tenants": () => ok(TENANTS),
      "GET /contact-messages": () => ok(MESSAGES),
    });
    renderDashboard();

    expect(await within(requestsCard()).findByText("2")).toBeInTheDocument();
    expect(tenantsCard()).toHaveTextContent("3");
    expect(requestsCard()).toHaveTextContent("New Account Requests (3 total)");
  });

  it("shows zeros and no total suffix when there is no data at all", async () => {
    stubApi(api, {
      "GET /me": () => ok(ADMIN),
      "GET /tenants": () => ok([]),
      "GET /contact-messages": () => ok([]),
    });
    renderDashboard();

    await screen.findByText("Welcome, Platform Admin.");
    await vi.waitFor(() => expect(api.get).toHaveBeenCalledTimes(3));
    expect(tenantsCard()).toHaveTextContent(/^0Tenants$/);
    expect(requestsCard()).toHaveTextContent(/^0New Account Requests\s*$/);
  });

  it("keeps the tenant count when the contact-message request fails", async () => {
    stubApi(api, {
      "GET /me": () => ok(ADMIN),
      "GET /tenants": () => ok(TENANTS),
      "GET /contact-messages": () => fail(500, "boom"),
    });
    renderDashboard();

    expect(await within(tenantsCard()).findByText("3")).toBeInTheDocument();
    expect(requestsCard()).toHaveTextContent(/^0New Account Requests\s*$/);
  });

  it("keeps the request count when the tenant request fails", async () => {
    stubApi(api, {
      "GET /me": () => ok(ADMIN),
      "GET /tenants": () => fail(500, "boom"),
      "GET /contact-messages": () => ok(MESSAGES),
    });
    renderDashboard();

    expect(await within(requestsCard()).findByText("2")).toBeInTheDocument();
    expect(tenantsCard()).toHaveTextContent(/^0Tenants$/);
  });

  it("greets the admin by full name, falling back to email", async () => {
    stubApi(api, {
      "GET /me": () => ok(ADMIN),
      "GET /tenants": () => pending(),
      "GET /contact-messages": () => pending(),
    });
    renderDashboard();
    expect(await screen.findByText("Welcome, Platform Admin.")).toBeInTheDocument();
  });

  it("greets by email when the admin has no full name", async () => {
    stubApi(api, {
      "GET /me": () => ok({ id: 2, email: "ops@qummash.kw" }),
      "GET /tenants": () => pending(),
      "GET /contact-messages": () => pending(),
    });
    renderDashboard();
    expect(await screen.findByText("Welcome, ops@qummash.kw.")).toBeInTheDocument();
  });

  it("navigates to the tenants list when the Tenants card is clicked", async () => {
    stubApi(api, {
      "GET /me": () => ok(ADMIN),
      "GET /tenants": () => ok(TENANTS),
      "GET /contact-messages": () => ok(MESSAGES),
    });
    renderDashboard();
    await within(tenantsCard()).findByText("3");

    fireEvent.click(tenantsCard());

    expect(await screen.findByText("Tenants page")).toBeInTheDocument();
  });

  it("navigates to the account requests when the requests card is clicked", async () => {
    stubApi(api, {
      "GET /me": () => ok(ADMIN),
      "GET /tenants": () => ok(TENANTS),
      "GET /contact-messages": () => ok(MESSAGES),
    });
    renderDashboard();
    await within(requestsCard()).findByText("2");

    fireEvent.click(requestsCard());

    expect(await screen.findByText("Messages page")).toBeInTheDocument();
  });
});
