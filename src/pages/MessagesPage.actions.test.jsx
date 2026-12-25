import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, fireEvent, waitFor, within } from "@testing-library/react";
import { MemoryRouter, Routes, Route, useLocation } from "react-router-dom";
import MessagesPage from "./MessagesPage";
import { api } from "../api/axios";
import { stubApi, ok, fail, pending } from "../test/apiStub";

vi.mock("../api/axios", async () => {
  const { apiMock } = await import("../test/apiStub");
  return { api: apiMock() };
});

const MSG_NEW = {
  id: 21,
  name: "Noor Ahmad",
  contact: "noor@example.com",
  message: "نام فروشگاه: Noor Silk\nWe want a store",
  status: "new",
  created_at: "2026-12-20T08:30:00.000Z",
};

const MSG_READ = {
  id: 22,
  name: "Layla",
  contact: "55500000",
  message: "Please call me back",
  status: "read",
  created_at: null,
};

let messages;

function LocationProbe() {
  const location = useLocation();
  return <p data-testid="location">{location.pathname + location.search}</p>;
}

function renderMessages() {
  return render(
    <MemoryRouter initialEntries={["/messages"]}>
      <Routes>
        <Route path="/messages" element={<MessagesPage />} />
        <Route path="/tenants" element={<LocationProbe />} />
      </Routes>
    </MemoryRouter>,
  );
}

function cardOf(name) {
  return screen.getByText(name).closest("article");
}

function stubList() {
  stubApi(api, {
    "GET /contact-messages": () => ok(messages.map((m) => ({ ...m }))),
  });
}

beforeEach(() => {
  vi.clearAllMocks();
  messages = [{ ...MSG_NEW }, { ...MSG_READ }];
  stubList();
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe("MessagesPage load and refresh", () => {
  it("shows Loading messages while the first request is pending", () => {
    api.get.mockImplementation(() => pending());
    renderMessages();

    expect(screen.getByText("Loading messages...")).toBeInTheDocument();
  });

  it("renders every message with its status, sender, contact link and text", async () => {
    renderMessages();

    const card = await waitFor(() => cardOf("Noor Ahmad"));
    expect(api.get).toHaveBeenCalledWith("/contact-messages");
    expect(within(card).getByText("NEW")).toBeInTheDocument();
    expect(within(card).getByRole("link", { name: "noor@example.com" })).toHaveAttribute("href", "mailto:noor@example.com");
    expect(within(card).getByText(/We want a store/)).toBeInTheDocument();
    const read = cardOf("Layla");
    expect(within(read).getByText("READ")).toBeInTheDocument();
    expect(within(read).getByRole("link", { name: "55500000" })).toHaveAttribute("href", "tel:55500000");
    expect(within(read).getByText("Recently")).toBeInTheDocument();
  });

  it("shows the empty message when there are no messages", async () => {
    messages = [];
    renderMessages();

    expect(await screen.findByText("No messages found in this view.")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "All (0)" })).toBeInTheDocument();
  });

  it("shows the server message when the list cannot be loaded", async () => {
    api.get.mockImplementation(() => fail(503, "Messages service down"));
    renderMessages();

    expect(await screen.findByText("Messages service down")).toBeInTheDocument();
    expect(screen.getByText("No messages found in this view.")).toBeInTheDocument();
  });

  it("shows the fallback message when the list fails without a reason", async () => {
    api.get.mockImplementation(() => fail(500));
    renderMessages();

    expect(await screen.findByText("Failed to load messages.")).toBeInTheDocument();
  });

  it("Refresh requests the list again and disables itself while loading", async () => {
    renderMessages();
    await waitFor(() => cardOf("Noor Ahmad"));
    api.get.mockImplementation(() => pending());

    fireEvent.click(screen.getByRole("button", { name: "Refresh" }));

    const busy = await screen.findByRole("button", { name: "Refreshing..." });
    expect(busy).toBeDisabled();
    expect(api.get).toHaveBeenCalledTimes(2);
  });

  it("Refresh shows messages that arrived since the last load", async () => {
    renderMessages();
    await waitFor(() => cardOf("Noor Ahmad"));
    messages.push({ id: 30, name: "New Lead", contact: "66600000", message: "hi", status: "new", created_at: null });

    fireEvent.click(screen.getByRole("button", { name: "Refresh" }));

    expect(await screen.findByText("New Lead")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "All (3)" })).toBeInTheDocument();
  });
});

