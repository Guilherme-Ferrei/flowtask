import { afterEach, describe, expect, it, vi } from "vitest";
import { api, clearTokens, post, setTokens } from "./api";
afterEach(() => {
  clearTokens();
  vi.restoreAllMocks();
});
describe("API session handling", () => {
  it("attaches bearer authorization and parses real response shape", async () => {
    setTokens({ access: "access-test", refresh: "refresh-test" });
    const fetcher = vi
      .spyOn(globalThis, "fetch")
      .mockResolvedValue(
        new Response(JSON.stringify({ id: "project" }), { status: 200 }),
      );
    expect(await api("/projects/")).toEqual({ id: "project" });
    expect(
      new Headers(fetcher.mock.calls[0][1]?.headers).get("Authorization"),
    ).toBe("Bearer access-test");
  });
  it("rotates a refresh token and retries an expired access token", async () => {
    setTokens({ access: "expired", refresh: "old-refresh" });
    const fetcher = vi
      .spyOn(globalThis, "fetch")
      .mockResolvedValueOnce(new Response("{}", { status: 401 }))
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({ access: "new-access", refresh: "new-refresh" }),
        ),
      )
      .mockResolvedValueOnce(new Response(JSON.stringify({ name: "Project" })));
    expect(await api("/projects/")).toEqual({ name: "Project" });
    expect(fetcher).toHaveBeenCalledTimes(3);
    expect(sessionStorage.getItem("flowtask.refresh")).toBe("new-refresh");
  });
  it("returns validation errors to the user", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValue(
      new Response(JSON.stringify({ name: ["Este campo é obrigatório."] }), {
        status: 400,
      }),
    );
    await expect(post("/projects/", {})).rejects.toThrow(
      "name: Este campo é obrigatório.",
    );
  });
  it("clears invalid refresh sessions", async () => {
    setTokens({ access: "expired", refresh: "revoked" });
    vi.spyOn(globalThis, "fetch").mockResolvedValue(
      new Response("{}", { status: 401 }),
    );
    await expect(api("/projects/")).rejects.toThrow();
    expect(sessionStorage.getItem("flowtask.refresh")).toBeNull();
  });
});
