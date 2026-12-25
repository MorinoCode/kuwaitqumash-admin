import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { MemoryRouter, Routes, Route } from "react-router-dom";
import LoginPage from "./LoginPage";
import { AuthProvider } from "../context/AuthContext";
import { api } from "../api/axios";
import { stubApi, ok, fail, networkDown, pending } from "../test/apiStub";

vi.mock("../api/axios", async () => {
  const { apiMock } = await import("../test/apiStub");
  return { api: apiMock() };
});

const ADMIN = { id: 1, email: "admin@qummash.kw", full_name: "Platform Admin" };

function renderLogin() {
  return render(
    <AuthProvider>
      <MemoryRouter initialEntries={["/login"]}>
        <Routes>
          <Route path="/login" element={<LoginPage />} />
          <Route path="/" element={<p>Dashboard home</p>} />
        </Routes>
      </MemoryRouter>
    </AuthProvider>,
  );
}

function typeCredentials(email, password) {
  fireEvent.change(screen.getByPlaceholderText("Email"), { target: { value: email } });
  fireEvent.change(screen.getByPlaceholderText("Password"), { target: { value: password } });
}

function submitButton() {
  return screen.getByRole("button", { name: /sign in/i });
}

beforeEach(() => {
  vi.clearAllMocks();
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe("LoginPage actions", () => {
  it("posts the typed email and password to /login, stores the token and opens the dashboard", async () => {
    stubApi(api, {
      "POST /login": () => ok({ token: "tok-123" }),
      "GET /me": () => ok(ADMIN),
    });
    renderLogin();

    typeCredentials("admin@qummash.kw", "S3cret-pass");
    fireEvent.click(submitButton());

    expect(await screen.findByText("Dashboard home")).toBeInTheDocument();
    expect(api.post).toHaveBeenCalledTimes(1);
    expect(api.post).toHaveBeenCalledWith("/login", {
      email: "admin@qummash.kw",
      password: "S3cret-pass",
    });
    expect(localStorage.getItem("admin_token")).toBe("tok-123");
    expect(api.get).toHaveBeenCalledWith("/me");
  });

  it("shows the server message and stays on the form when credentials are wrong", async () => {
    stubApi(api, {
      "POST /login": () => fail(401, "Invalid email or password."),
    });
    renderLogin();

    typeCredentials("admin@qummash.kw", "wrong-pass");
    fireEvent.click(submitButton());

    expect(await screen.findByText("Invalid email or password.")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Sign in" })).toBeEnabled();
    expect(screen.queryByText("Dashboard home")).not.toBeInTheDocument();
    expect(localStorage.getItem("admin_token")).toBeNull();
    expect(api.get).not.toHaveBeenCalled();
  });

  it("shows the fallback message when the server error has no message", async () => {
    stubApi(api, {
      "POST /login": () => fail(500),
    });
    renderLogin();

    typeCredentials("admin@qummash.kw", "pass123");
    fireEvent.click(submitButton());

    expect(await screen.findByText("Login failed.")).toBeInTheDocument();
  });

  it("shows the fallback message when the network is down", async () => {
    stubApi(api, {
      "POST /login": () => networkDown(),
    });
    renderLogin();

    typeCredentials("admin@qummash.kw", "pass123");
    fireEvent.click(submitButton());

    expect(await screen.findByText("Login failed.")).toBeInTheDocument();
    expect(localStorage.getItem("admin_token")).toBeNull();
  });

  it("disables the button and shows Signing in while the request is pending", async () => {
    stubApi(api, {
      "POST /login": () => pending(),
    });
    renderLogin();

    typeCredentials("admin@qummash.kw", "pass123");
    fireEvent.click(submitButton());

    const busy = await screen.findByRole("button", { name: "Signing in..." });
    expect(busy).toBeDisabled();
  });

  it("blocks a second submit while the first is still pending", async () => {
    stubApi(api, {
      "POST /login": () => pending(),
    });
    renderLogin();

    typeCredentials("admin@qummash.kw", "pass123");
    fireEvent.click(submitButton());
    await screen.findByRole("button", { name: "Signing in..." });
    fireEvent.click(screen.getByRole("button", { name: "Signing in..." }));

    expect(api.post).toHaveBeenCalledTimes(1);
  });

  it("clears the previous error when a new submit starts", async () => {
    stubApi(api, {
      "POST /login": () => fail(401, "Invalid email or password."),
    });
    renderLogin();
    typeCredentials("admin@qummash.kw", "wrong-pass");
    fireEvent.click(submitButton());
    await screen.findByText("Invalid email or password.");

    api.post.mockImplementation(() => pending());
    fireEvent.click(submitButton());

    await waitFor(() =>
      expect(screen.queryByText("Invalid email or password.")).not.toBeInTheDocument(),
    );
  });

  it("does not submit when the email field is empty (required)", async () => {
    stubApi(api, {});
    renderLogin();

    typeCredentials("", "pass123");
    fireEvent.click(submitButton());

    expect(api.post).not.toHaveBeenCalled();
  });

  it("does not submit when the email is not a valid address", async () => {
    stubApi(api, {});
    renderLogin();

    typeCredentials("not-an-email", "pass123");
    fireEvent.click(submitButton());

    expect(api.post).not.toHaveBeenCalled();
  });

  it("does not submit when the password is empty (required)", async () => {
    stubApi(api, {});
    renderLogin();

    typeCredentials("admin@qummash.kw", "");
    fireEvent.click(submitButton());

    expect(api.post).not.toHaveBeenCalled();
  });

  it("shows the login-failed message when the token is then rejected by /me", async () => {
    stubApi(api, {
      "POST /login": () => ok({ token: "tok-123" }),
      "GET /me": () => fail(500),
    });
    renderLogin();

    typeCredentials("admin@qummash.kw", "pass123");
    fireEvent.click(submitButton());

    expect(await screen.findByText("Login failed.")).toBeInTheDocument();
    expect(screen.queryByText("Dashboard home")).not.toBeInTheDocument();
  });

  it("shows an error when /login answers without a token", async () => {
    // LoginPage.jsx:19-25: a 200 without data.token does nothing visible, the user just sees the button reset.
    stubApi(api, {
      "POST /login": () => ok({}),
    });
    renderLogin();

    typeCredentials("admin@qummash.kw", "pass123");
    fireEvent.click(submitButton());

    expect(await screen.findByText("Login failed.")).toBeInTheDocument();
    expect(screen.queryByText("Dashboard home")).not.toBeInTheDocument();
  });
});
