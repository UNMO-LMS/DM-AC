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
const mockWriteEmailLog = jest.fn(async (_entry?: unknown) => undefined);
const mockInsert = jest.fn(async (_row?: unknown) => undefined);

jest.mock("../config/loadEnv", () => ({ loadEnv: jest.fn() }));

jest.mock("../services/emailPolicy.service", () => ({
  resolveListRecipients: (...args: unknown[]) => (mockResolveListRecipients as any)(...args),
  isEmailTypeEnabled: (...args: unknown[]) => (mockIsEmailTypeEnabled as any)(...args),
  writeEmailLog: (...args: unknown[]) => (mockWriteEmailLog as any)(...args),
}));

jest.mock("../config/data-source", () => ({
  AppDataSource: {
    isInitialized: true,
    getRepository: jest.fn(() => ({
      insert: (...args: unknown[]) => (mockInsert as any)(...args),
    })),
  },
}));

jest.mock("../entity/EmailSendDedupe", () => ({
  EmailSendDedupe: class EmailSendDedupe {},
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
    mockInsert.mockResolvedValue(undefined);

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
});