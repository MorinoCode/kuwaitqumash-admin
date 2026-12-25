import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { MemoryRouter, Routes, Route } from "react-router-dom";
import Layout from "./Layout";
import { AuthProvider } from "../context/AuthContext";
import { api } from "../api/axios";
import { stubApi, ok, fail } from "../test/apiStub";

vi.mock("../api/axios", async () => {
  const { apiMock } = await import("../test/apiStub");
  return { api: apiMock() };
});

const ADMIN = { id: 1, email: "admin@qummash.kw", full_name: "Platform Admin" };

function renderLayout(path = "/tenants") {
  return render(
    <AuthProvider>
      <MemoryRouter initialEntries={[path]}>
        <Routes>
          <Route
            path="*"
            element={
              <Layout>
                <p>Page body</p>
              </Layout>
            }
          />
          <Route path="/login" element={<p>Login screen</p>} />
        </Routes>
      </MemoryRouter>
    </AuthProvider>,
  );
}

beforeEach(() => {
  vi.clearAllMocks();
  localStorage.setItem("admin_token", "tok-admin");
  stubApi(api, {
    "GET /me": () => ok(ADMIN),
    "POST /logout": () => ok(null),
  });
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe("Layout actions", () => {
  it("renders the brand, the three navigation links and the page body", async () => {
    renderLayout();

    expect(screen.getByText("Admin Panel")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Dashboard" })).toHaveAttribute("href", "/");
    expect(screen.getByRole("link", { name: "Tenants" })).toHaveAttribute("href", "/tenants");
    expect(screen.getByRole("link", { name: "Account Requests" })).toHaveAttribute(
      "href",
      "/messages",
    );
    expect(screen.getByText("Page body")).toBeInTheDocument();
  });

  it("marks only the link of the current route as active", async () => {
    renderLayout("/tenants");

    expect(screen.getByRole("link", { name: "Tenants" })).toHaveClass("active");
    expect(screen.getByRole("link", { name: "Dashboard" })).not.toHaveClass("active");
    expect(screen.getByRole("link", { name: "Account Requests" })).not.toHaveClass("active");
  });

  it("shows the logged-in admin's email in the footer", async () => {
    renderLayout();

    expect(await screen.findByText("admin@qummash.kw")).toBeInTheDocument();
  });

  it("navigates to the requested section when a sidebar link is clicked", async () => {
    renderLayout("/tenants");

    fireEvent.click(screen.getByRole("link", { name: "Account Requests" }));

    expect(screen.getByRole("link", { name: "Account Requests" })).toHaveClass("active");
    expect(screen.queryByText("Page body")).toBeInTheDocument();
  });

  it("Logout clears the session, tells the server and returns to the login screen", async () => {
    renderLayout("/tenants");
    await screen.findByText("admin@qummash.kw");

    fireEvent.click(screen.getByRole("button", { name: "Logout" }));

    expect(await screen.findByText("Login screen")).toBeInTheDocument();
    expect(localStorage.getItem("admin_token")).toBeNull();
    expect(api.post).toHaveBeenCalledWith("/logout", undefined, {
      headers: { Authorization: expect.stringMatching(/^Bearer (?!null).+/) },
    });
  });

  it("Logout still returns to the login screen when the server logout fails", async () => {
    api.post.mockImplementation(() => fail(500, "down"));
    renderLayout("/tenants");
    await screen.findByText("admin@qummash.kw");

    fireEvent.click(screen.getByRole("button", { name: "Logout" }));

    await waitFor(() => expect(screen.getByText("Login screen")).toBeInTheDocument());
    expect(localStorage.getItem("admin_token")).toBeNull();
  });
});
