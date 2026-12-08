import { getEmployeeDetail } from "../controllers/employeeDetailController";
import { AppDataSource } from "../config/data-source";
import { User } from "../entity/User";
import { UserSessionLog } from "../entity/UserSessionLog";
import { ClockSession } from "../entity/ClockSession";
import { UserRoleHistory } from "../entity/UserRoleHistory";
import { UserMachine } from "../entity/UserMachine";

jest.mock("../services/workflow/employeeTagService", () => ({
    getEmployeeWorkflowTags: jest.fn().mockResolvedValue([]),
    canAssignWithinTag: jest.fn().mockResolvedValue(false),
}));

describe("getEmployeeDetail role history", () => {
    const userRepo = {
        findOne: jest.fn(),
        count: jest.fn(),
        find: jest.fn(),
    };

    const userSessionLogRepo = {
        findOne: jest.fn(),
    };

    const clockSessionRepo = {
        findOne: jest.fn(),
    };

    const userMachineRepo = {
        find: jest.fn(),
    };

    const userRoleHistoryRepo = {
        find: jest.fn(),
    };

    beforeEach(() => {
        jest.clearAllMocks();

        (AppDataSource.getRepository as jest.Mock).mockImplementation((entity: any) => {
            const name = entity?.name || String(entity || "");
            if (name === "User" || entity === User) return userRepo;
            if (name === "UserSessionLog" || entity === UserSessionLog) return userSessionLogRepo;
            if (name === "ClockSession" || entity === ClockSession) return clockSessionRepo;
            if (name === "UserMachine" || entity === UserMachine) return userMachineRepo;
            if (name === "UserRoleHistory" || entity === UserRoleHistory) return userRoleHistoryRepo;
            return { findOne: jest.fn(), find: jest.fn().mockResolvedValue([]), count: jest.fn().mockResolvedValue(0) };
        });

        userRepo.findOne.mockResolvedValue({
            id: 7,
            fullName: "Test User",
            approvalStatus: "approved",
            designation: "Director",
            department: "Operations",
            role: "director",
            managerId: null,
            managerName: "",
            createdAt: new Date("2024-01-15T12:00:00Z"),
            profileImage: null,
            avatarPresetId: null,
            alsoMachinistApprovedAt: null,
        });
        userRepo.count.mockResolvedValue(0);

        userSessionLogRepo.findOne.mockResolvedValue(null);
        clockSessionRepo.findOne.mockResolvedValue(null);
        userMachineRepo.find.mockResolvedValue([]);
        userRoleHistoryRepo.find.mockResolvedValue([
            {
                id: 99,
                userId: 7,
                oldRole: "admin",
                newRole: "director",
                changedByUserId: 5,
                changedAt: new Date("2025-02-03T08:15:00Z"),
            },
        ]);
        userRepo.find.mockResolvedValue([{ id: 5, fullName: "Jane Admin" }]);
    });

    it("returns a role history timeline in the employee detail payload", async () => {
        const req = {
            params: { id: "7" },
            userId: 1,
            userRole: "director",
        } as any;
        const res = {
            status: jest.fn().mockReturnThis(),
            json: jest.fn(),
        } as any;

        await getEmployeeDetail(req, res);

        expect(res.json).toHaveBeenCalledWith(
            expect.objectContaining({
                ok: true,
                detail: expect.objectContaining({
                    roleHistory: [
                        expect.objectContaining({
                            id: 99,
                            oldRole: "admin",
                            newRole: "director",
                            changedByUserId: 5,
                            changedByName: "Jane Admin",
                        }),
                    ],
                }),
            })
        );
    });
});
