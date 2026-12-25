import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, fireEvent, waitFor, within } from "@testing-library/react";
import { MemoryRouter, Routes, Route } from "react-router-dom";
import TenantDetailPage from "./TenantDetailPage";
import { api } from "../api/axios";
import { stubApi, ok, fail, pending } from "../test/apiStub";

vi.mock("../api/axios", async () => {
  const { apiMock } = await import("../test/apiStub");
  return { api: apiMock() };
});

const TENANT = {
  id: 3,
  name: "Qummash Silk",
  slug: "qummash-silk",
  owner_name: "Ali",
  phone: "99887766",
  subscription_status: "active",
};

const USERS = [
  { id: 11, username: "ali_owner", full_name: "Ali Hassan", role: "owner", branch: null, is_active: true, createdAt: null },
];

const GENERATED_PATTERN = /^[ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789!@#$%]{10}$/;
const PASSWORD_PLACEHOLDER = "Enter new password (min 6 chars)";

function renderUsersTab(overrides = {}) {
  stubApi(api, {
    "GET /tenants/3": () => ok(TENANT),
    "GET /tenants/3/branches": () => ok([]),
    "GET /tenants/3/users": () => ok(USERS),
    ...overrides,
  });
  render(
    <MemoryRouter initialEntries={["/tenants/3"]}>
      <Routes>
        <Route path="/tenants/:id" element={<TenantDetailPage />} />
      </Routes>
    </MemoryRouter>,
  );
  return screen.findByRole("heading", { level: 1 }).then(() => {
    fireEvent.click(screen.getByRole("button", { name: "Users" }));
    return screen.findByRole("button", { name: "Change Password" });
  });
}

async function openPasswordDialog(overrides) {
  const button = await renderUsersTab(overrides);
  fireEvent.click(button);
  return screen.getByRole("heading", { name: "Change Password: ali_owner" }).closest(".tenants-modal__box");
}

function typePassword(box, value) {
  fireEvent.change(within(box).getByPlaceholderText(PASSWORD_PLACEHOLDER), { target: { value } });
}

beforeEach(() => {
  vi.clearAllMocks();
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe("TenantDetailPage change user password", () => {
  it("opens the dialog naming the user, full name and role", async () => {
    const box = await openPasswordDialog();

    expect(box).toHaveTextContent("User: Ali Hassan (Role: owner)");
    expect(within(box).getByPlaceholderText(PASSWORD_PLACEHOLDER)).toHaveValue("");
  });

  it("uses the username as the display name when the user has no full name", async () => {
    stubApi(api, {});
    const box = await openPasswordDialog({
      "GET /tenants/3/users": () => ok([{ ...USERS[0], full_name: null }]),
    });

    expect(box).toHaveTextContent("User: ali_owner (Role: owner)");
  });

  it("Generate fills a 10-character password from the allowed charset", async () => {
    const box = await openPasswordDialog();

    fireEvent.click(within(box).getByRole("button", { name: "Generate" }));

    expect(within(box).getByPlaceholderText(PASSWORD_PLACEHOLDER).value).toMatch(GENERATED_PATTERN);
  });

  it("PUTs the new password to the user's password endpoint and shows the success text", async () => {
    const box = await openPasswordDialog({
        "PUT /tenants/3/users/11/password": () => ok({}),
    });
    typePassword(box, "newpass99");

    fireEvent.click(within(box).getByRole("button", { name: "Save Password" }));

    expect(await within(box).findByText(/Password for ali_owner successfully updated!/)).toBeInTheDocument();
    expect(api.put).toHaveBeenCalledWith("/tenants/3/users/11/password", { password: "newpass99" });
    expect(within(box).queryByRole("button", { name: "Save Password" })).not.toBeInTheDocument();
  });

  it("submits the generated password exactly as shown", async () => {
    const box = await openPasswordDialog({
        "PUT /tenants/3/users/11/password": () => ok({}),
    });
    fireEvent.click(within(box).getByRole("button", { name: "Generate" }));
    const shown = within(box).getByPlaceholderText(PASSWORD_PLACEHOLDER).value;

    fireEvent.click(within(box).getByRole("button", { name: "Save Password" }));

    await waitFor(() => expect(api.put).toHaveBeenCalledTimes(1));
    expect(api.put).toHaveBeenCalledWith("/tenants/3/users/11/password", { password: shown });
  });

  it("Close after success dismisses the dialog", async () => {
    const box = await openPasswordDialog({
        "PUT /tenants/3/users/11/password": () => ok({}),
    });
    typePassword(box, "newpass99");
    fireEvent.click(within(box).getByRole("button", { name: "Save Password" }));
    await within(box).findByText(/successfully updated/);

    fireEvent.click(within(box).getByRole("button", { name: "Close" }));

    expect(screen.queryByRole("heading", { name: "Change Password: ali_owner" })).not.toBeInTheDocument();
  });

  it("shows the server message and keeps the form when the change is refused", async () => {
    const box = await openPasswordDialog({
        "PUT /tenants/3/users/11/password": () => fail(403, "Owner password can only be changed by a super admin"),
    });
    typePassword(box, "newpass99");

    fireEvent.click(within(box).getByRole("button", { name: "Save Password" }));

    expect(await within(box).findByText("Owner password can only be changed by a super admin")).toBeInTheDocument();
    expect(within(box).getByRole("button", { name: "Save Password" })).toBeEnabled();
    expect(within(box).getByPlaceholderText(PASSWORD_PLACEHOLDER)).toHaveValue("newpass99");
  });

  it("shows the fallback message when the change fails without a reason", async () => {
    const box = await openPasswordDialog({
        "PUT /tenants/3/users/11/password": () => fail(500),
    });
    typePassword(box, "newpass99");

    fireEvent.click(within(box).getByRole("button", { name: "Save Password" }));

    expect(await within(box).findByText("Failed to update password.")).toBeInTheDocument();
  });

  it("disables the button with Saving... and blocks a second submit while pending", async () => {
    const box = await openPasswordDialog({
        "PUT /tenants/3/users/11/password": () => pending(),
    });
    typePassword(box, "newpass99");

    fireEvent.click(within(box).getByRole("button", { name: "Save Password" }));
    const busy = await within(box).findByRole("button", { name: "Saving..." });
    expect(busy).toBeDisabled();
    fireEvent.click(busy);

    expect(api.put).toHaveBeenCalledTimes(1);
  });

  it("does not send a password shorter than 6 characters (browser minLength)", async () => {
    const box = await openPasswordDialog({

    });
    typePassword(box, "abcde");

    fireEvent.click(within(box).getByRole("button", { name: "Save Password" }));

    expect(api.put).not.toHaveBeenCalled();
  });

  it("does not send an empty password (required)", async () => {
    const box = await openPasswordDialog({

    });

    fireEvent.click(within(box).getByRole("button", { name: "Save Password" }));

    expect(api.put).not.toHaveBeenCalled();
  });

  it("typing in the password field clears a previous server error", async () => {
    const box = await openPasswordDialog({
        "PUT /tenants/3/users/11/password": () => fail(403, "Not allowed"),
    });
    typePassword(box, "newpass99");
    fireEvent.click(within(box).getByRole("button", { name: "Save Password" }));
    await within(box).findByText("Not allowed");

    typePassword(box, "newpass100");

    expect(within(box).queryByText("Not allowed")).not.toBeInTheDocument();
  });

  it("Cancel closes the dialog without a request", async () => {
    const box = await openPasswordDialog({

    });

    fireEvent.click(within(box).getByRole("button", { name: "Cancel" }));

    expect(screen.queryByRole("heading", { name: "Change Password: ali_owner" })).not.toBeInTheDocument();
    expect(api.put).not.toHaveBeenCalled();
  });

  it("clicking the backdrop closes the dialog", async () => {
    stubApi(api, {
      "GET /tenants/3": () => ok(TENANT),
      "GET /tenants/3/branches": () => ok([]),
      "GET /tenants/3/users": () => ok(USERS),
    });
    await openPasswordDialog();

    fireEvent.click(document.querySelector(".tenants-modal"));

    expect(screen.queryByRole("heading", { name: "Change Password: ali_owner" })).not.toBeInTheDocument();
  });
});
