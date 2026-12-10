import { beforeEach, describe, expect, it, jest } from "@jest/globals";

jest.mock("../config/data-source", () => ({
  AppDataSource: {
    getRepository: jest.fn(),
  },
}));

const { AppDataSource } = require("../config/data-source");
const {
  notifyDespatchNoteCreated,
  notifyInvoiceRaised,
  notifySalesOrderShipmentInvoiced,
} = require("../services/salesOrderShipmentNotificationService");

describe("salesOrderShipmentNotificationService", () => {
  let savedNotifications: any[] = [];
  const mockUserRepo = {
    find: jest.fn(async () => [{ id: 1 }, { id: 2 }]),
    findOne: jest.fn(async ({ where }: any) => {
      if (where.id === 9) return { id: 9, fullName: "Jane Doe" };
      return null;
    }),
  };

  const mockNotificationRepo = {
    create: jest.fn((payload: any) => ({ id: Math.floor(Math.random() * 1000), ...payload })),
    save: jest.fn(async (payloads: any[]) => {
      savedNotifications.push(...payloads);
      return payloads;
    }),
  };

  beforeEach(() => {
    savedNotifications = [];
    jest.clearAllMocks();
    (AppDataSource.getRepository as jest.Mock).mockImplementation((entity: any) => {
      const name = entity?.name || "";
      if (name === "User") return mockUserRepo;
      if (name === "Notification") return mockNotificationRepo;
      return mockNotificationRepo;
    });
  });

  it("notifyDespatchNoteCreated sends dispatch note notifications with openDespatchNote link", async () => {
    await notifyDespatchNoteCreated({
      salesOrderId: 101,
      salesOrderNumber: "SO-101",
      despatchNoteId: 55,
      despatchNumber: "DN-0055",
      actorId: 9,
    });

    expect(savedNotifications).toHaveLength(2);
    const n = savedNotifications[0];
    expect(n.type).toBe("despatch_note");
    expect(n.message).toContain("Dispatch note created for SO-101 (DN-0055) by Jane Doe");
    expect(n.meta.openDespatchNote).toBe(true);
    expect(n.meta.despatchNoteId).toBe(55);
    expect(n.meta.actionUrl).toBe("/app/sales-orders/edit/101?openDespatchNote=55");
  });

  it("notifyInvoiceRaised sends invoice notifications with openInvoice link", async () => {
    await notifyInvoiceRaised({
      salesOrderId: 101,
      salesOrderNumber: "SO-101",
      invoiceId: 77,
      invoiceNumber: "INV-0077",
      actorId: 9,
    });

    expect(savedNotifications).toHaveLength(2);
    const n = savedNotifications[0];
    expect(n.type).toBe("sales_invoice");
    expect(n.message).toContain("Invoice raised for SO-101 (INV-0077) by Jane Doe");
    expect(n.meta.openInvoice).toBe(true);
    expect(n.meta.invoiceId).toBe(77);
    expect(n.meta.actionUrl).toBe("/app/sales-orders/edit/101?openInvoice=77");
  });

  it("notifySalesOrderShipmentInvoiced sends both delivery note and invoice notifications when both exist", async () => {
    await notifySalesOrderShipmentInvoiced({
      salesOrderId: 101,
      salesOrderNumber: "SO-101",
      despatchNoteId: 55,
      despatchNumber: "DN-0055",
      invoiceId: 77,
      invoiceNumber: "INV-0077",
      actorId: 9,
    });

    // 2 users * 2 notifications = 4 notifications
    expect(savedNotifications).toHaveLength(4);
    const dnNotifs = savedNotifications.filter((n) => n.type === "despatch_note");
    const invNotifs = savedNotifications.filter((n) => n.type === "sales_invoice");
    expect(dnNotifs).toHaveLength(2);
    expect(invNotifs).toHaveLength(2);
    expect(dnNotifs[0].meta.openDespatchNote).toBe(true);
    expect(invNotifs[0].meta.openInvoice).toBe(true);
  });
});
