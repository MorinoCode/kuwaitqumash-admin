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

const BRANCHES = [
  { id: 1, name: "Main Store", location: "Kuwait City", phone: "22220000", is_main: true },
  { id: 5, name: "Downtown", location: null, phone: null, is_main: false },
];

const USERS = [
  {
    id: 11,
    username: "ali_owner",
    full_name: "Ali Hassan",
    role: "owner",
    branch: { name: "Main Store" },
    is_active: true,
    createdAt: "2026-01-05T10:00:00.000Z",
  },
  {
    id: 12,
    username: "sara_staff",
    full_name: null,
    role: "staff",
    branch: null,
    is_active: false,
    createdAt: null,
  },
];

const INVENTORY = [
  { id: 90, item_name: null, item_name_ar: "قماش", fabric_type: "Silk", pattern: null, length_m: 12.5, quantity: 4, branch_id: 1 },
  { id: 91, item_name: "Linen roll", item_name_ar: null, fabric_type: null, pattern: "Stripe", length_m: null, quantity: 2, branch_id: 5 },
];

const INVOICES = [
  { id: 300, invoice_number: "INV-0001", customer: { full_name: "Noor Ahmad" }, customer_id: 40, total_amount: "12.500", createdAt: "2026-02-01T09:00:00.000Z" },
  { id: 301, invoice_number: "INV-0002", customer: null, customer_id: 41, total_amount: "3.000", createdAt: null },
];

const CUSTOMERS = [
  { id: 40, full_name: "Noor Ahmad", phone: "55512345", type: "walk-in" },
  { id: 41, full_name: "Layla", phone: "55500000", type: null },
];

function baseRoutes(overrides = {}) {
  return {
    "GET /tenants/3": () => ok(TENANT),
    "GET /tenants/3/branches": () => ok(BRANCHES),
    "GET /tenants/3/users": () => ok(USERS),
    "GET /tenants/3/inventory?limit=100": () => ok(INVENTORY),
    "GET /tenants/3/invoices?limit=50": () => ok(INVOICES),
    "GET /tenants/3/customers?limit=100": () => ok(CUSTOMERS),
    ...overrides,
  };
}

function renderDetail(routes = baseRoutes()) {
  stubApi(api, routes);
  return render(
    <MemoryRouter initialEntries={["/tenants/3"]}>
      <Routes>
        <Route path="/tenants/:id" element={<TenantDetailPage />} />
        <Route path="/tenants" element={<p>Tenants list</p>} />
      </Routes>
    </MemoryRouter>,
  );
}

function rowOf(text) {
  return screen.getByText(text).closest("tr");
}

function dialog(heading) {
  return screen.getByRole("heading", { name: heading }).closest(".tenants-modal__box");
}

function fillBranchName(box, value) {
  fireEvent.change(within(box).getByPlaceholderText("Name"), { target: { value } });
}

beforeEach(() => {
  vi.clearAllMocks();
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe("TenantDetailPage header and loading", () => {
  it("shows Loading while the tenant request is pending", () => {
    renderDetail(baseRoutes({ "GET /tenants/3": () => pending() }));
    expect(screen.getByText("Loading...")).toBeInTheDocument();
  });

  it("renders the store name, slug, owner, phone and status with a back link to the list", async () => {
    renderDetail();

    expect(await screen.findByRole("heading", { level: 1 })).toHaveTextContent("Qummash Silk (qummash-silk)");
    expect(screen.getByText(/Owner: Ali · Phone: 99887766 · Status: active/)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /Tenants/ })).toHaveAttribute("href", "/tenants");
    expect(api.get).toHaveBeenCalledWith("/tenants/3");
  });

  it("shows the server message when the tenant cannot be loaded", async () => {
    renderDetail(baseRoutes({ "GET /tenants/3": () => fail(404, "Store not found") }));

    expect(await screen.findByText("Store not found")).toBeInTheDocument();
    expect(screen.queryByRole("heading", { level: 1 })).not.toBeInTheDocument();
  });

  it("shows the fallback message when the tenant request fails without a reason", async () => {
    renderDetail(baseRoutes({ "GET /tenants/3": () => fail(500) }));

    expect(await screen.findByText("Failed to load tenant details.")).toBeInTheDocument();
  });

  it("shows the not-found message when the response has no tenant data", async () => {
    renderDetail(baseRoutes({ "GET /tenants/3": () => ok(null) }));

    expect(await screen.findByText("Store not found or failed to load.")).toBeInTheDocument();
  });

  it("navigates back to the tenants list from the back link", async () => {
    renderDetail();
    await screen.findByRole("heading", { level: 1 });

    fireEvent.click(screen.getByRole("link", { name: /Tenants/ }));

    expect(await screen.findByText("Tenants list")).toBeInTheDocument();
  });
});

