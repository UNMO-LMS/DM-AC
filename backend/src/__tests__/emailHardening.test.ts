import { afterEach, beforeEach, describe, expect, it, jest } from "@jest/globals";

describe("Email Hardening: Multi-admin allowlist", () => {
  const originalEnv = { ...process.env };

  beforeEach(() => {
    jest.resetModules();
    process.env = { ...originalEnv };
    delete process.env.EMAIL_SETTINGS_ADMIN_EMAIL;
    delete process.env.EMAIL_SETTINGS_ADMIN_EMAILS;
  });

  afterEach(() => {
    process.env = { ...originalEnv };
  });

  it("denies everyone when EMAIL_SETTINGS_ADMIN_EMAIL is empty", () => {
    const { isEmailSettingsAdmin } = require("../middlewares/requireEmailSettingsAdmin");
    expect(isEmailSettingsAdmin("tabinnoor2@gmail.com")).toBe(false);
    expect(isEmailSettingsAdmin("")).toBe(false);
    expect(isEmailSettingsAdmin(null)).toBe(false);
  });

  it("supports comma-separated EMAIL_SETTINGS_ADMIN_EMAIL allowlist (case-insensitive)", () => {
    process.env.EMAIL_SETTINGS_ADMIN_EMAIL =
      "fahadm@strategic-innovations.co.uk, tabinnoor2@gmail.com ; admin@ampracore.com";
    const {
      isEmailSettingsAdmin,
      getEmailSettingsAdminAllowlist,
    } = require("../middlewares/requireEmailSettingsAdmin");

    expect(getEmailSettingsAdminAllowlist()).toEqual([
      "fahadm@strategic-innovations.co.uk",
      "tabinnoor2@gmail.com",
      "admin@ampracore.com",
    ]);
    expect(isEmailSettingsAdmin("TABINNOOR2@GMAIL.COM")).toBe(true);
    expect(isEmailSettingsAdmin("fahadm@strategic-innovations.co.uk")).toBe(true);
    expect(isEmailSettingsAdmin("random@company.com")).toBe(false);
  });
});

describe("Email Hardening: Cron schedule & manual digest runner", () => {
  const mockIsEmailTypeEnabled = jest.fn(async () => ({
    enabled: true,
    reason: null as string | null,
  }));
  const mockWriteSecurityAudit = jest.fn(async () => undefined);
  const mockSendDailyAdminBrief = jest.fn(async () => undefined);

  beforeEach(() => {
    jest.resetModules();
    jest.clearAllMocks();
    jest.doMock("../services/emailPolicy.service", () => ({
      isEmailTypeEnabled: (...args: unknown[]) => (mockIsEmailTypeEnabled as any)(...args),
    }));
    jest.doMock("../services/securityAuditService", () => ({
      writeSecurityAudit: (...args: unknown[]) => (mockWriteSecurityAudit as any)(...args),
    }));
    jest.doMock("../cron/dailyAdminBrief.cron", () => ({
      sendDailyAdminBrief: (...args: unknown[]) => (mockSendDailyAdminBrief as any)(...args),
    }));
    jest.doMock("../cron/dailyCalendarSummary.cron", () => ({
      sendDailyCalendarSummary: jest.fn(async () => undefined),
      sendEndOfDayReminder: jest.fn(async () => undefined),
    }));
    jest.doMock("../cron/weeklyOverviewReport.cron", () => ({
      sendWeeklyOverviewReportCron: jest.fn(async () => undefined),
    }));
    jest.doMock("../cron/weeklyTeamHoursReport.cron", () => ({
      sendWeeklyTeamHoursReport: jest.fn(async () => undefined),
    }));
  });

  it("computes next run ISO timestamp for daily and weekly crons in Europe/London", () => {
    const { computeNextCronRun } = require("../services/emailSchedule.service");
    const base = new Date("2026-12-15T05:00:00Z");
    const nextDaily = computeNextCronRun("0 6 * * *", "Europe/London", base);
    expect(nextDaily).toBe("2026-12-15T06:00:00.000Z");

    const nextWeekly = computeNextCronRun("0 7 * * 1", "Europe/London", base);
    expect(nextWeekly).toBeTruthy();
    expect(new Date(nextWeekly!).getUTCDay()).toBe(1); // Monday
  });

  it("blocks runDigestNow when email type is disabled", async () => {
    mockIsEmailTypeEnabled.mockResolvedValueOnce({
      enabled: false,
      reason: "daily_admin_brief=false",
    });
    const { runDigestNow } = require("../services/emailSchedule.service");
    const res = await runDigestNow("daily_admin_brief", 1);

    expect(res.ok).toBe(false);
    expect(mockSendDailyAdminBrief).not.toHaveBeenCalled();
    expect(mockWriteSecurityAudit).not.toHaveBeenCalled();
  });

  it("executes digest and logs audit when runDigestNow is enabled", async () => {
    const { runDigestNow } = require("../services/emailSchedule.service");
    const res = await runDigestNow("daily_admin_brief", 42);

    expect(res.ok).toBe(true);
    expect(mockSendDailyAdminBrief).toHaveBeenCalledTimes(1);
    expect(mockWriteSecurityAudit).toHaveBeenCalledWith(
      expect.objectContaining({
        action: "email_digest_manual_run",
        actorUserId: 42,
      })
    );
  });
});
