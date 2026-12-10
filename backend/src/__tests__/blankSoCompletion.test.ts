import { beforeEach, describe, expect, it, jest } from "@jest/globals";

jest.mock("../config/data-source", () => ({
  AppDataSource: {
    getRepository: jest.fn(),
    manager: {
      save: jest.fn(async (e: any) => e),
      getRepository: jest.fn(),
    },
  },
}));

jest.mock("../controllers/salesOrderEmailController", () => ({
  dispatchSalesOrderFeedbackEmail: jest.fn(async () => undefined),
  dispatchSalesOrderInProgressEmail: jest.fn(async () => undefined),
}));

jest.mock("../services/salesOrderShipmentService", () => ({
  isSalesOrderFullyShipped: jest.fn(async () => false),
  normalizeShipStatusKey: jest.fn((s: any) => s || "not_shipped"),
  normalizeShipStatus: jest.fn((s: any) => s || "not_shipped"),
  syncSalesOrderShippedStatus: jest.fn(async () => undefined),
  syncSalesOrderStatusFromShipping: (
    jest.requireActual("../services/salesOrderShipmentService") as any
  ).syncSalesOrderStatusFromShipping,
}));

const { AppDataSource } = require("../config/data-source");
const { SalesOrderStatusSyncService } = require("../services/salesOrderStatusSyncService");
const { syncSalesOrderStatusFromShipping } = require("../services/salesOrderShipmentService");

