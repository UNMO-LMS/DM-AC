import { describe, it, expect } from "vitest";
import { getJobLifecycleRules } from "./jobLifecycleRules";
import { isJobAwaitingWarehouseReserve } from "./salesOrderShipReadiness";

describe("Blank SO vs Normal SO: Warehouse Release & Reserve Logic", () => {
  describe("Job Lifecycle Rules", () => {
    it("should flag needsBlankSoWarehouseRelease for a Blank SO completed job", () => {
      const blankJob = {
        id: 101,
        status: "Completed",
        produced_qty: 5,
        ordered_qty: 5,
        is_blank_so: true,
        sales_order_id: 12,
        job_notes: "[Production] 5 units manufactured.",
      };

      const rules = getJobLifecycleRules(blankJob);

      expect(rules.needsBlankSoWarehouseRelease).toBe(true);
      expect(rules.showReleaseIntoWarehouse).toBe(true);
      // Crucial: A Blank SO job must NEVER flag as needing finished goods reserve for SO
      expect(rules.needsFinishedGoodsReserveForSo).toBe(false);
      expect(rules.showAwaitingReserve).toBe(false);
    });

    it("should mark needsBlankSoWarehouseRelease as false once already released to general warehouse pool", () => {
      const releasedBlankJob = {
        id: 102,
        status: "Completed",
        produced_qty: 5,
        ordered_qty: 5,
        is_blank_so: true,
        sales_order_id: 12,
        job_notes: "[Reservation Engine] Placed 5 finished units into General Unreserved Warehouse Stock Pool.",
      };

      const rules = getJobLifecycleRules(releasedBlankJob);

      expect(rules.needsBlankSoWarehouseRelease).toBe(false);
      expect(rules.needsFinishedGoodsReserveForSo).toBe(false);
    });

    it("should preserve normal SO reserve flow for regular customer jobs", () => {
      const normalCustomerJob = {
        id: 201,
        status: "Completed",
        produced_qty: 10,
        ordered_qty: 10,
        is_blank_so: false,
        sales_order_id: 45,
        job_notes: "Awaiting reservation for Sales Order — finished goods are ready; reserve units for this order when ready.",
      };

      const rules = getJobLifecycleRules(normalCustomerJob);

      // Normal customer SO must retain standard reserve behavior
      expect(rules.needsBlankSoWarehouseRelease).toBe(false);
      expect(rules.needsFinishedGoodsReserveForSo).toBe(true);
      expect(rules.showAwaitingReserve).toBe(true);
    });
  });

  describe("Sales Order Jobs Readiness Evaluation", () => {
    it("identifies standard job awaiting reserve", () => {
      const standardJob = {
        id: 301,
        status: "Completed",
        produced_qty: 10,
        ordered_qty: 10,
        job_notes: "Awaiting reservation for Sales Order",
      };

      expect(isJobAwaitingWarehouseReserve(standardJob)).toBe(true);
    });

    it("returns false for job that is already reserved for sales order", () => {
      const reservedJob = {
        id: 302,
        status: "Completed",
        produced_qty: 10,
        ordered_qty: 10,
        inventory_reserved_at: new Date().toISOString(),
        job_notes: "[Reservation Engine] Reserved 10 finished units for Sales Order #SO-0045.",
      };

      expect(isJobAwaitingWarehouseReserve(reservedJob)).toBe(false);
    });

    it("returns false for job fulfilled upfront from stock (sourceType === 'reserved')", () => {
      const stockReservedJob = {
        id: 303,
        status: "Completed",
        produced_qty: 1,
        ordered_qty: 0,
        sourceType: "reserved",
        job_notes: "Job completed — reserved from warehouse (1 unit(s) allocated from warehouse stock; 5 total on-hand before reservation).",
      };

      expect(isJobAwaitingWarehouseReserve(stockReservedJob as any)).toBe(false);
    });
  });

  describe("SalesOrderJobsPanel Pill Resolution", () => {
    const isJobReleased = (job: any) => {
      const notesLower = String(job.job_notes || "").toLowerCase();
      return (
        notesLower.includes("general unreserved warehouse stock pool") ||
        notesLower.includes("left unreserved for this sales order") ||
        notesLower.includes("released into warehouse")
      );
    };

    const resolveAction = (job: any, isBlankSo: boolean) => {
      const isBlank = Boolean(isBlankSo || job.is_blank_so);
      if (isBlank) {
        if (isJobReleased(job)) return null;
        const statusLower = String(job.status || "").toLowerCase();
        const hasProduced = Number(job.produced_qty || 0) > 0 || statusLower.includes("complet");
        return hasProduced ? "Waiting for release" : null;
      }
      return isJobAwaitingWarehouseReserve(job) ? "Waiting for reserve" : null;
    };

    it("resolves 'Waiting for release' on Blank SO when job is completed and unreleased", () => {
      const blankJob = {
        id: 401,
        status: "Completed",
        produced_qty: 15,
        ordered_qty: 15,
        is_blank_so: true,
      };

      expect(resolveAction(blankJob, true)).toBe("Waiting for release");
    });

    it("clears 'Waiting for release' (returns null) once released to warehouse pool", () => {
      const releasedJob = {
        id: 402,
        status: "Completed",
        produced_qty: 15,
        ordered_qty: 15,
        is_blank_so: true,
        job_notes: "[Reservation Engine] Placed 15 finished units into General Unreserved Warehouse Stock Pool.",
      };

      expect(resolveAction(releasedJob, true)).toBeNull();
    });

    it("resolves 'Waiting for reserve' on standard Normal SO when job is completed", () => {
      const normalJob = {
        id: 501,
        status: "Completed",
        produced_qty: 20,
        ordered_qty: 20,
        is_blank_so: false,
        job_notes: "Awaiting reservation for Sales Order",
      };

      expect(resolveAction(normalJob, false)).toBe("Waiting for reserve");
    });

    it("clears 'Waiting for reserve' once reserved for standard Normal SO", () => {
      const reservedNormalJob = {
        id: 502,
        status: "Completed",
        produced_qty: 20,
        ordered_qty: 20,
        is_blank_so: false,
        inventory_reserved_at: new Date().toISOString(),
        job_notes: "[Reservation Engine] Reserved 20 finished units for Sales Order #SO-0045.",
      };

      expect(resolveAction(reservedNormalJob, false)).toBeNull();
    });
  });
});

