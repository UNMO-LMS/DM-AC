import { afterEach, beforeEach, describe, expect, it, jest } from "@jest/globals";

const mockResolveListRecipients = jest.fn(async (_type: string) => ({
  to: [] as string[],
  cc: [] as string[],
  source: "db" as const,
  seeded: true,
}));
const mockIsEmailTypeEnabled = jest.fn(async () => ({
  enabled: true,
  reason: null as string | null,
}));
const mockGetSandboxRedirectConfig = jest.fn(async () => ({
  enabled: false,
  email: null as string | null,
}));
const mockWriteEmailLog = jest.fn(async (_entry?: unknown) => undefined);
const mockInsert = jest.fn(async (_row?: unknown) => undefined);
const mockEventInsert = jest.fn(async (_row?: unknown) => undefined);

jest.mock("../config/loadEnv", () => ({ loadEnv: jest.fn() }));

jest.mock("../services/emailPolicy.service", () => ({
  resolveListRecipients: (...args: unknown[]) => (mockResolveListRecipients as any)(...args),
  isEmailTypeEnabled: (...args: unknown[]) => (mockIsEmailTypeEnabled as any)(...args),
  writeEmailLog: (...args: unknown[]) => (mockWriteEmailLog as any)(...args),
  getSandboxRedirectConfig: (...args: unknown[]) => (mockGetSandboxRedirectConfig as any)(...args),
}));

jest.mock("../config/data-source", () => ({
  AppDataSource: {
    isInitialized: true,
    getRepository: jest.fn((entity: { name?: string }) => ({
      insert: (...args: unknown[]) =>
        entity?.name === "EmailEventDedupe"
          ? (mockEventInsert as any)(...args)
          : (mockInsert as any)(...args),
    })),
  },
}));

jest.mock("../entity/EmailSendDedupe", () => ({
  EmailSendDedupe: class EmailSendDedupe {},
}));

jest.mock("../entity/EmailEventDedupe", () => ({
  EmailEventDedupe: class EmailEventDedupe {},
}));