describe("Blank SO Completion on Warehouse Release", () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe("areAllBlankSoJobsReleased", () => {
    it("returns false if jobs are not yet completed", async () => {
      const soId = 100;
      const items = [{ id: 1, quantity: 10, salesOrder: { id: soId } }];
      const jobs = [
        {
          id: 10,
          item: { id: 1 },
          job_type: "Production",
          status: "In Progress",
          job_notes: "",
        },
      ];

      (AppDataSource.getRepository as jest.Mock).mockImplementation((entity: any) => {
        const name = entity?.name || entity;
        if (name === "SalesOrderItem") {
          return { find: jest.fn(async () => items) };
        }
        if (name === "SalesOrderItemJob") {
          return {
            find: jest.fn(async () => jobs),
            findOne: jest.fn(async (opts: any) => {
              const id = opts?.where?.id;
              return jobs.find((j: any) => j.id === id) || jobs[0];
            }),
          };
        }
        if (name === "JobScheduleAssignment") {
          return { find: jest.fn(async () => []) };
        }
        return {};
      });

      const released = await SalesOrderStatusSyncService.areAllBlankSoJobsReleased(soId);
      expect(released).toBe(false);
    });

    it("returns false if jobs are completed but not yet released into warehouse pool", async () => {
      const soId = 101;
      const items = [{ id: 2, quantity: 5, salesOrder: { id: soId } }];
      const jobs = [
        {
          id: 11,
          item: { id: 2 },
          job_type: "Production",
          status: "Completed",
          job_notes: "5 units manufactured.", // not released to warehouse
        },
      ];

      (AppDataSource.getRepository as jest.Mock).mockImplementation((entity: any) => {
        const name = entity?.name || entity;
        if (name === "SalesOrderItem") {
          return { find: jest.fn(async () => items) };
        }
        if (name === "SalesOrderItemJob") {
          return {
            find: jest.fn(async () => jobs),
            findOne: jest.fn(async (opts: any) => {
              const id = opts?.where?.id;
              return jobs.find((j: any) => j.id === id) || jobs[0];
            }),
          };
        }
        if (name === "JobScheduleAssignment") {
          return { find: jest.fn(async () => []) };
        }
        return {};
      });

      const released = await SalesOrderStatusSyncService.areAllBlankSoJobsReleased(soId);
      expect(released).toBe(false);
    });

    it("returns true when all jobs are completed and released into warehouse pool", async () => {
      const soId = 102;
      const items = [{ id: 3, quantity: 8, salesOrder: { id: soId } }];
      const jobs = [
        {
          id: 12,
          item: { id: 3 },
          job_type: "Production",
          status: "Completed",
          job_notes: "\n[Reservation Engine] Placed 8 finished units into General Unreserved Warehouse Stock Pool.",
        },
      ];

      (AppDataSource.getRepository as jest.Mock).mockImplementation((entity: any) => {
        const name = entity?.name || entity;
        if (name === "SalesOrderItem") {
          return { find: jest.fn(async () => items) };
        }
        if (name === "SalesOrderItemJob") {
          return {
            find: jest.fn(async () => jobs),
            findOne: jest.fn(async (opts: any) => {
              const id = opts?.where?.id;
              return jobs.find((j: any) => j.id === id) || jobs[0];
            }),
          };
        }
        if (name === "JobScheduleAssignment") {
          return { find: jest.fn(async () => []) };
        }
        return {};
      });

      const released = await SalesOrderStatusSyncService.areAllBlankSoJobsReleased(soId);
      expect(released).toBe(true);
    });
  });

  describe("syncOnAllJobsComplete for Blank SO", () => {
    it("marks Blank SO as Completed when all units are released to warehouse", async () => {
      const soId = 200;
      const so = {
        id: soId,
        is_blank_so: true,
        status: "Pending",
        shipped_status: "not_shipped",
      };

      const items = [{ id: 10, quantity: 5, salesOrder: { id: soId } }];
      const jobs = [
        {
          id: 50,
          item: { id: 10 },
          job_type: "Production",
          status: "Completed",
          job_notes: "[Reservation Engine] Placed 5 finished units into General Unreserved Warehouse Stock Pool.",
        },
      ];

      const saveMock = jest.fn(async (order: any) => order);

      (AppDataSource.getRepository as jest.Mock).mockImplementation((entity: any) => {
        const name = entity?.name || entity;
        if (name === "SalesOrder") {
          return {
            findOne: jest.fn(async () => so),
            save: saveMock,
          };
        }
        if (name === "SalesOrderItem") {
          return { find: jest.fn(async () => items) };
        }
        if (name === "SalesOrderItemJob") {
          return {
            find: jest.fn(async () => jobs),
            findOne: jest.fn(async (opts: any) => {
              const id = opts?.where?.id;
              return jobs.find((j: any) => j.id === id) || jobs[0];
            }),
          };
        }
        if (name === "JobScheduleAssignment") {
          return { find: jest.fn(async () => []) };
        }
        return {};
      });

      const updated = await SalesOrderStatusSyncService.syncOnAllJobsComplete(soId);

      expect(updated).toBe(true);
      expect(so.status).toBe("Completed");
      expect(saveMock).toHaveBeenCalledWith(expect.objectContaining({ status: "Completed" }));
    });

    it("does not complete Blank SO if warehouse release has not happened yet", async () => {
      const soId = 201;
      const so = {
        id: soId,
        is_blank_so: true,
        status: "Pending",
        shipped_status: "not_shipped",
      };

      const items = [{ id: 11, quantity: 5, salesOrder: { id: soId } }];
      const jobs = [
        {
          id: 51,
          item: { id: 11 },
          job_type: "Production",
          status: "Completed",
          job_notes: "Units finished awaiting release.",
        },
      ];

      const saveMock = jest.fn(async (order: any) => order);

      (AppDataSource.getRepository as jest.Mock).mockImplementation((entity: any) => {
        const name = entity?.name || entity;
        if (name === "SalesOrder") {
          return {
            findOne: jest.fn(async () => so),
            save: saveMock,
          };
        }
        if (name === "SalesOrderItem") {
          return { find: jest.fn(async () => items) };
        }
        if (name === "SalesOrderItemJob") {
          return {
            find: jest.fn(async () => jobs),
            findOne: jest.fn(async (opts: any) => {
              const id = opts?.where?.id;
              return jobs.find((j: any) => j.id === id) || jobs[0];
            }),
          };
        }
        if (name === "JobScheduleAssignment") {
          return { find: jest.fn(async () => []) };
        }
        return {};
      });

      const updated = await SalesOrderStatusSyncService.syncOnAllJobsComplete(soId);

      expect(updated).toBe(false);
      expect(so.status).toBe("Pending");
      expect(saveMock).not.toHaveBeenCalled();
    });
  });

  describe("syncSalesOrderStatusFromShipping", () => {
    it("preserves Completed status for Blank SO without customer shipment", async () => {
      const order: any = {
        id: 300,
        is_blank_so: true,
        status: "Completed",
        shipped_status: "not_shipped",
      };

      const manager: any = {
        save: jest.fn(async (o: any) => o),
      };

      await syncSalesOrderStatusFromShipping(manager, order);

      expect(order.status).toBe("Completed");
    });
  });
});