describe("TenantDetailPage branches tab", () => {
  it("loads the branches on open and renders the main flag and dashes for missing fields", async () => {
    renderDetail();

    const main = await waitFor(() => rowOf("Main Store"));
    expect(api.get).toHaveBeenCalledWith("/tenants/3/branches");
    expect(within(main).getByText("Kuwait City")).toBeInTheDocument();
    expect(within(main).getByText("Yes")).toBeInTheDocument();
    const other = rowOf("Downtown");
    expect(within(other).getAllByText("—")).toHaveLength(2);
    expect(within(other).getByText("No")).toBeInTheDocument();
  });

  it("shows Delete only for non-main branches", async () => {
    renderDetail();
    await waitFor(() => rowOf("Main Store"));

    expect(within(rowOf("Main Store")).queryByRole("button", { name: "Delete" })).not.toBeInTheDocument();
    expect(within(rowOf("Downtown")).getByRole("button", { name: "Delete" })).toBeInTheDocument();
  });

  it("marks the Branches tab as active by default", async () => {
    renderDetail();
    await waitFor(() => rowOf("Main Store"));

    expect(screen.getByRole("button", { name: "Branches" })).toHaveClass("tenant-detail__tab--active");
    expect(screen.getByRole("button", { name: "Users" })).not.toHaveClass("tenant-detail__tab--active");
  });

  it("Add Branch opens an empty dialog, POSTs the new branch and shows it in the list", async () => {
    renderDetail(
      baseRoutes({
        "POST /tenants/3/branches": () => {
          BRANCHES.push({ id: 9, name: "Salmiya", location: "Salmiya block 10", phone: "66600000", is_main: false });
          return ok({ id: 9 });
        },
      }),
    );
    await waitFor(() => rowOf("Main Store"));

    fireEvent.click(screen.getByRole("button", { name: "+ Add Branch" }));
    const box = dialog("Add Branch");
    expect(within(box).getByPlaceholderText("Name")).toHaveValue("");
    fillBranchName(box, "Salmiya");
    fireEvent.change(within(box).getByPlaceholderText("Location"), { target: { value: "Salmiya block 10" } });
    fireEvent.change(within(box).getByPlaceholderText("Phone"), { target: { value: "66600000" } });
    fireEvent.click(within(box).getByRole("button", { name: "Save" }));

    expect(await screen.findByText("Salmiya")).toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: "Add Branch" })).not.toBeInTheDocument();
    expect(api.post).toHaveBeenCalledWith("/tenants/3/branches", {
      name: "Salmiya",
      location: "Salmiya block 10",
      phone: "66600000",
    });
    BRANCHES.pop();
  });

  it("does not POST a branch without a name (required)", async () => {
    renderDetail();
    await waitFor(() => rowOf("Main Store"));

    fireEvent.click(screen.getByRole("button", { name: "+ Add Branch" }));
    fireEvent.click(within(dialog("Add Branch")).getByRole("button", { name: "Save" }));

    expect(api.post).not.toHaveBeenCalled();
  });

  it("alerts the server message and keeps the dialog open when a branch cannot be saved", async () => {
    const alertSpy = vi.spyOn(window, "alert").mockImplementation(() => {});
    renderDetail(baseRoutes({ "POST /tenants/3/branches": () => fail(409, "Branch name already used") }));
    await waitFor(() => rowOf("Main Store"));

    fireEvent.click(screen.getByRole("button", { name: "+ Add Branch" }));
    fillBranchName(dialog("Add Branch"), "Main Store");
    fireEvent.click(within(dialog("Add Branch")).getByRole("button", { name: "Save" }));

    await waitFor(() => expect(alertSpy).toHaveBeenCalledWith("Branch name already used"));
    expect(screen.getByRole("heading", { name: "Add Branch" })).toBeInTheDocument();
  });

  it("alerts the fallback message when saving a branch fails without a reason", async () => {
    const alertSpy = vi.spyOn(window, "alert").mockImplementation(() => {});
    renderDetail(baseRoutes({ "POST /tenants/3/branches": () => fail(500) }));
    await waitFor(() => rowOf("Main Store"));

    fireEvent.click(screen.getByRole("button", { name: "+ Add Branch" }));
    fillBranchName(dialog("Add Branch"), "Airport");
    fireEvent.click(within(dialog("Add Branch")).getByRole("button", { name: "Save" }));

    await waitFor(() => expect(alertSpy).toHaveBeenCalledWith("Failed."));
  });

  it("disables Save with Saving... while the branch request is pending", async () => {
    renderDetail(baseRoutes({ "POST /tenants/3/branches": () => pending() }));
    await waitFor(() => rowOf("Main Store"));

    fireEvent.click(screen.getByRole("button", { name: "+ Add Branch" }));
    fillBranchName(dialog("Add Branch"), "Airport");
    fireEvent.click(within(dialog("Add Branch")).getByRole("button", { name: "Save" }));

    expect(await within(dialog("Add Branch")).findByRole("button", { name: "Saving..." })).toBeDisabled();
  });

  it("Edit opens the dialog filled with the branch, PUTs the change and refreshes the list", async () => {
    renderDetail(
      baseRoutes({
        "PUT /tenants/3/branches/5": () => {
          BRANCHES[1] = { ...BRANCHES[1], name: "Downtown Plaza", location: "Mirqab" };
          return ok({});
        },
      }),
    );
    await waitFor(() => rowOf("Downtown"));

    fireEvent.click(within(rowOf("Downtown")).getByRole("button", { name: "Edit" }));
    const box = dialog("Edit Branch");
    expect(within(box).getByPlaceholderText("Name")).toHaveValue("Downtown");
    expect(within(box).getByPlaceholderText("Location")).toHaveValue("");
    expect(within(box).getByPlaceholderText("Phone")).toHaveValue("");
    fillBranchName(box, "Downtown Plaza");
    fireEvent.change(within(box).getByPlaceholderText("Location"), { target: { value: "Mirqab" } });
    fireEvent.click(within(box).getByRole("button", { name: "Save" }));

    expect(await screen.findByText("Downtown Plaza")).toBeInTheDocument();
    expect(api.put).toHaveBeenCalledWith("/tenants/3/branches/5", {
      name: "Downtown Plaza",
      location: "Mirqab",
      phone: "",
    });
    expect(screen.queryByRole("heading", { name: "Edit Branch" })).not.toBeInTheDocument();
    BRANCHES[1] = { id: 5, name: "Downtown", location: null, phone: null, is_main: false };
  });

  it("alerts the server message when a branch edit is refused", async () => {
    const alertSpy = vi.spyOn(window, "alert").mockImplementation(() => {});
    renderDetail(baseRoutes({ "PUT /tenants/3/branches/5": () => fail(400, "Phone is invalid") }));
    await waitFor(() => rowOf("Downtown"));

    fireEvent.click(within(rowOf("Downtown")).getByRole("button", { name: "Edit" }));
    fireEvent.click(within(dialog("Edit Branch")).getByRole("button", { name: "Save" }));

    await waitFor(() => expect(alertSpy).toHaveBeenCalledWith("Phone is invalid"));
    expect(screen.getByRole("heading", { name: "Edit Branch" })).toBeInTheDocument();
  });

  it("Cancel closes the branch dialog without a request", async () => {
    renderDetail();
    await waitFor(() => rowOf("Downtown"));

    fireEvent.click(screen.getByRole("button", { name: "+ Add Branch" }));
    fireEvent.click(within(dialog("Add Branch")).getByRole("button", { name: "Cancel" }));

    expect(screen.queryByRole("heading", { name: "Add Branch" })).not.toBeInTheDocument();
    expect(api.post).not.toHaveBeenCalled();
  });

  it("clicking the backdrop closes the branch dialog", async () => {
    renderDetail();
    await waitFor(() => rowOf("Downtown"));

    fireEvent.click(screen.getByRole("button", { name: "+ Add Branch" }));
    fireEvent.click(document.querySelector(".tenants-modal"));

    expect(screen.queryByRole("heading", { name: "Add Branch" })).not.toBeInTheDocument();
  });

  it("Delete asks for confirmation and, when confirmed, DELETEs the branch and removes its row", async () => {
    const confirmSpy = vi.spyOn(window, "confirm").mockReturnValue(true);
    renderDetail(
      baseRoutes({
        "DELETE /tenants/3/branches/5": () => ok(null),
      }),
    );
    await waitFor(() => rowOf("Downtown"));

    fireEvent.click(within(rowOf("Downtown")).getByRole("button", { name: "Delete" }));

    await waitFor(() => expect(screen.queryByText("Downtown")).not.toBeInTheDocument());
    expect(confirmSpy).toHaveBeenCalledWith("Delete this branch?");
    expect(api.delete).toHaveBeenCalledWith("/tenants/3/branches/5");
  });

  it("does not DELETE the branch when the confirmation is declined", async () => {
    vi.spyOn(window, "confirm").mockReturnValue(false);
    renderDetail();
    await waitFor(() => rowOf("Downtown"));

    fireEvent.click(within(rowOf("Downtown")).getByRole("button", { name: "Delete" }));

    expect(api.delete).not.toHaveBeenCalled();
    expect(screen.getByText("Downtown")).toBeInTheDocument();
  });

  it("alerts the server message and keeps the row when the branch cannot be deleted", async () => {
    vi.spyOn(window, "confirm").mockReturnValue(true);
    const alertSpy = vi.spyOn(window, "alert").mockImplementation(() => {});
    renderDetail(baseRoutes({ "DELETE /tenants/3/branches/5": () => fail(409, "Branch has open invoices") }));
    await waitFor(() => rowOf("Downtown"));

    fireEvent.click(within(rowOf("Downtown")).getByRole("button", { name: "Delete" }));

    await waitFor(() => expect(alertSpy).toHaveBeenCalledWith("Branch has open invoices"));
    expect(screen.getByText("Downtown")).toBeInTheDocument();
  });

  it("alerts the fallback message when the branch delete fails without a reason", async () => {
    vi.spyOn(window, "confirm").mockReturnValue(true);
    const alertSpy = vi.spyOn(window, "alert").mockImplementation(() => {});
    renderDetail(baseRoutes({ "DELETE /tenants/3/branches/5": () => fail(500) }));
    await waitFor(() => rowOf("Downtown"));

    fireEvent.click(within(rowOf("Downtown")).getByRole("button", { name: "Delete" }));

    await waitFor(() => expect(alertSpy).toHaveBeenCalledWith("Cannot delete main branch or failed."));
  });
});

