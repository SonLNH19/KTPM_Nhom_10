import { afterEach, describe, expect, it } from "vitest";
import { getAuthToken, setAuthToken } from "./authToken";

describe("tab-scoped authentication token", () => {
  afterEach(() => window.sessionStorage.clear());

  it("stores the token in session storage so it survives a reload in this tab", () => {
    setAuthToken("tab-one-token");
    expect(getAuthToken()).toBe("tab-one-token");
    expect(window.sessionStorage.getItem("thread-theory-access-token")).toBe(
      "tab-one-token",
    );
  });

  it("removes only this tab's token on logout", () => {
    setAuthToken("tab-one-token");
    setAuthToken(null);
    expect(getAuthToken()).toBeNull();
  });
});
