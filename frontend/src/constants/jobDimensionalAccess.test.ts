import { describe, expect, it } from "vitest";
import { canAccessJobDimensional } from "./jobDimensionalAccess";

describe("canAccessJobDimensional", () => {
  it("is not gated by job lifecycle (subcontract, free-issue, etc.)", () => {
    /** Tab visibility in JobDetail is `canAccessJobDimensional(role)` only — no sourceType check. */
    expect(canAccessJobDimensional("director")).toBe(true);
  });

  it("allows director and admin only", () => {
    expect(canAccessJobDimensional("director")).toBe(true);
    expect(canAccessJobDimensional("admin")).toBe(true);
    expect(canAccessJobDimensional("machinist")).toBe(false);
    expect(canAccessJobDimensional("accountant")).toBe(false);
    expect(canAccessJobDimensional(null)).toBe(false);
    expect(canAccessJobDimensional(undefined)).toBe(false);
  });
});