describe("TenantDetailPage other tabs", () => {
  it("Users tab requests the users and lists username, role, branch, status and created date", async () => {
    renderDetail();
    await waitFor(() => rowOf("Main Store"));

    fireEvent.click(screen.getByRole("button", { name: "Users" }));

    const owner = await waitFor(() => rowOf("ali_owner"));
    expect(api.get).toHaveBeenCalledWith("/tenants/3/users");
    expect(within(owner).getByText("Ali Hassan")).toBeInTheDocument();
    expect(within(owner).getByText("owner")).toBeInTheDocument();
    expect(within(owner).getByText("Main Store")).toBeInTheDocument();
    expect(within(owner).getByText("Active")).toBeInTheDocument();
    expect(within(owner).getByText(new Date(USERS[0].createdAt).toLocaleDateString())).toBeInTheDocument();
    const staff = rowOf("sara_staff");
    expect(within(staff).getAllByText("—")).toHaveLength(3);
    expect(within(staff).getByText("Inactive")).toBeInTheDocument();
  });

  it("Users tab shows the empty message when the store has no users", async () => {
    renderDetail(baseRoutes({ "GET /tenants/3/users": () => ok([]) }));
    await waitFor(() => rowOf("Main Store"));

    fireEvent.click(screen.getByRole("button", { name: "Users" }));

    expect(await screen.findByText("No users found for this store.")).toBeInTheDocument();
  });

  it("Inventory tab requests 100 rows and falls back between item names and dashes", async () => {
    renderDetail();
    await waitFor(() => rowOf("Main Store"));

    fireEvent.click(screen.getByRole("button", { name: "Inventory" }));

    const arabic = await waitFor(() => rowOf("قماش"));
    expect(api.get).toHaveBeenCalledWith("/tenants/3/inventory?limit=100");
    expect(within(arabic).getByText("Silk")).toBeInTheDocument();
    expect(within(arabic).getByText("12.5")).toBeInTheDocument();
    const linen = rowOf("Linen roll");
    expect(within(linen).getByText("Stripe")).toBeInTheDocument();
    expect(within(linen).getAllByText("—")).toHaveLength(2);
    expect(within(linen).getByText("5")).toBeInTheDocument();
  });

  it("Inventory tab shows the empty message when there are no items", async () => {
    renderDetail(baseRoutes({ "GET /tenants/3/inventory?limit=100": () => ok([]) }));
    await waitFor(() => rowOf("Main Store"));

    fireEvent.click(screen.getByRole("button", { name: "Inventory" }));

    expect(await screen.findByText("No inventory items.")).toBeInTheDocument();
  });

  it("Invoices tab requests 50 rows, shows the total with KWD and the customer name or id", async () => {
    renderDetail();
    await waitFor(() => rowOf("Main Store"));

    fireEvent.click(screen.getByRole("button", { name: "Invoices" }));

    const first = await waitFor(() => rowOf("INV-0001"));
    expect(api.get).toHaveBeenCalledWith("/tenants/3/invoices?limit=50");
    expect(within(first).getByText("Noor Ahmad")).toBeInTheDocument();
    expect(within(first).getByText("12.500 KWD")).toBeInTheDocument();
    const second = rowOf("INV-0002");
    expect(within(second).getByText("41")).toBeInTheDocument();
    expect(within(second).getByText("3.000 KWD")).toBeInTheDocument();
    expect(within(second).getByText("—")).toBeInTheDocument();
  });

  it("Invoices tab shows the empty message when there are no invoices", async () => {
    renderDetail(baseRoutes({ "GET /tenants/3/invoices?limit=50": () => ok([]) }));
    await waitFor(() => rowOf("Main Store"));

    fireEvent.click(screen.getByRole("button", { name: "Invoices" }));

    expect(await screen.findByText("No invoices.")).toBeInTheDocument();
  });

  it("Customers tab requests 100 rows and shows the type or a dash", async () => {
    renderDetail();
    await waitFor(() => rowOf("Main Store"));

    fireEvent.click(screen.getByRole("button", { name: "Customers" }));

    const noor = await waitFor(() => rowOf("55512345"));
    expect(api.get).toHaveBeenCalledWith("/tenants/3/customers?limit=100");
    expect(within(noor).getByText("walk-in")).toBeInTheDocument();
    expect(within(rowOf("55500000")).getByText("—")).toBeInTheDocument();
  });

  it("Customers tab shows the empty message when there are no customers", async () => {
    renderDetail(baseRoutes({ "GET /tenants/3/customers?limit=100": () => ok([]) }));
    await waitFor(() => rowOf("Main Store"));

    fireEvent.click(screen.getByRole("button", { name: "Customers" }));

    expect(await screen.findByText("No customers.")).toBeInTheDocument();
  });

  it("switching back to Branches reloads the branch list", async () => {
    renderDetail();
    await waitFor(() => rowOf("Main Store"));
    fireEvent.click(screen.getByRole("button", { name: "Users" }));
    await waitFor(() => rowOf("ali_owner"));
    const before = api.get.mock.calls.filter(([url]) => url === "/tenants/3/branches").length;

    fireEvent.click(screen.getByRole("button", { name: "Branches" }));

    await waitFor(() =>
      expect(api.get.mock.calls.filter(([url]) => url === "/tenants/3/branches").length).toBe(before + 1),
    );
    expect(rowOf("Main Store")).toBeInTheDocument();
  });

  it("shows the server error when a tab's data fails to load, not an empty-looking list", async () => {
    // TenantDetailPage.jsx:59-60 and the other tab loaders: .catch(() => setUsers([])) makes a 500 look like "No users found".
    renderDetail(baseRoutes({ "GET /tenants/3/users": () => fail(503, "Users service unavailable") }));
    await waitFor(() => rowOf("Main Store"));

    fireEvent.click(screen.getByRole("button", { name: "Users" }));

    expect(await screen.findByText("Users service unavailable")).toBeInTheDocument();
    expect(screen.queryByText("No users found for this store.")).not.toBeInTheDocument();
  });
});
