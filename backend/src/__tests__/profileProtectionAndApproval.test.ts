import { updateProfile, approveProfileChangeRequest } from "../controllers/profileController";
import { AppDataSource } from "../config/data-source";
import { User } from "../entity/User";
import { UserProfileChangeRequest } from "../entity/UserProfileChangeRequest";
import { UserProfileHistory } from "../entity/UserProfileHistory";

jest.mock("../config/data-source", () => ({
  AppDataSource: {
    getRepository: jest.fn(),
  },
}));

jest.mock("../services/userUniquenessService", () => ({
  assertUserUniqueness: jest.fn().mockResolvedValue({ ok: true }),
}));

jest.mock("../services/syncUserOrgRole", () => ({
  syncUserOrgRoleId: jest.fn().mockResolvedValue(null),
}));

jest.mock("../services/recordHistoryService", () => ({
  logRecordHistory: jest.fn().mockResolvedValue(null),
}));

describe("Profile Protection and Approval Workflow", () => {
  let mockUserRepo: any;
  let mockChangeReqRepo: any;
  let mockHistoryRepo: any;
  let mockNotifRepo: any;

  beforeEach(() => {
    jest.clearAllMocks();

    mockUserRepo = {
      findOne: jest.fn(),
      find: jest.fn().mockResolvedValue([]),
      save: jest.fn().mockImplementation((u) => Promise.resolve(u)),
    };

    mockChangeReqRepo = {
      create: jest.fn().mockImplementation((d) => ({ id: 1, ...d })),
      save: jest.fn().mockImplementation((r) => Promise.resolve(r)),
      update: jest.fn().mockResolvedValue({ affected: 0 }),
      findOne: jest.fn(),
    };

    mockHistoryRepo = {
      create: jest.fn().mockImplementation((d) => d),
      save: jest.fn().mockResolvedValue([]),
    };

    mockNotifRepo = {
      save: jest.fn().mockResolvedValue({}),
    };

    (AppDataSource.getRepository as jest.Mock).mockImplementation((entity: any) => {
      const clsName = entity?.name || String(entity || "");
      if (clsName.includes("UserProfileChangeRequest") || entity === UserProfileChangeRequest) {
        return mockChangeReqRepo;
      }
      if (clsName.includes("UserProfileHistory") || entity === UserProfileHistory) {
        return mockHistoryRepo;
      }
      if (clsName === "User" || entity === User) {
        return mockUserRepo;
      }
      return mockNotifRepo;
    });
  });

  test("Admins or managers are blocked (403) from editing a Director's profile", async () => {
    const directorUser = { id: 10, fullName: "Director John", role: "director" };
    mockUserRepo.findOne.mockResolvedValue(directorUser);

    const req: any = {
      userId: 5,
      userRole: "admin",
      body: { targetUserId: 10, phone: "+44700000000" },
    };

    const res: any = {
      status: jest.fn().mockReturnThis(),
      json: jest.fn(),
    };

    await updateProfile(req, res);

    expect(res.status).toHaveBeenCalledWith(403);
    expect(res.json).toHaveBeenCalledWith(
      expect.objectContaining({
        ok: false,
        message: "Admins and Managers cannot edit a Director's profile.",
      })
    );
  });

  test("Machinist editing profile creates a pending change request for Line Manager approval", async () => {
    const machinistUser = { id: 20, fullName: "Machinist Dave", role: "machinist", managerId: 5 };
    mockUserRepo.findOne.mockResolvedValue(machinistUser);

    (AppDataSource.getRepository as jest.Mock).mockImplementation((entity: any) => {
      const clsName = entity?.name || String(entity || "");
      if (clsName.includes("UserProfileChangeRequest") || entity === UserProfileChangeRequest) {
        return mockChangeReqRepo;
      }
      if (clsName === "User" || entity === User) {
        return mockUserRepo;
      }
      return mockNotifRepo;
    });

    const req: any = {
      userId: 20,
      userRole: "machinist",
      body: { phone: "+447111222333" },
    };

    const res: any = {
      status: jest.fn().mockReturnThis(),
      json: jest.fn(),
    };

    await updateProfile(req, res);

    expect(mockChangeReqRepo.create).toHaveBeenCalledWith(
      expect.objectContaining({
        userId: 20,
        managerId: 5,
        status: "pending",
      })
    );
    expect(mockChangeReqRepo.save).toHaveBeenCalled();
    expect(res.json).toHaveBeenCalledWith(
      expect.objectContaining({
        ok: true,
        pendingApproval: true,
        message: "Profile update submitted to your Line Manager for approval.",
      })
    );
  });

  test("Approving a pending change request updates user and records field history", async () => {
    const pendingReq = {
      id: 1,
      userId: 20,
      managerId: 5,
      status: "pending",
      proposedChanges: JSON.stringify({ phone: "+447111222333" }),
    };

    const targetUser = { id: 20, fullName: "Machinist Dave", phone: "+44700000000", role: "machinist" };
    const actorManager = { id: 5, fullName: "Manager Sarah", role: "admin" };

    mockChangeReqRepo.findOne.mockResolvedValue(pendingReq);
    mockUserRepo.findOne.mockImplementation(({ where }: any) => {
      if (where.id === 20) return Promise.resolve(targetUser);
      if (where.id === 5) return Promise.resolve(actorManager);
      return Promise.resolve(null);
    });

    const req: any = {
      params: { id: "1" },
      userId: 5,
      userRole: "admin",
    };

    const res: any = {
      json: jest.fn(),
    };

    await approveProfileChangeRequest(req, res);

    expect(mockUserRepo.save).toHaveBeenCalledWith(
      expect.objectContaining({
        phone: "+447111222333",
      })
    );

    expect(mockHistoryRepo.save).toHaveBeenCalled();
    expect(res.json).toHaveBeenCalledWith(
      expect.objectContaining({
        ok: true,
        message: "Profile change request approved",
      })
    );
  });
});