describe("MessagesPage filters", () => {
  it("shows the counts on each filter (all, new, read)", async () => {
    renderMessages();
    await waitFor(() => cardOf("Noor Ahmad"));

    expect(screen.getByRole("button", { name: "All (2)" })).toHaveClass("filter-tab--active");
    expect(screen.getByRole("button", { name: "New (1)" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Read (1)" })).toBeInTheDocument();
  });

  it("New shows only new messages", async () => {
    renderMessages();
    await waitFor(() => cardOf("Noor Ahmad"));

    fireEvent.click(screen.getByRole("button", { name: "New (1)" }));

    expect(screen.getByRole("button", { name: "New (1)" })).toHaveClass("filter-tab--active");
    expect(screen.getByText("Noor Ahmad")).toBeInTheDocument();
    expect(screen.queryByText("Layla")).not.toBeInTheDocument();
  });

  it("Read shows only read messages", async () => {
    renderMessages();
    await waitFor(() => cardOf("Noor Ahmad"));

    fireEvent.click(screen.getByRole("button", { name: "Read (1)" }));

    expect(screen.queryByText("Noor Ahmad")).not.toBeInTheDocument();
    expect(screen.getByText("Layla")).toBeInTheDocument();
  });

  it("the empty message appears when the chosen filter has nothing", async () => {
    messages = [{ ...MSG_READ }];
    renderMessages();
    await waitFor(() => cardOf("Layla"));

    fireEvent.click(screen.getByRole("button", { name: "New (0)" }));

    expect(screen.getByText("No messages found in this view.")).toBeInTheDocument();
  });

  it("All brings every message back", async () => {
    renderMessages();
    await waitFor(() => cardOf("Noor Ahmad"));
    fireEvent.click(screen.getByRole("button", { name: "Read (1)" }));

    fireEvent.click(screen.getByRole("button", { name: "All (2)" }));

    expect(screen.getByText("Noor Ahmad")).toBeInTheDocument();
    expect(screen.getByText("Layla")).toBeInTheDocument();
  });
});

describe("MessagesPage mark read / new", () => {
  it("Mark Read PATCHes the status to read and flips the badge and button", async () => {
    api.patch.mockImplementation(() => {
      messages[0] = { ...messages[0], status: "read" };
      return ok({});
    });
    renderMessages();
    const card = await waitFor(() => cardOf("Noor Ahmad"));

    fireEvent.click(within(card).getByRole("button", { name: "Mark Read" }));

    expect(await within(card).findByRole("button", { name: "Mark New" })).toBeInTheDocument();
    expect(within(card).getByText("READ")).toBeInTheDocument();
    expect(api.patch).toHaveBeenCalledWith("/contact-messages/21", { status: "read" });
  });

  it("Mark New PATCHes the status to new", async () => {
    api.patch.mockImplementation(() => {
      messages[1] = { ...messages[1], status: "new" };
      return ok({});
    });
    renderMessages();
    const card = await waitFor(() => cardOf("Layla"));

    fireEvent.click(within(card).getByRole("button", { name: "Mark New" }));

    expect(await within(card).findByText("NEW")).toBeInTheDocument();
    expect(api.patch).toHaveBeenCalledWith("/contact-messages/22", { status: "new" });
  });

  it("alerts the server message and keeps the status when the update fails", async () => {
    const alertSpy = vi.spyOn(window, "alert").mockImplementation(() => {});
    api.patch.mockImplementation(() => fail(500, "Status update rejected"));
    renderMessages();
    const card = await waitFor(() => cardOf("Noor Ahmad"));

    fireEvent.click(within(card).getByRole("button", { name: "Mark Read" }));

    await waitFor(() => expect(alertSpy).toHaveBeenCalledWith("Status update rejected"));
    expect(within(card).getByRole("button", { name: "Mark Read" })).toBeInTheDocument();
  });

  it("alerts the fallback message when the update fails without a reason", async () => {
    const alertSpy = vi.spyOn(window, "alert").mockImplementation(() => {});
    api.patch.mockImplementation(() => fail(500));
    renderMessages();
    const card = await waitFor(() => cardOf("Noor Ahmad"));

    fireEvent.click(within(card).getByRole("button", { name: "Mark Read" }));

    await waitFor(() => expect(alertSpy).toHaveBeenCalledWith("Failed to update status."));
  });
});

describe("MessagesPage delete", () => {
  it("asks first and, when confirmed, DELETEs the message and removes its card", async () => {
    const confirmSpy = vi.spyOn(window, "confirm").mockReturnValue(true);
    api.delete.mockImplementation(() => ok(null));
    renderMessages();
    const card = await waitFor(() => cardOf("Noor Ahmad"));

    fireEvent.click(within(card).getByRole("button", { name: "Delete" }));

    await waitFor(() => expect(screen.queryByText("Noor Ahmad")).not.toBeInTheDocument());
    expect(confirmSpy).toHaveBeenCalledWith("Are you sure you want to delete this message?");
    expect(api.delete).toHaveBeenCalledTimes(1);
    expect(api.delete).toHaveBeenCalledWith("/contact-messages/21");
    expect(screen.getByText("Layla")).toBeInTheDocument();
  });

  it("does nothing when the confirmation is declined", async () => {
    vi.spyOn(window, "confirm").mockReturnValue(false);
    renderMessages();
    const card = await waitFor(() => cardOf("Noor Ahmad"));

    fireEvent.click(within(card).getByRole("button", { name: "Delete" }));

    expect(api.delete).not.toHaveBeenCalled();
    expect(screen.getByText("Noor Ahmad")).toBeInTheDocument();
  });

  it("alerts the server message and keeps the card when deletion fails", async () => {
    vi.spyOn(window, "confirm").mockReturnValue(true);
    const alertSpy = vi.spyOn(window, "alert").mockImplementation(() => {});
    api.delete.mockImplementation(() => fail(409, "Message is linked to a store"));
    renderMessages();
    const card = await waitFor(() => cardOf("Noor Ahmad"));

    fireEvent.click(within(card).getByRole("button", { name: "Delete" }));

    await waitFor(() => expect(alertSpy).toHaveBeenCalledWith("Message is linked to a store"));
    expect(screen.getByText("Noor Ahmad")).toBeInTheDocument();
  });

  it("alerts the fallback message when deletion fails without a reason", async () => {
    vi.spyOn(window, "confirm").mockReturnValue(true);
    const alertSpy = vi.spyOn(window, "alert").mockImplementation(() => {});
    api.delete.mockImplementation(() => fail(500));
    renderMessages();
    const card = await waitFor(() => cardOf("Noor Ahmad"));

    fireEvent.click(within(card).getByRole("button", { name: "Delete" }));

    await waitFor(() => expect(alertSpy).toHaveBeenCalledWith("Failed to delete message."));
  });
});

describe("MessagesPage + Create Store", () => {
  it("opens tenant creation with owner, phone and the store name taken from the message", async () => {
    renderMessages();
    const card = await waitFor(() => cardOf("Noor Ahmad"));

    fireEvent.click(within(card).getByRole("button", { name: "+ Create Store" }));

    const location = await screen.findByTestId("location");
    const params = new URLSearchParams(location.textContent.split("?")[1]);
    expect(location.textContent.startsWith("/tenants?")).toBe(true);
    expect(params.get("owner")).toBe("Noor Ahmad");
    expect(params.get("phone")).toBe("noor@example.com");
    expect(params.get("store")).toBe("Noor Silk");
  });

  it("omits the store param when the message has no store name line", async () => {
    renderMessages();
    const card = await waitFor(() => cardOf("Layla"));

    fireEvent.click(within(card).getByRole("button", { name: "+ Create Store" }));

    const location = await screen.findByTestId("location");
    const params = new URLSearchParams(location.textContent.split("?")[1]);
    expect(params.get("owner")).toBe("Layla");
    expect(params.get("phone")).toBe("55500000");
    expect(params.has("store")).toBe(false);
  });
});
