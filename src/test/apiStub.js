import { vi } from "vitest";

// Test helpers for the mocked api module (the network boundary).
// Routes are keyed "METHOD /url" (query string included) and map to a function
// returning a promise. Any call without a route rejects, so a stray request fails the test.

export function ok(data) {
  return Promise.resolve({ data: { success: true, data } });
}

export function fail(status, message) {
  const err = new Error(message ?? `Request failed with status code ${status}`);
  err.response = { status, data: message === undefined ? {} : { message } };
  return Promise.reject(err);
}

export function networkDown() {
  return Promise.reject(new Error("Network Error"));
}

export function pending() {
  return new Promise(() => {});
}

export function stubApi(api, routes) {
  for (const method of ["get", "post", "put", "patch", "delete"]) {
    api[method].mockImplementation((url, body) => {
      const key = `${method.toUpperCase()} ${url}`;
      const handler = routes[key];
      if (!handler) return Promise.reject(new Error(`Unexpected API call: ${key}`));
      return handler(body);
    });
  }
}

export function apiMock() {
  return {
    get: vi.fn(),
    post: vi.fn(),
    put: vi.fn(),
    patch: vi.fn(),
    delete: vi.fn(),
  };
}
