import { describe, expect, it } from "vitest";
import {
  foPlanAssumesApprovedLabel,
  formatMachinistRuntimeDisplay,
  foReworkBannerTitle,
  isFoRejectedListEntry,
  isFoReworkAwaitingSetup,
  isLegacyFoRejectedSetupReady,
  isZeroRunLaborPlan,
  plannedOperationMinutesTotal,
  plannedSetupMinutesTotal,
} from "./operationTimePlanDisplay";

describe("plannedSetupMinutesTotal", () => {
  it("flag OFF: single setup time only", () => {
    expect(
      plannedSetupMinutesTotal({
        fo_run_piece_rule_enabled: false,
        setup_time_minutes: 12,
        setup_attempt_count: 3,
      })
    ).toBe(12);
  });

  it("flag ON: multiplies setup by attempt count", () => {
    expect(
      plannedSetupMinutesTotal({
        fo_run_piece_rule_enabled: true,
        setup_time_minutes: 10,
        setup_attempt_count: 2,
      })
    ).toBe(20);
  });
});

describe("FO reject UX helpers", () => {
  it("detects rework awaiting setup when flag ON", () => {
    expect(
      isFoReworkAwaitingSetup({
        fo_run_piece_rule_enabled: true,
        fo_attempt_count: 1,
        scheduling_status: "setup_pending",
        first_off_required: true,
      })
    ).toBe(true);
  });

  it("legacy rejected stays on setup_ready only", () => {
    expect(
      isLegacyFoRejectedSetupReady({
        first_off_status: "rejected",
        scheduling_status: "setup_ready",
      })
    ).toBe(true);
    expect(
      isLegacyFoRejectedSetupReady({
        first_off_status: "rejected",
        scheduling_status: "setup_pending",
      })
    ).toBe(false);
  });

  it("rejected list includes rework rows", () => {
    expect(
      isFoRejectedListEntry({
        fo_run_piece_rule_enabled: true,
        first_off_status: "pending",
        fo_attempt_count: 1,
        scheduling_status: "setup_pending",
        first_off_required: true,
      })
    ).toBe(true);
  });

  it("fo rework banner uses attempt number", () => {
    expect(foReworkBannerTitle(2)).toBe("First-Off rejected - redo setup (attempt 2)");
  });
});

describe("plan labels and zero-run", () => {
  it("fo plan label only when API marks fo_plan_assumes_approved", () => {
    expect(foPlanAssumesApprovedLabel({ fo_plan_assumes_approved: true })).toContain("FO pending");
    expect(foPlanAssumesApprovedLabel({ fo_plan_assumes_approved: false })).toBeNull();
  });

  it("zero-run when qty 1 and no runtime plan (flag ON)", () => {
    expect(
      isZeroRunLaborPlan({
        fo_run_piece_rule_enabled: true,
        assigned_quantity: 1,
        estimated_runtime_minutes: 0,
        job: { is_fully_subcontracted: false },
      })
    ).toBe(true);
  });

  it("planned total uses setup attempts + run minutes", () => {
    expect(
      plannedOperationMinutesTotal({
        fo_run_piece_rule_enabled: true,
        setup_time_minutes: 5,
        setup_attempt_count: 2,
        estimated_runtime_minutes: 30,
      })
    ).toBe(40);
  });

  it("formatMachinistRuntimeDisplay handles total, qty=1 zero-run, routing fallback, and 0m", () => {
    expect(
      formatMachinistRuntimeDisplay({
        estimated_runtime_minutes: 18,
        runtime_per_unit_minutes: 2,
      })
    ).toEqual({ primary: "18m", title: "2m/pc · 18m total" });

    expect(
      formatMachinistRuntimeDisplay({
        fo_run_piece_rule_enabled: true,
        assigned_quantity: 1,
        estimated_runtime_minutes: 0,
        runtime_per_unit_minutes: 5,
        job: { is_fully_subcontracted: false },
      })
    ).toEqual({
      primary: "5m/pc",
      secondary: "0m (qty 1)",
      title: "5m/pc · No run time (setup-only qty)",
    });

    expect(
      formatMachinistRuntimeDisplay({
        estimated_runtime_minutes: 0,
        runtime_per_unit_minutes: 4,
      })
    ).toEqual({ primary: "4m/pc", title: "4m/pc (from routing)" });

    expect(formatMachinistRuntimeDisplay({ estimated_runtime_minutes: 0 })).toEqual({
      primary: "0m",
    });
  });
});