import { describe, expect, it } from "@jest/globals";
import {
  computeSubcontractEligibleQuantity,
  computeSubcontractUiState,
  countUnitsCompletedFullRoutingSequence,
  inHouseManufacturedQuantity,
} from "./routingSequenceCompletion";
import { SalesOrderItemJob } from "../entity/SalesOrderItemJob";

function opJob(seq: number, produced: number, status = "Active") {
  return {
    job_notes: `Operation: Op ${seq} (Sequence: ${seq})`,
    job_number: `450.${seq}`,
    produced_qty: produced,
    status,
  };
}

describe("routingSequenceCompletion", () => {
  it("subcontract qty excludes only units finished on final op (rule 1)", () => {
    const production = {
      ordered_qty: 10,
      produced_qty: 0,
      item: { quantity: 10, reserve_qty: 0 },
    };
    const ops = [opJob(1, 8), opJob(2, 5), opJob(3, 1, "Completed")];
    expect(countUnitsCompletedFullRoutingSequence(production, ops)).toBe(1);
    expect(computeSubcontractEligibleQuantity(production, ops)).toBe(9);
  });

  it("does not deduct partial WIP on earlier ops for full-routing completion count (rule 2)", () => {
    const production = {
      ordered_qty: 7,
      produced_qty: 0,
      item: { quantity: 7, reserve_qty: 0 },
    };
    const ops = [opJob(1, 6), opJob(2, 6), opJob(3, 0)];
    expect(countUnitsCompletedFullRoutingSequence(production, ops)).toBe(0);
    expect(inHouseManufacturedQuantity(production, ops)).toBe(0);
    expect(computeSubcontractEligibleQuantity(production, ops)).toBe(7);
  });

  it("when units are switched between ops (e.g. OP2 to OP3) with 0 finished on final op, subcontract PO is for full quantity", () => {
    const production = {
      ordered_qty: 10,
      produced_qty: 0,
      item: { quantity: 10, reserve_qty: 0 },
    };
    // 5 units at OP1, 5 switched to OP3, 0 completed OP3
    const ops = [opJob(1, 5), opJob(2, 5), opJob(3, 0)];
    expect(countUnitsCompletedFullRoutingSequence(production, ops)).toBe(0);
    expect(inHouseManufacturedQuantity(production, ops)).toBe(0);
    expect(computeSubcontractEligibleQuantity(production, ops)).toBe(10);
  });

  it("when 2 units complete the final op in-house, subcontract PO is for remaining 8 units", () => {
    const production = {
      ordered_qty: 10,
      produced_qty: 2,
      item: { quantity: 10, reserve_qty: 0 },
    };
    const ops = [opJob(1, 10), opJob(2, 10), opJob(3, 2)];
    expect(countUnitsCompletedFullRoutingSequence(production, ops)).toBe(2);
    expect(inHouseManufacturedQuantity(production, ops)).toBe(2);
    expect(computeSubcontractEligibleQuantity(production, ops)).toBe(8);
  });

  it("PO remainder uses parent finished goods (e.g. 20 of 40 reserved)", () => {
    const production = {
      ordered_qty: 40,
      produced_qty: 20,
      item: { quantity: 40, reserve_qty: 20 },
    };
    const ops = [opJob(1, 20), opJob(2, 20), opJob(3, 0)];
    expect(computeSubcontractEligibleQuantity(production, ops)).toBe(20);
  });

  it("hides subcontract toggle when all ops complete and full qty through routing (rule 3)", () => {
    const job = {
      ordered_qty: 7,
      produced_qty: 1,
      is_fully_subcontracted: false,
      sourceType: "internal",
      item: { quantity: 7, reserve_qty: 0 },
    } as SalesOrderItemJob;
    const ops = [
      { ...opJob(1, 7, "Completed"), id: 1, job_type: "Scheduling" } as SalesOrderItemJob,
      { ...opJob(2, 7, "Completed"), id: 2, job_type: "Scheduling" } as SalesOrderItemJob,
      { ...opJob(3, 7, "Completed"), id: 3, job_type: "Scheduling" } as SalesOrderItemJob,
    ];
    const ui = computeSubcontractUiState(job, ops);
    expect(ui.units_completed_full_routing_sequence).toBe(7);
    expect(ui.subcontract_toggle_available).toBe(false);
  });

  it("keeps toggle when routing incomplete (rule 4)", () => {
    const job = {
      ordered_qty: 7,
      produced_qty: 1,
      is_fully_subcontracted: false,
      sourceType: "internal",
      item: { quantity: 7, reserve_qty: 0 },
    } as SalesOrderItemJob;
    const ops = [
      { ...opJob(1, 7, "Completed"), id: 1, job_type: "Scheduling" } as SalesOrderItemJob,
      { ...opJob(2, 7, "Completed"), id: 2, job_type: "Scheduling" } as SalesOrderItemJob,
      { ...opJob(3, 1, "Active"), id: 3, job_type: "Scheduling" } as SalesOrderItemJob,
    ];
    const ui = computeSubcontractUiState(job, ops);
    expect(ui.subcontract_eligible_qty).toBe(6);
    expect(ui.subcontract_toggle_available).toBe(true);
  });
});
