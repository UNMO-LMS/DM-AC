import { beforeEach, describe, expect, it, jest } from "@jest/globals";

jest.mock("../config/data-source", () => ({
  AppDataSource: {
    getRepository: jest.fn(),
  },
}));

jest.mock("../services/workflow/runWorkflowAfterSave", () => ({
  runWorkflowAfterSave: jest.fn(async () => ({ violations: [] })),
}));

jest.mock("../services/customerKeywordLinkService", () => ({
  linkCustomerToMatchingItems: jest.fn(async () => undefined),
}));

const { AppDataSource } = require("../config/data-source");
const { addCustomer } = require("../controllers/customerController");

describe("customerController", () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it("normalizes customer names before duplicate checks and save", async () => {
    const repo = {
      findOne: jest.fn(async () => null),
      create: jest.fn((payload: any) => ({ id: 42, ...payload })),
      save: jest.fn(async (customer: any) => customer),
    };

    (AppDataSource.getRepository as jest.Mock).mockReturnValue(repo);

    const req: any = {
      body: {
        customerName: "  Acme  Corporation  ",
        phoneNo: "5551234567",
        emailAddress: "hello@acme.test",
        status: "Pending",
      },
      userId: 7,
    };
    const res: any = {
      status: jest.fn().mockReturnThis(),
      json: jest.fn(),
    };

    await addCustomer(req, res);

    expect(repo.findOne).toHaveBeenCalled();
    expect(repo.create).toHaveBeenCalledWith(expect.objectContaining({ customerName: "Acme Corporation" }));
    expect(res.status).toHaveBeenCalledWith(200);
  });
});
