import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, fireEvent, waitFor, within } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import TenantsPage from "./TenantsPage";
import { api } from "../api/axios";
import { stubApi, ok, fail, pending } from "../test/apiStub";

vi.mock("../api/axios", async () => {
  const { apiMock } = await import("../test/apiStub");
  return { api: apiMock() };
});

const TENANT = {
  id: 7,
  name: "Qummash Silk",
  slug: "qummash-silk",
  owner_name: "Ali",
  owner_username: "ali_owner",
  phone: "99887766",
  subscription_status: "active",
  subscription_expires_at: "2027-03-01T00:00:00.000Z",
};

const GENERATED_PATTERN = /^[ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789!@#$%]{10}$/;

function renderTenants() {
  return render(
    <MemoryRouter initialEntries={["/tenants"]}>
      <TenantsPage />
    </MemoryRouter>,
  );
}

async function openPasswordDialog() {
  api.get.mockImplementation(() => ok([TENANT]));
  renderTenants();
  const row = (await screen.findByText("Qummash Silk")).closest("tr");
  fireEvent.click(within(row).getByRole("button", { name: "Password" }));
  return screen.getByRole("heading", { name: "Change Store Password" }).closest(".tenants-modal__box");
}

beforeEach(() => {
  vi.clearAllMocks();
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe("TenantsPage reset store password", () => {
  it("opens the dialog naming the store, its slug, owner and username", async () => {
    const box = await openPasswordDialog();

    expect(box).toHaveTextContent("Store: Qummash Silk");
    expect(box).toHaveTextContent("qummash-silk");
    expect(box).toHaveTextContent("Owner: Ali");
    expect(box).toHaveTextContent("Username: ali_owner");
    expect(within(box).getByPlaceholderText("Enter new password (min 6 chars)")).toHaveValue("");
  });

  it("Generate fills a 10-character password from the allowed charset", async () => {
    const box = await openPasswordDialog();

    fireEvent.click(within(box).getByRole("button", { name: "Generate" }));

    const value = within(box).getByPlaceholderText("Enter new password (min 6 chars)").value;
    expect(value).toMatch(GENERATED_PATTERN);
  });

  it("POSTs the typed password to the store's reset-password endpoint and shows the server message", async () => {
    stubApi(api, {
      "GET /tenants": () => ok([TENANT]),
      "POST /tenants/7/reset-password": () => ok(null),
    });
    api.post.mockImplementation(() => Promise.resolve({ data: { message: "Password updated for ali_owner" } }));
    renderTenants();
    const row = (await screen.findByText("Qummash Silk")).closest("tr");
    fireEvent.click(within(row).getByRole("button", { name: "Password" }));
    const box = screen.getByRole("heading", { name: "Change Store Password" }).closest(".tenants-modal__box");

    fireEvent.change(within(box).getByPlaceholderText("Enter new password (min 6 chars)"), { target: { value: "newpass99" } });
    fireEvent.click(within(box).getByRole("button", { name: "Update Password" }));

    expect(await within(box).findByText(/Password updated for ali_owner/)).toBeInTheDocument();
    expect(api.post).toHaveBeenCalledWith("/tenants/7/reset-password", { password: "newpass99" });
    expect(within(box).queryByRole("button", { name: "Update Password" })).not.toBeInTheDocument();
  });

  it("submits the generated password exactly as shown", async () => {
    api.get.mockImplementation(() => ok([TENANT]));
    api.post.mockImplementation(() => Promise.resolve({ data: {} }));
    const box = await openPasswordDialog();
    fireEvent.click(within(box).getByRole("button", { name: "Generate" }));
    const shown = within(box).getByPlaceholderText("Enter new password (min 6 chars)").value;

    fireEvent.click(within(box).getByRole("button", { name: "Update Password" }));

    await waitFor(() => expect(api.post).toHaveBeenCalledTimes(1));
    expect(api.post).toHaveBeenCalledWith("/tenants/7/reset-password", { password: shown });
  });

  it("falls back to the username in the success text when the server sends no message", async () => {
    api.get.mockImplementation(() => ok([TENANT]));
    api.post.mockImplementation(() => Promise.resolve({ data: { user: { username: "ali_owner" } } }));
    const box = await openPasswordDialog();
    fireEvent.change(within(box).getByPlaceholderText("Enter new password (min 6 chars)"), { target: { value: "newpass99" } });

    fireEvent.click(within(box).getByRole("button", { name: "Update Password" }));

    expect(await within(box).findByText(/Password for ali_owner successfully updated!/)).toBeInTheDocument();
  });

  it("falls back to 'store owner' in the success text when neither message nor username is sent", async () => {
    api.get.mockImplementation(() => ok([TENANT]));
    api.post.mockImplementation(() => Promise.resolve({ data: {} }));
    const box = await openPasswordDialog();
    fireEvent.change(within(box).getByPlaceholderText("Enter new password (min 6 chars)"), { target: { value: "newpass99" } });

    fireEvent.click(within(box).getByRole("button", { name: "Update Password" }));

    expect(await within(box).findByText(/Password for store owner successfully updated!/)).toBeInTheDocument();
  });

  it("Close after success dismisses the dialog", async () => {
    api.get.mockImplementation(() => ok([TENANT]));
    api.post.mockImplementation(() => Promise.resolve({ data: {} }));
    const box = await openPasswordDialog();
    fireEvent.change(within(box).getByPlaceholderText("Enter new password (min 6 chars)"), { target: { value: "newpass99" } });
    fireEvent.click(within(box).getByRole("button", { name: "Update Password" }));
    await within(box).findByText(/successfully updated/);

    fireEvent.click(within(box).getByRole("button", { name: "Close" }));

    expect(screen.queryByRole("heading", { name: "Change Store Password" })).not.toBeInTheDocument();
  });

  it("shows the server message and keeps the form when the reset is refused", async () => {
    api.get.mockImplementation(() => ok([TENANT]));
    api.post.mockImplementation(() => fail(403, "Not allowed to reset this password"));
    const box = await openPasswordDialog();
    fireEvent.change(within(box).getByPlaceholderText("Enter new password (min 6 chars)"), { target: { value: "newpass99" } });

    fireEvent.click(within(box).getByRole("button", { name: "Update Password" }));

    expect(await within(box).findByText("Not allowed to reset this password")).toBeInTheDocument();
    expect(within(box).getByRole("button", { name: "Update Password" })).toBeEnabled();
    expect(within(box).getByPlaceholderText("Enter new password (min 6 chars)")).toHaveValue("newpass99");
  });

  it("shows the fallback message when the reset fails without a reason", async () => {
    api.get.mockImplementation(() => ok([TENANT]));
    api.post.mockImplementation(() => fail(500));
    const box = await openPasswordDialog();
    fireEvent.change(within(box).getByPlaceholderText("Enter new password (min 6 chars)"), { target: { value: "newpass99" } });

    fireEvent.click(within(box).getByRole("button", { name: "Update Password" }));

    expect(await within(box).findByText("Failed to reset password.")).toBeInTheDocument();
  });

  it("disables the button with Updating... and blocks a second submit while pending", async () => {
    api.get.mockImplementation(() => ok([TENANT]));
    api.post.mockImplementation(() => pending());
    const box = await openPasswordDialog();
    fireEvent.change(within(box).getByPlaceholderText("Enter new password (min 6 chars)"), { target: { value: "newpass99" } });

    fireEvent.click(within(box).getByRole("button", { name: "Update Password" }));
    const busy = await within(box).findByRole("button", { name: "Updating..." });
    expect(busy).toBeDisabled();
    fireEvent.click(busy);

    expect(api.post).toHaveBeenCalledTimes(1);
  });

  it("does not send a password shorter than 6 characters (browser minLength)", async () => {
    api.get.mockImplementation(() => ok([TENANT]));
    const box = await openPasswordDialog();
    fireEvent.change(within(box).getByPlaceholderText("Enter new password (min 6 chars)"), { target: { value: "abc" } });

    fireEvent.click(within(box).getByRole("button", { name: "Update Password" }));

    expect(api.post).not.toHaveBeenCalled();
  });

  it("does not send an empty password (required)", async () => {
    api.get.mockImplementation(() => ok([TENANT]));
    const box = await openPasswordDialog();

    fireEvent.click(within(box).getByRole("button", { name: "Update Password" }));

    expect(api.post).not.toHaveBeenCalled();
  });

  it("typing in the password field clears a previous server error", async () => {
    api.get.mockImplementation(() => ok([TENANT]));
    api.post.mockImplementation(() => fail(403, "Not allowed to reset this password"));
    const box = await openPasswordDialog();
    const input = within(box).getByPlaceholderText("Enter new password (min 6 chars)");
    fireEvent.change(input, { target: { value: "newpass99" } });
    fireEvent.click(within(box).getByRole("button", { name: "Update Password" }));
    await within(box).findByText("Not allowed to reset this password");

    fireEvent.change(input, { target: { value: "newpass100" } });

    expect(within(box).queryByText("Not allowed to reset this password")).not.toBeInTheDocument();
  });

  it("Cancel closes the dialog without a request", async () => {
    api.get.mockImplementation(() => ok([TENANT]));
    const box = await openPasswordDialog();

    fireEvent.click(within(box).getByRole("button", { name: "Cancel" }));

    expect(screen.queryByRole("heading", { name: "Change Store Password" })).not.toBeInTheDocument();
    expect(api.post).not.toHaveBeenCalled();
  });

  it("clicking the backdrop closes the dialog", async () => {
    api.get.mockImplementation(() => ok([TENANT]));
    await openPasswordDialog();

    fireEvent.click(document.querySelector(".tenants-modal"));

    expect(screen.queryByRole("heading", { name: "Change Store Password" })).not.toBeInTheDocument();
  });
});
