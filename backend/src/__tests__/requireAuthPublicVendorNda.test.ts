import { requireAuth } from "../middlewares/requireAuth";

function runRequireAuth(originalUrl: string): Promise<"next" | string> {
  return new Promise((resolve) => {
    const req = {
      originalUrl,
      baseUrl: "/app",
      url: originalUrl.replace(/^\/app/, "") || "/",
      cookies: {},
      method: "GET",
      headers: {},
    } as any;
    const res = {
      redirect: (url: string) => resolve(url),
      status: () => ({
        json: () => resolve("401"),
      }),
      clearCookie: () => {},
    } as any;
    void requireAuth(req, res, () => resolve("next"));
  });
}

describe("requireAuth public vendor NDA shell", () => {
  it("allows /app/vendor-nda/:token without a session", async () => {
    const result = await runRequireAuth("/app/vendor-nda/test-token_abc");
    expect(result).toBe("next");
  });

  it("still redirects unauthenticated dashboard visits to login", async () => {
    const result = await runRequireAuth("/app/dashboard");
    expect(result).toBe("/app/login");
  });
});