describe("sendMailSafe", () => {
  const originalEnv = { ...process.env };
  let fetchMock: jest.Mock;

  beforeEach(() => {
    jest.resetModules();
    jest.clearAllMocks();
    process.env = { ...originalEnv };
    process.env.NODE_ENV = "development";
    process.env.EMAIL_TEST_RECIPIENT = "hamzaparvaiz200227@gmail.com";
    process.env.RESEND_API_KEY = "re_test_key";
    process.env.MAIL_FROM = "noreply@example.com";
    delete process.env.SMTP_HOST;
    delete process.env.SMTP_USER;

    mockResolveListRecipients.mockResolvedValue({
      to: [],
      cc: [],
      source: "db",
      seeded: true,
    });
    mockIsEmailTypeEnabled.mockResolvedValue({ enabled: true, reason: null });
    mockWriteEmailLog.mockResolvedValue(undefined);
    mockGetSandboxRedirectConfig.mockResolvedValue({ enabled: false, email: null });
    mockInsert.mockResolvedValue(undefined);
    mockEventInsert.mockResolvedValue(undefined);

    fetchMock = jest.fn(async () => ({
      ok: true,
      status: 200,
      json: async () => ({ id: "email_test" }),
      text: async () => "",
    })) as any;
    (global as any).fetch = fetchMock;
  });

  afterEach(() => {
    process.env = { ...originalEnv };
  });

  function loadMailer() {
    return require("../config/mailer") as typeof import("../config/mailer");
  }

  function lastSentLog(): { to?: string[]; status?: string } | undefined {
    return mockWriteEmailLog.mock.calls
      .map((c) => c[0] as { to?: string[]; status?: string })
      .find((e) => e?.status === "sent");
  }

  function lastResendBody(): { to?: string[]; cc?: string[]; subject?: string } {
    const call = fetchMock.mock.calls.find((c) => String(c[0]).includes("resend.com")) as
      | [string, { body?: string }]
      | undefined;
    expect(call).toBeTruthy();
    return JSON.parse(String(call![1].body));
  }

  it("keeps caller to when policy has a larger list (no To/CC merge)", async () => {
    mockResolveListRecipients.mockResolvedValue({
      to: ["a@x", "b@x", "c@x"],
      cc: ["cc@x"],
      source: "db",
      seeded: true,
    });
    const { sendMailSafe } = loadMailer();
    const ok = await sendMailSafe(
      { to: "a@x", subject: "Brief", html: "<p>x</p>" },
      "daily_admin_brief"
    );
    expect(ok).toBe(true);
    expect(mockResolveListRecipients).not.toHaveBeenCalled();
    const body = lastResendBody();
    expect(body.to).toEqual(["hamzaparvaiz200227@gmail.com"]);
    expect(body.cc).toBeUndefined();
    expect(String(body.subject)).toContain("a@x");
    expect(lastSentLog()?.to).toEqual(["hamzaparvaiz200227@gmail.com"]);
  });

  it("fills empty to from policy (single email path)", async () => {
    mockResolveListRecipients.mockResolvedValue({
      to: ["a@x", "b@x", "c@x"],
      cc: ["cc@x"],
      source: "db",
      seeded: true,
    });
    const { sendMailSafe } = loadMailer();
    const ok = await sendMailSafe({ subject: "List", html: "<p>x</p>" }, "daily_admin_brief");
    expect(ok).toBe(true);
    expect(mockResolveListRecipients).toHaveBeenCalledWith("daily_admin_brief");
    expect(mockInsert).toHaveBeenCalledTimes(3);
    const body = lastResendBody();
    expect(body.to).toEqual(["hamzaparvaiz200227@gmail.com"]);
    expect(String(body.subject)).toMatch(/a@x/);
  });

  it("login_logout unchanged: no policy merge, no send-once claim", async () => {
    mockResolveListRecipients.mockResolvedValue({
      to: ["staff1@x", "staff2@x"],
      cc: [],
      source: "db",
      seeded: true,
    });
    const { sendMailSafe } = loadMailer();
    const ok = await sendMailSafe(
      { to: "user@company.com", subject: "Login", html: "<p>hi</p>" },
      "login_logout"
    );
    expect(ok).toBe(true);
    expect(mockResolveListRecipients).not.toHaveBeenCalled();
    expect(mockInsert).not.toHaveBeenCalled();
    const body = lastResendBody();
    expect(body.to).toEqual(["hamzaparvaiz200227@gmail.com"]);
  });

  it("redirect only when EMAIL_TEST_RECIPIENT is explicitly set", async () => {
    process.env.NODE_ENV = "development";
    delete process.env.EMAIL_TEST_RECIPIENT;
    const { sendMailSafe, shouldRedirectOutboundToTestRecipient } = loadMailer();
    expect(shouldRedirectOutboundToTestRecipient()).toBe(false);
    await sendMailSafe(
      { to: "real.staff@example.com", subject: "X", html: "<p>x</p>" },
      "quotation"
    );
    const body = lastResendBody();
    expect(body.to).toEqual(["real.staff@example.com"]);
  });

  it("with EMAIL_TEST_RECIPIENT set, sends only to that address", async () => {
    process.env.NODE_ENV = "development";
    process.env.EMAIL_TEST_RECIPIENT = "hamzaparvaiz200227@gmail.com";
    const { sendMailSafe, shouldRedirectOutboundToTestRecipient, resolveEmailTestRecipient } =
      loadMailer();
    expect(shouldRedirectOutboundToTestRecipient()).toBe(true);
    expect(resolveEmailTestRecipient()).toBe("hamzaparvaiz200227@gmail.com");
    await sendMailSafe(
      { to: "real.staff@example.com", subject: "X", html: "<p>x</p>" },
      "quotation"
    );
    expect(lastResendBody().to).toEqual(["hamzaparvaiz200227@gmail.com"]);
  });

  it("production never redirects even if EMAIL_TEST_RECIPIENT is set", async () => {
    process.env.NODE_ENV = "production";
    process.env.EMAIL_TEST_RECIPIENT = "hamzaparvaiz200227@gmail.com";
    const { sendMailSafe, shouldRedirectOutboundToTestRecipient } = loadMailer();
    expect(shouldRedirectOutboundToTestRecipient()).toBe(false);
    await sendMailSafe(
      { to: "user@company.com", subject: "Prod", html: "<p>x</p>" },
      "login_logout"
    );
    expect(lastResendBody().to).toEqual(["user@company.com"]);
  });

  it("second digest send same type/recipient/day is already_sent", async () => {
    mockInsert
      .mockResolvedValueOnce(undefined)
      .mockRejectedValueOnce(Object.assign(new Error("dup"), { code: "ER_DUP_ENTRY" }));

    const { sendMailSafe } = loadMailer();
    const first = await sendMailSafe(
      { to: "a@x", subject: "Brief 1", html: "<p>1</p>" },
      "daily_admin_brief"
    );
    const second = await sendMailSafe(
      { to: "a@x", subject: "Brief 2", html: "<p>2</p>" },
      "daily_admin_brief"
    );

    expect(first).toBe(true);
    expect(second).toBe(false);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const already = mockWriteEmailLog.mock.calls
      .map((c) => c[0] as any)
      .find((e) => e?.status === "already_sent");
    expect(already?.skipReason).toBe("already_sent");
    expect(already?.to).toEqual(["a@x"]);
  });

  it("suppresses duplicate event email within 1-minute cooldown", async () => {
    mockEventInsert
      .mockResolvedValueOnce(undefined)
      .mockRejectedValueOnce(Object.assign(new Error("dup"), { code: "ER_DUP_ENTRY" }));

    const { sendMailSafe } = loadMailer();
    const first = await sendMailSafe(
      { to: "admin@x", subject: "PO #101 Approved", html: "<p>Approved</p>" },
      "purchase_order"
    );
    const second = await sendMailSafe(
      { to: "admin@x", subject: "PO #101 Approved", html: "<p>Approved</p>" },
      "purchase_order"
    );

    expect(first).toBe(true);
    expect(second).toBe(false);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const already = mockWriteEmailLog.mock.calls
      .map((c) => c[0] as any)
      .find((e) => e?.status === "already_sent");
    expect(already?.skipReason).toBe("event_cooldown");
    expect(already?.to).toEqual(["admin@x"]);
  });

  it("allows duplicate event email when allowDuplicate is true", async () => {
    const { sendMailSafe } = loadMailer();
    const first = await sendMailSafe(
      { to: "admin@x", subject: "Quote #1", html: "<p>Q1</p>", allowDuplicate: true },
      "quotation"
    );
    const second = await sendMailSafe(
      { to: "admin@x", subject: "Quote #1", html: "<p>Q1</p>", allowDuplicate: true },
      "quotation"
    );

    expect(first).toBe(true);
    expect(second).toBe(true);
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(mockEventInsert).not.toHaveBeenCalled();
  });

  it("computes different fingerprints for different event subjects or dedupeKeys", () => {
    const { computeEventFingerprint } = loadMailer();
    const h1 = computeEventFingerprint("quotation", { subject: "Q1", html: "<p>a</p>" });
    const h2 = computeEventFingerprint("quotation", { subject: "Q2", html: "<p>a</p>" });
    const h3 = computeEventFingerprint("quotation", { dedupeKey: "q-1" });
    const h4 = computeEventFingerprint("quotation", { dedupeKey: "q-2" });

    expect(h1).not.toBe(h2);
    expect(h3).not.toBe(h4);
  });

  it("fails closed on digest send when dedupe DB throws non-duplicate error", async () => {
    mockInsert.mockRejectedValueOnce(new Error("ER_LOCK_WAIT_TIMEOUT"));

    const { sendMailSafe } = loadMailer();
    const ok = await sendMailSafe(
      { to: "admin@x", subject: "Daily Brief", html: "<p>Brief</p>" },
      "daily_admin_brief"
    );

    expect(ok).toBe(false);
    expect(fetchMock).not.toHaveBeenCalled();
    const skipped = mockWriteEmailLog.mock.calls
      .map((c) => c[0] as any)
      .find((e) => e?.status === "skipped");
    expect(skipped?.skipReason).toBe("dedupe_unavailable");
    expect(skipped?.to).toEqual(["admin@x"]);
  });

  it("redirects outbound mail to DB sandbox email when sandbox mode is enabled", async () => {
    delete process.env.EMAIL_TEST_RECIPIENT;
    process.env.NODE_ENV = "production";
    mockGetSandboxRedirectConfig.mockResolvedValue({
      enabled: true,
      email: "sandbox@company.com",
    });

    const { sendMailSafe } = loadMailer();
    const ok = await sendMailSafe(
      { to: "customer@client.com", cc: "sales@company.com", subject: "Quote #99", html: "<p>Q</p>" },
      "quotation"
    );

    expect(ok).toBe(true);
    const body = lastResendBody();
    expect(body.to).toEqual(["sandbox@company.com"]);
    expect(body.cc).toBeUndefined();
    expect(body.subject).toContain("[SANDBOX intended: customer@client.com]");
  });
});